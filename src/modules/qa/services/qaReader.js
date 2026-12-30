import { loadQaState } from './qaStorage'

/**
 * Public read-only reader allowing QC's COA modal to show live QA authorisation
 * status without circular React context imports.
 */
export function getQaCoaStatusForDecision(qcDecisionId) {
  if (!qcDecisionId) return null
  const qa = loadQaState()
  const review = (qa.coaReviews ?? []).find((r) => r.qcDecisionId === qcDecisionId)
  if (!review) return null
  return {
    status: review.status,
    reviewer: review.reviewer || '',
    reviewedAt: review.reviewedAt || null,
    remarks: review.remarks || '',
  }
}
