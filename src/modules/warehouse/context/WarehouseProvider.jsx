import { useCallback, useEffect, useMemo, useState } from 'react'
import { appendAuditEntry, diffRecordChanges } from '../../../core/audit/auditLogService'
import { generateArNumberForInward } from '../../../core/numbering/numberingService'
import { useAuth } from '../../../core/auth/useAuth'
import { useNotifications } from '../../../core/notifications/useNotifications'
import { usePermission } from '../../../core/permissions/usePermission'
import { getIncomingMaterialArrivals } from '../../entry-gate'
import { WAREHOUSE_PERMISSIONS } from '../permissions'
import {
  loadWarehouseState,
  resetWarehouseState,
  saveWarehouseState,
} from '../services/warehouseStorage'
import {
  INWARD_STATUS,
  ISSUE_STATUS,
  QC_HANDOVER_STATUS,
  QUARANTINE_STATUS,
  RETURN_STATUS,
} from '../utils/constants'
import {
  applyContainerWithdrawals,
  buildContainersForLot,
  getLotContainerSummary,
} from '../utils/containerUtils'
import { generateWarehouseId, nowIso } from '../utils/formatters'
import { WarehouseContext } from './WarehouseContext'

/**
 * Self-contained Warehouse module state & business logic.
 *
 * Strictly enforces:
 * - Reads Entry Gate incoming material arrivals read-only (no duplicate inward records).
 * - Entry Gate arrival does NOT equal Warehouse acceptance.
 * - Warehouse cannot independently mark stock QC Approved; only QC handover flow updates qcStatus.
 * - Only QC Approved batches with availableQty > 0 can be issued.
 * - Issue quantity cannot exceed available approved stock.
 * - Material returns stay separated as "Awaiting Assessment" (never added to available stock).
 * - Resetting Warehouse demo data never deletes Entry Gate records.
 */
