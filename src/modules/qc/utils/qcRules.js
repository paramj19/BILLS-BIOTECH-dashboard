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

function isValidTimestamp(value) {
  if (!value) return false
  return Number.isFinite(Date.parse(value))
}

/**
 * Shared second-person review evaluator that checks consistency across
 * `reviewedBy`, `reviewedAt`, and `reviewHistory`.
 * Never fabricates missing reviewers or timestamps and never mutates input.
 */
export function getSecondReviewStatus(request) {
  const topBy = String(request?.reviewedBy || '').trim()
  const rawTopAt = request?.reviewedAt || null
  const hasTopBy = Boolean(topBy)
  const hasTopAt = isValidTimestamp(rawTopAt)
  const hasHistoryProp = Array.isArray(request?.reviewHistory)
  const reviewHistory = hasHistoryProp ? request.reviewHistory : []
  const hasHistory = reviewHistory.length > 0
  const hasAnyReview = hasTopBy || Boolean(rawTopAt) || hasHistory

  const issues = []

  if (hasTopBy && !rawTopAt) {
    issues.push('Top-level reviewer is recorded without a review timestamp.')
  } else if (hasTopBy && !hasTopAt) {
    issues.push('Top-level review timestamp is invalid.')
  } else if (!hasTopBy && rawTopAt) {
    issues.push('Top-level review timestamp is recorded without a reviewer name.')
  }

  const malformedHistory = reviewHistory.some(
    (entry) =>
      !entry ||
      !String(entry.reviewedBy || '').trim() ||
      !isValidTimestamp(entry.reviewedAt)
  )
  if (malformedHistory) {
    issues.push('One or more review history entries are missing a reviewer or valid timestamp.')
  }

  if (hasHistory) {
    const latest = reviewHistory[0]
    const latestBy = String(latest?.reviewedBy || '').trim()
    const latestAt = latest?.reviewedAt || null
    const latestValid = Boolean(latestBy) && isValidTimestamp(latestAt)

    if (!hasTopBy || !hasTopAt) {
      issues.push('Review history exists, but top-level reviewer or timestamp is missing.')
    } else if (latestValid) {
      if (norm(latestBy) !== norm(topBy)) {
        issues.push(
          `Top-level reviewer ("${topBy}") does not match latest review history entry ("${latestBy}").`
        )
      }
      if (Date.parse(latestAt) !== Date.parse(rawTopAt)) {
        issues.push('Top-level review timestamp does not match latest review history entry.')
      }
    }
  } else if (hasHistoryProp && (hasTopBy || Boolean(rawTopAt))) {
    issues.push('Top-level review fields are populated while reviewHistory is empty.')
  }

  const hasInconsistency = issues.length > 0
  const isComplete = hasTopBy && hasTopAt && !hasInconsistency

  return {
    isComplete,
    hasAnyReview,
    hasInconsistency,
    reviewer: topBy,
    reviewedAt: hasTopAt ? rawTopAt : null,
    reviewHistory,
    issues,
  }
}

/**
 * Evaluates non-destructive integrity warnings for QC Approved records.
 * Flags missing/inconsistent second-person reviews, non-independent reviewers,
 * or missing/incomplete test records without altering historical data.
 */
export function evaluateQcApprovalIntegrity({ request, decision, tests = [] }) {
  const reviewStatus = getSecondReviewStatus(request)
  const isApproved =
    decision?.decision === DECISION_OUTCOMES.APPROVED ||
    (!decision && request?.status === REQUEST_STATUS.APPROVED)

  if (!isApproved) {
    return {
      hasWarning: false,
      warnings: [],
      isLegacyUnreviewed: false,
      reviewStatus,
    }
  }

  const warnings = []
  const isLegacyUnreviewed = !reviewStatus.hasAnyReview

  if (isLegacyUnreviewed) {
    warnings.push(
      'Legacy record warning: QC Approved decision has no recorded independent second-person review.'
    )
  } else if (reviewStatus.hasInconsistency) {
    warnings.push(...reviewStatus.issues)
  } else if (!reviewStatus.isComplete) {
    warnings.push(
      'Second-person review is incomplete for this QC Approved decision.'
    )
  }

  if (reviewStatus.reviewer) {
    const analysts = getOriginalAnalysts(tests)
    if (analysts.some((a) => norm(a) === norm(reviewStatus.reviewer))) {
      warnings.push(
        `Independence warning: reviewer "${reviewStatus.reviewer}" matches an original test analyst.`
      )
    }
    if (decision?.decidedBy && norm(decision.decidedBy) === norm(reviewStatus.reviewer)) {
      warnings.push(
        `Independence warning: reviewer "${reviewStatus.reviewer}" matches the QC decision maker.`
      )
    }
  }

  if (!Array.isArray(tests) || tests.length === 0) {
    warnings.push('Test record warning: QC Approved decision has no linked test records.')
  } else {
    const incompleteCount = tests.filter((t) => t.status !== TEST_STATUS.COMPLETED).length
    if (incompleteCount > 0) {
      warnings.push(
        `Test status warning: ${incompleteCount} linked test record(s) are not marked Completed.`
      )
    }
  }

  return {
    hasWarning: warnings.length > 0,
    warnings,
    isLegacyUnreviewed,
    reviewStatus,
  }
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
    const reviewStatus = getSecondReviewStatus(request)
    if (!reviewStatus.isComplete) {
      if (reviewStatus.hasInconsistency) {
        return {
          ok: false,
          error: `Second-person review record is inconsistent: ${reviewStatus.issues[0]} Resolve before recording QC Approved.`,
        }
      }
      return {
        ok: false,
        error: 'Second-person review is required before recording QC Approved. Complete 2nd Review first.',
      }
    }
    const reviewer = reviewStatus.reviewer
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

const LOCKING_REQUEST_STATUSES = new Set([
  REQUEST_STATUS.APPROVED,
  REQUEST_STATUS.REJECTED,
  REQUEST_STATUS.ON_HOLD,
  REQUEST_STATUS.FURTHER_TESTING,
])

/**
 * Determines whether QC test records belonging to a request are locked from editing.
 * Enforces immutability after independent second-person review, final QC decision,
 * or QA COA authorisation/rejection.
 */
export function evaluateTestEditLock({ request, decisions = [], qaCoaStatus = null }) {
  if (!request) return { locked: false, reason: '' }

  if (qaCoaStatus && (qaCoaStatus.status === 'Authorised' || qaCoaStatus.status === 'Rejected')) {
    return {
      locked: true,
      reason: `Locked: QA COA is already ${qaCoaStatus.status}. Test results cannot be edited.`,
    }
  }

  const hasFinalDecision = (decisions ?? []).some(
    (d) => d.qcRequestId === request.id
  )
  if (hasFinalDecision) {
    return {
      locked: true,
      reason: 'Locked: a final QC decision has already been recorded for this request.',
    }
  }

  const reviewStatus = getSecondReviewStatus(request)
  if (reviewStatus.hasAnyReview) {
    return {
      locked: true,
      reason: reviewStatus.reviewer
        ? `Locked: second-person review was signed by ${reviewStatus.reviewer}.`
        : 'Locked: second-person review history exists for this request.',
    }
  }

  if (LOCKING_REQUEST_STATUSES.has(request.status)) {
    return {
      locked: true,
      reason: `Locked: request status is ${request.status}.`,
    }
  }

  return { locked: false, reason: '' }
}
