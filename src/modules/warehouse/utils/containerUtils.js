import { QUARANTINE_STATUS } from './constants'

function roundQty(num) {
  return Math.round((Number(num) + Number.EPSILON) * 1000) / 1000
}

/**
 * Splits a lot's total quantity evenly across N containers, putting any
 * floating-point remainder on the final container so the sum always matches exactly.
 */
export function splitQuantityAcrossContainers(totalQty, containerCount) {
  const count = Math.max(1, Number.parseInt(containerCount, 10) || 1)
  const total = Math.max(0, Number(totalQty) || 0)
  const base = Math.floor((total / count) * 1000) / 1000
  const result = []
  let allocated = 0
  for (let i = 0; i < count; i += 1) {
    if (i === count - 1) {
      result.push(roundQty(total - allocated))
    } else {
      result.push(base)
      allocated += base
    }
  }
  return result
}

export function deriveContainerStatus({ qcStatus, originalQty, remainingQty }) {
  const orig = roundQty(originalQty)
  const rem = roundQty(remainingQty)
  if (rem <= 0) return 'Closed'
  if (qcStatus === QUARANTINE_STATUS.QC_REJECTED) return 'Rejected'
  if (qcStatus === QUARANTINE_STATUS.ON_HOLD) return 'On Hold'
  if (qcStatus !== QUARANTINE_STATUS.QC_APPROVED) return 'Quarantined'
  if (rem < orig) return 'Partially Used'
  return 'Active'
}

/**
 * Infers container count from packages text (e.g. "20 HDPE Bags" -> 20) if not stored explicitly.
 */
export function inferContainerCount(lot) {
  if (lot.containerCount && Number(lot.containerCount) >= 1) {
    return Math.min(200, Math.max(1, Number.parseInt(lot.containerCount, 10)))
  }
  const match = String(lot.packagesReceived || '').match(/^(\d{1,3})\b/)
  if (match) {
    const parsed = Number.parseInt(match[1], 10)
    if (parsed >= 1 && parsed <= 200) return parsed
  }
  return 1
}

/**
 * Deterministically builds individual container records for a Warehouse lot,
 * allocating any already-issued quantity FIFO across container #1..#N so
 * aggregate available stock matches the sum of container remaining balances.
 */
export function buildContainersForLot(lot, alreadyIssuedQty = 0, timestamp = new Date().toISOString()) {
  const totalContainers = inferContainerCount(lot)
  const splits = splitQuantityAcrossContainers(lot.receivedQty, totalContainers)
  let remainingToDeduct = Math.max(0, Number(alreadyIssuedQty) || 0)

  return splits.map((origQty, idx) => {
    const containerNo = idx + 1
    let rem = origQty
    if (remainingToDeduct > 0 && lot.qcStatus === QUARANTINE_STATUS.QC_APPROVED) {
      const deduct = Math.min(rem, remainingToDeduct)
      rem = roundQty(rem - deduct)
      remainingToDeduct = roundQty(remainingToDeduct - deduct)
    }
    return {
      id: `${lot.id}-C${String(containerNo).padStart(2, '0')}`,
      quarantineId: lot.id,
      inwardId: lot.inwardId || '',
      grnNumber: lot.grnNumber || '',
      arNumber: lot.arNumber || '',
      materialCode: lot.materialCode,
      materialName: lot.materialName,
      batchNumber: lot.batchNumber,
      containerNo,
      totalContainers,
      originalQty: origQty,
      remainingQty: rem,
      unit: lot.unit,
      storageLocation: lot.storageLocation,
      status: deriveContainerStatus({ qcStatus: lot.qcStatus, originalQty: origQty, remainingQty: rem }),
      remarks: rem <= 0 ? 'Container fully withdrawn and closed (history retained).' : '',
      updatedAt: timestamp,
    }
  })
}

/**
 * Validates and applies withdrawals against specific containers belonging to a lot.
 * Never mutates input arrays.
 */
