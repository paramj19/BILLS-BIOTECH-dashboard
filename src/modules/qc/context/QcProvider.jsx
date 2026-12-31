import { useCallback, useEffect, useMemo, useState } from 'react'
import { appendAuditEntry, diffRecordChanges } from '../../../core/audit/auditLogService'
import { useAuth } from '../../../core/auth/useAuth'
import { useNotifications } from '../../../core/notifications/useNotifications'
import { usePermission } from '../../../core/permissions/usePermission'
import { getQaCoaStatusForDecision } from '../../qa/services/qaReader'
import { QC_PERMISSIONS } from '../permissions'
import {
  getWarehouseQcHandovers,
  syncQcOutcomeToWarehouse,
} from '../../warehouse'
import { loadQcState, resetQcState, saveQcState } from '../services/qcStorage'
import {
  DECISION_OUTCOMES,
  MAX_RETESTS,
  REQUEST_STATUS,
  SAMPLE_SOURCES,
  SAMPLING_STATUS,
  TEST_STATUS,
} from '../utils/constants'
import { generateQcId, nowIso } from '../utils/formatters'
import {
  evaluateTestEditLock,
  validateQcDecisionInput,
  validateSecondPersonReview,
} from '../utils/qcRules'
import { QcContext } from './QcContext'

/**
 * Self-contained Quality Control (QC) module state & business logic.
 * - Reads incoming testing handovers from Warehouse via `getWarehouseQcHandovers`.
 * - Syncs lifecycle progress and final QC decisions back via `syncQcOutcomeToWarehouse`.
 * - Persists independently under `bbms:qc:state_v1`.
 */
