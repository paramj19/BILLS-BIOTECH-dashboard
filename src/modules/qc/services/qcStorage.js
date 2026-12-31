import { readStorage, removeStorage, writeStorage } from '../../../core/storage/storageService'
import { createQcSeedData } from '../data/seedData'
import { DECISION_OUTCOMES, SAMPLE_SOURCES } from '../utils/constants'
import { evaluateQcApprovalIntegrity } from '../utils/qcRules'

const MODULE_SCOPE = 'qc'
const DATA_KEY = 'state_v1'

/**
 * Safe backward-compatible migration for existing `bbms:qc:state_v1` records.
 * - Preserves existing A.R. Numbers and Batch Numbers verbatim.
 * - NEVER invents new A.R. Numbers inside QC (Warehouse owns A.R. generation).
 */
export function migrateQcState(saved) {
  const testingRequests = (saved.testingRequests ?? []).map((r) => ({
    ...r,
    sourceType: r.sourceType || SAMPLE_SOURCES.WAREHOUSE_INCOMING,
    sourceRef: r.sourceRef || r.warehouseHandoverId || '',
    arNumber: String(r.arNumber || '').trim(),
    retestAttempt: Number(r.retestAttempt || 0),
    dueDate:
      r.dueDate ||
      (r.requestDate ? new Date(Date.parse(r.requestDate) + 48 * 3600 * 1000).toISOString() : null),
    reviewedBy: r.reviewedBy || '',
    reviewedAt: r.reviewedAt || null,
    reviewRemark: r.reviewRemark || '',
    reviewHistory: Array.isArray(r.reviewHistory)
      ? r.reviewHistory
      : r.reviewedBy && r.reviewedAt && Number.isFinite(Date.parse(r.reviewedAt))
      ? [
          {
            reviewedBy: r.reviewedBy,
            reviewedAt: r.reviewedAt,
            reviewRemark: r.reviewRemark || 'Second-person review completed.',
          },
        ]
      : [],
  }))

  const reqById = new Map(testingRequests.map((r) => [r.id, r]))

  const samples = (saved.samples ?? []).map((s) => ({
    ...s,
    arNumber: s.arNumber || reqById.get(s.qcRequestId)?.arNumber || '',
  }))

  const decisions = (saved.decisions ?? []).map((d) => {
    const req = reqById.get(d.qcRequestId)
    const isApproved = d.decision === DECISION_OUTCOMES.APPROVED
    return {
      ...d,
      arNumber: d.arNumber || req?.arNumber || '',
      releasedQty:
        d.releasedQty !== undefined
          ? Number(d.releasedQty)
          : isApproved
          ? Number(req?.receivedQty || 0)
          : 0,
      releasedUnit: d.releasedUnit || req?.unit || '',
      retestDate: d.retestDate || '',
      causeTag: d.causeTag || null,
      causeHistory: Array.isArray(d.causeHistory) ? d.causeHistory : d.causeTag ? [d.causeTag] : [],
    }
  })

  const testRecords = (saved.testRecords ?? []).map((t) => ({
    ...t,
    arNumber: t.arNumber || reqById.get(t.qcRequestId)?.arNumber || '',
    causeTag: t.causeTag || null,
    causeHistory: Array.isArray(t.causeHistory) ? t.causeHistory : t.causeTag ? [t.causeTag] : [],
    editHistory: Array.isArray(t.editHistory) ? t.editHistory : [],
  }))

  const labItems = Array.isArray(saved.labItems)
    ? saved.labItems
    : createQcSeedData().labItems

  // Non-destructive integrity checks for legacy QC Approved records.
  // Never fabricates reviewers/timestamps or modifies historical decisions/tests.
  const testsByReq = new Map()
  for (const t of testRecords) {
    const list = testsByReq.get(t.qcRequestId) ?? []
    list.push(t)
    testsByReq.set(t.qcRequestId, list)
  }
  const decisionByReq = new Map()
  for (const d of decisions) {
    if (!decisionByReq.has(d.qcRequestId)) decisionByReq.set(d.qcRequestId, d)
  }

  const annotatedRequests = testingRequests.map((r) => {
    const integrity = evaluateQcApprovalIntegrity({
      request: r,
      decision: decisionByReq.get(r.id) ?? null,
      tests: testsByReq.get(r.id) ?? [],
    })
    return {
      ...r,
      integrityWarning: integrity.hasWarning
        ? {
            hasWarning: true,
            isLegacyUnreviewed: integrity.isLegacyUnreviewed,
            warnings: integrity.warnings,
          }
        : null,
    }
  })

  const annotatedDecisions = decisions.map((d) => {
    const integrity = evaluateQcApprovalIntegrity({
      request: reqById.get(d.qcRequestId) ?? null,
      decision: d,
      tests: testsByReq.get(d.qcRequestId) ?? [],
    })
    return {
      ...d,
      integrityWarning: integrity.hasWarning
        ? {
            hasWarning: true,
            isLegacyUnreviewed: integrity.isLegacyUnreviewed,
            warnings: integrity.warnings,
          }
        : null,
    }
  })

  return {
    ...saved,
    testingRequests: annotatedRequests,
    samples,
    testRecords,
    decisions: annotatedDecisions,
    activities: saved.activities ?? [],
    instrumentLogs: Array.isArray(saved.instrumentLogs) ? saved.instrumentLogs : [],
    labItems,
  }
}

export function loadQcState() {
  const saved = readStorage(MODULE_SCOPE, DATA_KEY, null)
  if (
    saved &&
    Array.isArray(saved.testingRequests) &&
    Array.isArray(saved.samples) &&
    Array.isArray(saved.testRecords) &&
    Array.isArray(saved.decisions) &&
    Array.isArray(saved.activities)
  ) {
    const migrated = migrateQcState(saved)
    writeStorage(MODULE_SCOPE, DATA_KEY, migrated)
    return migrated
  }
  const seeded = createQcSeedData()
  writeStorage(MODULE_SCOPE, DATA_KEY, seeded)
  return seeded
}

export function saveQcState(state) {
  return writeStorage(MODULE_SCOPE, DATA_KEY, state)
}

/**
 * Resets ONLY QC storage (`bbms:qc:state_v1`).
 * Warehouse and Entry Gate data remain completely untouched.
 */
export function resetQcState() {
  removeStorage(MODULE_SCOPE, DATA_KEY)
  const seeded = createQcSeedData()
  writeStorage(MODULE_SCOPE, DATA_KEY, seeded)
  return seeded
}
