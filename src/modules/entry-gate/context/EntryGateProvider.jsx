import { useCallback, useEffect, useMemo, useState } from 'react'
import { appendAuditEntry, diffRecordChanges } from '../../../core/audit/auditLogService'
import { useAuth } from '../../../core/auth/useAuth'
import { useNotifications } from '../../../core/notifications/useNotifications'
import { usePermission } from '../../../core/permissions/usePermission'
import { ENTRY_GATE_PERMISSIONS } from '../permissions'
import {
  loadEntryGateState,
  resetEntryGateState,
  saveEntryGateState,
} from '../services/entryGateStorage'
import {
  GATE_PASS_STATUS,
  MATERIAL_DIRECTIONS,
  MATERIAL_STATUS,
  QA_STATUS,
  VEHICLE_STATUS,
  VISITOR_STATUS,
} from '../utils/constants'
import { generateDemoId, nowIso } from '../utils/formatters'
import { EntryGateContext } from './EntryGateContext'

/**
 * Self-contained Entry Gate module state and business logic.
 * Cross-department notifications are dispatched through core/notifications.
 * All record creation is computed outside setState updaters so React StrictMode
 * never triggers duplicate notifications or stale return values.
 */
export function EntryGateProvider({ children }) {
  const { user } = useAuth()
  const { can } = usePermission()
  const { addNotification, pushToast } = useNotifications()
  const [state, setState] = useState(() => loadEntryGateState())

  useEffect(() => {
    saveEntryGateState(state)
  }, [state])

  const actorName = user?.name || 'Security Officer'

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

  // PURE helper — never triggers localStorage or audit side effects inside setState updaters.
  const appendActivity = useCallback(
    (list, category, action, summary, timestamp = nowIso()) => [
      {
        id: `eg-act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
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

  // --- VISITOR WORKFLOW ---
  const createVisitor = useCallback(
    (payload, submitForApproval = true) => {
      if (!ensurePermission(ENTRY_GATE_PERMISSIONS.CREATE, 'register visitors')) return null
      const id = generateDemoId('VIS', state.visitors)
      const timestamp = nowIso()
      const created = {
        id,
        name: payload.name.trim(),
        mobile: payload.mobile.trim(),
        company: payload.company.trim(),
        idReference: payload.idReference?.trim() || 'DEMO-ID-PENDING',
        purpose: payload.purpose.trim(),
        department: payload.department,
        hostName: payload.hostName.trim(),
        agencyVerified: Boolean(payload.agencyVerified),
        // Locked to real-time clock; never accept caller-supplied timestamps.
        expectedArrival: timestamp,
        vehicleDetails: payload.vehicleDetails?.trim() || '',
        remarks: payload.remarks?.trim() || '',
        status: submitForApproval ? VISITOR_STATUS.PENDING : VISITOR_STATUS.DRAFT,
        hostApprovalBy: '',
        hostApprovalAt: null,
        rejectionReason: '',
        entryTime: null,
        exitTime: null,
        passNumber: '',
        createdAt: timestamp,
        updatedAt: timestamp,
      }

      const action = submitForApproval ? 'Submitted for Approval' : 'Draft Saved'
      const summary = `${created.name} (${created.company}) — ${created.department}.`
      setState((prev) => ({
        ...prev,
        visitors: [created, ...prev.visitors],
        activities: appendActivity(prev.activities, 'Visitor', action, summary, timestamp),
      }))
      appendAuditEntry({
        module: 'Entry Gate',
        entity: 'Visitor',
        recordId: created.id,
        action,
        actor: actorName,
        summary,
        changes: [{ field: 'status', before: '', after: created.status }],
        timestamp,
      })

      if (submitForApproval) {
        addNotification({
          title: 'Visitor Host Approval Requested',
          message: `${created.name} from ${created.company} requested entry to meet ${created.hostName} (${created.department}).`,
          sourceModule: 'Entry Gate',
          targetDepartment: created.department,
          severity: 'warning',
        })
      } else {
        pushToast({
          title: 'Visitor Draft Saved',
          message: 'You can edit and submit this record for host approval later.',
          severity: 'info',
        })
      }
      return created
    },
    [state.visitors, actorName, appendActivity, addNotification, pushToast, ensurePermission]
  )

  const updateVisitor = useCallback(
    (id, payload, submitForApproval = null) => {
      if (!ensurePermission(ENTRY_GATE_PERMISSIONS.EDIT, 'edit visitors')) return
      const before = state.visitors.find((v) => v.id === id)
      if (!before) return
      const timestamp = nowIso()
      const nextStatus =
        submitForApproval === true ? VISITOR_STATUS.PENDING : before.status
      const updated = {
        ...before,
        ...payload,
        // Preserve immutable identity, approval, and timestamp fields.
        id: before.id,
        passNumber: before.passNumber,
        expectedArrival: before.expectedArrival,
        entryTime: before.entryTime,
        exitTime: before.exitTime,
        hostApprovalBy: before.hostApprovalBy,
        hostApprovalAt: before.hostApprovalAt,
        createdAt: before.createdAt,
        status: nextStatus,
        rejectionReason:
          submitForApproval === true ? '' : before.rejectionReason,
        updatedAt: timestamp,
      }
      const action = submitForApproval ? 'Resubmitted for Approval' : 'Visitor Updated'
      const summary = `Updated visitor record ${id}.`
      setState((prev) => ({
        ...prev,
        visitors: prev.visitors.map((visitor) => (visitor.id === id ? updated : visitor)),
        activities: appendActivity(prev.activities, 'Visitor', action, summary, timestamp),
      }))
      appendAuditEntry({
        module: 'Entry Gate',
        entity: 'Visitor',
        recordId: id,
        action,
        actor: actorName,
        summary,
        changes: diffRecordChanges(before, updated),
        timestamp,
      })
      pushToast({
        title: submitForApproval ? 'Submitted for Host Approval' : 'Visitor Updated',
        message: `Record ${id} saved successfully.`,
        severity: 'success',
      })
    },
    [state.visitors, actorName, appendActivity, pushToast, ensurePermission]
  )

  const approveVisitor = useCallback(
    (id) => {
      if (!ensurePermission(ENTRY_GATE_PERMISSIONS.APPROVE, 'approve visitors')) return
      const target = state.visitors.find((v) => v.id === id)
      if (!target) return
      const timestamp = nowIso()
      const summary = `${target.name} approved by host ${target.hostName || actorName}.`
      setState((prev) => ({
        ...prev,
        visitors: prev.visitors.map((v) =>
          v.id === id
            ? {
                ...v,
                status: VISITOR_STATUS.APPROVED,
                hostApprovalBy: v.hostName || actorName,
                hostApprovalAt: timestamp,
                rejectionReason: '',
                updatedAt: timestamp,
              }
            : v
        ),
        activities: appendActivity(prev.activities, 'Visitor', 'Host Approved', summary, timestamp),
      }))
      appendAuditEntry({
        module: 'Entry Gate',
        entity: 'Visitor',
        recordId: id,
        action: 'Host Approved',
        actor: actorName,
        summary,
        changes: [
          { field: 'status', before: target.status, after: VISITOR_STATUS.APPROVED },
          { field: 'hostApprovalBy', before: target.hostApprovalBy || '', after: target.hostName || actorName },
        ],
        timestamp,
      })
      pushToast({
        title: 'Host Approval Recorded',
        message: `Visitor ${id} is now Approved and eligible for a Gate Pass.`,
        severity: 'success',
      })
    },
    [state.visitors, actorName, appendActivity, pushToast, ensurePermission]
  )

  const rejectVisitor = useCallback(
    (id, reason) => {
      if (!ensurePermission(ENTRY_GATE_PERMISSIONS.APPROVE, 'reject visitors')) return
      const target = state.visitors.find((v) => v.id === id)
      if (!target) return
      const cleanReason = reason.trim()
      const timestamp = nowIso()
      const summary = `${target.name} rejected: ${cleanReason}`
      setState((prev) => ({
        ...prev,
        visitors: prev.visitors.map((v) =>
          v.id === id
            ? {
                ...v,
                status: VISITOR_STATUS.REJECTED,
                hostApprovalBy: actorName,
                hostApprovalAt: timestamp,
                rejectionReason: cleanReason,
                updatedAt: timestamp,
              }
            : v
        ),
        activities: appendActivity(prev.activities, 'Visitor', 'Visitor Rejected', summary, timestamp),
      }))
      appendAuditEntry({
        module: 'Entry Gate',
        entity: 'Visitor',
        recordId: id,
        action: 'Visitor Rejected',
        actor: actorName,
        reason: cleanReason,
        summary,
        changes: [
          { field: 'status', before: target.status, after: VISITOR_STATUS.REJECTED },
          { field: 'rejectionReason', before: target.rejectionReason || '', after: cleanReason },
        ],
        timestamp,
      })
      pushToast({
        title: 'Visitor Request Rejected',
        message: 'Rejection reason recorded in audit history.',
        severity: 'warning',
      })
    },
    [state.visitors, actorName, appendActivity, pushToast, ensurePermission]
  )

  const generateVisitorPass = useCallback(
    (visitorId) => {
      if (!ensurePermission(ENTRY_GATE_PERMISSIONS.EDIT, 'generate visitor passes')) return null
      const visitor = state.visitors.find((v) => v.id === visitorId)
      if (!visitor || visitor.status !== VISITOR_STATUS.APPROVED) return null

      if (visitor.passNumber) {
        return state.gatePasses.find((p) => p.passNumber === visitor.passNumber) || null
      }

      const passNumber = generateDemoId('GP', state.gatePasses)
      const timestamp = nowIso()
      const generatedPass = {
        id: passNumber,
        passNumber,
        passType: 'Visitor',
        linkedRecordId: visitor.id,
        personName: visitor.name,
        organization: visitor.company,
        department: visitor.department,
        purpose: visitor.purpose,
        hostName: visitor.hostName,
        issuedAt: timestamp,
        entryTime: visitor.entryTime,
        exitTime: visitor.exitTime,
        status: GATE_PASS_STATUS.APPROVED,
        approvedBy: visitor.hostApprovalBy || actorName,
        rejectionReason: '',
        remarks: visitor.remarks || 'Issued at Main Gate after host approval.',
      }

      const summary = `Issued ${passNumber} for ${visitor.name}.`
      setState((prev) => ({
        ...prev,
        visitors: prev.visitors.map((v) =>
          v.id === visitorId ? { ...v, passNumber, updatedAt: timestamp } : v
        ),
        gatePasses: [generatedPass, ...prev.gatePasses],
        activities: appendActivity(prev.activities, 'Gate Pass', 'Visitor Pass Generated', summary, timestamp),
      }))
      appendAuditEntry({
        module: 'Entry Gate',
        entity: 'GatePass',
        recordId: passNumber,
        action: 'Visitor Pass Generated',
        actor: actorName,
        summary,
        changes: [{ field: 'passNumber', before: '', after: passNumber }],
        timestamp,
      })

      pushToast({
        title: 'Visitor Pass Ready',
        message: `Pass ${generatedPass.passNumber} created and available in Gate Passes.`,
        severity: 'success',
      })
      return generatedPass
    },
    [state.visitors, state.gatePasses, actorName, appendActivity, pushToast, ensurePermission]
  )

  const checkInVisitor = useCallback(
    (id) => {
      if (!ensurePermission(ENTRY_GATE_PERMISSIONS.EDIT, 'check visitors in')) return
      const visitor = state.visitors.find((v) => v.id === id)
      if (!visitor) return
      const timestamp = nowIso()
      const summary = `${visitor.name} entered premises.`
      setState((prev) => ({
        ...prev,
        visitors: prev.visitors.map((v) =>
          v.id === id
            ? { ...v, status: VISITOR_STATUS.INSIDE, entryTime: timestamp, updatedAt: timestamp }
            : v
        ),
        gatePasses: prev.gatePasses.map((p) =>
          p.passNumber === visitor.passNumber
            ? { ...p, entryTime: timestamp, status: GATE_PASS_STATUS.ACTIVE }
            : p
        ),
        activities: appendActivity(prev.activities, 'Visitor', 'Visitor Checked In', summary, timestamp),
      }))
      appendAuditEntry({
        module: 'Entry Gate',
        entity: 'Visitor',
        recordId: id,
        action: 'Visitor Checked In',
        actor: actorName,
        summary,
        changes: [
          { field: 'status', before: visitor.status, after: VISITOR_STATUS.INSIDE },
          { field: 'entryTime', before: visitor.entryTime || null, after: timestamp },
        ],
        timestamp,
      })
      pushToast({
        title: 'Visitor Checked In',
        message: 'Actual entry timestamp recorded.',
        severity: 'success',
      })
    },
    [state.visitors, actorName, appendActivity, pushToast, ensurePermission]
  )

  const checkOutVisitor = useCallback(
    (id) => {
      if (!ensurePermission(ENTRY_GATE_PERMISSIONS.EDIT, 'check visitors out')) return
      const visitor = state.visitors.find((v) => v.id === id)
      if (!visitor) return
      const timestamp = nowIso()
      const summary = `${visitor.name} exited premises.`
      setState((prev) => ({
        ...prev,
        visitors: prev.visitors.map((v) =>
          v.id === id
            ? { ...v, status: VISITOR_STATUS.CHECKED_OUT, exitTime: timestamp, updatedAt: timestamp }
            : v
        ),
        gatePasses: prev.gatePasses.map((p) =>
          p.passNumber === visitor.passNumber
            ? { ...p, exitTime: timestamp, status: GATE_PASS_STATUS.CLOSED }
            : p
        ),
        activities: appendActivity(prev.activities, 'Visitor', 'Visitor Checked Out', summary, timestamp),
      }))
      appendAuditEntry({
        module: 'Entry Gate',
        entity: 'Visitor',
        recordId: id,
        action: 'Visitor Checked Out',
        actor: actorName,
        summary,
        changes: [
          { field: 'status', before: visitor.status, after: VISITOR_STATUS.CHECKED_OUT },
          { field: 'exitTime', before: visitor.exitTime || null, after: timestamp },
        ],
        timestamp,
      })
      pushToast({
        title: 'Visitor Checked Out',
        message: 'Exit timestamp recorded.',
        severity: 'info',
      })
    },
    [state.visitors, actorName, appendActivity, pushToast, ensurePermission]
  )

  // --- VEHICLE WORKFLOW ---
  const createVehicle = useCallback(
    (payload) => {
      if (!ensurePermission(ENTRY_GATE_PERMISSIONS.CREATE, 'register vehicles')) return null
      const id = generateDemoId('VEH', state.vehicles)
      const timestamp = nowIso()
      const created = {
        id,
        registrationNumber: payload.registrationNumber.trim().toUpperCase(),
        vehicleType: payload.vehicleType,
        direction: payload.direction,
        driverName: payload.driverName.trim(),
        driverMobile: payload.driverMobile.trim(),
        company: payload.company.trim(),
        purpose: payload.purpose.trim(),
        // Locked to real-time clock; never accept caller-supplied arrival/departure.
        arrivalTime: timestamp,
        departureTime: null,
        status: VEHICLE_STATUS.PENDING_INSPECTION,
        inspection: {
          docsVerified: false,
          safetyGear: false,
          loadSecured: false,
          cleanCondition: false,
          entryAuthorized: false,
        },
        inspectionRemarks: payload.inspectionRemarks?.trim() || '',
        inspectedBy: '',
        inspectedAt: null,
        createdAt: timestamp,
        updatedAt: timestamp,
      }

      const action = `${created.direction} Vehicle Registered`
      const summary = `${created.registrationNumber} (${created.company}) arrived.`
      setState((prev) => ({
        ...prev,
        vehicles: [created, ...prev.vehicles],
        activities: appendActivity(prev.activities, 'Vehicle', action, summary, timestamp),
      }))
      appendAuditEntry({
        module: 'Entry Gate',
        entity: 'Vehicle',
        recordId: created.id,
        action,
        actor: actorName,
        summary,
        changes: [{ field: 'status', before: '', after: created.status }],
        timestamp,
      })
      pushToast({
        title: 'Vehicle Registered',
        message: `${created.registrationNumber} logged as Pending Inspection.`,
        severity: 'success',
      })
      return created
    },
    [state.vehicles, actorName, appendActivity, pushToast, ensurePermission]
  )

  const updateVehicle = useCallback(
    (id, payload) => {
      if (!ensurePermission(ENTRY_GATE_PERMISSIONS.EDIT, 'edit vehicles')) return
      const before = state.vehicles.find((v) => v.id === id)
      if (!before) return
      const timestamp = nowIso()
      const updated = {
        ...before,
        ...payload,
        // Preserve immutable timestamps, inspection audit, and status.
        id: before.id,
        arrivalTime: before.arrivalTime,
        departureTime: before.departureTime,
        inspection: before.inspection,
        inspectedBy: before.inspectedBy,
        inspectedAt: before.inspectedAt,
        status: before.status,
        createdAt: before.createdAt,
        registrationNumber: payload.registrationNumber
          ? payload.registrationNumber.trim().toUpperCase()
          : before.registrationNumber,
        updatedAt: timestamp,
      }
      const summary = `Updated details for ${id}.`
      setState((prev) => ({
        ...prev,
        vehicles: prev.vehicles.map((v) => (v.id === id ? updated : v)),
        activities: appendActivity(prev.activities, 'Vehicle', 'Vehicle Updated', summary, timestamp),
      }))
      appendAuditEntry({
        module: 'Entry Gate',
        entity: 'Vehicle',
        recordId: id,
        action: 'Vehicle Updated',
        actor: actorName,
        summary,
        changes: diffRecordChanges(before, updated),
        timestamp,
      })
      pushToast({
        title: 'Vehicle Updated',
        message: `Changes saved for ${id}.`,
        severity: 'success',
      })
    },
    [state.vehicles, actorName, appendActivity, pushToast, ensurePermission]
  )

  const saveVehicleInspection = useCallback(
    (id, inspection, inspectionRemarks) => {
      if (!ensurePermission(ENTRY_GATE_PERMISSIONS.EDIT, 'inspect vehicles')) return
      const before = state.vehicles.find((v) => v.id === id)
      if (!before) return
      const timestamp = nowIso()
      const nextStatus =
        before.status === VEHICLE_STATUS.PENDING_INSPECTION
          ? VEHICLE_STATUS.INSPECTED
          : before.status
      const cleanRemarks = inspectionRemarks?.trim() || ''
      const summary = `Completed gate inspection checklist for ${id}.`
      setState((prev) => ({
        ...prev,
        vehicles: prev.vehicles.map((v) =>
          v.id === id
            ? {
                ...v,
                inspection,
                inspectionRemarks: cleanRemarks,
                inspectedBy: actorName,
                inspectedAt: timestamp,
                status: nextStatus,
                updatedAt: timestamp,
              }
            : v
        ),
        activities: appendActivity(prev.activities, 'Vehicle', 'Inspection Recorded', summary, timestamp),
      }))
      appendAuditEntry({
        module: 'Entry Gate',
        entity: 'Vehicle',
        recordId: id,
        action: 'Inspection Recorded',
        actor: actorName,
        reason: cleanRemarks,
        summary,
        changes: diffRecordChanges(
          { status: before.status, inspection: before.inspection, inspectionRemarks: before.inspectionRemarks },
          { status: nextStatus, inspection, inspectionRemarks: cleanRemarks }
        ),
        timestamp,
      })
      pushToast({
        title: 'Inspection Saved',
        message: 'Checklist results recorded and vehicle marked Inspected.',
        severity: 'success',
      })
    },
    [state.vehicles, actorName, appendActivity, pushToast, ensurePermission]
  )

  const checkInVehicle = useCallback(
    (id) => {
      if (!ensurePermission(ENTRY_GATE_PERMISSIONS.EDIT, 'check vehicles in')) return
      const target = state.vehicles.find((v) => v.id === id)
      if (!target) return
      const timestamp = nowIso()
      const summary = `${target.registrationNumber} admitted into premises.`
      setState((prev) => ({
        ...prev,
        vehicles: prev.vehicles.map((v) =>
          v.id === id
            ? {
                ...v,
                status: VEHICLE_STATUS.INSIDE,
                arrivalTime: v.arrivalTime || timestamp,
                updatedAt: timestamp,
              }
            : v
        ),
        activities: appendActivity(prev.activities, 'Vehicle', 'Vehicle Checked In', summary, timestamp),
      }))
      appendAuditEntry({
        module: 'Entry Gate',
        entity: 'Vehicle',
        recordId: id,
        action: 'Vehicle Checked In',
        actor: actorName,
        summary,
        changes: [{ field: 'status', before: target.status, after: VEHICLE_STATUS.INSIDE }],
        timestamp,
      })
      pushToast({
        title: 'Vehicle Checked In',
        message: 'Vehicle is now marked Inside Premises.',
        severity: 'success',
      })
    },
    [state.vehicles, actorName, appendActivity, pushToast, ensurePermission]
  )

  const checkOutVehicle = useCallback(
    (id) => {
      if (!ensurePermission(ENTRY_GATE_PERMISSIONS.EDIT, 'check vehicles out')) return
      const target = state.vehicles.find((v) => v.id === id)
      if (!target) return
      const timestamp = nowIso()
      const summary = `${target.registrationNumber} exited plant gate.`
      setState((prev) => ({
        ...prev,
        vehicles: prev.vehicles.map((v) =>
          v.id === id
            ? {
                ...v,
                status: VEHICLE_STATUS.CHECKED_OUT,
                departureTime: timestamp,
                updatedAt: timestamp,
              }
            : v
        ),
        activities: appendActivity(prev.activities, 'Vehicle', 'Vehicle Checked Out', summary, timestamp),
      }))
      appendAuditEntry({
        module: 'Entry Gate',
        entity: 'Vehicle',
        recordId: id,
        action: 'Vehicle Checked Out',
        actor: actorName,
        summary,
        changes: [
          { field: 'status', before: target.status, after: VEHICLE_STATUS.CHECKED_OUT },
          { field: 'departureTime', before: target.departureTime || null, after: timestamp },
        ],
        timestamp,
      })
      pushToast({
        title: 'Vehicle Checked Out',
        message: 'Departure timestamp recorded.',
        severity: 'info',
      })
    },
    [state.vehicles, actorName, appendActivity, pushToast, ensurePermission]
  )

  // --- MATERIAL MOVEMENT WORKFLOW ---
  const createMaterial = useCallback(
    (payload) => {
      if (!ensurePermission(ENTRY_GATE_PERMISSIONS.CREATE, 'create material movements')) return null
      const id = generateDemoId('MAT', state.materials)
      const timestamp = nowIso()
      const isIncoming = payload.direction === MATERIAL_DIRECTIONS.INCOMING
      const isFinishedGoods = !isIncoming && payload.category === 'Finished Goods'

      const created = {
        id,
        direction: payload.direction,
        category: payload.category,
        supplierName: isIncoming ? payload.supplierName.trim() : '',
        poNumber: isIncoming ? payload.poNumber.trim() : '',
        packageCount: isIncoming ? payload.packageCount.trim() : '',
        customerName: !isIncoming ? payload.customerName.trim() : '',
        dispatchRef: !isIncoming ? payload.dispatchRef.trim() : '',
        batchNumber: '',
        quantityDetails: !isIncoming ? payload.quantityDetails.trim() : '',
        materialDescription: payload.materialDescription.trim(),
        vehicleNumber: payload.vehicleNumber.trim().toUpperCase(),
        driverDetails: payload.driverDetails.trim(),
        // Locked to real-time clock; never accept caller-supplied arrival/departure.
        arrivalTime: timestamp,
        departureTime: null,
        remarks: payload.remarks?.trim() || '',
        qaStatus: isFinishedGoods ? QA_STATUS.PENDING : QA_STATUS.NOT_REQUIRED,
        qaVerifiedBy: '',
        qaVerifiedAt: null,
        qaRejectionReason: '',
        status: isIncoming
          ? MATERIAL_STATUS.REGISTERED
          : isFinishedGoods
          ? MATERIAL_STATUS.PENDING_QA
          : MATERIAL_STATUS.READY_FOR_DISPATCH,
        createdAt: timestamp,
        updatedAt: timestamp,
      }

      const action = isIncoming ? 'Incoming Material Logged' : 'Outgoing Dispatch Logged'
      const summary = isIncoming
        ? `${created.poNumber} from ${created.supplierName} (${created.packageCount}). Warehouse notified.`
        : `${created.dispatchRef} for ${created.customerName} (${created.qaStatus === QA_STATUS.PENDING ? 'QA Pending' : 'Ready'}).`
      setState((prev) => ({
        ...prev,
        materials: [created, ...prev.materials],
        activities: appendActivity(prev.activities, 'Material', action, summary, timestamp),
      }))
      appendAuditEntry({
        module: 'Entry Gate',
        entity: 'Material',
        recordId: created.id,
        action,
        actor: actorName,
        summary,
        changes: [
          { field: 'status', before: '', after: created.status },
          { field: 'qaStatus', before: '', after: created.qaStatus },
        ],
        timestamp,
      })

      if (isIncoming) {
        addNotification({
          title: 'Incoming Material Arrived',
          message: `${created.poNumber} from ${created.supplierName} — ${created.materialDescription} (${created.packageCount}) via ${created.vehicleNumber}.`,
          sourceModule: 'Entry Gate',
          targetDepartment: 'Warehouse',
          severity: 'info',
        })
      } else if (created.qaStatus === QA_STATUS.PENDING) {
        addNotification({
          title: 'QA Verification Required for Dispatch',
          message: `Finished goods dispatch ${created.dispatchRef} (Batch ${created.batchNumber}) to ${created.customerName} is held at gate pending QA approval.`,
          sourceModule: 'Entry Gate',
          targetDepartment: 'QA',
          severity: 'warning',
        })
      } else {
        pushToast({
          title: 'Outgoing Movement Logged',
          message: `${created.dispatchRef} registered.`,
          severity: 'success',
        })
      }

      return created
    },
    [state.materials, actorName, appendActivity, addNotification, pushToast, ensurePermission]
  )

  const updateMaterial = useCallback(
    (id, payload) => {
      if (!ensurePermission(ENTRY_GATE_PERMISSIONS.EDIT, 'edit material movements')) return
      const before = state.materials.find((m) => m.id === id)
      if (!before) return
      const timestamp = nowIso()
      const updated = {
        ...before,
        ...payload,
        // Preserve immutable timestamps, QA approval audit, and status.
        id: before.id,
        direction: before.direction,
        category: before.category,
        arrivalTime: before.arrivalTime,
        departureTime: before.departureTime,
        qaStatus: before.qaStatus,
        qaVerifiedBy: before.qaVerifiedBy,
        qaVerifiedAt: before.qaVerifiedAt,
        qaRejectionReason: before.qaRejectionReason,
        status: before.status,
        createdAt: before.createdAt,
        vehicleNumber: payload.vehicleNumber
          ? payload.vehicleNumber.trim().toUpperCase()
          : before.vehicleNumber,
        updatedAt: timestamp,
      }
      const summary = `Updated movement ${id}.`
      setState((prev) => ({
        ...prev,
        materials: prev.materials.map((m) => (m.id === id ? updated : m)),
        activities: appendActivity(prev.activities, 'Material', 'Material Record Updated', summary, timestamp),
      }))
      appendAuditEntry({
        module: 'Entry Gate',
        entity: 'Material',
        recordId: id,
        action: 'Material Record Updated',
        actor: actorName,
        summary,
        changes: diffRecordChanges(before, updated),
        timestamp,
      })
      pushToast({
        title: 'Material Movement Updated',
        message: `Saved changes to ${id}.`,
        severity: 'success',
      })
    },
    [state.materials, actorName, appendActivity, pushToast, ensurePermission]
  )

  // Finished-goods QA dispatch clearance is managed exclusively via the QA module
  // (QaProvider.decideEntryGateDispatch -> entryGateDispatchBridge.applyQaDispatchDecision).
  const advanceIncomingMaterial = useCallback(
    (id, nextStatus) => {
      if (!ensurePermission(ENTRY_GATE_PERMISSIONS.EDIT, 'process material movements')) {
        return { ok: false, error: 'Permission required to process material movements.' }
      }
      const target = state.materials.find((m) => m.id === id)
      if (!target) return { ok: false, error: 'Record not found.' }

      if (target.direction !== MATERIAL_DIRECTIONS.INCOMING) {
        return {
          ok: false,
          error: 'Only incoming material records can be advanced to Warehouse dock handover.',
        }
      }

      // Incoming workflow strictly ends at Warehouse handover (Arrived -> At Dock -> Warehouse Takes Over).
      if (nextStatus !== MATERIAL_STATUS.RECEIVED) {
        pushToast({
          title: 'Action Not Permitted',
          message:
            'Incoming materials cannot be marked exited. Handover completes once Warehouse takes over at the dock.',
          severity: 'warning',
        })
        return {
          ok: false,
          error:
            'Incoming materials cannot be marked exited. Workflow completes at Warehouse handover.',
        }
      }

      if (target.status !== MATERIAL_STATUS.REGISTERED) {
        return {
          ok: false,
          error: 'Only registered incoming materials can be moved to Inside / At Warehouse Dock.',
        }
      }

      const timestamp = nowIso()
      const summary = `${id} marked ${MATERIAL_STATUS.RECEIVED}.`
      setState((prev) => ({
        ...prev,
        materials: prev.materials.map((m) =>
          m.id === id
            ? {
                ...m,
                status: MATERIAL_STATUS.RECEIVED,
                updatedAt: timestamp,
              }
            : m
        ),
        activities: appendActivity(prev.activities, 'Material', 'Incoming Status Updated', summary, timestamp),
      }))
      appendAuditEntry({
        module: 'Entry Gate',
        entity: 'Material',
        recordId: id,
        action: 'Incoming Status Updated',
        actor: actorName,
        summary,
        changes: [{ field: 'status', before: target.status, after: MATERIAL_STATUS.RECEIVED }],
        timestamp,
      })
      pushToast({
        title: 'Incoming Status Updated',
        message: `Record ${id} moved to ${MATERIAL_STATUS.RECEIVED} — ready for Warehouse takeover.`,
        severity: 'success',
      })
      return { ok: true }
    },
    [state.materials, actorName, appendActivity, pushToast, ensurePermission]
  )

  const clearOutgoingDispatch = useCallback(
    (id) => {
      if (!ensurePermission(ENTRY_GATE_PERMISSIONS.EDIT, 'clear outgoing dispatches')) {
        return { ok: false, error: 'Permission required to clear outgoing dispatches.' }
      }
      const target = state.materials.find((m) => m.id === id)
      if (!target) return { ok: false, error: 'Record not found.' }

      if (
        target.category === 'Finished Goods' &&
        target.qaStatus !== QA_STATUS.APPROVED
      ) {
        pushToast({
          title: 'Dispatch Clearance Blocked',
          message:
            'Finished goods cannot be cleared for exit until QA verification is Approved.',
          severity: 'danger',
        })
        return {
          ok: false,
          error: 'QA verification must be Approved before clearing finished goods.',
        }
      }

      const timestamp = nowIso()
      const summary = `${target.dispatchRef} cleared for exit at Main Gate.`
      setState((prev) => ({
        ...prev,
        materials: prev.materials.map((m) =>
          m.id === id
            ? {
                ...m,
                status: MATERIAL_STATUS.DISPATCHED,
                departureTime: timestamp,
                updatedAt: timestamp,
              }
            : m
        ),
        activities: appendActivity(prev.activities, 'Material', 'Dispatch Cleared', summary, timestamp),
      }))
      appendAuditEntry({
        module: 'Entry Gate',
        entity: 'Dispatch',
        recordId: id,
        action: 'Dispatch Cleared',
        actor: actorName,
        summary,
        changes: [
          { field: 'status', before: target.status, after: MATERIAL_STATUS.DISPATCHED },
          { field: 'departureTime', before: target.departureTime || null, after: timestamp },
        ],
        timestamp,
      })
      pushToast({
        title: 'Dispatch Cleared & Logged',
        message: `Exit timestamp recorded for ${target.dispatchRef}.`,
        severity: 'success',
      })
      return { ok: true }
    },
    [state.materials, actorName, appendActivity, pushToast, ensurePermission]
  )

  // --- GATE PASSES WORKFLOW ---
  const createGatePass = useCallback(
    (payload) => {
      if (!ensurePermission(ENTRY_GATE_PERMISSIONS.CREATE, 'create gate passes')) return null
      const passNumber = generateDemoId('GP', state.gatePasses)
      const timestamp = nowIso()
      const created = {
        id: passNumber,
        passNumber,
        passType: payload.passType,
        linkedRecordId: '',
        personName: payload.personName.trim(),
        organization: payload.organization.trim(),
        department: payload.department,
        purpose: payload.purpose.trim(),
        hostName: payload.hostName.trim(),
        issuedAt: timestamp,
        entryTime: null,
        exitTime: null,
        status: GATE_PASS_STATUS.PENDING,
        approvedBy: '',
        rejectionReason: '',
        handedOffAt: null,
        handedOffBy: '',
        remarks: payload.remarks?.trim() || '',
      }

      const action = `${created.passType} Pass Created`
      const summary = `${passNumber} drafted for ${created.personName}.`
      setState((prev) => ({
        ...prev,
        gatePasses: [created, ...prev.gatePasses],
        activities: appendActivity(prev.activities, 'Gate Pass', action, summary, timestamp),
      }))
      appendAuditEntry({
        module: 'Entry Gate',
        entity: 'GatePass',
        recordId: passNumber,
        action,
        actor: actorName,
        summary,
        changes: [{ field: 'status', before: '', after: created.status }],
        timestamp,
      })
      pushToast({
        title: 'Gate Pass Created',
        message: `${created.passNumber} awaiting approval.`,
        severity: 'success',
      })
      return created
    },
    [state.gatePasses, actorName, appendActivity, pushToast, ensurePermission]
  )

  const approveGatePass = useCallback(
    (passNumber) => {
      if (!ensurePermission(ENTRY_GATE_PERMISSIONS.APPROVE, 'approve gate passes')) return
      const target = state.gatePasses.find((p) => p.passNumber === passNumber)
      if (!target) return
      const timestamp = nowIso()
      const summary = `${passNumber} approved by ${actorName}.`
      setState((prev) => ({
        ...prev,
        gatePasses: prev.gatePasses.map((p) =>
          p.passNumber === passNumber
            ? {
                ...p,
                status: GATE_PASS_STATUS.APPROVED,
                approvedBy: actorName,
                rejectionReason: '',
              }
            : p
        ),
        activities: appendActivity(prev.activities, 'Gate Pass', 'Pass Approved', summary, timestamp),
      }))
      appendAuditEntry({
        module: 'Entry Gate',
        entity: 'GatePass',
        recordId: passNumber,
        action: 'Pass Approved',
        actor: actorName,
        summary,
        changes: [{ field: 'status', before: target.status, after: GATE_PASS_STATUS.APPROVED }],
        timestamp,
      })
      pushToast({
        title: 'Gate Pass Approved',
        message: `${passNumber} is ready to print and use.`,
        severity: 'success',
      })
    },
    [state.gatePasses, actorName, appendActivity, pushToast, ensurePermission]
  )

  const rejectGatePass = useCallback(
    (passNumber, reason) => {
      if (!ensurePermission(ENTRY_GATE_PERMISSIONS.APPROVE, 'reject gate passes')) return
      const target = state.gatePasses.find((p) => p.passNumber === passNumber)
      if (!target) return
      const cleanReason = reason.trim()
      const timestamp = nowIso()
      const summary = `${passNumber} rejected: ${cleanReason}`
      setState((prev) => ({
        ...prev,
        gatePasses: prev.gatePasses.map((p) =>
          p.passNumber === passNumber
            ? {
                ...p,
                status: GATE_PASS_STATUS.REJECTED,
                approvedBy: actorName,
                rejectionReason: cleanReason,
              }
            : p
        ),
        activities: appendActivity(prev.activities, 'Gate Pass', 'Pass Rejected', summary, timestamp),
      }))
      appendAuditEntry({
        module: 'Entry Gate',
        entity: 'GatePass',
        recordId: passNumber,
        action: 'Pass Rejected',
        actor: actorName,
        reason: cleanReason,
        summary,
        changes: [
          { field: 'status', before: target.status, after: GATE_PASS_STATUS.REJECTED },
          { field: 'rejectionReason', before: target.rejectionReason || '', after: cleanReason },
        ],
        timestamp,
      })
      pushToast({
        title: 'Gate Pass Rejected',
        message: 'Reason recorded.',
        severity: 'warning',
      })
    },
    [state.gatePasses, actorName, appendActivity, pushToast, ensurePermission]
  )

  const markGatePassMovement = useCallback(
    (passNumber, action) => {
      if (!ensurePermission(ENTRY_GATE_PERMISSIONS.EDIT, 'record gate pass check-in/out')) return
      const target = state.gatePasses.find((p) => p.passNumber === passNumber)
      if (!target) return
      const timestamp = nowIso()
      const isEntry = action === 'in'
      const nextStatus = isEntry ? GATE_PASS_STATUS.ACTIVE : GATE_PASS_STATUS.CLOSED
      const auditAction = isEntry ? 'Pass Checked In' : 'Pass Checked Out'
      const summary = `${passNumber} (${target.personName}) marked ${isEntry ? 'inside' : 'checked out'}.`
      setState((prev) => ({
        ...prev,
        gatePasses: prev.gatePasses.map((p) => {
          if (p.passNumber !== passNumber) return p
          return {
            ...p,
            entryTime: isEntry ? timestamp : p.entryTime,
            exitTime: !isEntry ? timestamp : p.exitTime,
            status: nextStatus,
          }
        }),
        activities: appendActivity(prev.activities, 'Gate Pass', auditAction, summary, timestamp),
      }))
      appendAuditEntry({
        module: 'Entry Gate',
        entity: 'GatePass',
        recordId: passNumber,
        action: auditAction,
        actor: actorName,
        summary,
        changes: [
          { field: 'status', before: target.status, after: nextStatus },
          {
            field: isEntry ? 'entryTime' : 'exitTime',
            before: (isEntry ? target.entryTime : target.exitTime) || null,
            after: timestamp,
          },
        ],
        timestamp,
      })
      pushToast({
        title: action === 'in' ? 'Checked In' : 'Checked Out',
        message: `Timestamp saved on ${passNumber}.`,
        severity: 'success',
      })
    },
    [state.gatePasses, actorName, appendActivity, pushToast, ensurePermission]
  )

  const markVendorHandedOff = useCallback(
    (passNumber) => {
      if (!ensurePermission(ENTRY_GATE_PERMISSIONS.EDIT, 'record vendor handoffs')) return
      const target = state.gatePasses.find((p) => p.passNumber === passNumber)
      if (!target) return
      const timestamp = nowIso()
      const summary = `${passNumber} handed off to host department.`
      setState((prev) => ({
        ...prev,
        gatePasses: prev.gatePasses.map((p) =>
          p.passNumber === passNumber
            ? { ...p, handedOffAt: timestamp, handedOffBy: actorName }
            : p
        ),
        activities: appendActivity(prev.activities, 'Gate Pass', 'Vendor Handed Off', summary, timestamp),
      }))
      appendAuditEntry({
        module: 'Entry Gate',
        entity: 'GatePass',
        recordId: passNumber,
        action: 'Vendor Handed Off',
        actor: actorName,
        summary,
        changes: [{ field: 'handedOffAt', before: target.handedOffAt || null, after: timestamp }],
        timestamp,
      })
      pushToast({
        title: 'Vendor Handoff Recorded',
        message: `Timestamp recorded for ${passNumber}.`,
        severity: 'success',
      })
    },
    [state.gatePasses, actorName, appendActivity, pushToast, ensurePermission]
  )

  const resetAllDemoData = useCallback(() => {
    if (!ensurePermission(ENTRY_GATE_PERMISSIONS.RESET_DEMO, 'reset Entry Gate demo data')) return
    const fresh = resetEntryGateState()
    setState(fresh)
    appendAuditEntry({
      module: 'Entry Gate',
      entity: 'ModuleData',
      recordId: 'entry-gate',
      action: 'Demo Data Reset',
      actor: actorName,
      summary: 'Entry Gate demonstration records reset to defaults (audit log preserved).',
    })
    pushToast({
      title: 'Demo Data Reset',
      message: 'Entry Gate demonstration records restored to initial defaults.',
      severity: 'info',
    })
  }, [actorName, pushToast, ensurePermission])

  const value = useMemo(
    () => ({
      ...state,
      createVisitor,
      updateVisitor,
      approveVisitor,
      rejectVisitor,
      generateVisitorPass,
      checkInVisitor,
      checkOutVisitor,
      createVehicle,
      updateVehicle,
      saveVehicleInspection,
      checkInVehicle,
      checkOutVehicle,
      createMaterial,
      updateMaterial,
      advanceIncomingMaterial,
      clearOutgoingDispatch,
      createGatePass,
      approveGatePass,
      rejectGatePass,
      markGatePassMovement,
      markVendorHandedOff,
      resetAllDemoData,
    }),
    [
      state,
      createVisitor,
      updateVisitor,
      approveVisitor,
      rejectVisitor,
      generateVisitorPass,
      checkInVisitor,
      checkOutVisitor,
      createVehicle,
      updateVehicle,
      saveVehicleInspection,
      checkInVehicle,
      checkOutVehicle,
      createMaterial,
      updateMaterial,
      advanceIncomingMaterial,
      clearOutgoingDispatch,
      createGatePass,
      approveGatePass,
      rejectGatePass,
      markGatePassMovement,
      markVendorHandedOff,
      resetAllDemoData,
    ]
  )

  return (
    <EntryGateContext.Provider value={value}>
      {children}
    </EntryGateContext.Provider>
  )
}
