import { appendAuditEntry, diffRecordChanges } from '../../../core/audit/auditLogService'
import { loadEntryGateState, saveEntryGateState } from './entryGateStorage'
import { MATERIAL_DIRECTIONS, MATERIAL_STATUS, QA_STATUS } from '../utils/constants'
import { nowIso } from '../utils/formatters'

/**
 * Clean cross-module bridge connecting Entry Gate outgoing finished-goods
 * dispatch holds with the real QA module.
 */
export function getOutgoingFinishedGoodsDispatches() {
  const eg = loadEntryGateState()
  return (eg.materials ?? [])
    .filter(
      (m) =>
        m.direction === MATERIAL_DIRECTIONS.OUTGOING &&
        m.category === 'Finished Goods'
    )
    .map((m) => ({
      materialId: m.id,
      dispatchRef: m.dispatchRef,
      customerName: m.customerName,
      materialDescription: m.materialDescription,
      batchNumber: m.batchNumber || '',
      quantityDetails: m.quantityDetails,
      vehicleNumber: m.vehicleNumber,
      arrivalTime: m.arrivalTime,
      qaStatus: m.qaStatus,
      qaVerifiedBy: m.qaVerifiedBy || '',
      qaVerifiedAt: m.qaVerifiedAt || null,
      qaRejectionReason: m.qaRejectionReason || '',
      gateStatus: m.status,
      isDispatched: m.status === MATERIAL_STATUS.DISPATCHED,
    }))
}

export function applyQaDispatchDecision({
  materialId,
  approved,
  reviewer,
  remarks = '',
}) {
  const cleanRemarks = String(remarks || '').trim()
  if (!approved && cleanRemarks.length < 5) {
    return { ok: false, error: 'Mandatory remarks (min 5 characters) are required to hold/reject a dispatch.' }
  }
  if (!reviewer || !String(reviewer).trim()) {
    return { ok: false, error: 'QA reviewer identity is required.' }
  }

  const eg = loadEntryGateState()
  const target = (eg.materials ?? []).find((m) => m.id === materialId)
  if (!target) {
    return { ok: false, error: 'Outgoing dispatch record not found in Entry Gate.' }
  }
  if (target.status === MATERIAL_STATUS.DISPATCHED) {
    return {
      ok: false,
      error: 'Cannot change QA decision after the finished goods have exited Entry Gate (Cleared & Dispatched).',
    }
  }

  const timestamp = nowIso()
  const nextStatus = approved
    ? MATERIAL_STATUS.READY_FOR_DISPATCH
    : MATERIAL_STATUS.QA_REJECTED
  const nextQaStatus = approved ? QA_STATUS.APPROVED : QA_STATUS.REJECTED
  const updatedRecord = {
    ...target,
    qaStatus: nextQaStatus,
    qaVerifiedBy: reviewer.trim(),
    qaVerifiedAt: timestamp,
    qaRejectionReason: approved ? '' : cleanRemarks,
    status: nextStatus,
    updatedAt: timestamp,
  }
  const updatedMaterials = (eg.materials ?? []).map((m) =>
    m.id === materialId ? updatedRecord : m
  )

  const summary = approved
    ? `${target.dispatchRef} cleared by QA (${reviewer.trim()}).`
    : `${target.dispatchRef} held by QA (${reviewer.trim()}): ${cleanRemarks}`

  const updatedActivities = [
    {
      id: `eg-act-qa-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp,
      category: 'Material',
      action: approved ? 'QA Approved Dispatch' : 'QA Held Dispatch',
      summary,
      actor: reviewer.trim(),
    },
    ...(eg.activities ?? []),
  ]

  appendAuditEntry({
    module: 'Entry Gate',
    entity: 'Dispatch',
    recordId: materialId,
    action: approved ? 'QA Approved Dispatch' : 'QA Held Dispatch',
    actor: reviewer.trim(),
    reason: approved ? '' : cleanRemarks,
    summary,
    changes: diffRecordChanges(target, updatedRecord, ['qaStatus', 'status', 'qaVerifiedBy', 'qaRejectionReason']),
    timestamp,
  })

  saveEntryGateState({
    ...eg,
    materials: updatedMaterials,
    activities: updatedActivities,
  })
  return { ok: true }
}
