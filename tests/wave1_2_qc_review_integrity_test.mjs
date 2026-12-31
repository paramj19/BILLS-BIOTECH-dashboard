import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createServer } from 'vite'

const store = new Map()
globalThis.window = {
  localStorage: {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  },
}

const server = await createServer({
  root: process.cwd(),
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'silent',
})

const results = []
async function test(name, fn) {
  try {
    await fn()
    results.push({ name, status: 'PASS' })
    console.log(`PASS  ${name}`)
  } catch (err) {
    results.push({ name, status: 'FAIL', error: err.message })
    console.error(`FAIL  ${name}: ${err.message}`)
  }
}

try {
  const qcRules = await server.ssrLoadModule('/src/modules/qc/utils/qcRules.js')
  const qcStorage = await server.ssrLoadModule('/src/modules/qc/services/qcStorage.js')
  const qcReader = await server.ssrLoadModule('/src/modules/qc/services/qcReader.js')
  const qcConst = await server.ssrLoadModule('/src/modules/qc/utils/constants.js')
  const qaRules = await server.ssrLoadModule('/src/modules/qa/utils/qaRules.js')
  const qaConst = await server.ssrLoadModule('/src/modules/qa/utils/constants.js')

  const { DECISION_OUTCOMES, REQUEST_STATUS, TEST_STATUS } = qcConst
  const { COA_QA_STATUS, RELEASE_STATUS } = qaConst

  const validAt = '2026-12-30T10:00:00.000Z'
  const otherAt = '2026-12-30T12:00:00.000Z'

  await test('1. getSecondReviewStatus flags partial/invalid top-level review fields', () => {
    const missingTs = qcRules.getSecondReviewStatus({
      reviewedBy: 'Rohan Deshmukh (Demo QC Reviewer)',
      reviewedAt: null,
      reviewHistory: [],
    })
    assert.equal(missingTs.isComplete, false)
    assert.equal(missingTs.hasInconsistency, true)
    assert.equal(missingTs.hasAnyReview, true)

    const badTs = qcRules.getSecondReviewStatus({
      reviewedBy: 'Rohan Deshmukh (Demo QC Reviewer)',
      reviewedAt: 'not-a-date',
    })
    assert.equal(badTs.isComplete, false)
    assert.equal(badTs.hasInconsistency, true)
    assert.equal(badTs.reviewedAt, null)

    const missingReviewer = qcRules.getSecondReviewStatus({
      reviewedBy: '',
      reviewedAt: validAt,
    })
    assert.equal(missingReviewer.isComplete, false)
    assert.equal(missingReviewer.hasInconsistency, true)
  })

  await test('2. getSecondReviewStatus detects mismatches between top-level fields and reviewHistory', () => {
    const historyOnly = qcRules.getSecondReviewStatus({
      reviewedBy: '',
      reviewedAt: null,
      reviewHistory: [{ reviewedBy: 'Rohan Deshmukh', reviewedAt: validAt, reviewRemark: 'OK' }],
    })
    assert.equal(historyOnly.isComplete, false)
    assert.equal(historyOnly.hasInconsistency, true)
    assert.equal(historyOnly.hasAnyReview, true)

    const emptyHistoryArray = qcRules.getSecondReviewStatus({
      reviewedBy: 'Rohan Deshmukh',
      reviewedAt: validAt,
      reviewHistory: [],
    })
    assert.equal(emptyHistoryArray.isComplete, false)
    assert.equal(emptyHistoryArray.hasInconsistency, true)

    const reviewerMismatch = qcRules.getSecondReviewStatus({
      reviewedBy: 'Rohan Deshmukh',
      reviewedAt: validAt,
      reviewHistory: [{ reviewedBy: 'Ananya Joshi', reviewedAt: validAt, reviewRemark: 'Mismatch' }],
    })
    assert.equal(reviewerMismatch.isComplete, false)
    assert.equal(reviewerMismatch.hasInconsistency, true)

    const timeMismatch = qcRules.getSecondReviewStatus({
      reviewedBy: 'Rohan Deshmukh',
      reviewedAt: validAt,
      reviewHistory: [{ reviewedBy: 'Rohan Deshmukh', reviewedAt: otherAt, reviewRemark: 'Mismatch' }],
    })
    assert.equal(timeMismatch.isComplete, false)
    assert.equal(timeMismatch.hasInconsistency, true)

    const malformed = qcRules.getSecondReviewStatus({
      reviewedBy: 'Rohan Deshmukh',
      reviewedAt: validAt,
      reviewHistory: [
        { reviewedBy: 'Rohan Deshmukh', reviewedAt: validAt, reviewRemark: 'OK' },
        { reviewedBy: '', reviewedAt: null, reviewRemark: 'Corrupt older entry' },
      ],
    })
    assert.equal(malformed.isComplete, false)
    assert.equal(malformed.hasInconsistency, true)
  })

  await test('3. getSecondReviewStatus accepts consistent review and preserves valid records', () => {
    const ok = qcRules.getSecondReviewStatus({
      reviewedBy: 'Rohan Deshmukh (Demo QC Reviewer)',
      reviewedAt: validAt,
      reviewHistory: [
        {
          reviewedBy: 'Rohan Deshmukh (Demo QC Reviewer)',
          reviewedAt: validAt,
          reviewRemark: 'Independently verified.',
        },
      ],
    })
    assert.equal(ok.isComplete, true)
    assert.equal(ok.hasInconsistency, false)
    assert.equal(ok.hasAnyReview, true)
    assert.equal(ok.reviewer, 'Rohan Deshmukh (Demo QC Reviewer)')
    assert.equal(ok.reviewedAt, validAt)
  })

  await test('4. validateQcDecisionInput blocks QC Approved on missing or inconsistent reviewHistory', () => {
    const tests = [{ id: 'T1', analyst: 'Meera Kulkarni', status: TEST_STATUS.COMPLETED }]

    const historyMismatchReq = {
      id: 'QCR-1',
      receivedQty: 100,
      unit: 'kg',
      reviewedBy: 'Rohan Deshmukh (Demo QC Reviewer)',
      reviewedAt: validAt,
      reviewHistory: [
        { reviewedBy: 'Ananya Joshi (Demo QC Lead)', reviewedAt: validAt, reviewRemark: 'Different' },
      ],
    }
    const res1 = qcRules.validateQcDecisionInput({
      request: historyMismatchReq,
      relatedTests: tests,
      decision: DECISION_OUTCOMES.APPROVED,
      releasedQty: 100,
      actorName: 'Meera Kulkarni',
    })
    assert.equal(res1.ok, false)
    assert.match(res1.error, /inconsistent/i)

    const historyOnlyReq = {
      id: 'QCR-2',
      receivedQty: 100,
      unit: 'kg',
      reviewedBy: '',
      reviewedAt: null,
      reviewHistory: [
        { reviewedBy: 'Rohan Deshmukh (Demo QC Reviewer)', reviewedAt: validAt, reviewRemark: 'OK' },
      ],
    }
    const res2 = qcRules.validateQcDecisionInput({
      request: historyOnlyReq,
      relatedTests: tests,
      decision: DECISION_OUTCOMES.APPROVED,
      releasedQty: 100,
      actorName: 'Meera Kulkarni',
    })
    assert.equal(res2.ok, false)
    assert.match(res2.error, /inconsistent/i)
  })

  await test('5. evaluateTestEditLock locks tests when reviewHistory exists even if top-level fields are blank', () => {
    const lock = qcRules.evaluateTestEditLock({
      request: {
        id: 'QCR-LOCK',
        status: REQUEST_STATUS.IN_TESTING,
        reviewedBy: '',
        reviewedAt: null,
        reviewHistory: [
          { reviewedBy: 'Rohan Deshmukh (Demo QC Reviewer)', reviewedAt: validAt, reviewRemark: 'Signed' },
        ],
      },
      decisions: [],
      qaCoaStatus: null,
    })
    assert.equal(lock.locked, true)
    assert.match(lock.reason, /second-person review/i)
  })

  await test('6. migrateQcState flags legacy unreviewed QC Approved (DEMO-AR-2026-102) non-destructively', () => {
    const legacyState = {
      testingRequests: [
        {
          id: 'DEMO-QCR-2026-101',
          arNumber: 'DEMO-AR-2026-102',
          materialName: 'Lactose Monohydrate — Grade Demo',
          materialCode: 'DEMO-RM-001',
          receivedQty: 500,
          unit: 'kg',
          requestDate: validAt,
          status: REQUEST_STATUS.APPROVED,
          reviewedBy: '',
          reviewedAt: null,
          reviewHistory: [],
        },
      ],
      samples: [],
      testRecords: [
        {
          id: 'DEMO-TST-2026-101',
          qcRequestId: 'DEMO-QCR-2026-101',
          arNumber: 'DEMO-AR-2026-102',
          analyst: 'Meera Kulkarni',
          status: TEST_STATUS.REQUIRES_REVIEW,
        },
      ],
      decisions: [
        {
          id: 'DEMO-QCD-2026-101',
          qcRequestId: 'DEMO-QCR-2026-101',
          arNumber: 'DEMO-AR-2026-102',
          materialName: 'Lactose Monohydrate — Grade Demo',
          materialCode: 'DEMO-RM-001',
          decision: DECISION_OUTCOMES.APPROVED,
          releasedQty: 500,
          releasedUnit: 'kg',
          decidedBy: 'Meera Kulkarni',
          decisionDate: validAt,
        },
      ],
      activities: [],
      labItems: [],
    }

    const migrated = qcStorage.migrateQcState(legacyState)
    const req = migrated.testingRequests[0]
    const dec = migrated.decisions[0]
    const tst = migrated.testRecords[0]

    // Must NOT fabricate reviewer or timestamp, must NOT alter historical status/decision.
    assert.equal(req.reviewedBy, '')
    assert.equal(req.reviewedAt, null)
    assert.deepEqual(req.reviewHistory, [])
    assert.equal(dec.decision, DECISION_OUTCOMES.APPROVED)
    assert.equal(tst.status, TEST_STATUS.REQUIRES_REVIEW)

    // Must attach non-destructive integrity warnings.
    assert.equal(req.integrityWarning?.hasWarning, true)
    assert.equal(req.integrityWarning?.isLegacyUnreviewed, true)
    assert.equal(dec.integrityWarning?.hasWarning, true)
    assert.ok(dec.integrityWarning.warnings.some((w) => /no recorded independent second-person review/i.test(w)))
    assert.ok(dec.integrityWarning.warnings.some((w) => /not marked Completed/i.test(w)))
  })

  await test('7. migrateQcState preserves mismatched reviewHistory without silently promoting it', () => {
    const legacyMismatch = {
      testingRequests: [
        {
          id: 'DEMO-QCR-MISMATCH',
          arNumber: 'DEMO-AR-MISMATCH',
          receivedQty: 100,
          unit: 'kg',
          status: REQUEST_STATUS.APPROVED,
          reviewedBy: '',
          reviewedAt: null,
          reviewHistory: [
            { reviewedBy: 'Rohan Deshmukh', reviewedAt: validAt, reviewRemark: 'Legacy entry' },
          ],
        },
      ],
      samples: [],
      testRecords: [{ id: 'T-1', qcRequestId: 'DEMO-QCR-MISMATCH', analyst: 'Meera Kulkarni', status: TEST_STATUS.COMPLETED }],
      decisions: [
        {
          id: 'DEMO-QCD-MISMATCH',
          qcRequestId: 'DEMO-QCR-MISMATCH',
          decision: DECISION_OUTCOMES.APPROVED,
          decidedBy: 'Meera Kulkarni',
          decisionDate: validAt,
        },
      ],
      activities: [],
      labItems: [],
    }
    const migrated = qcStorage.migrateQcState(legacyMismatch)
    const req = migrated.testingRequests[0]
    assert.equal(req.reviewedBy, '')
    assert.equal(req.reviewedAt, null)
    assert.equal(req.reviewHistory.length, 1)
    assert.equal(req.integrityWarning?.hasWarning, true)
    assert.equal(req.integrityWarning?.isLegacyUnreviewed, false)
  })

  await test('8. qcReader hides unverified reviewer and QA strictly blocks integrity-flagged records', () => {
    store.clear()
    store.set(
      'bbms:qc:state_v1',
      JSON.stringify({
        testingRequests: [
          {
            id: 'DEMO-QCR-2026-101',
            arNumber: 'DEMO-AR-2026-102',
            materialName: 'Legacy Demo Material',
            materialCode: 'DEMO-RM-001',
            receivedQty: 500,
            unit: 'kg',
            status: REQUEST_STATUS.APPROVED,
            reviewedBy: '',
            reviewedAt: null,
            reviewHistory: [
              { reviewedBy: 'Rohan Deshmukh', reviewedAt: validAt, reviewRemark: 'Unlinked' },
            ],
          },
        ],
        samples: [],
        testRecords: [
          {
            id: 'DEMO-TST-2026-101',
            qcRequestId: 'DEMO-QCR-2026-101',
            testName: 'Demo Check',
            analyst: 'Meera Kulkarni',
            status: TEST_STATUS.REQUIRES_REVIEW,
          },
        ],
        decisions: [
          {
            id: 'DEMO-QCD-2026-101',
            qcRequestId: 'DEMO-QCR-2026-101',
            arNumber: 'DEMO-AR-2026-102',
            materialName: 'Legacy Demo Material',
            materialCode: 'DEMO-RM-001',
            decision: DECISION_OUTCOMES.APPROVED,
            releasedQty: 500,
            releasedUnit: 'kg',
            decidedBy: 'Meera Kulkarni',
            decisionDate: validAt,
          },
        ],
        activities: [],
        labItems: [],
      })
    )

    const [coa] = qcReader.getQcCoaRecords()
    assert.equal(coa.qcSecondReviewer, '')
    assert.equal(coa.qcSecondReviewedAt, null)
    assert.equal(coa.qcReviewHistory.length, 1)
    assert.equal(coa.qcIntegrityWarning?.hasWarning, true)

    const qaAuth = qaRules.validateQaCoaDecision({
      qcRecord: coa,
      decisionStatus: COA_QA_STATUS.AUTHORISED,
      reviewerName: 'Dr. Arjun Mehta',
      remarks: 'Attempted authorise',
    })
    assert.equal(qaAuth.ok, false)

    // Even someone listed only in qcReviewHistory cannot self-authorise via QA.
    const cleanCompletedWithHistory = {
      ...coa,
      qcDecision: 'QC Approved',
      qcIntegrityWarning: null,
      qcSecondReviewer: 'Ananya Joshi',
      qcSecondReviewedAt: validAt,
      qcSecondReviewStatus: { isComplete: true, hasInconsistency: false, issues: [] },
      tests: [{ id: 'T1', analyst: 'Meera Kulkarni', status: 'Completed' }],
      qcReviewHistory: [{ reviewedBy: 'Dr. Arjun Mehta', reviewedAt: validAt }],
    }
    const selfHistoryQa = qaRules.validateQaCoaDecision({
      qcRecord: cleanCompletedWithHistory,
      decisionStatus: COA_QA_STATUS.AUTHORISED,
      reviewerName: 'Dr. Arjun Mehta',
      remarks: 'Self attempt',
    })
    assert.equal(selfHistoryQa.ok, false)
    assert.match(selfHistoryQa.error, /independent review required/i)

    const eligibility = qaRules.evaluateReleaseEligibility({
      qcRecord: coa,
      coaReview: { status: COA_QA_STATUS.AUTHORISED },
    })
    assert.equal(eligibility.eligible, false)

    const releaseAttempt = qaRules.validateQualityReleaseDecision({
      qcRecord: coa,
      coaReview: { status: COA_QA_STATUS.AUTHORISED },
      status: RELEASE_STATUS.RELEASED,
      reviewerName: 'Dr. Arjun Mehta',
      remarks: 'Attempt release',
    })
    assert.equal(releaseAttempt.ok, false)
  })

  await test('9. Static safeguards: markRequestReviewed blocked post-decision, UI uses shared helper, no duplicate A.R. field', () => {
    const providerSrc = fs.readFileSync(
      path.resolve('src/modules/qc/context/QcProvider.jsx'),
      'utf8'
    )
    assert.match(
      providerSrc,
      /hasFinalDecision\s*\|\|\s*isClosedStatus/,
      'markRequestReviewed must block review after final QC decision or closed status'
    )

    const decisionsPageSrc = fs.readFileSync(
      path.resolve('src/modules/qc/pages/QcDecisionsPage.jsx'),
      'utf8'
    )
    const arLabelCount = (decisionsPageSrc.match(/label:\s*'A\.R\. Number/g) ?? []).length
    assert.equal(arLabelCount, 1, 'Decision Details modal must not duplicate A.R. Number field')
    assert.match(decisionsPageSrc, /No second-person review recorded/)
    assert.match(decisionsPageSrc, /getSecondReviewStatus/)
    assert.match(decisionsPageSrc, /evaluateQcApprovalIntegrity/)

    const decisionModalSrc = fs.readFileSync(
      path.resolve('src/modules/qc/components/QcDecisionModal.jsx'),
      'utf8'
    )
    assert.match(decisionModalSrc, /getSecondReviewStatus/)

    const coaPrintSrc = fs.readFileSync(
      path.resolve('src/modules/qc/components/CoaPrintModal.jsx'),
      'utf8'
    )
    assert.match(coaPrintSrc, /evaluateQcApprovalIntegrity/)
    assert.match(coaPrintSrc, /Missing review/)

    const qaModalSrc = fs.readFileSync(
      path.resolve('src/modules/qa/components/CoaReviewModal.jsx'),
      'utf8'
    )
    assert.match(qaModalSrc, /qcSecondReviewStatus/)
    assert.match(qaModalSrc, /getCoaAuthorisationBlockers/)
    const qaRulesSrc = fs.readFileSync(
      path.resolve('src/modules/qa/utils/qaRules.js'),
      'utf8'
    )
    assert.match(qaRulesSrc, /qcIntegrityWarning/)
  })

  const failed = results.filter((r) => r.status === 'FAIL').length
  console.log(`\nWave 1.2 QC Review Integrity Summary: ${results.length - failed}/${results.length} passed`)
  if (failed > 0) process.exitCode = 1
} finally {
  await server.close()
}
