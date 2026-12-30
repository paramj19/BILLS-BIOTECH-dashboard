import { COA_QA_STATUS, RELEASE_STATUS } from './constants'

function norm(name) {
  return String(name || '').trim().toLowerCase()
}

/**
 * Checks whether a QC-prepared COA is eligible for QA Authorisation or
 * Quality Release. Pure function reused by both UI and acceptance tests.
 */
export function evaluateReleaseEligibility({ qcRecord, coaReview }) {
  const reasons = []

  if (!qcRecord) {
    return { eligible: false, reasons: ['Missing QC decision record.'] }
  }

  const tests = qcRecord.tests ?? []
  if (tests.length === 0) {
    reasons.push('No QC test records attached.')
  } else if (tests.some((t) => t.status !== 'Completed')) {
    reasons.push('Incomplete QC testing blocks QA release.')
  }

  if (qcRecord.qcDecision === 'QC Rejected') {
    reasons.push('QC Rejected — cannot become QA Approved or Released.')
  } else if (qcRecord.qcDecision === 'On Hold') {
    reasons.push('QC status is On Hold.')
  } else if (qcRecord.qcDecision === 'Further Testing Required') {
    reasons.push('Further QC testing is required.')
  } else if (qcRecord.qcDecision !== 'QC Approved') {
    reasons.push('QC decision must be QC Approved.')
  }

  if (!qcRecord.qcSecondReviewer || !qcRecord.qcSecondReviewedAt) {
    reasons.push('Independent QC second-person review is not complete.')
  }

  if (!coaReview || coaReview.status !== COA_QA_STATUS.AUTHORISED) {
    reasons.push('COA must be authorised by QA before Quality Release.')
  }

  return { eligible: reasons.length === 0, reasons }
}

/**
 * Validates QA COA Authorisation / Rejection.
 */
export function validateQaCoaDecision({
  qcRecord,
  decisionStatus,
  reviewerName,
  remarks = '',
}) {
  if (!qcRecord) {
    return { ok: false, error: 'QC COA record not found.' }
  }
  const reviewer = String(reviewerName || '').trim()
  if (!reviewer) {
    return { ok: false, error: 'Reviewer identity is required.' }
  }

  // Rejecting always requires remarks.
  if (decisionStatus === COA_QA_STATUS.REJECTED) {
    if (String(remarks).trim().length < 5) {
      return { ok: false, error: 'Mandatory remarks (min 5 characters) are required to reject a COA.' }
    }
    return { ok: true }
  }

  if (decisionStatus !== COA_QA_STATUS.AUTHORISED) {
    return { ok: false, error: 'Select Authorised or Rejected.' }
  }

  // Enforce separation from QC analyst & QC decision maker.
  const qcPeople = [
    qcRecord.qcDecidedBy,
    qcRecord.qcSecondReviewer,
    ...(qcRecord.tests ?? []).map((t) => t.analyst),
  ]
    .filter(Boolean)
    .map(norm)

  if (qcPeople.includes(norm(reviewer))) {
    return {
      ok: false,
      error: `Independent review required: "${reviewer}" was already involved in QC testing or decision for this record.`,
    }
  }

  const tests = qcRecord.tests ?? []
  if (tests.length === 0 || tests.some((t) => t.status !== 'Completed')) {
    return { ok: false, error: 'Cannot authorise COA while QC testing is incomplete.' }
  }
  if (qcRecord.qcDecision !== 'QC Approved') {
    return {
      ok: false,
      error: `Cannot authorise COA when QC decision is "${qcRecord.qcDecision}".`,
    }
  }
  if (!qcRecord.qcSecondReviewer || !qcRecord.qcSecondReviewedAt) {
    return { ok: false, error: 'QC second-person review must be completed before QA authorisation.' }
  }

  return { ok: true }
}

/**
 * Validates QA Quality Release decision.
 */
export function validateQualityReleaseDecision({
  qcRecord,
  coaReview,
  status,
  reviewerName,
  remarks = '',
}) {
  const reviewer = String(reviewerName || '').trim()
  if (!reviewer) {
    return { ok: false, error: 'Reviewer identity is required.' }
  }

  if (status === RELEASE_STATUS.REJECTED || status === RELEASE_STATUS.HELD) {
    if (String(remarks).trim().length < 5) {
      return {
        ok: false,
        error: `Mandatory remarks (min 5 characters) are required to mark a record ${status}.`,
      }
    }
    return { ok: true }
  }

  if (status !== RELEASE_STATUS.RELEASED) {
    return { ok: false, error: 'Invalid quality release status.' }
  }

  const qcPeople = [
    qcRecord?.qcDecidedBy,
    qcRecord?.qcSecondReviewer,
    ...(qcRecord?.tests ?? []).map((t) => t.analyst),
  ]
    .filter(Boolean)
    .map(norm)

  if (qcPeople.includes(norm(reviewer))) {
    return {
      ok: false,
      error: `Independent QA release required: "${reviewer}" participated in QC testing or decision.`,
    }
  }

  const eligibility = evaluateReleaseEligibility({ qcRecord, coaReview })
  if (!eligibility.eligible) {
    return { ok: false, error: eligibility.reasons[0] }
  }

  return { ok: true }
}
