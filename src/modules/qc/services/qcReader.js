import { loadQcState } from './qcStorage'
import { evaluateQcApprovalIntegrity, getSecondReviewStatus } from '../utils/qcRules'

/**
 * Public read-only interface exposing QC-prepared COA records and their
 * underlying testing records to the QA module.
 * QA can inspect these records strictly READ-ONLY — never edit QC data.
 */
export function getQcCoaRecords() {
  const qc = loadQcState()
  const reqById = new Map((qc.testingRequests ?? []).map((r) => [r.id, r]))

  return (qc.decisions ?? []).map((decision) => {
    const request = reqById.get(decision.qcRequestId) ?? null
    const tests = (qc.testRecords ?? []).filter((t) => t.qcRequestId === decision.qcRequestId)
    const reviewStatus = getSecondReviewStatus(request)
    const integrity = evaluateQcApprovalIntegrity({ request, decision, tests })
    return {
      qcDecisionId: decision.id,
      qcRequestId: decision.qcRequestId,
      arNumber: decision.arNumber || request?.arNumber || '',
      batchNumber: decision.batchNumber || request?.batchNumber || '',
      materialCode: decision.materialCode || request?.materialCode || '',
      materialName: decision.materialName || request?.materialName || '',
      sampleId: decision.sampleId || '',
      qcDecision: decision.decision,
      qcDecidedBy: decision.decidedBy || '',
      qcDecisionDate: decision.decisionDate || null,
      qcRemarks: decision.remarks || '',
      qcRejectionReason: decision.rejectionReason || '',
      releasedQty: decision.releasedQty ?? 0,
      releasedUnit: decision.releasedUnit || request?.unit || '',
      retestDate: decision.retestDate || '',
      causeTag: decision.causeTag || null,
      // Only expose qcSecondReviewer/qcSecondReviewedAt as verified when complete & consistent.
      qcSecondReviewer: reviewStatus.isComplete ? reviewStatus.reviewer : '',
      qcSecondReviewedAt: reviewStatus.isComplete ? reviewStatus.reviewedAt : null,
      qcSecondReviewDisplay: reviewStatus.reviewer || '',
      qcSecondReviewStatus: reviewStatus,
      qcReviewHistory: reviewStatus.reviewHistory,
      qcIntegrityWarning: integrity.hasWarning
        ? {
            hasWarning: true,
            isLegacyUnreviewed: integrity.isLegacyUnreviewed,
            warnings: integrity.warnings,
          }
        : null,
      retestAttempt: Number(request?.retestAttempt || 0),
      sourceType: request?.sourceType || 'Warehouse Incoming Material',
      tests: tests.map((t) => ({
        id: t.id,
        testName: t.testName,
        track: t.track || 'Chemistry',
        analyst: t.analyst || '',
        observation: t.observation || '',
        result: t.result || '',
        unit: t.unit || '',
        status: t.status,
      })),
    }
  })
}
