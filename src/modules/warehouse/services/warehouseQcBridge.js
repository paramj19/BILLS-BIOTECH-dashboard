import { appendAuditEntry, diffRecordChanges } from '../../../core/audit/auditLogService'
import { loadWarehouseState, saveWarehouseState } from './warehouseStorage'
import { QC_HANDOVER_STATUS, QUARANTINE_STATUS } from '../utils/constants'
import { deriveContainerStatus } from '../utils/containerUtils'
import { nowIso } from '../utils/formatters'

/**
 * Clean cross-module bridge allowing the QC module to:
 * 1. Read testing handover requests submitted by Warehouse.
 * 2. Sync QC-generated A.R. Numbers back to matching Warehouse records (by exact ID only).
 * 3. Sync QC lifecycle statuses, released quantity, retest date, and final decisions
 *    idempotently without circular imports or duplicate records.
 */

export function getWarehouseQcHandovers() {
  const wh = loadWarehouseState()
  return (wh.qcHandovers ?? []).map((handover) => {
    const lot = (wh.quarantineRecords ?? []).find((q) => q.id === handover.quarantineId)
    return {
      warehouseHandoverId: handover.id,
      quarantineId: handover.quarantineId,
      inwardId: handover.inwardId,
      grnNumber: lot?.grnNumber ?? '',
      arNumber: lot?.arNumber || handover.arNumber || '',
      containerCount: lot?.containerCount ?? 1,
      mfgDate: lot?.mfgDate ?? '',
      expiryDate: lot?.expiryDate ?? '',
      retestDate: lot?.retestDate ?? '',
      materialName: handover.materialName,
      materialCode: handover.materialCode,
      batchNumber: lot?.batchNumber || handover.batchNumber || '',
      supplierName: handover.supplierName,
      poNumber: lot?.poNumber ?? '—',
      receivedQty: handover.quantity,
      unit: handover.unit,
      packagesReceived: lot?.packagesReceived ?? '—',
      storageLocation: lot?.storageLocation ?? '—',
      requestDate: handover.requestDate,
      requestedBy: handover.requestedBy,
      remarks: handover.remarks,
      warehouseHandoverStatus: handover.status,
      linkedQcRequestId: handover.qcRequestId ?? '',
    }
  })
}

const QC_TO_WAREHOUSE_LOT_STATUS = {
  Accepted: QUARANTINE_STATUS.AWAITING_SAMPLING,
  'Sampling Scheduled': QUARANTINE_STATUS.AWAITING_SAMPLING,
  'Sample Collected': QUARANTINE_STATUS.QC_TESTING,
  'Sampling Completed': QUARANTINE_STATUS.QC_TESTING,
  'In Testing': QUARANTINE_STATUS.QC_TESTING,
  'QC Approved': QUARANTINE_STATUS.QC_APPROVED,
  'QC Rejected': QUARANTINE_STATUS.QC_REJECTED,
  'On Hold': QUARANTINE_STATUS.ON_HOLD,
  'Further Testing Required': QUARANTINE_STATUS.FURTHER_TESTING,
  'Request Rejected': QUARANTINE_STATUS.QUARANTINED,
}

const QC_TO_WAREHOUSE_HANDOVER_STATUS = {
  Accepted: QC_HANDOVER_STATUS.AWAITING_QC,
  'Sampling Scheduled': QC_HANDOVER_STATUS.AWAITING_QC,
  'Sample Collected': QC_HANDOVER_STATUS.QC_TESTING,
  'Sampling Completed': QC_HANDOVER_STATUS.QC_TESTING,
  'In Testing': QC_HANDOVER_STATUS.QC_TESTING,
  'QC Approved': QC_HANDOVER_STATUS.QC_APPROVED,
  'QC Rejected': QC_HANDOVER_STATUS.QC_REJECTED,
  'On Hold': QC_HANDOVER_STATUS.ON_HOLD,
  'Further Testing Required': QC_HANDOVER_STATUS.FURTHER_TESTING,
  'Request Rejected': QC_HANDOVER_STATUS.REQUEST_REJECTED,
}