export function QcProvider({ children }) {
  const { user } = useAuth()
  const { can } = usePermission()
  const { addNotification, pushToast } = useNotifications()
  const [state, setState] = useState(() => loadQcState())
  const [warehouseHandovers, setWarehouseHandovers] = useState(() =>
    getWarehouseQcHandovers()
  )

  useEffect(() => {
    saveQcState(state)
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

  const refreshWarehouseHandovers = useCallback(() => {
    setWarehouseHandovers(getWarehouseQcHandovers())
  }, [])

  const actorName = user?.name || 'QC Analyst'

  // PURE helper — never triggers localStorage or audit side effects inside setState updaters.
  const appendActivity = useCallback(
    (list, category, action, summary, timestamp = nowIso()) => [
      {
        id: `qc-act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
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

  // Unclaimed Warehouse QC handovers ready to be imported into QC Testing Requests.
  const incomingWarehouseRequests = useMemo(() => {
    const claimedIds = new Set(
      state.testingRequests
        .map((r) => r.warehouseHandoverId)
        .filter(Boolean)
    )
    return warehouseHandovers.filter(
      (wh) => !claimedIds.has(wh.warehouseHandoverId)
    )
  }, [warehouseHandovers, state.testingRequests])

  // --- TESTING REQUESTS ---
  const importWarehouseRequest = useCallback(
    (handover) => {
      if (!ensurePermission(QC_PERMISSIONS.MANAGE_REQUESTS, 'receive QC requests')) return null
      const exists = state.testingRequests.some(
        (r) =>
          r.warehouseHandoverId === handover.warehouseHandoverId &&
          r.status !== REQUEST_STATUS.REQUEST_REJECTED
      )
      if (exists) {
        pushToast({
          title: 'Duplicate Request Blocked',
          message: `Handover ${handover.warehouseHandoverId} is already in QC.`,
          severity: 'warning',
        })
        return null
      }

      // Policy: QC NEVER generates an A.R. Number — it must come from confirmed Warehouse inward.
      const inheritedAr = String(handover.arNumber || '').trim()
      if (!inheritedAr) {
        pushToast({
          title: 'A.R. Number Required from Warehouse',
          message: `Warehouse must confirm inward receipt for ${handover.warehouseHandoverId} to assign an A.R. Number before QC intake.`,
          severity: 'warning',
        })
        return null
      }

      const id = generateQcId('QCR', state.testingRequests)
      const timestamp = nowIso()
      const dueDate = new Date(Date.now() + 48 * 3600 * 1000).toISOString()

      const created = {
        id,
        arNumber: inheritedAr,
        dueDate,
        sourceType: SAMPLE_SOURCES.WAREHOUSE_INCOMING,
        sourceRef: handover.warehouseHandoverId,
        retestAttempt: 0,
        reviewedBy: '',
        reviewedAt: null,
        reviewRemark: '',
        reviewHistory: [],
        warehouseHandoverId: handover.warehouseHandoverId,
        quarantineId: handover.quarantineId,
        inwardId: handover.inwardId,
        grnNumber: handover.grnNumber || '',
        containerCount: handover.containerCount || 1,
        mfgDate: handover.mfgDate || '',
        expiryDate: handover.expiryDate || '',
        retestDate: handover.retestDate || '',
        poNumber: handover.poNumber,
        materialName: handover.materialName,
        materialCode: handover.materialCode,
        supplierName: handover.supplierName,
        batchNumber: handover.batchNumber || '',
        receivedQty: handover.receivedQty,
        unit: handover.unit,
        requestDate: handover.requestDate || timestamp,
        requestedBy: handover.requestedBy,
        remarks: handover.remarks || '',
        isFollowUp: false,
        parentRequestId: '',
        status: REQUEST_STATUS.PENDING,
        acceptedBy: '',
        acceptedAt: null,
        requestRejectionReason: '',
        updatedAt: timestamp,
      }

      const summary = `${created.arNumber} received from Warehouse handover ${handover.warehouseHandoverId}.`
      setState((prev) => ({
        ...prev,
        testingRequests: [created, ...prev.testingRequests],
        activities: appendActivity(prev.activities, 'Request', 'Request Received from Warehouse', summary, timestamp),
      }))
      appendAuditEntry({
        module: 'QC',
        entity: 'QcRequest',
        recordId: created.id,
        action: 'Request Received from Warehouse',
        actor: actorName,
        summary,
        changes: [
          { field: 'status', before: '', after: created.status },
          { field: 'arNumber', before: '', after: created.arNumber },
        ],
        timestamp,
      })

      pushToast({
        title: 'Testing Request Received',
        message: `${created.arNumber} added to QC queue.`,
        severity: 'success',
      })
      return created
    },
    [state.testingRequests, actorName, appendActivity, pushToast, ensurePermission]
  )

  const acceptTestingRequest = useCallback(
    (requestId) => {
      if (!ensurePermission(QC_PERMISSIONS.MANAGE_REQUESTS, 'accept QC requests')) return
      const req = state.testingRequests.find((r) => r.id === requestId)
      if (!req) return
      const timestamp = nowIso()
      const summary = `${requestId} (${req.arNumber || req.batchNumber}) accepted by ${actorName}.`

      setState((prev) => ({
        ...prev,
        testingRequests: prev.testingRequests.map((r) =>
          r.id === requestId
            ? {
                ...r,
                status: REQUEST_STATUS.ACCEPTED,
                acceptedBy: actorName,
                acceptedAt: timestamp,
                updatedAt: timestamp,
              }
            : r
        ),
        activities: appendActivity(prev.activities, 'Request', 'Request Accepted', summary, timestamp),
      }))
      appendAuditEntry({
        module: 'QC',
        entity: 'QcRequest',
        recordId: requestId,
        action: 'Request Accepted',
        actor: actorName,
        summary,
        changes: [{ field: 'status', before: req.status, after: REQUEST_STATUS.ACCEPTED }],
        timestamp,
      })

      syncQcOutcomeToWarehouse({
        warehouseHandoverId: req.warehouseHandoverId,
        quarantineId: req.quarantineId,
        inwardId: req.inwardId,
        qcRequestId: req.id,
        arNumber: req.arNumber,
        outcomeStatus: 'Accepted',
        decidedBy: actorName,
      })

      pushToast({
        title: 'Request Accepted',
        message: `${requestId} is ready to schedule sampling.`,
        severity: 'success',
      })
    },
    [state.testingRequests, actorName, appendActivity, pushToast, ensurePermission]
  )

  const rejectTestingRequest = useCallback(
    (requestId, reason) => {
      if (!ensurePermission(QC_PERMISSIONS.MANAGE_REQUESTS, 'reject QC requests')) return
      const req = state.testingRequests.find((r) => r.id === requestId)
      if (!req) return
      const cleanReason = reason.trim()
      const timestamp = nowIso()
      const summary = `${requestId} rejected: ${cleanReason}`

      setState((prev) => ({
        ...prev,
        testingRequests: prev.testingRequests.map((r) =>
          r.id === requestId
            ? {
                ...r,
                status: REQUEST_STATUS.REQUEST_REJECTED,
                acceptedBy: actorName,
                acceptedAt: timestamp,
                requestRejectionReason: cleanReason,
                updatedAt: timestamp,
              }
            : r
        ),
        activities: appendActivity(prev.activities, 'Request', 'Request Rejected', summary, timestamp),
      }))
      appendAuditEntry({
        module: 'QC',
        entity: 'QcRequest',
        recordId: requestId,
        action: 'Request Rejected',
        actor: actorName,
        reason: cleanReason,
        summary,
        changes: [
          { field: 'status', before: req.status, after: REQUEST_STATUS.REQUEST_REJECTED },
          { field: 'requestRejectionReason', before: req.requestRejectionReason || '', after: cleanReason },
        ],
        timestamp,
      })

      syncQcOutcomeToWarehouse({
        warehouseHandoverId: req.warehouseHandoverId,
        quarantineId: req.quarantineId,
        inwardId: req.inwardId,
        qcRequestId: req.id,
        arNumber: req.arNumber,
        outcomeStatus: 'Request Rejected',
        decidedBy: actorName,
        rejectionReason: cleanReason,
      })

      addNotification({
        title: 'QC Testing Request Rejected',
        message: `${requestId} (${req.arNumber || req.batchNumber}) returned to Warehouse: ${cleanReason}`,
        sourceModule: 'Quality Control (QC)',
        targetDepartment: 'Warehouse',
        severity: 'warning',
      })
    },
    [state.testingRequests, actorName, appendActivity, addNotification, ensurePermission]
  )

  // --- SAMPLING MANAGEMENT ---
  const scheduleSampling = useCallback(
    (requestId, payload) => {
      if (!ensurePermission(QC_PERMISSIONS.SAMPLING, 'schedule sampling')) return null
      const req = state.testingRequests.find((r) => r.id === requestId)
      if (!req) return null

      const existing = state.samples.find((s) => s.qcRequestId === requestId)
      if (existing) {
        pushToast({
          title: 'Sampling Already Exists',
          message: `Sample ${existing.id} is already linked to ${requestId}.`,
          severity: 'warning',
        })
        return existing
      }

      const id = generateQcId('SMP', state.samples)
      const timestamp = nowIso()
      const created = {
        id,
        qcRequestId: requestId,
        arNumber: req.arNumber || '',
        sampleIdentificationNo: `${req.arNumber || requestId}-S${state.samples.filter((s) => s.qcRequestId === requestId).length + 1}`,
        materialName: req.materialName,
        materialCode: req.materialCode,
        batchNumber: req.batchNumber || '',
        supplierName: req.supplierName,
        scheduledDate: timestamp,
        samplingDate: null,
        sampledBy: '',
        sampleQty: Number(payload.sampleQty) || 0,
        unit: payload.unit,
        samplingLocation: payload.samplingLocation,
        remarks: payload.remarks?.trim() || '',
        status: SAMPLING_STATUS.SCHEDULED,
        history: [{ status: SAMPLING_STATUS.SCHEDULED, at: timestamp, by: actorName }],
      }

      const summary = `${id} scheduled for ${req.materialName} (${req.arNumber || req.batchNumber}).`
      setState((prev) => ({
        ...prev,
        samples: [created, ...prev.samples],
        testingRequests: prev.testingRequests.map((r) =>
          r.id === requestId
            ? { ...r, status: REQUEST_STATUS.SAMPLING_SCHEDULED, updatedAt: timestamp }
            : r
        ),
        activities: appendActivity(prev.activities, 'Sampling', 'Sampling Scheduled', summary, timestamp),
      }))
      appendAuditEntry({
        module: 'QC',
        entity: 'Sample',
        recordId: id,
        action: 'Sampling Scheduled',
        actor: actorName,
        reason: created.remarks,
        summary,
        changes: [
          { field: 'status', before: '', after: SAMPLING_STATUS.SCHEDULED },
          { field: 'sampleQty', before: null, after: created.sampleQty },
        ],
        timestamp,
      })

      syncQcOutcomeToWarehouse({
        warehouseHandoverId: req.warehouseHandoverId,
        quarantineId: req.quarantineId,
        inwardId: req.inwardId,
        qcRequestId: req.id,
        arNumber: req.arNumber,
        outcomeStatus: 'Sampling Scheduled',
        decidedBy: actorName,
      })

      pushToast({
        title: 'Sampling Scheduled',
        message: `${id} created and linked to ${requestId}.`,
        severity: 'success',
      })
      return created
    },
    [state.testingRequests, state.samples, actorName, appendActivity, pushToast, ensurePermission]
  )

  const updateSampleStatus = useCallback(
    (sampleId, nextStatus, extra = {}) => {
      if (!ensurePermission(QC_PERMISSIONS.SAMPLING, 'update sampling status')) return
      const sample = state.samples.find((s) => s.id === sampleId)
      if (!sample) return
      const req = state.testingRequests.find((r) => r.id === sample.qcRequestId)
      const timestamp = nowIso()
      const summary = `${sampleId} (${sample.arNumber || sample.batchNumber}) marked ${nextStatus}.`

      setState((prev) => ({
        ...prev,
        samples: prev.samples.map((s) =>
          s.id === sampleId
            ? {
                ...s,
                ...extra,
                id: s.id,
                qcRequestId: s.qcRequestId,
                status: nextStatus,
                samplingDate:
                  nextStatus === SAMPLING_STATUS.COLLECTED ||
                  nextStatus === SAMPLING_STATUS.COMPLETED
                    ? s.samplingDate || timestamp
                    : s.samplingDate,
                sampledBy:
                  nextStatus === SAMPLING_STATUS.COLLECTED ||
                  nextStatus === SAMPLING_STATUS.COMPLETED
                    ? s.sampledBy || actorName
                    : s.sampledBy,
                history: [...(s.history ?? []), { status: nextStatus, at: timestamp, by: actorName }],
              }
            : s
        ),
        testingRequests: prev.testingRequests.map((r) =>
          r.id === sample.qcRequestId
            ? {
                ...r,
                status:
                  nextStatus === SAMPLING_STATUS.COLLECTED ||
                  nextStatus === SAMPLING_STATUS.COMPLETED
                    ? REQUEST_STATUS.SAMPLE_COLLECTED
                    : r.status,
                updatedAt: timestamp,
              }
            : r
        ),
        activities: appendActivity(prev.activities, 'Sampling', nextStatus, summary, timestamp),
      }))
      appendAuditEntry({
        module: 'QC',
        entity: 'Sample',
        recordId: sampleId,
        action: nextStatus,
        actor: actorName,
        summary,
        changes: [{ field: 'status', before: sample.status, after: nextStatus }],
        timestamp,
      })

      if (req) {
        syncQcOutcomeToWarehouse({
          warehouseHandoverId: req.warehouseHandoverId,
          quarantineId: req.quarantineId,
          inwardId: req.inwardId,
          qcRequestId: req.id,
          arNumber: req.arNumber,
          outcomeStatus: nextStatus,
          decidedBy: actorName,
        })
      }

      pushToast({
        title: nextStatus,
        message: `Sample ${sampleId} updated.`,
        severity: 'success',
      })
    },
    [state.samples, state.testingRequests, actorName, appendActivity, pushToast, ensurePermission]
  )

  const getTestLockState = useCallback(
    (qcRequestId) => {
      const req = state.testingRequests.find((r) => r.id === qcRequestId)
      const relatedDecision = state.decisions.find((d) => d.qcRequestId === qcRequestId)
      const qaCoaStatus = relatedDecision ? getQaCoaStatusForDecision(relatedDecision.id) : null
      return evaluateTestEditLock({
        request: req,
        decisions: state.decisions,
        qaCoaStatus,
      })
    },
    [state.testingRequests, state.decisions]
  )

  // --- TESTING & RESULTS ---
  const createTestRecord = useCallback(
    (payload) => {
      if (!ensurePermission(QC_PERMISSIONS.TESTING, 'record QC test results')) {
        return { ok: false, error: 'Permission required to record QC test results.' }
      }
      const sample = state.samples.find((s) => s.id === payload.sampleId)
      if (!sample) return { ok: false, error: 'Sample not found.' }

      const lock = getTestLockState(sample.qcRequestId)
      if (lock.locked) {
        pushToast({ title: 'Test Entry Locked', message: lock.reason, severity: 'danger' })
        return { ok: false, error: lock.reason }
      }

      const id = generateQcId('TST', state.testRecords)
      const timestamp = nowIso()

      const causeTag =
        payload.causeTag && payload.causeTag.category
          ? {
              category: payload.causeTag.category,
              classification: payload.causeTag.classification || 'Suspected',
              remarks: payload.causeTag.remarks?.trim() || '',
              taggedBy: actorName,
              taggedAt: timestamp,
            }
          : null

      const created = {
        id,
        qcRequestId: sample.qcRequestId,
        arNumber: sample.arNumber || '',
        sampleId: sample.id,
        materialName: sample.materialName,
        batchNumber: sample.batchNumber,
        track: payload.track || 'Chemistry',
        testName: payload.testName.trim(),
        testDate: timestamp,
        analyst: actorName,
        observation: payload.observation?.trim() || '',
        result: payload.result?.trim() || '',
        unit: payload.unit?.trim() || '',
        remarks: payload.remarks?.trim() || '',
        attachmentName: payload.attachmentName?.trim() || '',
        causeTag,
        causeHistory: causeTag ? [causeTag] : [],
        editHistory: [],
        status: payload.status || TEST_STATUS.IN_PROGRESS,
        updatedAt: timestamp,
      }

      const req = state.testingRequests.find((r) => r.id === sample.qcRequestId)

      const summary = `${id}: ${created.testName} (${created.status}) for ${sample.arNumber || sample.batchNumber || sample.id}.`
      setState((prev) => ({
        ...prev,
        testRecords: [created, ...prev.testRecords],
        testingRequests: prev.testingRequests.map((r) =>
          r.id === sample.qcRequestId &&
          ![REQUEST_STATUS.APPROVED, REQUEST_STATUS.REJECTED, REQUEST_STATUS.ON_HOLD].includes(
            r.status
          )
            ? { ...r, status: REQUEST_STATUS.IN_TESTING, updatedAt: timestamp }
            : r
        ),
        activities: appendActivity(prev.activities, 'Testing', 'Test Record Added', summary, timestamp),
      }))
      appendAuditEntry({
        module: 'QC',
        entity: 'TestRecord',
        recordId: id,
        action: 'Test Record Added',
        actor: actorName,
        reason: created.remarks || '',
        summary,
        changes: [
          { field: 'status', before: '', after: created.status },
          { field: 'testName', before: '', after: created.testName },
        ],
        timestamp,
      })

      if (req && ![REQUEST_STATUS.APPROVED, REQUEST_STATUS.REJECTED].includes(req.status)) {
        syncQcOutcomeToWarehouse({
          warehouseHandoverId: req.warehouseHandoverId,
          quarantineId: req.quarantineId,
          inwardId: req.inwardId,
          qcRequestId: req.id,
          arNumber: req.arNumber,
          outcomeStatus: 'In Testing',
          decidedBy: actorName,
        })
      }

      pushToast({
        title: created.status === TEST_STATUS.COMPLETED ? 'Test Result Saved' : 'Draft Test Saved',
        message: `${id} added to sample ${sample.id}.`,
        severity: 'success',
      })
      return { ok: true, record: created }
    },
    [state.samples, state.testRecords, state.testingRequests, getTestLockState, actorName, appendActivity, pushToast, ensurePermission]
  )

  const updateTestRecord = useCallback(
    (testId, payload) => {
      if (!ensurePermission(QC_PERMISSIONS.TESTING, 'edit QC test results')) {
        return { ok: false, error: 'Permission required to edit QC test results.' }
      }
      const existing = state.testRecords.find((t) => t.id === testId)
      if (!existing) return { ok: false, error: 'Test record not found.' }

      const lock = getTestLockState(existing.qcRequestId)
      if (lock.locked) {
        pushToast({ title: 'Edit Blocked', message: lock.reason, severity: 'danger' })
        return { ok: false, error: lock.reason }
      }

      const timestamp = nowIso()
      const { editReason = '', ...fieldPayload } = payload || {}
      const cleanReason = String(editReason || '').trim()

      let nextCauseTag = existing.causeTag || null
      let nextCauseHistory = Array.isArray(existing.causeHistory) ? existing.causeHistory : []
      if (fieldPayload.causeTag && fieldPayload.causeTag.category) {
        const incoming = {
          category: fieldPayload.causeTag.category,
          classification: fieldPayload.causeTag.classification || 'Suspected',
          remarks: fieldPayload.causeTag.remarks?.trim() || '',
          taggedBy: actorName,
          taggedAt: timestamp,
        }
        const changed =
          !nextCauseTag ||
          nextCauseTag.category !== incoming.category ||
          nextCauseTag.classification !== incoming.classification ||
          nextCauseTag.remarks !== incoming.remarks
        if (changed) {
          nextCauseTag = incoming
          nextCauseHistory = [incoming, ...nextCauseHistory]
        }
      }

      const nextRecord = {
        ...existing,
        ...fieldPayload,
        id: existing.id,
        qcRequestId: existing.qcRequestId,
        sampleId: existing.sampleId,
        testDate: existing.testDate,
        causeTag: nextCauseTag,
        causeHistory: nextCauseHistory,
        updatedAt: timestamp,
      }

      const changes = diffRecordChanges(existing, nextRecord, [
        'track',
        'testName',
        'observation',
        'result',
        'unit',
        'remarks',
        'attachmentName',
        'status',
      ])

      const nextEditHistory =
        changes.length > 0
          ? [
              {
                editedAt: timestamp,
                editedBy: actorName,
                reason: cleanReason,
                changes,
              },
              ...(Array.isArray(existing.editHistory) ? existing.editHistory : []),
            ]
          : Array.isArray(existing.editHistory)
          ? existing.editHistory
          : []

      nextRecord.editHistory = nextEditHistory

      const summary = `${testId} updated (${nextRecord.status})${changes.length > 0 ? ` — ${changes.length} field(s) changed` : ''}.`
      setState((prev) => ({
        ...prev,
        testRecords: prev.testRecords.map((t) => (t.id === testId ? nextRecord : t)),
        activities: appendActivity(prev.activities, 'Testing', 'Test Record Updated', summary, timestamp),
      }))
      appendAuditEntry({
        module: 'QC',
        entity: 'TestRecord',
        recordId: testId,
        action: 'Test Record Updated',
        actor: actorName,
        reason: cleanReason,
        summary,
        changes,
        timestamp,
      })
      pushToast({
        title: 'Test Record Updated',
        message: `${testId} saved.`,
        severity: 'success',
      })
      return { ok: true, changes }
    },
    [state.testRecords, getTestLockState, actorName, appendActivity, pushToast, ensurePermission]
  )

  // --- QC DECISIONS ---
  const recordQcDecision = useCallback(
    ({
      qcRequestId,
      decision,
      releasedQty,
      retestDate = '',
      causeTag = null,
      remarks = '',
      rejectionReason = '',
    }) => {
      if (!ensurePermission(QC_PERMISSIONS.DECIDE, 'record QC decisions')) {
        return { ok: false, error: 'Permission required to record QC decisions.' }
      }
      const req = state.testingRequests.find((r) => r.id === qcRequestId)
      const relatedTests = state.testRecords.filter((t) => t.qcRequestId === qcRequestId)

      const validation = validateQcDecisionInput({
        request: req,
        relatedTests,
        decision,
        releasedQty,
        remarks,
        rejectionReason,
        actorName,
      })
      if (!validation.ok) return validation

      const currentAttempt = Number(req.retestAttempt || 0)
      const sample = state.samples.find((s) => s.qcRequestId === qcRequestId)
      const id = generateQcId('QCD', state.decisions)
      const timestamp = nowIso()

      const safeReleasedQty =
        decision === DECISION_OUTCOMES.APPROVED ? Number(releasedQty) : 0

      const savedCauseTag =
        decision !== DECISION_OUTCOMES.APPROVED && causeTag && causeTag.category
          ? {
              category: causeTag.category,
              classification: causeTag.classification || 'Suspected',
              remarks: causeTag.remarks?.trim() || '',
              taggedBy: actorName,
              taggedAt: timestamp,
            }
          : null

      const createdDecision = {
        id,
        qcRequestId: req.id,
        arNumber: req.arNumber || '',
        warehouseHandoverId: req.warehouseHandoverId,
        quarantineId: req.quarantineId,
        sampleId: sample?.id ?? '—',
        materialName: req.materialName,
        materialCode: req.materialCode,
        batchNumber: req.batchNumber,
        decision,
        releasedQty: safeReleasedQty,
        releasedUnit: req.unit || '',
        retestDate: decision === DECISION_OUTCOMES.APPROVED ? retestDate || '' : '',
        causeTag: savedCauseTag,
        causeHistory: savedCauseTag ? [savedCauseTag] : [],
        decidedBy: actorName,
        decisionDate: timestamp,
        remarks: remarks.trim(),
        rejectionReason: rejectionReason.trim(),
      }

      const reqStatusMap = {
        [DECISION_OUTCOMES.APPROVED]: REQUEST_STATUS.APPROVED,
        [DECISION_OUTCOMES.REJECTED]: REQUEST_STATUS.REJECTED,
        [DECISION_OUTCOMES.ON_HOLD]: REQUEST_STATUS.ON_HOLD,
        [DECISION_OUTCOMES.FURTHER_TESTING]: REQUEST_STATUS.FURTHER_TESTING,
      }

      // If "Further Testing Required", spawn a linked follow-up QC request preserving all original records!
      let followUpRequest = null
      if (decision === DECISION_OUTCOMES.FURTHER_TESTING) {
        const followUpId = generateQcId('QCR', state.testingRequests)
        const nextAttempt = currentAttempt + 1
        followUpRequest = {
          ...req,
          id: followUpId,
          isFollowUp: true,
          parentRequestId: req.id,
          retestAttempt: nextAttempt,
          reviewedBy: '',
          reviewedAt: null,
          reviewRemark: '',
          reviewHistory: [],
          requestDate: timestamp,
          dueDate: new Date(Date.now() + 48 * 3600 * 1000).toISOString(),
          remarks: `Retest ${nextAttempt}/${MAX_RETESTS} from ${req.id}: ${remarks.trim()}`,
          status: REQUEST_STATUS.ACCEPTED,
          acceptedBy: actorName,
          acceptedAt: timestamp,
          requestRejectionReason: '',
          updatedAt: timestamp,
        }
      }

      const summary = followUpRequest
        ? `${id}: ${req.arNumber || req.batchNumber} marked ${decision}. Follow-up ${followUpRequest.id} created.`
        : `${id}: ${req.arNumber || req.batchNumber} marked ${decision}${decision === DECISION_OUTCOMES.APPROVED ? ` (${safeReleasedQty} ${req.unit})` : ''} — synced to Warehouse.`
      setState((prev) => ({
        ...prev,
        decisions: [createdDecision, ...prev.decisions],
        testingRequests: [
          ...(followUpRequest ? [followUpRequest] : []),
          ...prev.testingRequests.map((r) =>
            r.id === qcRequestId
              ? { ...r, status: reqStatusMap[decision], updatedAt: timestamp }
              : r
          ),
        ],
        activities: appendActivity(prev.activities, 'Decision', decision, summary, timestamp),
      }))
      appendAuditEntry({
        module: 'QC',
        entity: 'QcDecision',
        recordId: id,
        action: decision,
        actor: actorName,
        reason: decision === DECISION_OUTCOMES.REJECTED ? rejectionReason.trim() : remarks.trim(),
        summary,
        changes: [
          { field: 'status', before: req.status, after: reqStatusMap[decision] },
          { field: 'decision', before: '', after: decision },
          ...(decision === DECISION_OUTCOMES.APPROVED
            ? [{ field: 'releasedQty', before: 0, after: safeReleasedQty }]
            : []),
        ],
        timestamp,
      })

      // Sync final outcome + A.R. + released qty + retest date immediately back into Warehouse!
      syncQcOutcomeToWarehouse({
        warehouseHandoverId: req.warehouseHandoverId,
        quarantineId: req.quarantineId,
        inwardId: req.inwardId,
        qcRequestId: followUpRequest ? followUpRequest.id : req.id,
        arNumber: req.arNumber,
        outcomeStatus: decision,
        releasedQty: safeReleasedQty,
        releasedUnit: req.unit || '',
        retestDate: decision === DECISION_OUTCOMES.APPROVED ? retestDate || '' : '',
        decidedBy: actorName,
        remarks: remarks.trim(),
        rejectionReason: rejectionReason.trim(),
      })

      addNotification({
        title: `QC Decision: ${decision}`,
        message: `A.R. ${req.arNumber || req.id} (${req.materialName}) — ${
          decision === DECISION_OUTCOMES.APPROVED
            ? 'Synced to Warehouse. COA is now awaiting QA Authorisation.'
            : decision === DECISION_OUTCOMES.REJECTED
            ? `Rejected: ${rejectionReason.trim()}. Remains locked in Warehouse.`
            : `${remarks.trim()}. Stock remains unavailable for issue.`
        }`,
        sourceModule: 'Quality Control (QC)',
        targetDepartment: decision === DECISION_OUTCOMES.APPROVED ? 'Quality Assurance (QA)' : 'Warehouse',
        severity:
          decision === DECISION_OUTCOMES.APPROVED
            ? 'success'
            : decision === DECISION_OUTCOMES.REJECTED
            ? 'danger'
            : 'warning',
      })

      return { ok: true, decision: createdDecision, followUpRequest }
    },
    [state.testingRequests, state.testRecords, state.samples, state.decisions, actorName, appendActivity, addNotification, ensurePermission]
  )

  // --- SAMPLE RECEIPT CHECK (STEP 7) ---
  const recordSampleReceiptCheck = useCallback(
    (sampleId, checks, passed, reason = '') => {
      if (!ensurePermission(QC_PERMISSIONS.SAMPLING, 'perform sample receipt checks')) return
      const sample = state.samples.find((s) => s.id === sampleId)
      if (!sample) return
      const timestamp = nowIso()

      const cleanReason = reason.trim()
      const action = passed ? 'Sample Receipt OK' : 'Re-sample Requested'
      const summary = passed
        ? `${sampleId} passed receipt check.`
        : `${sampleId} rejected on receipt: ${cleanReason}`
      setState((prev) => ({
        ...prev,
        samples: prev.samples.map((s) =>
          s.id === sampleId
            ? {
                ...s,
                receiptChecks: checks,
                receiptStatus: passed ? 'Accepted' : 'Rejected — Re-sample Required',
                receiptCheckedBy: actorName,
                receiptCheckedAt: timestamp,
                receiptRemarks: cleanReason,
                status: passed ? s.status : SAMPLING_STATUS.SCHEDULED,
                history: [
                  ...(s.history ?? []),
                  {
                    status: passed ? 'Sample Accepted' : 'Receipt Rejected (Re-sample)',
                    at: timestamp,
                    by: actorName,
                  },
                ],
              }
            : s
        ),
        activities: appendActivity(prev.activities, 'Sampling', action, summary, timestamp),
      }))
      appendAuditEntry({
        module: 'QC',
        entity: 'Sample',
        recordId: sampleId,
        action,
        actor: actorName,
        reason: cleanReason,
        summary,
        changes: [
          {
            field: 'receiptStatus',
            before: sample.receiptStatus || '',
            after: passed ? 'Accepted' : 'Rejected — Re-sample Required',
          },
        ],
        timestamp,
      })
      pushToast({
        title: passed ? 'Sample Receipt Accepted' : 'Sample Returned for Re-sample',
        message: passed ? `${sampleId} cleared for testing.` : cleanReason,
        severity: passed ? 'success' : 'warning',
      })
    },
    [state.samples, actorName, appendActivity, pushToast, ensurePermission]
  )

  // --- SECOND-PERSON REVIEWER SIGN-OFF (INDEPENDENT REVIEW ENFORCED) ---
  const markRequestReviewed = useCallback(
    (qcRequestId, payload = {}) => {
      if (!ensurePermission(QC_PERMISSIONS.DECIDE, 'sign second-person reviews')) {
        return { ok: false, error: 'Permission required to sign second-person reviews.' }
      }
      const targetReq = state.testingRequests.find((r) => r.id === qcRequestId)
      if (!targetReq) {
        return { ok: false, error: 'QC Request not found.' }
      }
      const hasFinalDecision = state.decisions.some((d) => d.qcRequestId === qcRequestId)
      const isClosedStatus = [
        REQUEST_STATUS.APPROVED,
        REQUEST_STATUS.REJECTED,
        REQUEST_STATUS.ON_HOLD,
        REQUEST_STATUS.FURTHER_TESTING,
        REQUEST_STATUS.REQUEST_REJECTED,
      ].includes(targetReq.status)
      if (hasFinalDecision || isClosedStatus) {
        const error = 'Second-person review cannot be added or modified after a final QC decision has been recorded.'
        pushToast({ title: 'Review Locked', message: error, severity: 'danger' })
        return { ok: false, error }
      }
      const relatedTests = state.testRecords.filter((t) => t.qcRequestId === qcRequestId)
      const reviewerName =
        typeof payload === 'object' && payload.reviewerName ? payload.reviewerName : actorName
      const reviewRemark =
        typeof payload === 'string'
          ? payload
          : typeof payload === 'object'
          ? payload.reviewRemark || ''
          : ''

      const check = validateSecondPersonReview({
        reviewerName,
        relatedTests,
        reviewRemark,
      })
      if (!check.ok) {
        return check
      }

      const timestamp = nowIso()
      const cleanRemark = reviewRemark.trim()
      const reviewEntry = {
        reviewedBy: check.reviewer,
        reviewedAt: timestamp,
        reviewRemark: cleanRemark,
      }
      const summary = `${qcRequestId} verified by independent reviewer ${check.reviewer}.`

      setState((prev) => ({
        ...prev,
        testingRequests: prev.testingRequests.map((r) =>
          r.id === qcRequestId
            ? {
                ...r,
                reviewedBy: check.reviewer,
                reviewedAt: timestamp,
                reviewRemark: cleanRemark,
                reviewHistory: [reviewEntry, ...(Array.isArray(r.reviewHistory) ? r.reviewHistory : [])],
                updatedAt: timestamp,
              }
            : r
        ),
        activities: appendActivity(prev.activities, 'Testing', 'Second-Person Reviewed', summary, timestamp),
      }))
      appendAuditEntry({
        module: 'QC',
        entity: 'QcRequest',
        recordId: qcRequestId,
        action: 'Second-Person Reviewed',
        actor: check.reviewer,
        reason: cleanRemark,
        summary,
        changes: [
          { field: 'reviewedBy', before: targetReq?.reviewedBy || '', after: check.reviewer },
        ],
        timestamp,
      })
      pushToast({
        title: 'Second-Person Review Signed',
        message: `${check.reviewer} signed review for ${qcRequestId}.`,
        severity: 'success',
      })
      return { ok: true, entry: reviewEntry }
    },
    [state.testingRequests, state.decisions, state.testRecords, actorName, appendActivity, pushToast, ensurePermission]
  )

  // --- REAGENTS, REFERENCE STANDARDS & GLASSWARE TRACKING (DEMO) ---
  const addLabItem = useCallback(
    (payload) => {
      if (!ensurePermission(QC_PERMISSIONS.TESTING, 'add lab items')) {
        return { ok: false, error: 'Permission required to add lab items.' }
      }
      if (!payload.itemName?.trim() || !payload.referenceNo?.trim()) {
        return { ok: false, error: 'Item name and reference number are required.' }
      }
      const id = generateQcId('LAB', state.labItems ?? [])
      const timestamp = nowIso()
      const item = {
        id,
        itemName: payload.itemName.trim(),
        itemType: payload.itemType || 'Reagent',
        referenceNo: payload.referenceNo.trim(),
        batchLotNo: payload.batchLotNo?.trim() || '',
        status: payload.status || 'Available',
        receivedDate: payload.receivedDate || '',
        expiryOrDueDate: payload.expiryOrDueDate || '',
        analyst: payload.analyst?.trim() || actorName,
        remarks: payload.remarks?.trim() || '',
        updatedAt: timestamp,
      }
      const summary = `${id}: ${item.itemName} (${item.itemType}).`
      setState((prev) => ({
        ...prev,
        labItems: [item, ...(prev.labItems ?? [])],
        activities: appendActivity(prev.activities, 'Lab Item', 'Lab Item Added', summary, timestamp),
      }))
      appendAuditEntry({
        module: 'QC',
        entity: 'LabItem',
        recordId: id,
        action: 'Lab Item Added',
        actor: actorName,
        summary,
        changes: [{ field: 'status', before: '', after: item.status }],
        timestamp,
      })
      pushToast({ title: 'Lab Item Saved', message: `${item.itemName} added.`, severity: 'success' })
      return { ok: true, item }
    },
    [state.labItems, actorName, appendActivity, pushToast, ensurePermission]
  )

  const updateLabItem = useCallback(
    (itemId, payload) => {
      if (!ensurePermission(QC_PERMISSIONS.TESTING, 'update lab items')) return
      const before = (state.labItems ?? []).find((item) => item.id === itemId)
      if (!before) return
      const timestamp = nowIso()
      const updated = { ...before, ...payload, id: before.id, updatedAt: timestamp }
      const summary = `${itemId} updated (${payload.status || 'Edited'}).`
      setState((prev) => ({
        ...prev,
        labItems: (prev.labItems ?? []).map((item) => (item.id === itemId ? updated : item)),
        activities: appendActivity(prev.activities, 'Lab Item', 'Lab Item Updated', summary, timestamp),
      }))
      appendAuditEntry({
        module: 'QC',
        entity: 'LabItem',
        recordId: itemId,
        action: 'Lab Item Updated',
        actor: actorName,
        summary,
        changes: diffRecordChanges(before, updated),
        timestamp,
      })
      pushToast({ title: 'Lab Item Updated', message: `${itemId} saved.`, severity: 'success' })
    },
    [state.labItems, actorName, appendActivity, pushToast, ensurePermission]
  )

  // --- INSTRUMENT ACQUIRE / DE-ACQUIRE LOG (DEMO) ---
  const acquireInstrument = useCallback(
    (instrumentId, sampleRef = '') => {
      if (!ensurePermission(QC_PERMISSIONS.TESTING, 'acquire instruments')) return false
      const logs = state.instrumentLogs ?? []
      const active = logs.find((l) => l.instrumentId === instrumentId && !l.releasedAt)
      if (active) {
        pushToast({
          title: 'Instrument Busy',
          message: `${instrumentId} is currently acquired by ${active.analyst}.`,
          severity: 'warning',
        })
        return false
      }
      const timestamp = nowIso()
      const entry = {
        id: `DEMO-INS-${Date.now().toString().slice(-5)}`,
        instrumentId,
        analyst: actorName,
        sampleRef: sampleRef.trim() || '—',
        acquiredAt: timestamp,
        releasedAt: null,
        durationMins: null,
      }
      const summary = `${instrumentId} acquired by ${actorName}.`
      setState((prev) => ({
        ...prev,
        instrumentLogs: [entry, ...(prev.instrumentLogs ?? [])],
        activities: appendActivity(prev.activities, 'Instrument', 'Instrument Acquired', summary, timestamp),
      }))
      appendAuditEntry({
        module: 'QC',
        entity: 'Instrument',
        recordId: instrumentId,
        action: 'Instrument Acquired',
        actor: actorName,
        summary,
        changes: [{ field: 'acquiredBy', before: '', after: actorName }],
        timestamp,
      })
      pushToast({
        title: 'Instrument Acquired',
        message: `${instrumentId} locked to ${actorName}.`,
        severity: 'success',
      })
      return true
    },
    [state.instrumentLogs, actorName, appendActivity, pushToast, ensurePermission]
  )

  const releaseInstrument = useCallback(
    (instrumentId) => {
      if (!ensurePermission(QC_PERMISSIONS.TESTING, 'release instruments')) return
      const active = (state.instrumentLogs ?? []).find((l) => l.instrumentId === instrumentId && !l.releasedAt)
      const timestamp = nowIso()
      const summary = `${instrumentId} de-acquired by ${actorName}.`
      setState((prev) => ({
        ...prev,
        instrumentLogs: (prev.instrumentLogs ?? []).map((l) => {
          if (l.instrumentId !== instrumentId || l.releasedAt) return l
          const mins = Math.max(
            1,
            Math.round((Date.parse(timestamp) - Date.parse(l.acquiredAt)) / 60000)
          )
          return { ...l, releasedAt: timestamp, durationMins: mins }
        }),
        activities: appendActivity(prev.activities, 'Instrument', 'Instrument Released', summary, timestamp),
      }))
      appendAuditEntry({
        module: 'QC',
        entity: 'Instrument',
        recordId: instrumentId,
        action: 'Instrument Released',
        actor: actorName,
        summary,
        changes: [{ field: 'acquiredBy', before: active?.analyst || '', after: '' }],
        timestamp,
      })
      pushToast({
        title: 'Instrument Released',
        message: `${instrumentId} is now free for other analysts.`,
        severity: 'info',
      })
    },
    [state.instrumentLogs, actorName, appendActivity, pushToast, ensurePermission]
  )

  const resetAllQcDemoData = useCallback(() => {
    if (!ensurePermission(QC_PERMISSIONS.RESET_DEMO, 'reset QC demo data')) return
    const fresh = resetQcState()
    setState(fresh)
    setWarehouseHandovers(getWarehouseQcHandovers())
    appendAuditEntry({
      module: 'QC',
      entity: 'ModuleData',
      recordId: 'qc',
      action: 'Demo Data Reset',
      actor: actorName,
      summary: 'QC demonstration records reset to defaults (Warehouse, Entry Gate & audit log preserved).',
    })
    pushToast({
      title: 'QC Demo Reset',
      message: 'QC records reset. Warehouse and Entry Gate data were preserved.',
      severity: 'info',
    })
  }, [actorName, pushToast, ensurePermission])

  const value = useMemo(
    () => ({
      ...state,
      instrumentLogs: state.instrumentLogs ?? [],
      labItems: state.labItems ?? [],
      incomingWarehouseRequests,
      refreshWarehouseHandovers,
      importWarehouseRequest,
      acceptTestingRequest,
      rejectTestingRequest,
      scheduleSampling,
      updateSampleStatus,
      recordSampleReceiptCheck,
      getTestLockState,
      createTestRecord,
      updateTestRecord,
      markRequestReviewed,
      addLabItem,
      updateLabItem,
      acquireInstrument,
      releaseInstrument,
      recordQcDecision,
      resetAllQcDemoData,
    }),
    [
      state,
      incomingWarehouseRequests,
      refreshWarehouseHandovers,
      importWarehouseRequest,
      acceptTestingRequest,
      rejectTestingRequest,
      scheduleSampling,
      updateSampleStatus,
      recordSampleReceiptCheck,
      getTestLockState,
      createTestRecord,
      updateTestRecord,
      markRequestReviewed,
      addLabItem,
      updateLabItem,
      acquireInstrument,
      releaseInstrument,
      recordQcDecision,
      resetAllQcDemoData,
    ]
  )

  return <QcContext.Provider value={value}>{children}</QcContext.Provider>
}
