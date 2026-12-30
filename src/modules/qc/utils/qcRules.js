import {
  DECISION_OUTCOMES,
  MAX_RETESTS,
  REQUEST_STATUS,
  TEST_STATUS,
} from './constants'

const COMPLETED_REQUEST_STATUSES = new Set([
  REQUEST_STATUS.APPROVED,
  REQUEST_STATUS.REJECTED,
  REQUEST_STATUS.REQUEST_REJECTED,
  REQUEST_STATUS.FURTHER_TESTING,
])

/**
 * Computes dynamic due-date badge metadata without ever mutating the original dueDate.
 */
export function getDueStatus(dueDate, requestStatus, nowMs = Date.now()) {
  if (COMPLETED_REQUEST_STATUSES.has(requestStatus)) {
    return { label: 'Completed', tone: 'success', isOverdue: false }
  }
  if (!dueDate) {
    return { label: 'Pending', tone: 'neutral', isOverdue: false }
  }
  const dueMs = Date.parse(dueDate)
  if (!Number.isFinite(dueMs)) {
    return { label: 'Pending', tone: 'neutral', isOverdue: false }
  }
  const diffMs = dueMs - nowMs
  if (diffMs < 0) {
    return { label: 'Overdue', tone: 'danger', isOverdue: true }
  }
  if (diffMs <= 12 * 3600 * 1000) {
    return { label: 'Due Soon', tone: 'warning', isOverdue: false }
  }
  return { label: 'Pending', tone: 'info', isOverdue: false }
}

/**
 * Returns the distinct set of analyst names (lowercase) who recorded tests on a request.
 */
export function getOriginalAnalysts(relatedTests = []) {
  return Array.from(
    new Set(
      relatedTests
        .map((t) => String(t.analyst || '').trim())
        .filter(Boolean)
    )
  )
}

function norm(name) {
  return String(name || '').trim().toLowerCase()
}

/**
 * Strictly enforces independent second-person review rules.
 */
export function validateSecondPersonReview({ reviewerName, relatedTests = [], reviewRemark = '' }) {
  const reviewer = String(reviewerName || '').trim()
  if (!reviewer) {
    return { ok: false, error: 'Select or enter the second-person reviewer name.' }
  }
  if (!relatedTests || relatedTests.length === 0) {
    return { ok: false, error: 'Record at least one test before performing second-person review.' }
  }
  const incomplete = relatedTests.some((t) => t.status !== TEST_STATUS.COMPLETED)
  if (incomplete) {
    return { ok: false, error: 'All test records must be Completed before second-person review.' }
  }
  const analysts = getOriginalAnalysts(relatedTests)
  if (analysts.some((a) => norm(a) === norm(reviewer))) {
    return {
      ok: false,
      error: `Self-review blocked: "${reviewer}" recorded the test results and cannot act as the second-person reviewer.`,
    }
  }
  if (String(reviewRemark || '').trim().length < 5) {
    return { ok: false, error: 'Enter review remarks (min 5 characters) to complete second-person review.' }
  }
  return { ok: true, reviewer }
}

/**
 * Strictly validates QC Decision recording across EVERY approval pathway.
 */
export function validateQcDecisionInput({
  request,
  relatedTests = [],
  decision,
  releasedQty,
  remarks = '',
  rejectionReason = '',
  actorName = '',
}) {
  if (!request) {
    return { ok: false, error: 'QC Request not found.' }
  }
  if (relatedTests.length === 0) {
    return {
      ok: false,
      error: 'At least one test record must be recorded before making a QC decision.',
    }
  }
  if (relatedTests.some((t) => t.status !== TEST_STATUS.COMPLETED)) {
    return {
      ok: false,
      error: 'All test records for this request must be Completed before recording a QC decision.',
    }
  }

  if (decision === DECISION_OUTCOMES.APPROVED) {
    const reviewer = String(request.reviewedBy || '').trim()
    if (!reviewer || !request.reviewedAt) {
      return {
        ok: false,
        error: 'Second-person review is required before recording QC Approved. Complete 2nd Review first.',
      }
    }
    const analysts = getOriginalAnalysts(relatedTests)
    if (analysts.some((a) => norm(a) === norm(reviewer))) {
      return {
        ok: false,
        error: `Invalid review: reviewer "${reviewer}" matches the original analyst. An independent reviewer must sign off.`,
      }
    }
    if (actorName && norm(reviewer) === norm(actorName)) {
      return {
        ok: false,
        error: `Self-approval blocked: reviewer "${reviewer}" cannot also record the final QC Approved decision.`,
      }
    }

    const eligibleQty = Number(request.receivedQty || 0)
    const qty = Number(releasedQty)
    if (!Number.isFinite(qty) || qty <= 0) {
      return {
        ok: false,
        error: 'Released quantity must be greater than 0 for QC Approved.',
      }
    }
    if (eligibleQty > 0 && qty > eligibleQty) {
      return {
        ok: false,
        error: `Released quantity (${qty} ${request.unit}) cannot exceed eligible received quantity (${eligibleQty} ${request.unit}).`,
      }
    }
  }

  if (decision === DECISION_OUTCOMES.REJECTED && String(rejectionReason).trim().length < 5) {
    return { ok: false, error: 'A mandatory rejection reason (min 5 characters) is required.' }
  }

  if (
    (decision === DECISION_OUTCOMES.ON_HOLD ||
      decision === DECISION_OUTCOMES.FURTHER_TESTING) &&
    String(remarks).trim().length < 5
  ) {
    return { ok: false, error: 'Mandatory remarks (min 5 characters) are required for this decision.' }
  }

  const currentAttempt = Number(request.retestAttempt || 0)
  if (decision === DECISION_OUTCOMES.FURTHER_TESTING && currentAttempt >= MAX_RETESTS) {
    return {
      ok: false,
      error: `Maximum ${MAX_RETESTS} retest attempts reached for this material. Please record QC Rejected instead.`,
    }
  }

  return { ok: true }
}
