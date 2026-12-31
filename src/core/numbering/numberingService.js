import { appendAuditEntry } from '../audit/auditLogService'
import { readStorage, writeStorage } from '../storage/storageService'

/**
 * Central Business Numbering Service for Bills Biotech Management System.
 *
 * Policy (DEMO format — awaiting final plant confirmation):
 * - Only TWO official business-facing identifiers exist:
 *   1. A.R. Number  — generated AUTOMATICALLY once when Warehouse confirms
 *      a material inward entry (e.g., `BB-2026-001`). Never generated at Entry Gate
 *      or QC, and never typed/edited/overridden manually.
 *   2. Batch Number — INHERITS the exact same value as its associated A.R. Number
 *      when Production creates/finalises a batch (future module). Never generated
 *      independently.
 *
 * Internal technical IDs (`id`, `inwardId`, `quarantineId`, etc.) remain strictly
 * for record linking and are separate from official business numbers.
 */

const SCOPE = 'core'
const KEY = 'numbering_v1'
const AR_REGEX = /^BB-(\d{4})-(\d{3,})$/

function defaultState() {
  return {
    nextSeqByYear: {},
    assignedArByInward: {},
    conflicts: [],
  }
}

export function getNumberingState() {
  const saved = readStorage(SCOPE, KEY, null)
  if (saved && typeof saved === 'object' && saved.nextSeqByYear && saved.assignedArByInward) {
    return {
      nextSeqByYear: { ...saved.nextSeqByYear },
      assignedArByInward: { ...saved.assignedArByInward },
      conflicts: Array.isArray(saved.conflicts) ? saved.conflicts : [],
    }
  }
  return defaultState()
}

function saveNumberingState(state) {
  writeStorage(SCOPE, KEY, state)
}

function parseArSeq(arNumber) {
  const match = String(arNumber || '').trim().match(AR_REGEX)
  if (!match) return null
  return {
    year: match[1],
    seq: Number.parseInt(match[2], 10),
  }
}

function formatDemoArNumber(year, seq) {
  return `BB-${year}-${String(seq).padStart(3, '0')}`
}

/**
 * Registers existing A.R. Numbers into the central sequence counter so migrations,
 * seed records, and confirmed inwards never collide or overwrite history.
 */
export function syncSequenceWithExisting(existingRecords = []) {
  const state = getNumberingState()
  let changed = false

  for (const item of existingRecords) {
    const ar = typeof item === 'string' ? item : item?.arNumber
    const inwardId = typeof item === 'object' && item?.id ? String(item.id) : ''
    if (!ar) continue

    const parsed = parseArSeq(ar)
    if (parsed) {
      const currentNext = Number(state.nextSeqByYear[parsed.year] || 1)
      if (parsed.seq >= currentNext) {
        state.nextSeqByYear[parsed.year] = parsed.seq + 1
        changed = true
      }
    }

    if (inwardId) {
      const prevAssigned = state.assignedArByInward[inwardId]
      if (!prevAssigned) {
        state.assignedArByInward[inwardId] = ar
        changed = true
      } else if (prevAssigned !== ar) {
        const alreadyLogged = state.conflicts.some(
          (c) => c.inwardId === inwardId && c.incoming === ar && c.existing === prevAssigned
        )
        if (!alreadyLogged) {
          const flaggedAt = new Date().toISOString()
          state.conflicts.push({
            inwardId,
            existing: prevAssigned,
            incoming: ar,
            flaggedAt,
          })
          changed = true
          appendAuditEntry({
            module: 'Core',
            entity: 'Numbering',
            recordId: inwardId,
            action: 'Numbering Conflict Flagged',
            actor: 'System',
            reason: 'Legacy record A.R. Number disagrees with central numbering registry.',
            summary: `Conflict on ${inwardId}: existing ${prevAssigned} vs incoming ${ar}.`,
            changes: [{ field: 'arNumber', before: prevAssigned, after: ar }],
            timestamp: flaggedAt,
          })
        }
      }
    }
  }

  if (changed) saveNumberingState(state)
  return state
}

/**
 * Generates (or safely returns) the single authoritative A.R. Number for a
 * confirmed Warehouse material inward entry.
 *
 * Guarantees:
 * - Idempotent: repeated calls for the same `inwardId` return the exact same number.
 * - Immutable: never replaces an already-assigned A.R. Number.
 * - Conflict-safe: if legacy data disagrees with registry, flags conflict without overwriting.
 */
export function generateArNumberForInward(inwardId, existingArNumber = '', actor = 'Warehouse') {
  const key = String(inwardId || '').trim()
  if (!key) {
    throw new Error('Cannot generate A.R. Number without an inward record reference.')
  }

  const state = getNumberingState()
  const existing = String(existingArNumber || '').trim()
  const recorded = state.assignedArByInward[key] || ''

  // Preserve already-assigned number on record (flag if central registry differs).
  if (existing) {
    if (recorded && recorded !== existing) {
      const flaggedAt = new Date().toISOString()
      state.conflicts.push({
        inwardId: key,
        existing,
        incoming: recorded,
        flaggedAt,
      })
      saveNumberingState(state)
      appendAuditEntry({
        module: 'Core',
        entity: 'Numbering',
        recordId: key,
        action: 'Numbering Conflict Flagged',
        actor,
        reason: 'Existing inward A.R. Number conflicts with central registry.',
        summary: `Conflict on ${key}: kept ${existing}, registry had ${recorded}.`,
        changes: [{ field: 'arNumber', before: recorded, after: existing }],
        timestamp: flaggedAt,
      })
      return { arNumber: existing, created: false, conflict: true }
    }
    if (!recorded) {
      state.assignedArByInward[key] = existing
      const parsed = parseArSeq(existing)
      if (parsed) {
        const currentNext = Number(state.nextSeqByYear[parsed.year] || 1)
        if (parsed.seq >= currentNext) {
          state.nextSeqByYear[parsed.year] = parsed.seq + 1
        }
      }
      saveNumberingState(state)
    }
    return { arNumber: existing, created: false, conflict: false }
  }

  // Idempotent return if this inward was already issued an A.R. Number.
  if (recorded) {
    return { arNumber: recorded, created: false, conflict: false }
  }

  const year = String(new Date().getFullYear())
  const nextSeq = Number(state.nextSeqByYear[year] || 1)
  const arNumber = formatDemoArNumber(year, nextSeq)

  state.nextSeqByYear[year] = nextSeq + 1
  state.assignedArByInward[key] = arNumber
  saveNumberingState(state)

  appendAuditEntry({
    module: 'Core',
    entity: 'Numbering',
    recordId: key,
    action: 'A.R. Number Assigned',
    actor,
    summary: `Assigned sequential A.R. Number ${arNumber} to inward ${key}.`,
    changes: [{ field: 'arNumber', before: '', after: arNumber }],
  })

  return { arNumber, created: true, conflict: false }
}

/**
 * Single authoritative rule for Batch Number assignment (used by the future Production module).
 * Batch Number ALWAYS inherits the exact same value as its associated A.R. Number.
 * Never generates an independent number.
 */
export function inheritBatchNumberFromAr(arNumber) {
  const ar = String(arNumber || '').trim()
  if (!ar) return ''
  return ar
}

/**
 * Helper for consistent UI labeling of official business numbers.
 */
export function formatArLabel(arNumber) {
  const ar = String(arNumber || '').trim()
  return ar || 'Pending Confirmation'
}

export function hasAssignedBatchNumber(batchNumber) {
  return Boolean(String(batchNumber || '').trim())
}
