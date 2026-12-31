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

  if (qcRecord.qcIntegrityWarning?.hasWarning) {
    reasons.push(...qcRecord.qcIntegrityWarning.warnings)
  }

  const reviewStatus = qcRecord.qcSecondReviewStatus
  if (reviewStatus) {
    if (!reviewStatus.isComplete) {
      reasons.push(
        reviewStatus.hasInconsistency
          ? `QC second-person review is inconsistent: ${reviewStatus.issues[0]}`
          : 'Independent QC second-person review is not complete.'
      )
    }
  } else if (!qcRecord.qcSecondReviewer || !qcRecord.qcSecondReviewedAt) {
    reasons.push('Independent QC second-person review is not complete.')
  }

  if (!coaReview || coaReview.status !== COA_QA_STATUS.AUTHORISED) {
    reasons.push('COA must be authorised by QA before Quality Release.')
  }

  return { eligible: reasons.length === 0, reasons }
}

/**
 * Returns every applicable blocking reason preventing QA COA authorisation.
 * Never short-circuits on the first failure so UI and validation report all issues together.
 */
export function getCoaAuthorisationBlockers(qcRecord, existingReview = null) {
  if (!qcRecord) return ['QC COA record not found.']

  const blockers = []
  const pushUnique = (msg) => {
    const clean = String(msg || '').trim()
    if (!clean) return
    if (!blockers.some((b) => norm(b) === norm(clean))) {
      blockers.push(clean)
    }
  }

  const currentQaStatus = existingReview?.status ?? qcRecord.qaStatus
  if (currentQaStatus === COA_QA_STATUS.AUTHORISED) {
    pushUnique('This COA is already authorised by QA.')
  }

  if (qcRecord.qcDecision !== 'QC Approved') {
    pushUnique(`QC decision is "${qcRecord.qcDecision}" — cannot be authorised by QA.`)
  }

  const tests = qcRecord.tests ?? []
  const incompleteCount = tests.filter((t) => t.status !== 'Completed').length
  if (tests.length === 0) {
    pushUnique('No QC test records attached.')
  } else if (incompleteCount > 0) {
    pushUnique(`Incomplete QC testing: ${incompleteCount} test record(s) not marked Completed.`)
  }

  const reviewStatus = qcRecord.qcSecondReviewStatus
  let coveredMissingReview = false
  if (reviewStatus) {
    if (!reviewStatus.isComplete) {
      if (!reviewStatus.hasAnyReview) {
        pushUnique('Independent QC second-person review is not recorded.')
        coveredMissingReview = true
      } else if (reviewStatus.hasInconsistency && Array.isArray(reviewStatus.issues)) {
        for (const issue of reviewStatus.issues) {
          pushUnique(issue)
        }
      } else {
        pushUnique('Independent QC second-person review is incomplete.')
        coveredMissingReview = true
      }
    }
  } else if (!qcRecord.qcSecondReviewer || !qcRecord.qcSecondReviewedAt) {
    pushUnique('Independent QC second-person review is not recorded.')
    coveredMissingReview = true
  }

  if (qcRecord.qcIntegrityWarning?.hasWarning && Array.isArray(qcRecord.qcIntegrityWarning.warnings)) {
    for (const warning of qcRecord.qcIntegrityWarning.warnings) {
      const lower = String(warning || '').toLowerCase()
      if (coveredMissingReview && lower.includes('no recorded independent second-person review')) {
        continue
      }
      if (incompleteCount > 0 && lower.includes('not marked completed')) {
        continue
      }
      if (tests.length === 0 && lower.includes('no linked test records')) {
        continue
      }
      pushUnique(warning)
    }
  }

  return blockers
}

/**
 * Validates QA COA Authorisation / Rejection.
 */
export function validateQaCoaDecision({
  qcRecord,
  decisionStatus,
  reviewerName,
  remarks = '',
  existingReview = null,
}) {
  if (!qcRecord) {
    return { ok: false, error: 'QC COA record not found.' }
  }
  const reviewer = String(reviewerName || '').trim()
  if (!reviewer) {
    return { ok: false, error: 'Reviewer identity is required.' }
  }

  // Finalisation lock: once a COA is Authorised, neither re-authorisation nor rejection is permitted.
  const currentQaStatus = existingReview?.status ?? qcRecord.qaStatus
  if (currentQaStatus === COA_QA_STATUS.AUTHORISED) {
    const reason = 'This COA is already authorised by QA and cannot be modified or re-authorised.'
    return {
      ok: false,
      blockers: [reason],
      error: reason,
    }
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

  // Enforce separation from QC analyst, reviewers & QC decision maker.
  const qcPeople = [
    qcRecord.qcDecidedBy,
    qcRecord.qcSecondReviewer,
    qcRecord.qcSecondReviewDisplay,
    ...(qcRecord.qcReviewHistory ?? []).map((h) => h?.reviewedBy),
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

  const blockers = getCoaAuthorisationBlockers(qcRecord, existingReview)
  if (blockers.length > 0) {
    return {
      ok: false,
      blockers,
      error: `Cannot authorise COA: ${blockers.join(' ')}`,
    }
  }

  return { ok: true, blockers: [] }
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
  existingRelease = null,
}) {
  const reviewer = String(reviewerName || '').trim()
  if (!reviewer) {
    return { ok: false, error: 'Reviewer identity is required.' }
  }

  // Finalisation lock: once a record is Released, no further Release, Hold, or Reject changes are allowed.
  const currentReleaseStatus = existingRelease?.status ?? qcRecord?.releaseStatus
  if (currentReleaseStatus === RELEASE_STATUS.RELEASED) {
    return {
      ok: false,
      error: 'This record is already Released by QA and is permanently locked from further Release, Hold, or Reject changes.',
    }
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
    qcRecord?.qcSecondReviewDisplay,
    ...(qcRecord?.qcReviewHistory ?? []).map((h) => h?.reviewedBy),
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
