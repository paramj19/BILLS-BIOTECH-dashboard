import { syncSequenceWithExisting } from '../../../core/numbering/numberingService'
import { readStorage, removeStorage, writeStorage } from '../../../core/storage/storageService'
import { createWarehouseSeedData } from '../data/seedData'
import { ISSUE_STATUS } from '../utils/constants'
import { buildContainersForLot, inferContainerCount } from '../utils/containerUtils'

const MODULE_SCOPE = 'warehouse'
const DATA_KEY = 'state_v1'

/**
 * Backward-compatible migration for existing `bbms:warehouse:state_v1` records.
 * - Preserves all existing A.R. Numbers and Batch Numbers verbatim.
 * - Flags conflicts instead of silently overwriting identifiers.
 * - Never invents A.R. Numbers for unconfirmed inward records.
 * - Registers existing A.R. Numbers in the central numbering service.
 */
export function migrateWarehouseState(saved) {
  const rawInwards = saved.inwardRecords ?? []
  const inwardById = new Map(rawInwards.map((r) => [r.id, r]))

  const quarantineRecords = (saved.quarantineRecords ?? []).map((lot) => {
    const linkedInw = inwardById.get(lot.inwardId)
    const lotAr = String(lot.arNumber || '').trim()
    const inwAr = String(linkedInw?.arNumber || '').trim()
    const numberingConflict = Boolean(lotAr && inwAr && lotAr !== inwAr)
    return {
      ...lot,
      grnNumber: lot.grnNumber || '',
      arNumber: lotAr || inwAr || '',
      numberingConflict: Boolean(lot.numberingConflict || numberingConflict),
      containerCount: inferContainerCount(lot),
    }
  })

  const lotByInwardId = new Map(quarantineRecords.map((q) => [q.inwardId, q]))

  const inwardRecords = rawInwards.map((r) => {
    const linkedLot = lotByInwardId.get(r.id)
    const inwAr = String(r.arNumber || '').trim()
    const lotAr = String(linkedLot?.arNumber || '').trim()
    const numberingConflict = Boolean(inwAr && lotAr && inwAr !== lotAr)
    return {
      ...r,
      grnNumber: r.grnNumber || '',
      arNumber: inwAr || lotAr || '',
      numberingConflict: Boolean(r.numberingConflict || numberingConflict),
      containerCount: inferContainerCount(r),
    }
  })

  // Keep central numbering sequence safely ahead of all existing A.R. Numbers
  // and flag any inward-vs-quarantine conflicts centrally without overwriting.
  syncSequenceWithExisting([
    ...inwardRecords.map((r) => ({ id: r.id, arNumber: r.arNumber })),
    ...quarantineRecords.map((q) => ({ id: q.inwardId, arNumber: q.arNumber })),
  ])

  let containers = Array.isArray(saved.containers) ? saved.containers : []
  const existingLotIds = new Set(containers.map((c) => c.quarantineId))

  const missingContainers = []
  for (const lot of quarantineRecords) {
    if (!existingLotIds.has(lot.id)) {
      const alreadyIssued = (saved.issues ?? [])
        .filter((i) => i.quarantineId === lot.id && i.status === ISSUE_STATUS.ISSUED)
        .reduce((sum, i) => sum + Number(i.issuedQty || 0), 0)
      missingContainers.push(...buildContainersForLot(lot, alreadyIssued, lot.updatedAt))
    }
  }

  if (missingContainers.length > 0) {
    containers = [...containers, ...missingContainers]
  }

  const lotById = new Map(quarantineRecords.map((q) => [q.id, q]))

  // Safely backfill missing A.R. Numbers on existing issues strictly by quarantineId.
  // Never overwrites existing non-empty A.R. Numbers and never matches by material name.
  const issues = (saved.issues ?? []).map((iss) => {
    const existingAr = String(iss.arNumber || '').trim()
    if (existingAr) return iss
    const linkedLot = lotById.get(iss.quarantineId)
    const lotAr = String(linkedLot?.arNumber || '').trim()
    return lotAr ? { ...iss, arNumber: lotAr } : iss
  })

  const issueById = new Map(issues.map((iss) => [iss.id, iss]))

  // Safely backfill missing A.R. Numbers on existing returns strictly by issueId.
  const returns = (saved.returns ?? []).map((ret) => {
    const existingAr = String(ret.arNumber || '').trim()
    if (existingAr) return ret
    const linkedIssue = issueById.get(ret.issueId)
    const issueAr = String(linkedIssue?.arNumber || '').trim()
    return issueAr ? { ...ret, arNumber: issueAr } : ret
  })

  return {
    ...saved,
    inwardRecords,
    quarantineRecords,
    qcHandovers: (saved.qcHandovers ?? []).map((h) => ({
      ...h,
      arNumber: h.arNumber || lotByInwardId.get(h.inwardId)?.arNumber || '',
    })),
    issues,
    returns,
    activities: saved.activities ?? [],
    containers,
  }
}

export function loadWarehouseState() {
  const saved = readStorage(MODULE_SCOPE, DATA_KEY, null)
  if (
    saved &&
    Array.isArray(saved.inwardRecords) &&
    Array.isArray(saved.quarantineRecords) &&
    Array.isArray(saved.qcHandovers) &&
    Array.isArray(saved.issues) &&
    Array.isArray(saved.returns) &&
    Array.isArray(saved.activities)
  ) {
    const migrated = migrateWarehouseState(saved)
    writeStorage(MODULE_SCOPE, DATA_KEY, migrated)
    return migrated
  }
  const seeded = migrateWarehouseState(createWarehouseSeedData())
  writeStorage(MODULE_SCOPE, DATA_KEY, seeded)
  return seeded
}

export function saveWarehouseState(state) {
  return writeStorage(MODULE_SCOPE, DATA_KEY, state)
}

/**
 * Resets ONLY Warehouse storage (`bbms:warehouse:state_v1`).
 * Entry Gate data (`bbms:entry_gate:state_v1`) is never touched.
 */
export function resetWarehouseState() {
  removeStorage(MODULE_SCOPE, DATA_KEY)
  const seeded = migrateWarehouseState(createWarehouseSeedData())
  writeStorage(MODULE_SCOPE, DATA_KEY, seeded)
  return seeded
}