export function applyContainerWithdrawals(containers, lot, withdrawals, timestamp) {
  if (!lot || lot.qcStatus !== QUARANTINE_STATUS.QC_APPROVED) {
    return { ok: false, error: 'Only QC-approved containers can be withdrawn.' }
  }
  if (!Array.isArray(withdrawals) || withdrawals.length === 0) {
    return { ok: false, error: 'Select at least one container for withdrawal.' }
  }

  // Merge duplicate container IDs in the same request before validating balance.
  const merged = new Map()
  for (const w of withdrawals) {
    const qty = Number(w.qty)
    if (!w.containerId) return { ok: false, error: 'Container selection is required.' }
    if (!Number.isFinite(qty) || qty <= 0) {
      return { ok: false, error: 'Withdrawal quantity must be greater than 0.' }
    }
    merged.set(w.containerId, roundQty((merged.get(w.containerId) || 0) + qty))
  }

  for (const [containerId, qty] of merged.entries()) {
    const target = containers.find((c) => c.id === containerId && c.quarantineId === lot.id)
    if (!target) {
      return { ok: false, error: `Container ${containerId} does not belong to lot ${lot.id}.` }
    }
    if (target.status === 'Closed' || Number(target.remainingQty) <= 0) {
      return { ok: false, error: `Container ${containerId} is already closed.` }
    }
    if (qty > roundQty(target.remainingQty)) {
      return {
        ok: false,
        error: `Withdrawal (${qty} ${target.unit}) exceeds remaining balance in ${containerId} (${target.remainingQty} ${target.unit}).`,
      }
    }
  }

  const nextContainers = containers.map((c) => {
    const deduct = merged.get(c.id)
    if (!deduct) return c
    const nextRem = roundQty(Math.max(0, Number(c.remainingQty) - deduct))
    return {
      ...c,
      remainingQty: nextRem,
      status: deriveContainerStatus({ qcStatus: lot.qcStatus, originalQty: c.originalQty, remainingQty: nextRem }),
      remarks:
        nextRem <= 0
          ? 'Fully withdrawn — container closed (history retained).'
          : `${nextRem} ${c.unit} remaining after partial withdrawal.`,
      updatedAt: timestamp,
    }
  })

  return { ok: true, containers: nextContainers }
}

/**
 * Returns aggregated balance summary derived straight from individual container records.
 */
export function getLotContainerSummary(containers, lot) {
  const lotContainers = (containers ?? []).filter((c) => c.quarantineId === lot.id)
  if (lotContainers.length === 0) {
    return {
      lotContainers: [],
      hasContainers: false,
      totalOriginal: roundQty(lot.receivedQty || 0),
      totalRemaining: roundQty(lot.receivedQty || 0),
      openCount: 0,
      closedCount: 0,
    }
  }
  const totalOriginal = roundQty(
    lotContainers.reduce((sum, c) => sum + Number(c.originalQty || 0), 0)
  )
  const totalRemaining = roundQty(
    lotContainers.reduce((sum, c) => sum + Number(c.remainingQty || 0), 0)
  )
  const closedCount = lotContainers.filter((c) => c.status === 'Closed' || c.remainingQty <= 0).length
  return {
    lotContainers,
    hasContainers: true,
    totalOriginal,
    totalRemaining,
    openCount: lotContainers.length - closedCount,
    closedCount,
  }
}

/**
 * Orders QC-approved stock lots by FIFO (earliest expiry date first, then earliest quarantine date).
 */
export function sortLotsByFifo(lots) {
  return [...lots].sort((a, b) => {
    if (a.expiryDate && b.expiryDate) {
      const diff = new Date(a.expiryDate).getTime() - new Date(b.expiryDate).getTime()
      if (diff !== 0) return diff
    } else if (a.expiryDate) {
      return -1
    } else if (b.expiryDate) {
      return 1
    }
    return new Date(a.quarantineDate || 0).getTime() - new Date(b.quarantineDate || 0).getTime()
  })
}
