import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../../core/auth/useAuth'
import { useNotifications } from '../../../core/notifications/useNotifications'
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
  const { addNotification, pushToast } = useNotifications()
  const [state, setState] = useState(() => loadQcState())
  const [warehouseHandovers, setWarehouseHandovers] = useState(() =>
    getWarehouseQcHandovers()
  )

  useEffect(() => {
    saveQcState(state)
  }, [state])

  const refreshWarehouseHandovers = useCallback(() => {
    setWarehouseHandovers(getWarehouseQcHandovers())
  }, [])

  const actorName = user?.name || 'QC Analyst'

  const appendActivity = useCallback(
    (list, category, action, summary) =>
      [
        {
          id: `qc-act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: nowIso(),
          category,
          action,
          summary,
          actor: actorName,
        },
        ...list,
      ].slice(0, 100),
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

      setState((prev) => ({
        ...prev,
        testingRequests: [created, ...prev.testingRequests],
        activities: appendActivity(
          prev.activities,
          'Request',
          'Request Received from Warehouse',
          `${created.arNumber} received from Warehouse handover ${handover.warehouseHandoverId}.`
        ),
      }))

      pushToast({
        title: 'Testing Request Received',
        message: `${created.arNumber} added to QC queue.`,
        severity: 'success',
      })
      return created
    },
    [state.testingRequests, appendActivity, pushToast]
  )

  const acceptTestingRequest = useCallback(
    (requestId) => {
      const req = state.testingRequests.find((r) => r.id === requestId)
      if (!req) return
      const timestamp = nowIso()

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
        activities: appendActivity(
          prev.activities,
          'Request',
          'Request Accepted',
          `${requestId} (${req.batchNumber}) accepted by ${actorName}.`
        ),
      }))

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
    [state.testingRequests, actorName, appendActivity, pushToast]
  )

  const rejectTestingRequest = useCallback(
    (requestId, reason) => {
      const req = state.testingRequests.find((r) => r.id === requestId)
      if (!req) return
      const timestamp = nowIso()

      setState((prev) => ({
        ...prev,
        testingRequests: prev.testingRequests.map((r) =>
          r.id === requestId
            ? {
                ...r,
                status: REQUEST_STATUS.REQUEST_REJECTED,
                acceptedBy: actorName,
                acceptedAt: timestamp,
                requestRejectionReason: reason.trim(),
                updatedAt: timestamp,
              }
            : r
        ),
        activities: appendActivity(
          prev.activities,
          'Request',
          'Request Rejected',
          `${requestId} rejected: ${reason.trim()}`
        ),
      }))

      syncQcOutcomeToWarehouse({
        warehouseHandoverId: req.warehouseHandoverId,
        quarantineId: req.quarantineId,
        inwardId: req.inwardId,
        qcRequestId: req.id,
        arNumber: req.arNumber,
        outcomeStatus: 'Request Rejected',
        decidedBy: actorName,
        rejectionReason: reason.trim(),
      })

      addNotification({
        title: 'QC Testing Request Rejected',
        message: `${requestId} (${req.batchNumber}) returned to Warehouse: ${reason.trim()}`,
        sourceModule: 'Quality Control (QC)',
        targetDepartment: 'Warehouse',
        severity: 'warning',
      })
    },
    [state.testingRequests, actorName, appendActivity, addNotification]
  )

  // --- SAMPLING MANAGEMENT ---
  const scheduleSampling = useCallback(
    (requestId, payload) => {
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

      setState((prev) => ({
        ...prev,
        samples: [created, ...prev.samples],
        testingRequests: prev.testingRequests.map((r) =>
          r.id === requestId
            ? { ...r, status: REQUEST_STATUS.SAMPLING_SCHEDULED, updatedAt: timestamp }
            : r
        ),
        activities: appendActivity(
          prev.activities,
          'Sampling',
          'Sampling Scheduled',
          `${id} scheduled for ${req.materialName} (${req.batchNumber}).`
        ),
      }))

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
    [state.testingRequests, state.samples, actorName, appendActivity, pushToast]
  )

  const updateSampleStatus = useCallback(
    (sampleId, nextStatus, extra = {}) => {
      const sample = state.samples.find((s) => s.id === sampleId)
      if (!sample) return
      const req = state.testingRequests.find((r) => r.id === sample.qcRequestId)
      const timestamp = nowIso()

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
        activities: appendActivity(
          prev.activities,
          'Sampling',
          nextStatus,
          `${sampleId} (${sample.batchNumber}) marked ${nextStatus}.`
        ),
      }))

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
    [state.samples, state.testingRequests, actorName, appendActivity, pushToast]
  )

  // --- TESTING & RESULTS ---
  const createTestRecord = useCallback(
    (payload) => {
      const sample = state.samples.find((s) => s.id === payload.sampleId)
      if (!sample) return null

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
        status: payload.status || TEST_STATUS.IN_PROGRESS,
        updatedAt: timestamp,
      }

      const req = state.testingRequests.find((r) => r.id === sample.qcRequestId)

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
        activities: appendActivity(
          prev.activities,
          'Testing',
          'Test Record Added',
          `${id}: ${created.testName} (${created.status}) for ${sample.batchNumber}.`
        ),
      }))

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
      return created
    },
    [state.samples, state.testRecords, state.testingRequests, actorName, appendActivity, pushToast]
  )

  const updateTestRecord = useCallback(
    (testId, payload) => {
      const timestamp = nowIso()
      setState((prev) => ({
        ...prev,
        testRecords: prev.testRecords.map((t) => {
          if (t.id !== testId) return t
          let nextCauseTag = t.causeTag || null
          let nextCauseHistory = Array.isArray(t.causeHistory) ? t.causeHistory : []
          if (payload.causeTag && payload.causeTag.category) {
            const incoming = {
              category: payload.causeTag.category,
              classification: payload.causeTag.classification || 'Suspected',
              remarks: payload.causeTag.remarks?.trim() || '',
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
          return {
            ...t,
            ...payload,
            id: t.id,
            qcRequestId: t.qcRequestId,
            sampleId: t.sampleId,
            testDate: t.testDate,
            causeTag: nextCauseTag,
            causeHistory: nextCauseHistory,
            updatedAt: timestamp,
          }
        }),
        activities: appendActivity(
          prev.activities,
          'Testing',
          'Test Record Updated',
          `${testId} updated (${payload.status ?? 'Saved'}).`
        ),
      }))
      pushToast({
        title: 'Test Record Updated',
        message: `${testId} saved.`,
        severity: 'success',
      })
    },
    [actorName, appendActivity, pushToast]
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
        activities: appendActivity(
          prev.activities,
          'Decision',
          decision,
          followUpRequest
            ? `${id}: ${req.batchNumber} marked ${decision}. Follow-up ${followUpRequest.id} created.`
            : `${id}: ${req.batchNumber} marked ${decision}${decision === DECISION_OUTCOMES.APPROVED ? ` (${safeReleasedQty} ${req.unit})` : ''} — synced to Warehouse.`
        ),
      }))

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
    [state.testingRequests, state.testRecords, state.samples, state.decisions, actorName, appendActivity, addNotification]
  )

  // --- SAMPLE RECEIPT CHECK (STEP 7) ---
  const recordSampleReceiptCheck = useCallback(
    (sampleId, checks, passed, reason = '') => {
      const sample = state.samples.find((s) => s.id === sampleId)
      if (!sample) return
      const timestamp = nowIso()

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
                receiptRemarks: reason.trim(),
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
        activities: appendActivity(
          prev.activities,
          'Sampling',
          passed ? 'Sample Receipt OK' : 'Re-sample Requested',
          passed
            ? `${sampleId} passed receipt check.`
            : `${sampleId} rejected on receipt: ${reason.trim()}`
        ),
      }))
      pushToast({
        title: passed ? 'Sample Receipt Accepted' : 'Sample Returned for Re-sample',
        message: passed ? `${sampleId} cleared for testing.` : reason.trim(),
        severity: passed ? 'success' : 'warning',
      })
    },
    [state.samples, actorName, appendActivity, pushToast]
  )

  // --- SECOND-PERSON REVIEWER SIGN-OFF (INDEPENDENT REVIEW ENFORCED) ---
  const markRequestReviewed = useCallback(
    (qcRequestId, payload = {}) => {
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
      const reviewEntry = {
        reviewedBy: check.reviewer,
        reviewedAt: timestamp,
        reviewRemark: reviewRemark.trim(),
      }

      setState((prev) => ({
        ...prev,
        testingRequests: prev.testingRequests.map((r) =>
          r.id === qcRequestId
            ? {
                ...r,
                reviewedBy: check.reviewer,
                reviewedAt: timestamp,
                reviewRemark: reviewRemark.trim(),
                reviewHistory: [reviewEntry, ...(Array.isArray(r.reviewHistory) ? r.reviewHistory : [])],
                updatedAt: timestamp,
              }
            : r
        ),
        activities: appendActivity(
          prev.activities,
          'Testing',
          'Second-Person Reviewed',
          `${qcRequestId} verified by independent reviewer ${check.reviewer}.`
        ),
      }))
      pushToast({
        title: 'Second-Person Review Signed',
        message: `${check.reviewer} signed review for ${qcRequestId}.`,
        severity: 'success',
      })
      return { ok: true, entry: reviewEntry }
    },
    [state.testRecords, actorName, appendActivity, pushToast]
  )

  // --- REAGENTS, REFERENCE STANDARDS & GLASSWARE TRACKING (DEMO) ---
  const addLabItem = useCallback(
    (payload) => {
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
      setState((prev) => ({
        ...prev,
        labItems: [item, ...(prev.labItems ?? [])],
        activities: appendActivity(
          prev.activities,
          'Lab Item',
          'Lab Item Added',
          `${id}: ${item.itemName} (${item.itemType}).`
        ),
      }))
      pushToast({ title: 'Lab Item Saved', message: `${item.itemName} added.`, severity: 'success' })
      return { ok: true, item }
    },
    [state.labItems, actorName, appendActivity, pushToast]
  )

  const updateLabItem = useCallback(
    (itemId, payload) => {
      const timestamp = nowIso()
      setState((prev) => ({
        ...prev,
        labItems: (prev.labItems ?? []).map((item) =>
          item.id === itemId ? { ...item, ...payload, id: item.id, updatedAt: timestamp } : item
        ),
        activities: appendActivity(
          prev.activities,
          'Lab Item',
          'Lab Item Updated',
          `${itemId} updated (${payload.status || 'Edited'}).`
        ),
      }))
      pushToast({ title: 'Lab Item Updated', message: `${itemId} saved.`, severity: 'success' })
    },
    [appendActivity, pushToast]
  )

  // --- INSTRUMENT ACQUIRE / DE-ACQUIRE LOG (DEMO) ---
  const acquireInstrument = useCallback(
    (instrumentId, sampleRef = '') => {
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
      setState((prev) => ({
        ...prev,
        instrumentLogs: [entry, ...(prev.instrumentLogs ?? [])],
        activities: appendActivity(
          prev.activities,
          'Instrument',
          'Instrument Acquired',
          `${instrumentId} acquired by ${actorName}.`
        ),
      }))
      pushToast({
        title: 'Instrument Acquired',
        message: `${instrumentId} locked to ${actorName}.`,
        severity: 'success',
      })
      return true
    },
    [state.instrumentLogs, actorName, appendActivity, pushToast]
  )

  const releaseInstrument = useCallback(
    (instrumentId) => {
      const timestamp = nowIso()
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
        activities: appendActivity(
          prev.activities,
          'Instrument',
          'Instrument Released',
          `${instrumentId} de-acquired by ${actorName}.`
        ),
      }))
      pushToast({
        title: 'Instrument Released',
        message: `${instrumentId} is now free for other analysts.`,
        severity: 'info',
      })
    },
    [actorName, appendActivity, pushToast]
  )

  const resetAllQcDemoData = useCallback(() => {
    const fresh = resetQcState()
    setState(fresh)
    setWarehouseHandovers(getWarehouseQcHandovers())
    pushToast({
      title: 'QC Demo Reset',
      message: 'QC records reset. Warehouse and Entry Gate data were preserved.',
      severity: 'info',
    })
  }, [pushToast])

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
