import { useCallback, useEffect, useMemo, useState } from 'react'
import { appendAuditEntry } from '../../../core/audit/auditLogService'
import { useAuth } from '../../../core/auth/useAuth'
import { useNotifications } from '../../../core/notifications/useNotifications'
import { usePermission } from '../../../core/permissions/usePermission'
import { QA_PERMISSIONS } from '../permissions'
import {
  applyQaDispatchDecision,
  getOutgoingFinishedGoodsDispatches,
} from '../../entry-gate'
import { getQcCoaRecords } from '../../qc'
import { loadQaState, resetQaState, saveQaState } from '../services/qaStorage'
import {
  COA_QA_STATUS,
  RELEASE_SOURCE_TYPES,
  RELEASE_STATUS,
} from '../utils/constants'
import { nowIso } from '../utils/formatters'
import {
  validateQaCoaDecision,
  validateQualityReleaseDecision,
} from '../utils/qaRules'
import { QaContext } from './QaContext'

/**
 * Self-contained Quality Assurance (QA) module state & business logic.
 * - Reads QC-prepared COAs & test records strictly READ-ONLY.
 * - Reads and authorises Entry Gate finished-goods dispatches via bridge.
 * - Persists independently under `bbms:qa:state_v1`.
 * - Never edits QC observations, results, or QC decisions.
 */