export function WarehouseProvider({ children }) {
  const { user } = useAuth()
  const { can } = usePermission()
  const { addNotification, pushToast } = useNotifications()
  const [state, setState] = useState(() => loadWarehouseState())
  const [gateArrivals, setGateArrivals] = useState(() => getIncomingMaterialArrivals())

  useEffect(() => {
    saveWarehouseState(state)
  }, [state])

  const ensurePermission = useCallback(
    (permission, actionLabel) => {
      if (can(permission)) return true
      pushToast({
        title: 'Permission Required',
        message: `Your role cannot ${actionLabel}.`,
        severity: 'danger',
      })
      return false
    },
    [can, pushToast]
  )

  const refreshGateArrivals = useCallback(() => {
    setGateArrivals(getIncomingMaterialArrivals())
  }, [])

  // Pulls latest Warehouse state from localStorage (picks up synced QC decisions immediately).
  const refreshFromStorage = useCallback(() => {
    setState(loadWarehouseState())
    setGateArrivals(getIncomingMaterialArrivals())
  }, [])

  const actorName = user?.name || 'Warehouse Supervisor'

  // PURE helper — never triggers localStorage or audit side effects inside setState updaters.
  const appendActivity = useCallback(
    (list, category, action, summary, timestamp = nowIso()) => [
      {
        id: `wh-act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp,
        category,
        action,
        summary,
        actor: actorName,
      },
      ...list,
    ],
    [actorName]
  )

  // Live pending arrivals from Entry Gate that do not yet have a Warehouse inward record.
  const pendingGateArrivals = useMemo(() => {
    const claimedGateIds = new Set(state.inwardRecords.map((r) => r.gateEntryId))
    return gateArrivals.filter((arrival) => !claimedGateIds.has(arrival.gateEntryId))
  }, [gateArrivals, state.inwardRecords])

  // Dynamically derived Inventory ledger per Quarantine/Lot record.
  // Available balance reflects individual container remaining balances (no double counting).
  const inventoryItems = useMemo(() => {
    return state.quarantineRecords.map((lot) => {
      const issuedQty = state.issues
        .filter((iss) => iss.quarantineId === lot.id && iss.status === ISSUE_STATUS.ISSUED)
        .reduce((sum, iss) => sum + Number(iss.issuedQty || 0), 0)

      const returnedAwaitingQty = state.returns
        .filter((ret) => ret.quarantineId === lot.id)
        .reduce((sum, ret) => sum + Number(ret.returnedQty || 0), 0)

      const isApproved = lot.qcStatus === QUARANTINE_STATUS.QC_APPROVED
      const isRejected = lot.qcStatus === QUARANTINE_STATUS.QC_REJECTED
      const containerSummary = getLotContainerSummary(state.containers, lot)

      // Cap by QC released quantity if QC partially released the lot.
      const eligibleCap =
        lot.qcApprovedQty !== undefined && lot.qcApprovedQty > 0
          ? Math.max(0, Number(lot.qcApprovedQty) - issuedQty)
          : Infinity

      const rawAvailable = containerSummary.hasContainers
        ? containerSummary.totalRemaining
        : Math.max(0, Number(lot.receivedQty || 0) - issuedQty)

      const availableQty = isApproved
        ? Math.max(0, Math.min(rawAvailable, eligibleCap))
        : 0

      return {
        ...lot,
        issuedQty,
        returnedAwaitingQty,
        availableQty,
        containers: containerSummary.lotContainers,
        openContainerCount: containerSummary.openCount,
        closedContainerCount: containerSummary.closedCount,
        totalContainerCount: containerSummary.lotContainers.length,
        isApproved,
        isRejected,
        isQuarantined: !isApproved && !isRejected,
      }
    })
  }, [state.quarantineRecords, state.issues, state.returns, state.containers])

  // --- MATERIAL INWARD ---
  const createInwardFromGate = useCallback(
    (gateArrival, payload) => {
      if (!ensurePermission(WAREHOUSE_PERMISSIONS.RECEIVE, 'create material inward entries')) return null
      // Prevent duplicate inward records for the same Entry Gate arrival.
      const duplicate = state.inwardRecords.some(
        (r) => r.gateEntryId === gateArrival.gateEntryId
      )
      if (duplicate) {
        pushToast({
          title: 'Duplicate Blocked',
          message: `Gate entry ${gateArrival.gateEntryId} already has a Warehouse inward record.`,
          severity: 'warning',
        })
        return null
      }

      const parsedQty = Number(payload.receivedQty)
      if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
        pushToast({
          title: 'Invalid Quantity',
          message: 'Actual received quantity must be greater than 0.',
          severity: 'danger',
        })
        return null
      }

      const id = generateWarehouseId('WH-INW', state.inwardRecords)
      const timestamp = nowIso()
      const hasDiscrepancy = Boolean(payload.hasDiscrepancy)

      // Policy: A.R. Number is NOT generated on unconfirmed inward creation.
      // It is generated automatically ONCE when Warehouse confirms receipt.
      const created = {
        id,
        grnNumber: '',
        arNumber: '',
        materialClass: payload.materialClass || 'Raw Material (RM)',
        gateEntryId: gateArrival.gateEntryId,
        poNumber: gateArrival.poNumber,
        supplierName: gateArrival.supplierName,
        materialName: gateArrival.materialDescription,
        materialId: payload.materialId || '',
        materialCode: payload.materialCode.trim().toUpperCase(),
        batchNumber: '',
        vehicleNumber: gateArrival.vehicleNumber,
        driverDetails: gateArrival.driverDetails,
        gateArrivalTime: gateArrival.gateArrivalTime,
        expectedPackages: gateArrival.packageCount,
        receivedQty: parsedQty,
        unit: payload.unit,
        packagesReceived: payload.packagesReceived.trim(),
        containerCount: Math.max(1, Number.parseInt(payload.containerCount, 10) || 1),
        mfgDate: payload.mfgDate || '',
        expiryDate: payload.expiryDate || '',
        retestDate: payload.retestDate || '',
        coaRef: payload.coaRef?.trim() || '',
        poVerified: Boolean(payload.poVerified),
        invoiceVerified: Boolean(payload.invoiceVerified),
        deDusted: Boolean(payload.deDusted),
        conditionOk: payload.conditionOk !== false,
        hasDiscrepancy,
        discrepancyNotes: hasDiscrepancy ? payload.discrepancyNotes.trim() : '',
        storageLocation: payload.storageLocation,
        remarks: payload.remarks?.trim() || '',
        receivedBy: actorName,
        receivedAt: timestamp,
        status: hasDiscrepancy
          ? INWARD_STATUS.DISCREPANCY
          : payload.poVerified
          ? INWARD_STATUS.VERIFIED
          : INWARD_STATUS.PENDING_VERIFICATION,
        quarantineId: '',
        createdAt: timestamp,
        updatedAt: timestamp,
      }

      const action = hasDiscrepancy ? 'Inward Discrepancy Logged' : 'Inward Record Created'
      const summary = `${id} created from ${gateArrival.gateEntryId} (${created.materialName} — ${created.receivedQty} ${created.unit}).`
      setState((prev) => ({
        ...prev,
        inwardRecords: [created, ...prev.inwardRecords],
        activities: appendActivity(prev.activities, 'Inward', action, summary, timestamp),
      }))
      appendAuditEntry({
        module: 'Warehouse',
        entity: 'Inward',
        recordId: id,
        action,
        actor: actorName,
        reason: hasDiscrepancy ? created.discrepancyNotes : '',
        summary,
        changes: [
          { field: 'status', before: '', after: created.status },
          { field: 'receivedQty', before: null, after: created.receivedQty },
        ],
        timestamp,
      })

      if (hasDiscrepancy) {
        addNotification({
          title: 'Warehouse Inward Discrepancy',
          message: `${id} (${created.poNumber}) recorded with discrepancy: ${created.discrepancyNotes}`,
          sourceModule: 'Warehouse',
          targetDepartment: 'QA',
          severity: 'warning',
        })
      } else {
        pushToast({
          title: 'Inward Entry Created',
          message: `${id} saved. Verify PO and confirm receipt before moving to quarantine.`,
          severity: 'success',
        })
      }
      return created
    },
    [state.inwardRecords, actorName, appendActivity, addNotification, pushToast, ensurePermission]
  )

  const updateInwardRecord = useCallback(
    (id, payload) => {
      if (!ensurePermission(WAREHOUSE_PERMISSIONS.RECEIVE, 'edit inward records')) return
      const before = state.inwardRecords.find((rec) => rec.id === id)
      if (!before) return
      const timestamp = nowIso()
      const hasDiscrepancy =
        payload.hasDiscrepancy !== undefined ? Boolean(payload.hasDiscrepancy) : before.hasDiscrepancy
      const updated = {
        ...before,
        ...payload,
        // Preserve immutable references, official business numbers & receipt timestamps
        id: before.id,
        arNumber: before.arNumber || '',
        batchNumber: before.batchNumber || '',
        grnNumber: before.grnNumber || '',
        gateEntryId: before.gateEntryId,
        gateArrivalTime: before.gateArrivalTime,
        receivedAt: before.receivedAt,
        quarantineId: before.quarantineId,
        createdAt: before.createdAt,
        discrepancyNotes: hasDiscrepancy
          ? (payload.discrepancyNotes ?? before.discrepancyNotes).trim()
          : '',
        status: hasDiscrepancy
          ? INWARD_STATUS.DISCREPANCY
          : before.status === INWARD_STATUS.DISCREPANCY
          ? INWARD_STATUS.PENDING_VERIFICATION
          : before.status,
        updatedAt: timestamp,
      }
      const summary = `Updated ${id}.`
      setState((prev) => ({
        ...prev,
        inwardRecords: prev.inwardRecords.map((rec) => (rec.id === id ? updated : rec)),
        activities: appendActivity(prev.activities, 'Inward', 'Inward Record Updated', summary, timestamp),
      }))
      appendAuditEntry({
        module: 'Warehouse',
        entity: 'Inward',
        recordId: id,
        action: 'Inward Record Updated',
        actor: actorName,
        reason: updated.discrepancyNotes || '',
        summary,
        changes: diffRecordChanges(before, updated),
        timestamp,
      })
      pushToast({
        title: 'Inward Updated',
        message: `Changes saved for ${id}.`,
        severity: 'success',
      })
    },
    [state.inwardRecords, actorName, appendActivity, pushToast, ensurePermission]
  )

  const verifyInwardPo = useCallback(
    (id) => {
      if (!ensurePermission(WAREHOUSE_PERMISSIONS.RECEIVE, 'verify purchase orders')) return
      const target = state.inwardRecords.find((rec) => rec.id === id)
      if (!target) return
      const timestamp = nowIso()
      const nextStatus =
        target.status === INWARD_STATUS.PENDING_VERIFICATION
          ? INWARD_STATUS.VERIFIED
          : target.status
      const summary = `${id} verified against Purchase Order.`
      setState((prev) => ({
        ...prev,
        inwardRecords: prev.inwardRecords.map((rec) =>
          rec.id === id
            ? {
                ...rec,
                poVerified: true,
                status: nextStatus,
                updatedAt: timestamp,
              }
            : rec
        ),
        activities: appendActivity(prev.activities, 'Inward', 'PO Verified', summary, timestamp),
      }))
      appendAuditEntry({
        module: 'Warehouse',
        entity: 'Inward',
        recordId: id,
        action: 'PO Verified',
        actor: actorName,
        summary,
        changes: [
          { field: 'poVerified', before: Boolean(target.poVerified), after: true },
          ...(nextStatus !== target.status ? [{ field: 'status', before: target.status, after: nextStatus }] : []),
        ],
        timestamp,
      })
      pushToast({
        title: 'PO Verified',
        message: `${id} marked verified against PO.`,
        severity: 'success',
      })
    },
    [state.inwardRecords, actorName, appendActivity, pushToast, ensurePermission]
  )

  const recordInwardDiscrepancy = useCallback(
    (id, notes) => {
      if (!ensurePermission(WAREHOUSE_PERMISSIONS.RECEIVE, 'record inward discrepancies')) return
      const target = state.inwardRecords.find((rec) => rec.id === id)
      if (!target) return
      const cleanNotes = notes.trim()
      const timestamp = nowIso()
      const summary = `${id}: ${cleanNotes}`
      setState((prev) => ({
        ...prev,
        inwardRecords: prev.inwardRecords.map((rec) =>
          rec.id === id
            ? {
                ...rec,
                hasDiscrepancy: true,
                discrepancyNotes: cleanNotes,
                status: INWARD_STATUS.DISCREPANCY,
                updatedAt: timestamp,
              }
            : rec
        ),
        activities: appendActivity(prev.activities, 'Inward', 'Discrepancy Recorded', summary, timestamp),
      }))
      appendAuditEntry({
        module: 'Warehouse',
        entity: 'Inward',
        recordId: id,
        action: 'Discrepancy Recorded',
        actor: actorName,
        reason: cleanNotes,
        summary,
        changes: [
          { field: 'status', before: target.status, after: INWARD_STATUS.DISCREPANCY },
          { field: 'discrepancyNotes', before: target.discrepancyNotes || '', after: cleanNotes },
        ],
        timestamp,
      })
      addNotification({
        title: 'Inward Discrepancy Reported',
        message: `${id} flagged with discrepancy: ${cleanNotes}`,
        sourceModule: 'Warehouse',
        targetDepartment: 'QA',
        severity: 'warning',
      })
    },
    [state.inwardRecords, actorName, appendActivity, addNotification, ensurePermission]
  )

  const confirmInwardReceipt = useCallback(
    (id) => {
      if (!ensurePermission(WAREHOUSE_PERMISSIONS.RECEIVE, 'confirm inward receipts')) return null
      const target = state.inwardRecords.find((rec) => rec.id === id)
      if (!target) return null
      const timestamp = nowIso()

      // Single authoritative generation point for A.R. Number (idempotent & immutable).
      const { arNumber, created: isNewAr, conflict } = generateArNumberForInward(
        target.id,
        target.arNumber,
        actorName
      )
      const assignedAr = target.arNumber || arNumber
      const action = isNewAr ? 'Receipt Confirmed & A.R. Assigned' : 'Receipt Confirmed'
      const summary = `${id} confirmed by Warehouse (${actorName}). A.R. Number: ${assignedAr}.`

      setState((prev) => ({
        ...prev,
        inwardRecords: prev.inwardRecords.map((rec) =>
          rec.id === id
            ? {
                ...rec,
                arNumber: assignedAr,
                numberingConflict: Boolean(rec.numberingConflict || conflict),
                poVerified: true,
                status: INWARD_STATUS.RECEIPT_CONFIRMED,
                updatedAt: timestamp,
              }
            : rec
        ),
        activities: appendActivity(prev.activities, 'Inward', action, summary, timestamp),
      }))
      appendAuditEntry({
        module: 'Warehouse',
        entity: 'Inward',
        recordId: id,
        action,
        actor: actorName,
        summary,
        changes: [
          { field: 'status', before: target.status, after: INWARD_STATUS.RECEIPT_CONFIRMED },
          ...(target.arNumber !== assignedAr ? [{ field: 'arNumber', before: target.arNumber || '', after: assignedAr }] : []),
        ],
        timestamp,
      })
      pushToast({
        title: conflict ? 'Numbering Conflict Flagged' : 'Receipt Confirmed',
        message: conflict
          ? `Existing A.R. Number ${target.arNumber} kept and flagged for review.`
          : `A.R. Number ${assignedAr} assigned. Ready for Quarantine.`,
        severity: conflict ? 'warning' : 'success',
      })
      return assignedAr
    },
    [state.inwardRecords, actorName, appendActivity, pushToast, ensurePermission]
  )

  const moveInwardToQuarantine = useCallback(
    (inwardId) => {
      if (!ensurePermission(WAREHOUSE_PERMISSIONS.MANAGE_QUARANTINE, 'move material to quarantine')) return null
      const inward = state.inwardRecords.find((r) => r.id === inwardId)
      if (!inward || inward.quarantineId) return null
      if (!inward.arNumber) {
        pushToast({
          title: 'Confirm Receipt First',
          message: 'An A.R. Number must be generated by confirming inward receipt before moving to Quarantine.',
          severity: 'warning',
        })
        return null
      }

      const quarantineId = generateWarehouseId('QRN', state.quarantineRecords)
      const timestamp = nowIso()

      const qRecord = {
        id: quarantineId,
        inwardId: inward.id,
        grnNumber: inward.grnNumber || '',
        arNumber: inward.arNumber,
        materialClass: inward.materialClass || 'Raw Material (RM)',
        materialId: inward.materialId || '',
        poNumber: inward.poNumber,
        supplierName: inward.supplierName,
        materialName: inward.materialName,
        materialCode: inward.materialCode,
        batchNumber: inward.batchNumber || '',
        receivedQty: inward.receivedQty,
        unit: inward.unit,
        packagesReceived: inward.packagesReceived,
        containerCount: inward.containerCount || 1,
        mfgDate: inward.mfgDate || '',
        expiryDate: inward.expiryDate || '',
        retestDate: inward.retestDate || '',
        coaRef: inward.coaRef || '',
        quarantineDate: timestamp,
        storageLocation: inward.storageLocation || 'Quarantine Zone A — Rack 1 (RM)',
        qcStatus: QUARANTINE_STATUS.QUARANTINED,
        remarks: inward.hasDiscrepancy
          ? `Moved with discrepancy: ${inward.discrepancyNotes}`
          : inward.remarks || 'Placed in quarantine awaiting QC handover.',
        updatedAt: timestamp,
      }

      const newContainers = buildContainersForLot(qRecord, 0, timestamp)

      const summary = `${qRecord.materialName} (${qRecord.arNumber}) placed in ${qRecord.storageLocation} (${newContainers.length} container(s)).`
      setState((prev) => ({
        ...prev,
        inwardRecords: prev.inwardRecords.map((r) =>
          r.id === inwardId
            ? { ...r, status: INWARD_STATUS.IN_QUARANTINE, quarantineId, updatedAt: timestamp }
            : r
        ),
        quarantineRecords: [qRecord, ...prev.quarantineRecords],
        containers: [...(prev.containers ?? []), ...newContainers],
        activities: appendActivity(prev.activities, 'Quarantine', 'Moved to Quarantine', summary, timestamp),
      }))
      appendAuditEntry({
        module: 'Warehouse',
        entity: 'Quarantine',
        recordId: quarantineId,
        action: 'Moved to Quarantine',
        actor: actorName,
        summary,
        changes: [
          { field: 'qcStatus', before: '', after: QUARANTINE_STATUS.QUARANTINED },
          { field: 'storageLocation', before: '', after: qRecord.storageLocation },
        ],
        timestamp,
      })

      pushToast({
        title: 'Moved to Quarantine',
        message: `${quarantineId} created. Material cannot be issued until QC approves.`,
        severity: 'success',
      })
      return qRecord
    },
    [state.inwardRecords, state.quarantineRecords, actorName, appendActivity, pushToast, ensurePermission]
  )

  // --- QUARANTINE ---
  const updateQuarantineDetails = useCallback(
    (id, { storageLocation, remarks }) => {
      if (!ensurePermission(WAREHOUSE_PERMISSIONS.MANAGE_QUARANTINE, 'update quarantine records')) return
      const before = state.quarantineRecords.find((q) => q.id === id)
      if (!before) return
      const timestamp = nowIso()
      const updated = {
        ...before,
        storageLocation: storageLocation ?? before.storageLocation,
        remarks: remarks ?? before.remarks,
        updatedAt: timestamp,
      }
      const summary = `Updated location/notes for ${id}.`
      setState((prev) => ({
        ...prev,
        quarantineRecords: prev.quarantineRecords.map((q) => (q.id === id ? updated : q)),
        activities: appendActivity(prev.activities, 'Quarantine', 'Quarantine Updated', summary, timestamp),
      }))
      appendAuditEntry({
        module: 'Warehouse',
        entity: 'Quarantine',
        recordId: id,
        action: 'Quarantine Updated',
        actor: actorName,
        summary,
        changes: diffRecordChanges(before, updated, ['storageLocation', 'remarks']),
        timestamp,
      })
      pushToast({
        title: 'Quarantine Record Updated',
        message: `Saved changes for ${id}.`,
        severity: 'success',
      })
    },
    [state.quarantineRecords, actorName, appendActivity, pushToast, ensurePermission]
  )

  // --- QC HANDOVER ---
  const createQcHandover = useCallback(
    (quarantineId, remarks = '') => {
      if (!ensurePermission(WAREHOUSE_PERMISSIONS.QC_HANDOVER, 'create QC handover requests')) return null
      const lot = state.quarantineRecords.find((q) => q.id === quarantineId)
      if (!lot) return null

      const existing = state.qcHandovers.find(
        (h) => h.quarantineId === quarantineId && h.status !== QC_HANDOVER_STATUS.QC_REJECTED
      )
      if (existing) {
        pushToast({
          title: 'Handover Already Exists',
          message: `${existing.id} is already open for this lot.`,
          severity: 'warning',
        })
        return existing
      }

      const id = generateWarehouseId('QCH', state.qcHandovers)
      const timestamp = nowIso()

      const handover = {
        id,
        quarantineId: lot.id,
        inwardId: lot.inwardId,
        arNumber: lot.arNumber || '',
        materialName: lot.materialName,
        materialCode: lot.materialCode,
        batchNumber: lot.batchNumber || '',
        supplierName: lot.supplierName,
        quantity: lot.receivedQty,
        unit: lot.unit,
        requestDate: timestamp,
        requestedBy: actorName,
        status: QC_HANDOVER_STATUS.AWAITING_QC,
        simulatedBy: '',
        decisionAt: null,
        rejectionReason: '',
        remarks: remarks.trim() || 'Submitted for QC sampling & testing.',
        updatedAt: timestamp,
      }

      const summary = `A.R. ${lot.arNumber || id} sent to QC for ${lot.materialName}.`
      setState((prev) => ({
        ...prev,
        qcHandovers: [handover, ...prev.qcHandovers],
        quarantineRecords: prev.quarantineRecords.map((q) =>
          q.id === quarantineId
            ? { ...q, qcStatus: QUARANTINE_STATUS.AWAITING_SAMPLING, updatedAt: timestamp }
            : q
        ),
        activities: appendActivity(prev.activities, 'QC', 'QC Handover Requested', summary, timestamp),
      }))
      appendAuditEntry({
        module: 'Warehouse',
        entity: 'QcHandover',
        recordId: id,
        action: 'QC Handover Requested',
        actor: actorName,
        reason: handover.remarks,
        summary,
        changes: [{ field: 'qcStatus', before: lot.qcStatus, after: QUARANTINE_STATUS.AWAITING_SAMPLING }],
        timestamp,
      })

      addNotification({
        title: 'QC Handover Request Created',
        message: `A.R. ${lot.arNumber || id} for ${lot.materialName} (${lot.receivedQty} ${lot.unit}) is awaiting QC intake.`,
        sourceModule: 'Warehouse',
        targetDepartment: 'Quality Control (QC)',
        severity: 'info',
      })
      return handover
    },
    [state.quarantineRecords, state.qcHandovers, actorName, appendActivity, addNotification, pushToast, ensurePermission]
  )

  // --- MATERIAL ISSUE ---
  const createMaterialIssue = useCallback(
    (payload, confirmImmediately = true) => {
      if (!ensurePermission(WAREHOUSE_PERMISSIONS.ISSUE, 'issue materials')) {
        return { ok: false, error: 'Permission required to issue materials.' }
      }
      const lot = inventoryItems.find((item) => item.id === payload.quarantineId)
      if (!lot) {
        return { ok: false, error: 'Selected material batch was not found.' }
      }
      if (!lot.isApproved) {
        return { ok: false, error: 'Only QC-approved material can be issued.' }
      }
      const qty = Number(payload.requestedQty)
      if (!Number.isFinite(qty) || qty <= 0) {
        return { ok: false, error: 'Issue quantity must be greater than 0.' }
      }
      if (qty > lot.availableQty) {
        return {
          ok: false,
          error: `Requested quantity (${qty} ${lot.unit}) exceeds available approved stock (${lot.availableQty} ${lot.unit}).`,
        }
      }

      const id = generateWarehouseId('ISS', state.issues)
      const timestamp = nowIso()

      // Validate and apply individual container withdrawals when confirming immediately.
      let withdrawals = Array.isArray(payload.containerWithdrawals)
        ? payload.containerWithdrawals.filter((w) => w.containerId && Number(w.qty) > 0)
        : []

      let nextContainers = state.containers ?? []
      if (confirmImmediately && (lot.containers ?? []).length > 0) {
        if (withdrawals.length === 0) {
          // Auto-allocate FIFO from open containers if caller did not pick a specific drum/bag.
          let left = qty
          const autoPick = []
          const openSorted = [...lot.containers]
            .filter((c) => c.status !== 'Closed' && Number(c.remainingQty) > 0)
            .sort((a, b) => a.containerNo - b.containerNo)
          for (const c of openSorted) {
            if (left <= 0) break
            const take = Math.min(Number(c.remainingQty), left)
            autoPick.push({ containerId: c.id, qty: take })
            left = Math.round((left - take + Number.EPSILON) * 1000) / 1000
          }
          withdrawals = autoPick
        }

        const totalPicked =
          Math.round((withdrawals.reduce((s, w) => s + Number(w.qty || 0), 0) + Number.EPSILON) * 1000) / 1000
        if (Math.abs(totalPicked - qty) > 0.001) {
          return {
            ok: false,
            error: `Container withdrawal total (${totalPicked} ${lot.unit}) must match issue quantity (${qty} ${lot.unit}).`,
          }
        }

        const applied = applyContainerWithdrawals(state.containers ?? [], lot, withdrawals, timestamp)
        if (!applied.ok) return applied
        nextContainers = applied.containers
      }

      const created = {
        id,
        quarantineId: lot.id,
        arNumber: lot.arNumber || '',
        materialName: lot.materialName,
        materialCode: lot.materialCode,
        batchNumber: lot.batchNumber,
        issuedQty: qty,
        unit: lot.unit,
        containerWithdrawals: withdrawals,
        department: payload.department,
        requestedBy: payload.requestedBy.trim(),
        issueDate: confirmImmediately ? timestamp : null,
        issuedBy: confirmImmediately ? actorName : '',
        weightSlipRef: payload.weightSlipRef?.trim() || '',
        ipqaVerified: Boolean(payload.ipqaVerified),
        eSignRemark: payload.eSignRemark?.trim() || '',
        status: confirmImmediately ? ISSUE_STATUS.ISSUED : ISSUE_STATUS.PENDING,
        remarks: payload.remarks?.trim() || '',
        createdAt: timestamp,
        updatedAt: timestamp,
      }

      const action = confirmImmediately ? 'Material Issued' : 'Issue Request Saved'
      const summary = `${id}: ${qty} ${lot.unit} of ${lot.materialName} (${lot.arNumber || lot.batchNumber}) for ${created.department}.`
      setState((prev) => ({
        ...prev,
        issues: [created, ...prev.issues],
        containers: confirmImmediately ? nextContainers : prev.containers,
        activities: appendActivity(prev.activities, 'Issue', action, summary, timestamp),
      }))
      appendAuditEntry({
        module: 'Warehouse',
        entity: 'Issue',
        recordId: id,
        action,
        actor: actorName,
        reason: created.remarks || '',
        summary,
        changes: [
          { field: 'status', before: '', after: created.status },
          { field: 'issuedQty', before: 0, after: qty },
        ],
        timestamp,
      })

      pushToast({
        title: confirmImmediately ? 'Material Issued' : 'Issue Request Saved',
        message: `${id} (${qty} ${lot.unit}) ${confirmImmediately ? 'deducted from approved inventory & container balance.' : 'awaiting confirmation.'}`,
        severity: 'success',
      })
      return { ok: true, record: created }
    },
    [inventoryItems, state.issues, state.containers, actorName, appendActivity, pushToast, ensurePermission]
  )

  const confirmPendingIssue = useCallback(
    (issueId) => {
      if (!ensurePermission(WAREHOUSE_PERMISSIONS.ISSUE, 'confirm material issues')) {
        return { ok: false, error: 'Permission required to confirm material issues.' }
      }
      const issue = state.issues.find((i) => i.id === issueId)
      if (!issue || issue.status !== ISSUE_STATUS.PENDING) {
        return { ok: false, error: 'Issue request is not pending.' }
      }
      const lot = inventoryItems.find((item) => item.id === issue.quarantineId)
      if (!lot || !lot.isApproved) {
        return { ok: false, error: 'Material is no longer QC-approved.' }
      }
      if (Number(issue.issuedQty) > lot.availableQty) {
        pushToast({
          title: 'Insufficient Approved Stock',
          message: `Only ${lot.availableQty} ${lot.unit} available.`,
          severity: 'danger',
        })
        return { ok: false, error: 'Insufficient approved stock.' }
      }

      const timestamp = nowIso()
      let withdrawals = Array.isArray(issue.containerWithdrawals)
        ? issue.containerWithdrawals.filter((w) => w.containerId && Number(w.qty) > 0)
        : []
      let nextContainers = state.containers ?? []

      if ((lot.containers ?? []).length > 0) {
        if (withdrawals.length === 0) {
          let left = Number(issue.issuedQty)
          const autoPick = []
          const openSorted = [...lot.containers]
            .filter((c) => c.status !== 'Closed' && Number(c.remainingQty) > 0)
            .sort((a, b) => a.containerNo - b.containerNo)
          for (const c of openSorted) {
            if (left <= 0) break
            const take = Math.min(Number(c.remainingQty), left)
            autoPick.push({ containerId: c.id, qty: take })
            left = Math.round((left - take + Number.EPSILON) * 1000) / 1000
          }
          withdrawals = autoPick
        }
        const applied = applyContainerWithdrawals(state.containers ?? [], lot, withdrawals, timestamp)
        if (!applied.ok) {
          pushToast({ title: 'Container Balance Error', message: applied.error, severity: 'danger' })
          return applied
        }
        nextContainers = applied.containers
      }

      const summary = `${issueId} confirmed: ${issue.issuedQty} ${issue.unit} to ${issue.department}.`
      setState((prev) => ({
        ...prev,
        issues: prev.issues.map((i) =>
          i.id === issueId
            ? {
                ...i,
                status: ISSUE_STATUS.ISSUED,
                containerWithdrawals: withdrawals,
                issueDate: timestamp,
                issuedBy: actorName,
                updatedAt: timestamp,
              }
            : i
        ),
        containers: nextContainers,
        activities: appendActivity(prev.activities, 'Issue', 'Issue Confirmed', summary, timestamp),
      }))
      appendAuditEntry({
        module: 'Warehouse',
        entity: 'Issue',
        recordId: issueId,
        action: 'Issue Confirmed',
        actor: actorName,
        summary,
        changes: [{ field: 'status', before: ISSUE_STATUS.PENDING, after: ISSUE_STATUS.ISSUED }],
        timestamp,
      })
      pushToast({
        title: 'Material Issue Confirmed',
        message: `Inventory and container balances updated for ${issue.batchNumber}.`,
        severity: 'success',
      })
      return { ok: true }
    },
    [state.issues, state.containers, inventoryItems, actorName, appendActivity, pushToast, ensurePermission]
  )

  const cancelPendingIssue = useCallback(
    (issueId) => {
      if (!ensurePermission(WAREHOUSE_PERMISSIONS.ISSUE, 'cancel material issues')) return
      const target = state.issues.find((i) => i.id === issueId && i.status === ISSUE_STATUS.PENDING)
      if (!target) return
      const timestamp = nowIso()
      const summary = `Pending request ${issueId} cancelled.`
      setState((prev) => ({
        ...prev,
        issues: prev.issues.map((i) =>
          i.id === issueId && i.status === ISSUE_STATUS.PENDING
            ? { ...i, status: ISSUE_STATUS.CANCELLED, updatedAt: timestamp }
            : i
        ),
        activities: appendActivity(prev.activities, 'Issue', 'Issue Cancelled', summary, timestamp),
      }))
      appendAuditEntry({
        module: 'Warehouse',
        entity: 'Issue',
        recordId: issueId,
        action: 'Issue Cancelled',
        actor: actorName,
        summary,
        changes: [{ field: 'status', before: ISSUE_STATUS.PENDING, after: ISSUE_STATUS.CANCELLED }],
        timestamp,
      })
      pushToast({
        title: 'Issue Request Cancelled',
        message: `${issueId} cancelled.`,
        severity: 'info',
      })
    },
    [state.issues, actorName, appendActivity, pushToast, ensurePermission]
  )

  // --- MATERIAL RETURNS (HELD SEPARATELY — NEVER AUTO-RESTOCKED) ---
  const createMaterialReturn = useCallback(
    (payload) => {
      if (!ensurePermission(WAREHOUSE_PERMISSIONS.RETURN, 'record material returns')) {
        return { ok: false, error: 'Permission required to record material returns.' }
      }
      const issue = state.issues.find(
        (i) => i.id === payload.issueId && i.status === ISSUE_STATUS.ISSUED
      )
      if (!issue) {
        return { ok: false, error: 'Select a valid issued material reference.' }
      }
      const alreadyReturned = state.returns
        .filter((r) => r.issueId === issue.id)
        .reduce((sum, r) => sum + Number(r.returnedQty || 0), 0)
      const maxReturnable = Math.max(0, Number(issue.issuedQty) - alreadyReturned)
      const qty = Number(payload.returnedQty)

      if (!Number.isFinite(qty) || qty <= 0) {
        return { ok: false, error: 'Returned quantity must be greater than 0.' }
      }
      if (qty > maxReturnable) {
        return {
          ok: false,
          error: `Returned quantity (${qty} ${issue.unit}) exceeds remaining returnable quantity (${maxReturnable} ${issue.unit}).`,
        }
      }

      const id = generateWarehouseId('RET', state.returns)
      const timestamp = nowIso()

      const created = {
        id,
        issueId: issue.id,
        quarantineId: issue.quarantineId,
        arNumber: issue.arNumber || '',
        materialName: issue.materialName,
        materialCode: issue.materialCode,
        batchNumber: issue.batchNumber,
        returnedQty: qty,
        unit: issue.unit,
        returnDate: timestamp,
        reason: payload.reason.trim(),
        remarks: payload.remarks?.trim() || '',
        recordedBy: actorName,
        status: RETURN_STATUS.AWAITING_ASSESSMENT,
      }

      const summary = `${id}: ${qty} ${issue.unit} returned against ${issue.id}. NOT added to available stock.`
      setState((prev) => ({
        ...prev,
        returns: [created, ...prev.returns],
        activities: appendActivity(prev.activities, 'Return', 'Return Held for Assessment', summary, timestamp),
      }))
      appendAuditEntry({
        module: 'Warehouse',
        entity: 'Return',
        recordId: id,
        action: 'Return Held for Assessment',
        actor: actorName,
        reason: created.reason,
        summary,
        changes: [
          { field: 'status', before: '', after: RETURN_STATUS.AWAITING_ASSESSMENT },
          { field: 'returnedQty', before: 0, after: qty },
        ],
        timestamp,
      })

      addNotification({
        title: 'Material Return Awaiting Assessment',
        message: `${id} (${qty} ${issue.unit} of ${issue.materialName}, ${issue.batchNumber}) held in Returns Assessment Bay.`,
        sourceModule: 'Warehouse',
        targetDepartment: 'QA',
        severity: 'warning',
      })
      return { ok: true, record: created }
    },
    [state.issues, state.returns, actorName, appendActivity, addNotification, ensurePermission]
  )

  const resetAllWarehouseDemoData = useCallback(() => {
    if (!ensurePermission(WAREHOUSE_PERMISSIONS.RESET_DEMO, 'reset Warehouse demo data')) return
    const fresh = resetWarehouseState()
    setState(fresh)
    setGateArrivals(getIncomingMaterialArrivals())
    appendAuditEntry({
      module: 'Warehouse',
      entity: 'ModuleData',
      recordId: 'warehouse',
      action: 'Demo Data Reset',
      actor: actorName,
      summary: 'Warehouse demonstration records reset to defaults (Entry Gate & audit log preserved).',
    })
    pushToast({
      title: 'Warehouse Demo Reset',
      message: 'Warehouse records reset. Entry Gate records were preserved.',
      severity: 'info',
    })
  }, [actorName, pushToast, ensurePermission])

  const value = useMemo(
    () => ({
      ...state,
      containers: state.containers ?? [],
      pendingGateArrivals,
      inventoryItems,
      refreshGateArrivals,
      refreshFromStorage,
      createInwardFromGate,
      updateInwardRecord,
      verifyInwardPo,
      recordInwardDiscrepancy,
      confirmInwardReceipt,
      moveInwardToQuarantine,
      updateQuarantineDetails,
      createQcHandover,
      createMaterialIssue,
      confirmPendingIssue,
      cancelPendingIssue,
      createMaterialReturn,
      resetAllWarehouseDemoData,
    }),
    [
      state,
      pendingGateArrivals,
      inventoryItems,
      refreshGateArrivals,
      refreshFromStorage,
      createInwardFromGate,
      updateInwardRecord,
      verifyInwardPo,
      recordInwardDiscrepancy,
      confirmInwardReceipt,
      moveInwardToQuarantine,
      updateQuarantineDetails,
      createQcHandover,
      createMaterialIssue,
      confirmPendingIssue,
      cancelPendingIssue,
      createMaterialReturn,
      resetAllWarehouseDemoData,
    ]
  )

  return (
    <WarehouseContext.Provider value={value}>
      {children}
    </WarehouseContext.Provider>
  )
}
