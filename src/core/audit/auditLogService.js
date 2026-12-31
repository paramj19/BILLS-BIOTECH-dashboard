import { readStorage, writeStorage } from '../storage/storageService'

/**
 * Shared Demo Audit History Service (`bbms:core:audit_log_v1`).
 *
 * Design:
 * - Append-only chronological history with NO silent `.slice(0, N)` truncation.
 * - Captures actor, timestamp, module, entity, recordId, action, reason, summary,
 *   and field-level before/after changes for record edits.
 * - Module demo resets append a reset event instead of clearing audit history.
 * - Frontend-only prototype storage (`localStorage`); does not claim regulatory
 *   compliance or server-grade immutability.
 */

const SCOPE = 'core'
const KEY = 'audit_log_v1'
const IGNORED_DIFF_FIELDS = new Set(['updatedAt', 'createdAt', 'editHistory', 'reviewHistory', 'causeHistory', 'history'])

function normalizeValue(val) {
  if (val === undefined) return null
  if (val === null || typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
    return val
  }
  try {
    return JSON.stringify(val)
  } catch {
    return String(val)
  }
}

/**
 * Computes field-level before/after differences between two record snapshots.
 */
export function diffRecordChanges(beforeObj = {}, afterObj = {}, fields = null) {
  const keys = Array.isArray(fields) && fields.length > 0
    ? fields
    : Array.from(new Set([...Object.keys(beforeObj || {}), ...Object.keys(afterObj || {})]))

  const changes = []
  for (const field of keys) {
    if (IGNORED_DIFF_FIELDS.has(field)) continue
    const prevVal = normalizeValue(beforeObj?.[field])
    const nextVal = normalizeValue(afterObj?.[field])
    if (prevVal === nextVal) continue
    changes.push({
      field,
      before: prevVal,
      after: nextVal,
    })
  }
  return changes
}

function readRawAuditLog() {
  const saved = readStorage(SCOPE, KEY, null)
  return Array.isArray(saved) ? saved : []
}

/**
 * Appends a structured audit entry to `bbms:core:audit_log_v1` without silently
 * discarding older records.
 */
export function appendAuditEntry({
  module = 'System',
  entity = 'Record',
  recordId = '',
  action = 'Updated',
  actor = 'System',
  reason = '',
  summary = '',
  changes = [],
  timestamp = null,
}) {
  const entry = {
    id: `AUD-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: timestamp || new Date().toISOString(),
    module: String(module || 'System'),
    entity: String(entity || 'Record'),
    recordId: String(recordId || ''),
    action: String(action || 'Updated'),
    actor: String(actor || 'System'),
    reason: String(reason || '').trim(),
    summary: String(summary || '').trim(),
    changes: Array.isArray(changes) ? changes : [],
  }

  const current = readRawAuditLog()
  const ok = writeStorage(SCOPE, KEY, [...current, entry])
  return { ok, entry }
}

/**
 * Returns audit entries newest-first, optionally filtered.
 * Only truncates if the caller explicitly supplies a positive `limit`.
 */
export function getAuditLog({ module, entity, recordId, limit } = {}) {
  let entries = readRawAuditLog()
  if (module) {
    entries = entries.filter((e) => e.module === module)
  }
  if (entity) {
    entries = entries.filter((e) => e.entity === entity)
  }
  if (recordId) {
    entries = entries.filter((e) => e.recordId === String(recordId))
  }
  const newestFirst = [...entries].reverse()
  if (Number.isInteger(limit) && limit > 0) {
    return newestFirst.slice(0, limit)
  }
  return newestFirst
}

export function getAuditLogCount() {
  return readRawAuditLog().length
}