export function QaProvider({ children }) {
  const { user } = useAuth()
  const { can } = usePermission()
  const { addNotification, pushToast } = useNotifications()
  const [state, setState] = useState(() => loadQaState())
  const [qcRecords, setQcRecords] = useState(() => getQcCoaRecords())
  const [dispatches, setDispatches] = useState(() =>
    getOutgoingFinishedGoodsDispatches()
  )

  useEffect(() => {
    saveQaState(state)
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

  const refreshSources = useCallback(() => {
    setQcRecords(getQcCoaRecords())
    setDispatches(getOutgoingFinishedGoodsDispatches())
  }, [])

  const actorName = user?.name || 'QA Reviewer'

  // PURE helper — never triggers localStorage or audit side effects inside setState updaters.
  const appendActivity = useCallback(
    (list, category, action, summary, timestamp = nowIso()) => [
      {
        id: `qa-act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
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

  // Combined live view of every QC COA joined with its QA review state (zero duplicate entry).
  const coaQueue = useMemo(() => {
    const reviewByDecision = new Map(
      (state.coaReviews ?? []).map((r) => [r.qcDecisionId, r])
    )
    return qcRecords.map((qc) => {
      const review = reviewByDecision.get(qc.qcDecisionId) ?? null
      return {
        ...qc,
        qaStatus: review?.status ?? COA_QA_STATUS.PENDING,
        qaReview: review,
      }
    })
  }, [qcRecords, state.coaReviews])

  // Combined live view of Quality Release records (Material Lot now; extensible for Production Batch later).
  const releaseQueue = useMemo(() => {
    const relByDecision = new Map(
      (state.qualityReleases ?? []).map((r) => [r.qcDecisionId, r])
    )
    return coaQueue.map((item) => {
      const release = relByDecision.get(item.qcDecisionId) ?? null
      return {
        ...item,
        releaseSourceType: release?.sourceType ?? RELEASE_SOURCE_TYPES.MATERIAL_LOT,
        releaseStatus: release?.status ?? RELEASE_STATUS.PENDING,
        releaseRecord: release,
      }
    })
  }, [coaQueue, state.qualityReleases])

  const recordCoaDecision = useCallback(
    ({ qcDecisionId, decisionStatus, remarks = '' }) => {
      if (!ensurePermission(QA_PERMISSIONS.REVIEW_COA, 'authorise or reject COAs')) {
        return { ok: false, error: 'Permission required to review COAs.' }
      }
      const qcRecord = qcRecords.find((r) => r.qcDecisionId === qcDecisionId)
      const existingReview = (state.coaReviews ?? []).find((r) => r.qcDecisionId === qcDecisionId) ?? null
      const check = validateQaCoaDecision({
        qcRecord,
        decisionStatus,
        reviewerName: actorName,
        remarks,
        existingReview,
      })
      if (!check.ok) return check

      const timestamp = nowIso()
      const cleanRemarks = String(remarks || '').trim()
      const prevStatus = existingReview?.status ?? COA_QA_STATUS.PENDING
      const historyEntry = {
        status: decisionStatus,
        reviewer: actorName,
        at: timestamp,
        remarks: cleanRemarks || (decisionStatus === COA_QA_STATUS.AUTHORISED ? 'COA authorised by QA.' : ''),
      }
      const nextReviewId = existingReview?.id || `QA-COA-${Date.now().toString().slice(-6)}`
      const summary = `A.R. ${qcRecord.arNumber || qcRecord.qcDecisionId} — ${decisionStatus} by ${actorName}.`

      setState((prev) => {
        const existing = (prev.coaReviews ?? []).find((r) => r.qcDecisionId === qcDecisionId)
        // Defensive guard against duplicate updates arriving within the same React tick.
        if (existing?.status === COA_QA_STATUS.AUTHORISED) {
          return prev
        }
        const nextRecord = existing
          ? {
              ...existing,
              status: decisionStatus,
              reviewer: actorName,
              reviewedAt: timestamp,
              remarks: historyEntry.remarks,
              history: [historyEntry, ...(existing.history ?? [])],
            }
          : {
              id: nextReviewId,
              qcDecisionId: qcRecord.qcDecisionId,
              qcRequestId: qcRecord.qcRequestId,
              arNumber: qcRecord.arNumber || '',
              batchNumber: qcRecord.batchNumber || '',
              materialCode: qcRecord.materialCode || '',
              materialName: qcRecord.materialName || '',
              qcDecision: qcRecord.qcDecision,
              status: decisionStatus,
              reviewer: actorName,
              reviewedAt: timestamp,
              remarks: historyEntry.remarks,
              history: [historyEntry],
            }

        const nextReviews = existing
          ? prev.coaReviews.map((r) => (r.qcDecisionId === qcDecisionId ? nextRecord : r))
          : [nextRecord, ...prev.coaReviews]

        return {
          ...prev,
          coaReviews: nextReviews,
          activities: appendActivity(
            prev.activities,
            'COA',
            `COA ${decisionStatus}`,
            summary,
            timestamp
          ),
        }
      })

      appendAuditEntry({
        module: 'QA',
        entity: 'CoaReview',
        recordId: nextReviewId,
        action: `COA ${decisionStatus}`,
        actor: actorName,
        reason: decisionStatus === COA_QA_STATUS.REJECTED ? cleanRemarks : '',
        summary,
        changes: [
          { field: 'status', before: prevStatus, after: decisionStatus },
          { field: 'qcDecisionId', before: existingReview?.qcDecisionId || '', after: qcRecord.qcDecisionId },
        ],
        timestamp,
      })

      addNotification({
        title: `QA COA ${decisionStatus}`,
        message: `${qcRecord.materialName} (${qcRecord.arNumber || qcRecord.qcDecisionId}) COA marked ${decisionStatus} by QA.`,
        sourceModule: 'Quality Assurance (QA)',
        targetDepartment: 'Quality Control (QC)',
        severity: decisionStatus === COA_QA_STATUS.AUTHORISED ? 'success' : 'danger',
      })
      return { ok: true }
    },
    [qcRecords, state.coaReviews, actorName, appendActivity, addNotification, ensurePermission]
  )

  const recordQualityRelease = useCallback(
    ({ qcDecisionId, status, remarks = '' }) => {
      if (!ensurePermission(QA_PERMISSIONS.RELEASE, 'record quality release decisions')) {
        return { ok: false, error: 'Permission required to record quality release decisions.' }
      }
      const qcRecord = qcRecords.find((r) => r.qcDecisionId === qcDecisionId)
      const coaReview = (state.coaReviews ?? []).find((r) => r.qcDecisionId === qcDecisionId)
      const existingRelease = (state.qualityReleases ?? []).find(
        (r) => r.qcDecisionId === qcDecisionId
      ) ?? null
      const check = validateQualityReleaseDecision({
        qcRecord,
        coaReview,
        status,
        reviewerName: actorName,
        remarks,
        existingRelease,
      })
      if (!check.ok) return check

      const timestamp = nowIso()
      const cleanRemarks = String(remarks || '').trim()
      const prevStatus = existingRelease?.status ?? RELEASE_STATUS.PENDING
      const nextReleaseId = existingRelease?.id || `QA-REL-${Date.now().toString().slice(-6)}`
      const summary = `A.R. ${qcRecord.arNumber || qcRecord.qcDecisionId} marked ${status} by ${actorName}.`
      const historyEntry = {
        status,
        reviewer: actorName,
        at: timestamp,
        remarks: cleanRemarks || `Quality release marked ${status}.`,
      }

      setState((prev) => {
        const existing = (prev.qualityReleases ?? []).find(
          (r) => r.qcDecisionId === qcDecisionId
        )
        // Defensive guard against duplicate updates arriving within the same React tick.
        if (existing?.status === RELEASE_STATUS.RELEASED) {
          return prev
        }
        const nextRecord = existing
          ? {
              ...existing,
              status,
              decidedBy: actorName,
              decidedAt: timestamp,
              remarks: historyEntry.remarks,
              history: [historyEntry, ...(existing.history ?? [])],
            }
          : {
              id: nextReleaseId,
              sourceType: RELEASE_SOURCE_TYPES.MATERIAL_LOT,
              sourceRef: qcRecord.arNumber || qcRecord.qcDecisionId,
              qcDecisionId: qcRecord.qcDecisionId,
              qcRequestId: qcRecord.qcRequestId,
              arNumber: qcRecord.arNumber || '',
              batchNumber: qcRecord.batchNumber || '',
              materialCode: qcRecord.materialCode || '',
              materialName: qcRecord.materialName || '',
              releasedQty: status === RELEASE_STATUS.RELEASED ? qcRecord.releasedQty : 0,
              releasedUnit: qcRecord.releasedUnit || '',
              retestDate: qcRecord.retestDate || '',
              qcDecision: qcRecord.qcDecision,
              status,
              decidedBy: actorName,
              decidedAt: timestamp,
              remarks: historyEntry.remarks,
              history: [historyEntry],
            }

        const nextReleases = existing
          ? prev.qualityReleases.map((r) =>
              r.qcDecisionId === qcDecisionId ? nextRecord : r
            )
          : [nextRecord, ...prev.qualityReleases]

        return {
          ...prev,
          qualityReleases: nextReleases,
          activities: appendActivity(
            prev.activities,
            'Release',
            `Quality ${status}`,
            summary,
            timestamp
          ),
        }
      })

      appendAuditEntry({
        module: 'QA',
        entity: 'QualityRelease',
        recordId: nextReleaseId,
        action: `Quality ${status}`,
        actor: actorName,
        reason: status === RELEASE_STATUS.RELEASED ? '' : cleanRemarks,
        summary,
        changes: [
          { field: 'status', before: prevStatus, after: status },
          { field: 'arNumber', before: existingRelease?.arNumber || '', after: qcRecord.arNumber || '' },
        ],
        timestamp,
      })

      addNotification({
        title: `QA Quality Release: ${status}`,
        message: `${qcRecord.materialName} (${qcRecord.arNumber || qcRecord.qcDecisionId}) marked ${status} by QA.`,
        sourceModule: 'Quality Assurance (QA)',
        targetDepartment: 'Warehouse',
        severity:
          status === RELEASE_STATUS.RELEASED
            ? 'success'
            : status === RELEASE_STATUS.REJECTED
            ? 'danger'
            : 'warning',
      })
      return { ok: true }
    },
    [qcRecords, state.coaReviews, state.qualityReleases, actorName, appendActivity, addNotification, ensurePermission]
  )

  const decideEntryGateDispatch = useCallback(
    ({ materialId, approved, remarks = '' }) => {
      if (!ensurePermission(QA_PERMISSIONS.RELEASE, 'approve or hold dispatches')) {
        return { ok: false, error: 'Permission required to approve or hold dispatches.' }
      }
      // Single authoritative audit entry is recorded inside entryGateDispatchBridge.applyQaDispatchDecision.
      const res = applyQaDispatchDecision({
        materialId,
        approved,
        reviewer: actorName,
        remarks,
      })
      if (!res.ok) return res

      setDispatches(getOutgoingFinishedGoodsDispatches())
      setState((prev) => ({
        ...prev,
        activities: appendActivity(
          prev.activities,
          'Dispatch',
          approved ? 'Dispatch Approved' : 'Dispatch Held',
          `${materialId} ${approved ? 'cleared' : 'held'} for Entry Gate dispatch.`
        ),
      }))
      addNotification({
        title: approved ? 'QA Cleared Dispatch' : 'QA Held Dispatch',
        message: `Outgoing dispatch ${materialId} ${approved ? 'approved for exit.' : `held: ${remarks.trim()}`}`,
        sourceModule: 'Quality Assurance (QA)',
        targetDepartment: 'Security Office',
        severity: approved ? 'success' : 'danger',
      })
      return { ok: true }
    },
    [actorName, appendActivity, addNotification, ensurePermission]
  )

  const resetAllQaDemoData = useCallback(() => {
    if (!ensurePermission(QA_PERMISSIONS.RESET_DEMO, 'reset QA demo data')) return
    const fresh = resetQaState()
    setState(fresh)
    refreshSources()
    appendAuditEntry({
      module: 'QA',
      entity: 'ModuleData',
      recordId: 'qa',
      action: 'Demo Data Reset',
      actor: actorName,
      summary: 'QA reviews & releases reset to defaults (Entry Gate, Warehouse, QC & audit log preserved).',
    })
    pushToast({
      title: 'QA Demo Reset',
      message: 'QA reviews & releases reset. Entry Gate, Warehouse, and QC records were preserved.',
      severity: 'info',
    })
  }, [actorName, refreshSources, pushToast, ensurePermission])

  const value = useMemo(
    () => ({
      ...state,
      coaQueue,
      releaseQueue,
      dispatches,
      refreshSources,
      recordCoaDecision,
      recordQualityRelease,
      decideEntryGateDispatch,
      resetAllQaDemoData,
    }),
    [
      state,
      coaQueue,
      releaseQueue,
      dispatches,
      refreshSources,
      recordCoaDecision,
      recordQualityRelease,
      decideEntryGateDispatch,
      resetAllQaDemoData,
    ]
  )

  return <QaContext.Provider value={value}>{children}</QaContext.Provider>
}
