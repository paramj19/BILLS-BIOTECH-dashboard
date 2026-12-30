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

  const timestamp = nowIso()
  const updatedMaterials = (eg.materials ?? []).map((m) =>
    m.id === materialId
      ? {
          ...m,
          qaStatus: approved ? QA_STATUS.APPROVED : QA_STATUS.REJECTED,
          qaVerifiedBy: reviewer.trim(),
          qaVerifiedAt: timestamp,
          qaRejectionReason: approved ? '' : cleanRemarks,
          status: approved
            ? MATERIAL_STATUS.READY_FOR_DISPATCH
            : MATERIAL_STATUS.QA_REJECTED,
          updatedAt: timestamp,
        }
      : m
  )

  const updatedActivities = [
    {
      id: `eg-act-qa-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp,
      category: 'Material',
      action: approved ? 'QA Approved Dispatch' : 'QA Held Dispatch',
      summary: approved
        ? `${target.dispatchRef} cleared by QA (${reviewer.trim()}).`
        : `${target.dispatchRef} held by QA (${reviewer.trim()}): ${cleanRemarks}`,
      actor: reviewer.trim(),
    },
    ...(eg.activities ?? []),
  ].slice(0, 100)

  saveEntryGateState({
    ...eg,
    materials: updatedMaterials,
    activities: updatedActivities,
  })
  return { ok: true }
}
