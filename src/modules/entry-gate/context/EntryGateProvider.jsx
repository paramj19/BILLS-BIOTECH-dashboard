import { useCallback, useEffect, useMemo, useState } from 'react'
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

  const appendActivity = useCallback(
    (list, category, action, summary) =>
      [
        {
          id: `eg-act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: nowIso(),
          category,
          action,
          summary,
          actor: actorName,
        },
        ...list,
      ].slice(0, 80),
    [actorName]
  )

  // --- VISITOR WORKFLOW ---
  const createVisitor = useCallback(
    (payload, submitForApproval = true) => {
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

      setState((prev) => ({
        ...prev,
        visitors: [created, ...prev.visitors],
        activities: appendActivity(
          prev.activities,
          'Visitor',
          submitForApproval ? 'Submitted for Approval' : 'Draft Saved',
          `${created.name} (${created.company}) — ${created.department}.`
        ),
      }))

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
    [state.visitors, appendActivity, addNotification, pushToast]
  )

  const updateVisitor = useCallback(
    (id, payload, submitForApproval = null) => {
      setState((prev) => ({
        ...prev,
        visitors: prev.visitors.map((visitor) => {
          if (visitor.id !== id) return visitor
          const nextStatus =
            submitForApproval === true ? VISITOR_STATUS.PENDING : visitor.status
          return {
            ...visitor,
            ...payload,
            // Preserve immutable identity, approval, and timestamp fields.
            id: visitor.id,
            passNumber: visitor.passNumber,
            expectedArrival: visitor.expectedArrival,
            entryTime: visitor.entryTime,
            exitTime: visitor.exitTime,
            hostApprovalBy: visitor.hostApprovalBy,
            hostApprovalAt: visitor.hostApprovalAt,
            createdAt: visitor.createdAt,
            status: nextStatus,
            rejectionReason:
              submitForApproval === true ? '' : visitor.rejectionReason,
            updatedAt: nowIso(),
          }
        }),
        activities: appendActivity(
          prev.activities,
          'Visitor',
          submitForApproval ? 'Resubmitted for Approval' : 'Visitor Updated',
          `Updated visitor record ${id}.`
        ),
      }))
      pushToast({
        title: submitForApproval ? 'Submitted for Host Approval' : 'Visitor Updated',
        message: `Record ${id} saved successfully.`,
        severity: 'success',
      })
    },
    [appendActivity, pushToast]
  )

  const approveVisitor = useCallback(
    (id) => {
      const timestamp = nowIso()
      setState((prev) => {
        const target = prev.visitors.find((v) => v.id === id)
        if (!target) return prev
        return {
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
          activities: appendActivity(
            prev.activities,
            'Visitor',
            'Host Approved',
            `${target.name} approved by host ${target.hostName || actorName}.`
          ),
        }
      })
      pushToast({
        title: 'Host Approval Recorded',
        message: `Visitor ${id} is now Approved and eligible for a Gate Pass.`,
        severity: 'success',
      })
    },
    [actorName, appendActivity, pushToast]
  )

  const rejectVisitor = useCallback(
    (id, reason) => {
      const timestamp = nowIso()
      setState((prev) => {
        const target = prev.visitors.find((v) => v.id === id)
        if (!target) return prev
        return {
          ...prev,
          visitors: prev.visitors.map((v) =>
            v.id === id
              ? {
                  ...v,
                  status: VISITOR_STATUS.REJECTED,
                  hostApprovalBy: actorName,
                  hostApprovalAt: timestamp,
                  rejectionReason: reason.trim(),
                  updatedAt: timestamp,
                }
              : v
          ),
          activities: appendActivity(
            prev.activities,
            'Visitor',
            'Visitor Rejected',
            `${target.name} rejected: ${reason.trim()}`
          ),
        }
      })
      pushToast({
        title: 'Visitor Request Rejected',
        message: 'Rejection reason recorded in audit history.',
        severity: 'warning',
      })
    },
    [actorName, appendActivity, pushToast]
  )

  const generateVisitorPass = useCallback(
    (visitorId) => {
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

      setState((prev) => ({
        ...prev,
        visitors: prev.visitors.map((v) =>
          v.id === visitorId ? { ...v, passNumber, updatedAt: timestamp } : v
        ),
        gatePasses: [generatedPass, ...prev.gatePasses],
        activities: appendActivity(
          prev.activities,
          'Gate Pass',
          'Visitor Pass Generated',
          `Issued ${passNumber} for ${visitor.name}.`
        ),
      }))

      pushToast({
        title: 'Visitor Pass Ready',
        message: `Pass ${generatedPass.passNumber} created and available in Gate Passes.`,
        severity: 'success',
      })
      return generatedPass
    },
    [state.visitors, state.gatePasses, actorName, appendActivity, pushToast]
  )

  const checkInVisitor = useCallback(
    (id) => {
      const timestamp = nowIso()
      setState((prev) => {
        const visitor = prev.visitors.find((v) => v.id === id)
        if (!visitor) return prev
        return {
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
          activities: appendActivity(
            prev.activities,
            'Visitor',
            'Visitor Checked In',
            `${visitor.name} entered premises.`
          ),
        }
      })
      pushToast({
        title: 'Visitor Checked In',
        message: 'Actual entry timestamp recorded.',
        severity: 'success',
      })
    },
    [appendActivity, pushToast]
  )

  const checkOutVisitor = useCallback(
    (id) => {
      const timestamp = nowIso()
      setState((prev) => {
        const visitor = prev.visitors.find((v) => v.id === id)
        if (!visitor) return prev
        return {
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
          activities: appendActivity(
            prev.activities,
            'Visitor',
            'Visitor Checked Out',
            `${visitor.name} exited premises.`
          ),
        }
      })
      pushToast({
        title: 'Visitor Checked Out',
        message: 'Exit timestamp recorded.',
        severity: 'info',
      })
    },
    [appendActivity, pushToast]
  )

  // --- VEHICLE WORKFLOW ---
  const createVehicle = useCallback(
    (payload) => {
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

      setState((prev) => ({
        ...prev,
        vehicles: [created, ...prev.vehicles],
        activities: appendActivity(
          prev.activities,
          'Vehicle',
          `${created.direction} Vehicle Registered`,
          `${created.registrationNumber} (${created.company}) arrived.`
        ),
      }))
      pushToast({
        title: 'Vehicle Registered',
        message: `${created.registrationNumber} logged as Pending Inspection.`,
        severity: 'success',
      })
      return created
    },
    [state.vehicles, appendActivity, pushToast]
  )

  const updateVehicle = useCallback(
    (id, payload) => {
      setState((prev) => ({
        ...prev,
        vehicles: prev.vehicles.map((v) =>
          v.id === id
            ? {
                ...v,
                ...payload,
                // Preserve immutable timestamps, inspection audit, and status.
                id: v.id,
                arrivalTime: v.arrivalTime,
                departureTime: v.departureTime,
                inspection: v.inspection,
                inspectedBy: v.inspectedBy,
                inspectedAt: v.inspectedAt,
                status: v.status,
                createdAt: v.createdAt,
                registrationNumber: payload.registrationNumber
                  ? payload.registrationNumber.trim().toUpperCase()
                  : v.registrationNumber,
                updatedAt: nowIso(),
              }
            : v
        ),
        activities: appendActivity(
          prev.activities,
          'Vehicle',
          'Vehicle Updated',
          `Updated details for ${id}.`
        ),
      }))
      pushToast({
        title: 'Vehicle Updated',
        message: `Changes saved for ${id}.`,
        severity: 'success',
      })
    },
    [appendActivity, pushToast]
  )

  const saveVehicleInspection = useCallback(
    (id, inspection, inspectionRemarks) => {
      const timestamp = nowIso()
      setState((prev) => ({
        ...prev,
        vehicles: prev.vehicles.map((v) => {
          if (v.id !== id) return v
          const nextStatus =
            v.status === VEHICLE_STATUS.PENDING_INSPECTION
              ? VEHICLE_STATUS.INSPECTED
              : v.status
          return {
            ...v,
            inspection,
            inspectionRemarks: inspectionRemarks?.trim() || '',
            inspectedBy: actorName,
            inspectedAt: timestamp,
            status: nextStatus,
            updatedAt: timestamp,
          }
        }),
        activities: appendActivity(
          prev.activities,
          'Vehicle',
          'Inspection Recorded',
          `Completed gate inspection checklist for ${id}.`
        ),
      }))
      pushToast({
        title: 'Inspection Saved',
        message: 'Checklist results recorded and vehicle marked Inspected.',
        severity: 'success',
      })
    },
    [actorName, appendActivity, pushToast]
  )

  const checkInVehicle = useCallback(
    (id) => {
      const timestamp = nowIso()
      setState((prev) => {
        const target = prev.vehicles.find((v) => v.id === id)
        if (!target) return prev
        return {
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
          activities: appendActivity(
            prev.activities,
            'Vehicle',
            'Vehicle Checked In',
            `${target.registrationNumber} admitted into premises.`
          ),
        }
      })
      pushToast({
        title: 'Vehicle Checked In',
        message: 'Vehicle is now marked Inside Premises.',
        severity: 'success',
      })
    },
    [appendActivity, pushToast]
  )

  const checkOutVehicle = useCallback(
    (id) => {
      const timestamp = nowIso()
      setState((prev) => {
        const target = prev.vehicles.find((v) => v.id === id)
        if (!target) return prev
        return {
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
          activities: appendActivity(
            prev.activities,
            'Vehicle',
            'Vehicle Checked Out',
            `${target.registrationNumber} exited plant gate.`
          ),
        }
      })
      pushToast({
        title: 'Vehicle Checked Out',
        message: 'Departure timestamp recorded.',
        severity: 'info',
      })
    },
    [appendActivity, pushToast]
  )

  // --- MATERIAL MOVEMENT WORKFLOW ---
  const createMaterial = useCallback(
    (payload) => {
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

      setState((prev) => ({
        ...prev,
        materials: [created, ...prev.materials],
        activities: appendActivity(
          prev.activities,
          'Material',
          isIncoming ? 'Incoming Material Logged' : 'Outgoing Dispatch Logged',
          isIncoming
            ? `${created.poNumber} from ${created.supplierName} (${created.packageCount}). Warehouse notified.`
            : `${created.dispatchRef} for ${created.customerName} (${created.qaStatus === QA_STATUS.PENDING ? 'QA Pending' : 'Ready'}).`
        ),
      }))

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
    [state.materials, appendActivity, addNotification, pushToast]
  )

  const updateMaterial = useCallback(
    (id, payload) => {
      setState((prev) => ({
        ...prev,
        materials: prev.materials.map((m) =>
          m.id === id
            ? {
                ...m,
                ...payload,
                // Preserve immutable timestamps, QA approval audit, and status.
                id: m.id,
                direction: m.direction,
                category: m.category,
                arrivalTime: m.arrivalTime,
                departureTime: m.departureTime,
                qaStatus: m.qaStatus,
                qaVerifiedBy: m.qaVerifiedBy,
                qaVerifiedAt: m.qaVerifiedAt,
                qaRejectionReason: m.qaRejectionReason,
                status: m.status,
                createdAt: m.createdAt,
                vehicleNumber: payload.vehicleNumber
                  ? payload.vehicleNumber.trim().toUpperCase()
                  : m.vehicleNumber,
                updatedAt: nowIso(),
              }
            : m
        ),
        activities: appendActivity(
          prev.activities,
          'Material',
          'Material Record Updated',
          `Updated movement ${id}.`
        ),
      }))
      pushToast({
        title: 'Material Movement Updated',
        message: `Saved changes to ${id}.`,
        severity: 'success',
      })
    },
    [appendActivity, pushToast]
  )

  const recordMaterialQaDecision = useCallback(
    (id, decision, reason = '') => {
      if (!can(ENTRY_GATE_PERMISSIONS.QA_VERIFY)) {
        pushToast({
          title: 'QA Permission Required',
          message: 'Only authorised QA personnel can approve or hold finished-goods dispatch.',
          severity: 'danger',
        })
        return { ok: false, error: 'QA permission required.' }
      }
      const timestamp = nowIso()
      const approved = decision === QA_STATUS.APPROVED
      setState((prev) => {
        const target = prev.materials.find((m) => m.id === id)
        if (!target) return prev
        return {
          ...prev,
          materials: prev.materials.map((m) =>
            m.id === id
              ? {
                  ...m,
                  qaStatus: approved ? QA_STATUS.APPROVED : QA_STATUS.REJECTED,
                  qaVerifiedBy: actorName,
                  qaVerifiedAt: timestamp,
                  qaRejectionReason: approved ? '' : reason.trim(),
                  status: approved
                    ? MATERIAL_STATUS.READY_FOR_DISPATCH
                    : MATERIAL_STATUS.QA_REJECTED,
                  updatedAt: timestamp,
                }
              : m
          ),
          activities: appendActivity(
            prev.activities,
            'Material',
            approved ? 'QA Approved Dispatch' : 'QA Held Dispatch',
            approved
              ? `${target.dispatchRef} cleared by QA (${actorName}).`
              : `${target.dispatchRef} held by QA: ${reason.trim()}`
          ),
        }
      })
      addNotification({
        title: approved
          ? 'Dispatch QA Verification Approved'
          : 'Dispatch Held by QA',
        message: approved
          ? `Outgoing record ${id} is cleared for gate dispatch by QA.`
          : `Outgoing record ${id} held by QA: ${reason.trim()}`,
        sourceModule: 'Quality Assurance (QA)',
        targetDepartment: 'Security Office',
        severity: approved ? 'success' : 'danger',
      })
      return { ok: true }
    },
    [can, actorName, appendActivity, addNotification, pushToast]
  )

  const advanceIncomingMaterial = useCallback(
    (id, nextStatus) => {
      const timestamp = nowIso()
      setState((prev) => ({
        ...prev,
        materials: prev.materials.map((m) =>
          m.id === id
            ? {
                ...m,
                status: nextStatus,
                departureTime:
                  nextStatus === MATERIAL_STATUS.EXITED ? timestamp : m.departureTime,
                updatedAt: timestamp,
              }
            : m
        ),
        activities: appendActivity(
          prev.activities,
          'Material',
          'Incoming Status Updated',
          `${id} marked ${nextStatus}.`
        ),
      }))
      pushToast({
        title: 'Incoming Status Updated',
        message: `Record ${id} moved to ${nextStatus}.`,
        severity: 'success',
      })
    },
    [appendActivity, pushToast]
  )

  const clearOutgoingDispatch = useCallback(
    (id) => {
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
        activities: appendActivity(
          prev.activities,
          'Material',
          'Dispatch Cleared',
          `${target.dispatchRef} cleared for exit at Main Gate.`
        ),
      }))
      pushToast({
        title: 'Dispatch Cleared & Logged',
        message: `Exit timestamp recorded for ${target.dispatchRef}.`,
        severity: 'success',
      })
      return { ok: true }
    },
    [state.materials, appendActivity, pushToast]
  )

  // --- GATE PASSES WORKFLOW ---
  const createGatePass = useCallback(
    (payload) => {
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

      setState((prev) => ({
        ...prev,
        gatePasses: [created, ...prev.gatePasses],
        activities: appendActivity(
          prev.activities,
          'Gate Pass',
          `${created.passType} Pass Created`,
          `${passNumber} drafted for ${created.personName}.`
        ),
      }))
      pushToast({
        title: 'Gate Pass Created',
        message: `${created.passNumber} awaiting approval.`,
        severity: 'success',
      })
      return created
    },
    [state.gatePasses, appendActivity, pushToast]
  )

  const approveGatePass = useCallback(
    (passNumber) => {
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
        activities: appendActivity(
          prev.activities,
          'Gate Pass',
          'Pass Approved',
          `${passNumber} approved by ${actorName}.`
        ),
      }))
      pushToast({
        title: 'Gate Pass Approved',
        message: `${passNumber} is ready to print and use.`,
        severity: 'success',
      })
    },
    [actorName, appendActivity, pushToast]
  )

  const rejectGatePass = useCallback(
    (passNumber, reason) => {
      setState((prev) => ({
        ...prev,
        gatePasses: prev.gatePasses.map((p) =>
          p.passNumber === passNumber
            ? {
                ...p,
                status: GATE_PASS_STATUS.REJECTED,
                approvedBy: actorName,
                rejectionReason: reason.trim(),
              }
            : p
        ),
        activities: appendActivity(
          prev.activities,
          'Gate Pass',
          'Pass Rejected',
          `${passNumber} rejected: ${reason.trim()}`
        ),
      }))
      pushToast({
        title: 'Gate Pass Rejected',
        message: 'Reason recorded.',
        severity: 'warning',
      })
    },
    [actorName, appendActivity, pushToast]
  )

  const markGatePassMovement = useCallback(
    (passNumber, action) => {
      const timestamp = nowIso()
      setState((prev) => {
        const target = prev.gatePasses.find((p) => p.passNumber === passNumber)
        if (!target) return prev
        const isEntry = action === 'in'
        return {
          ...prev,
          gatePasses: prev.gatePasses.map((p) => {
            if (p.passNumber !== passNumber) return p
            return {
              ...p,
              entryTime: isEntry ? timestamp : p.entryTime,
              exitTime: !isEntry ? timestamp : p.exitTime,
              status: isEntry ? GATE_PASS_STATUS.ACTIVE : GATE_PASS_STATUS.CLOSED,
            }
          }),
          activities: appendActivity(
            prev.activities,
            'Gate Pass',
            isEntry ? 'Pass Checked In' : 'Pass Checked Out',
            `${passNumber} (${target.personName}) marked ${isEntry ? 'inside' : 'checked out'}.`
          ),
        }
      })
      pushToast({
        title: action === 'in' ? 'Checked In' : 'Checked Out',
        message: `Timestamp saved on ${passNumber}.`,
        severity: 'success',
      })
    },
    [appendActivity, pushToast]
  )

  const markVendorHandedOff = useCallback(
    (passNumber) => {
      const timestamp = nowIso()
      setState((prev) => ({
        ...prev,
        gatePasses: prev.gatePasses.map((p) =>
          p.passNumber === passNumber
            ? { ...p, handedOffAt: timestamp, handedOffBy: actorName }
            : p
        ),
        activities: appendActivity(
          prev.activities,
          'Gate Pass',
          'Vendor Handed Off',
          `${passNumber} handed off to host department.`
        ),
      }))
      pushToast({
        title: 'Vendor Handoff Recorded',
        message: `Timestamp recorded for ${passNumber}.`,
        severity: 'success',
      })
    },
    [actorName, appendActivity, pushToast]
  )

  const resetAllDemoData = useCallback(() => {
    const fresh = resetEntryGateState()
    setState(fresh)
    pushToast({
      title: 'Demo Data Reset',
      message: 'Entry Gate demonstration records restored to initial defaults.',
      severity: 'info',
    })
  }, [pushToast])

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
      recordMaterialQaDecision,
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
      recordMaterialQaDecision,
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