function applySafeArNumber(currentAr, incomingAr) {
  const next = String(incomingAr || '').trim()
  if (!next) return { value: currentAr || '', conflict: false, changed: false }
  const curr = String(currentAr || '').trim()
  if (!curr) return { value: next, conflict: false, changed: true }
  if (curr.toLowerCase() === next.toLowerCase()) {
    return { value: curr, conflict: false, changed: false }
  }
  // Do NOT silently overwrite a conflicting A.R. number already recorded on Warehouse.
  return { value: curr, conflict: true, changed: false }
}

/**
 * Synchronises a QC-generated A.R. Number back to exact Warehouse inward,
 * quarantine, handover, and container records (matched strictly by ID, never material name).
 */
export function syncArNumberToWarehouse({
  warehouseHandoverId,
  quarantineId,
  inwardId,
  arNumber,
  actor = 'QC Module',
}) {
  const incomingAr = String(arNumber || '').trim()
  if (!incomingAr || (!quarantineId && !inwardId && !warehouseHandoverId)) {
    return { ok: false, changed: false, conflict: false }
  }
  const wh = loadWarehouseState()
  const timestamp = nowIso()

  const matchedHandover = (wh.qcHandovers ?? []).find((h) => h.id === warehouseHandoverId)
  const targetQuarantineId = quarantineId || matchedHandover?.quarantineId || ''
  const targetLot = (wh.quarantineRecords ?? []).find((q) => q.id === targetQuarantineId)
  const targetInwardId = inwardId || targetLot?.inwardId || matchedHandover?.inwardId || ''

  if (!targetQuarantineId && !targetInwardId) {
    return { ok: false, changed: false, conflict: false }
  }

  let anyChanged = false
  let anyConflict = false

  const updatedQuarantine = (wh.quarantineRecords ?? []).map((q) => {
    if (q.id !== targetQuarantineId) return q
    const check = applySafeArNumber(q.arNumber, incomingAr)
    if (check.conflict) anyConflict = true
    if (!check.changed) return q
    anyChanged = true
    return { ...q, arNumber: check.value, updatedAt: timestamp }
  })

  const updatedInward = (wh.inwardRecords ?? []).map((rec) => {
    if (rec.id !== targetInwardId) return rec
    const check = applySafeArNumber(rec.arNumber, incomingAr)
    if (check.conflict) anyConflict = true
    if (!check.changed) return rec
    anyChanged = true
    return { ...rec, arNumber: check.value, updatedAt: timestamp }
  })

  const updatedHandovers = (wh.qcHandovers ?? []).map((h) => {
    if (h.id !== warehouseHandoverId && h.quarantineId !== targetQuarantineId) return h
    const check = applySafeArNumber(h.arNumber, incomingAr)
    if (!check.changed) return h
    anyChanged = true
    return { ...h, arNumber: check.value, updatedAt: timestamp }
  })

  const updatedContainers = (wh.containers ?? []).map((c) => {
    if (c.quarantineId !== targetQuarantineId) return c
    const check = applySafeArNumber(c.arNumber, incomingAr)
    if (!check.changed) return c
    anyChanged = true
    return { ...c, arNumber: check.value, updatedAt: timestamp }
  })

  if (!anyChanged) {
    return { ok: !anyConflict, changed: false, conflict: anyConflict }
  }

  const updatedActivities = [
    {
      id: `wh-act-ar-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp,
      category: 'QC Sync',
      action: 'A.R. Number Synced',
      summary: `Synced ${incomingAr} to ${targetQuarantineId || targetInwardId}.`,
      actor,
    },
    ...(wh.activities ?? []),
  ]
  appendAuditEntry({
    module: 'Warehouse',
    entity: 'Quarantine',
    recordId: targetQuarantineId || targetInwardId,
    action: 'A.R. Number Synced',
    actor,
    summary: `Synced ${incomingAr} to ${targetQuarantineId || targetInwardId}.`,
    timestamp,
  })

  saveWarehouseState({
    ...wh,
    inwardRecords: updatedInward,
    quarantineRecords: updatedQuarantine,
    qcHandovers: updatedHandovers,
    containers: updatedContainers,
    activities: updatedActivities,
  })
  return { ok: !anyConflict, changed: true, conflict: anyConflict }
}

export function syncQcOutcomeToWarehouse({
  warehouseHandoverId,
  quarantineId,
  inwardId,
  qcRequestId,
  arNumber = '',
  outcomeStatus,
  releasedQty,
  releasedUnit = '',
  retestDate = '',
  decidedBy,
  remarks = '',
  rejectionReason = '',
}) {
  if (!quarantineId) return false
  const wh = loadWarehouseState()
  const timestamp = nowIso()

  const nextLotStatus = QC_TO_WAREHOUSE_LOT_STATUS[outcomeStatus]
  const nextHandoverStatus = QC_TO_WAREHOUSE_HANDOVER_STATUS[outcomeStatus]
  if (!nextLotStatus) return false

  const targetLot = (wh.quarantineRecords ?? []).find((q) => q.id === quarantineId)
  if (!targetLot) return false

  // Idempotency check: prevent duplicate activity log entries on repeated identical sync calls.
  const matchedHandover = (wh.qcHandovers ?? []).find(
    (h) => h.id === warehouseHandoverId || h.quarantineId === quarantineId
  )
  // A.R. Number is owned exclusively by Warehouse upon confirmed inward.
  // Never overwrite a Warehouse A.R. Number from QC; only flag if conflicting.
  const arCheck = applySafeArNumber(targetLot.arNumber, arNumber)
  const safeApprovedQty =
    outcomeStatus === 'QC Approved' && Number.isFinite(Number(releasedQty)) && Number(releasedQty) > 0
      ? Math.min(Number(releasedQty), Number(targetLot.receivedQty || releasedQty))
      : outcomeStatus === 'QC Approved'
      ? Number(targetLot.receivedQty || 0)
      : 0

  const isNoOp =
    targetLot.qcStatus === nextLotStatus &&
    (!matchedHandover || matchedHandover.status === nextHandoverStatus) &&
    (!matchedHandover || !qcRequestId || matchedHandover.qcRequestId === qcRequestId) &&
    !arCheck.changed &&
    (outcomeStatus !== 'QC Approved' || Number(targetLot.qcApprovedQty || 0) === safeApprovedQty) &&
    (!retestDate || targetLot.retestDate === retestDate)

  if (isNoOp) {
    return true
  }

  const targetInwardId = inwardId || targetLot.inwardId || matchedHandover?.inwardId || ''
  let nextLocation = targetLot.storageLocation
  if (outcomeStatus === 'QC Rejected') {
    nextLocation = 'Rejected Hold Cage — Locked'
  } else if (
    outcomeStatus === 'QC Approved' &&
    targetLot.storageLocation.toLowerCase().includes('quarantine')
  ) {
    nextLocation = 'Approved RM Store — Rack A'
  }

  const updatedHandovers = (wh.qcHandovers ?? []).map((h) => {
    if (h.id !== warehouseHandoverId && h.quarantineId !== quarantineId) return h
    return {
      ...h,
      qcRequestId: qcRequestId || h.qcRequestId || '',
      arNumber: arCheck.value || h.arNumber || '',
      status: nextHandoverStatus ?? h.status,
      releasedQty:
        outcomeStatus === 'QC Approved'
          ? safeApprovedQty
          : ['QC Rejected', 'On Hold', 'Further Testing Required'].includes(outcomeStatus)
          ? 0
          : h.releasedQty,
      retestDate: retestDate || h.retestDate || '',
      simulatedBy: decidedBy ? `${decidedBy} (QC Module)` : h.simulatedBy,
      decisionAt: [
        'QC Approved',
        'QC Rejected',
        'On Hold',
        'Further Testing Required',
        'Request Rejected',
      ].includes(outcomeStatus)
        ? timestamp
        : h.decisionAt,
      rejectionReason:
        rejectionReason || (outcomeStatus === 'QC Approved' ? '' : h.rejectionReason),
      remarks: remarks || h.remarks,
      updatedAt: timestamp,
    }
  })

  const updatedQuarantine = (wh.quarantineRecords ?? []).map((q) => {
    if (q.id !== quarantineId) return q
    return {
      ...q,
      qcStatus: nextLotStatus,
      arNumber: arCheck.value || q.arNumber || '',
      qcApprovedQty:
        outcomeStatus === 'QC Approved'
          ? safeApprovedQty
          : ['QC Rejected', 'On Hold', 'Further Testing Required'].includes(outcomeStatus)
          ? 0
          : q.qcApprovedQty,
      releasedUnit: releasedUnit || q.unit,
      retestDate: retestDate || q.retestDate || '',
      storageLocation: nextLocation,
      remarks: rejectionReason
        ? `QC ${outcomeStatus}: ${rejectionReason}`
        : remarks
        ? `QC ${outcomeStatus}: ${remarks}`
        : q.remarks,
      updatedAt: timestamp,
    }
  })

  const updatedInward = (wh.inwardRecords ?? []).map((rec) => {
    if (rec.id !== targetInwardId) return rec
    const recAr = applySafeArNumber(rec.arNumber, arNumber)
    if (!recAr.changed && (!retestDate || rec.retestDate === retestDate)) return rec
    return {
      ...rec,
      arNumber: recAr.value || rec.arNumber || '',
      retestDate: retestDate || rec.retestDate || '',
      updatedAt: timestamp,
    }
  })

  const updatedContainers = (wh.containers ?? []).map((c) => {
    if (c.quarantineId !== quarantineId) return c
    return {
      ...c,
      arNumber: arCheck.value || c.arNumber || '',
      storageLocation: c.status === 'Closed' ? c.storageLocation : nextLocation,
      status: deriveContainerStatus({
        qcStatus: nextLotStatus,
        originalQty: c.originalQty,
        remainingQty: c.remainingQty,
      }),
      updatedAt: timestamp,
    }
  })

  const syncSummary = `${qcRequestId || warehouseHandoverId || quarantineId} synced from QC module (${decidedBy || 'QC'}${outcomeStatus === 'QC Approved' ? `, released ${safeApprovedQty} ${targetLot.unit}` : ''}).`
  const updatedActivities = [
    {
      id: `wh-act-qc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp,
      category: 'QC Sync',
      action: `QC Update: ${outcomeStatus}`,
      summary: syncSummary,
      actor: decidedBy || 'QC Module',
    },
    ...(wh.activities ?? []),
  ]
  appendAuditEntry({
    module: 'Warehouse',
    entity: 'Quarantine',
    recordId: quarantineId,
    action: `QC Update: ${outcomeStatus}`,
    actor: decidedBy || 'QC Module',
    reason: rejectionReason || remarks || '',
    summary: syncSummary,
    changes: diffRecordChanges(
      {
        qcStatus: targetLot.qcStatus,
        arNumber: targetLot.arNumber || '',
        qcApprovedQty: Number(targetLot.qcApprovedQty || 0),
        storageLocation: targetLot.storageLocation,
        retestDate: targetLot.retestDate || '',
      },
      {
        qcStatus: nextLotStatus,
        arNumber: arCheck.value || targetLot.arNumber || '',
        qcApprovedQty:
          outcomeStatus === 'QC Approved'
            ? safeApprovedQty
            : ['QC Rejected', 'On Hold', 'Further Testing Required'].includes(outcomeStatus)
            ? 0
            : Number(targetLot.qcApprovedQty || 0),
        storageLocation: nextLocation,
        retestDate: retestDate || targetLot.retestDate || '',
      }
    ),
    timestamp,
  })

  saveWarehouseState({
    ...wh,
    inwardRecords: updatedInward,
    qcHandovers: updatedHandovers,
    quarantineRecords: updatedQuarantine,
    containers: updatedContainers,
    activities: updatedActivities,
  })
  return true
}
