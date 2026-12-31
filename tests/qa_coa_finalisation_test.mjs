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
  const qaRules = await server.ssrLoadModule('/src/modules/qa/utils/qaRules.js')
  const qaConst = await server.ssrLoadModule('/src/modules/qa/utils/constants.js')
  const qaStorage = await server.ssrLoadModule('/src/modules/qa/services/qaStorage.js')
  const qcConst = await server.ssrLoadModule('/src/modules/qc/utils/constants.js')

  const { COA_QA_STATUS } = qaConst
  const { DECISION_OUTCOMES, TEST_STATUS } = qcConst
  const validAt = '2026-12-30T10:00:00.000Z'

  const baseRecord = {
    qcDecisionId: 'DEMO-QCD-2026-005',
    qcRequestId: 'DEMO-QCR-2026-005',
    arNumber: 'BB-2026-005',
    materialName: 'Lactose Monohydrate — Grade Demo',
    materialCode: 'DEMO-RM-001',
    qcDecision: DECISION_OUTCOMES.APPROVED,
    qcDecidedBy: 'Meera Kulkarni',
    qcSecondReviewer: 'Rohan Deshmukh (Demo QC Reviewer)',
    qcSecondReviewedAt: validAt,
    qcSecondReviewStatus: {
      isComplete: true,
      hasAnyReview: true,
      hasInconsistency: false,
      reviewer: 'Rohan Deshmukh (Demo QC Reviewer)',
      reviewedAt: validAt,
      reviewHistory: [
        { reviewedBy: 'Rohan Deshmukh (Demo QC Reviewer)', reviewedAt: validAt, reviewRemark: 'Verified.' },
      ],
      issues: [],
    },
    qcReviewHistory: [
      { reviewedBy: 'Rohan Deshmukh (Demo QC Reviewer)', reviewedAt: validAt, reviewRemark: 'Verified.' },
    ],
    qcIntegrityWarning: null,
    tests: [{ id: 'TST-5', analyst: 'Meera Kulkarni', status: TEST_STATUS.COMPLETED }],
  }

  const authorisedReview = {
    id: 'QA-COA-005',
    qcDecisionId: 'DEMO-QCD-2026-005',
    arNumber: 'BB-2026-005',
    status: COA_QA_STATUS.AUTHORISED,
    reviewer: 'Dr. Arjun Mehta',
    reviewedAt: validAt,
    remarks: 'COA authorised by QA.',
    history: [
      { status: COA_QA_STATUS.AUTHORISED, reviewer: 'Dr. Arjun Mehta', at: validAt, remarks: 'COA authorised by QA.' },
      { status: COA_QA_STATUS.AUTHORISED, reviewer: 'Dr. Arjun Mehta', at: validAt, remarks: 'COA authorised by QA.' },
    ],
  }

  await test('1. Successful first-time authorisation passes blocker check and rule validation', () => {
    assert.deepEqual(qaRules.getCoaAuthorisationBlockers(baseRecord, null), [])
    const res = qaRules.validateQaCoaDecision({
      qcRecord: baseRecord,
      decisionStatus: COA_QA_STATUS.AUTHORISED,
      reviewerName: 'Dr. Arjun Mehta',
      remarks: 'First-time authorisation verified.',
      existingReview: null,
    })
    assert.equal(res.ok, true)
    assert.deepEqual(res.blockers, [])
  })

  await test('2. Repeated authorisation is blocked by both getCoaAuthorisationBlockers and validateQaCoaDecision', () => {
    const blockers = qaRules.getCoaAuthorisationBlockers(baseRecord, authorisedReview)
    assert.ok(blockers.some((b) => /already authorised/i.test(b)))

    const res = qaRules.validateQaCoaDecision({
      qcRecord: baseRecord,
      decisionStatus: COA_QA_STATUS.AUTHORISED,
      reviewerName: 'Dr. Arjun Mehta',
      remarks: 'Duplicate click attempt',
      existingReview: authorisedReview,
    })
    assert.equal(res.ok, false)
    assert.match(res.error, /already authorised/i)

    // Also blocks when status is present on the joined record even without explicit existingReview arg.
    const joined = { ...baseRecord, qaStatus: COA_QA_STATUS.AUTHORISED }
    const resJoined = qaRules.validateQaCoaDecision({
      qcRecord: joined,
      decisionStatus: COA_QA_STATUS.AUTHORISED,
      reviewerName: 'Dr. Arjun Mehta',
    })
    assert.equal(resJoined.ok, false)
  })

  await test('3. Reject COA is also blocked once a COA is already Authorised', () => {
    const res = qaRules.validateQaCoaDecision({
      qcRecord: baseRecord,
      decisionStatus: COA_QA_STATUS.REJECTED,
      reviewerName: 'Dr. Arjun Mehta',
      remarks: 'Attempting to reject after authorisation',
      existingReview: authorisedReview,
    })
    assert.equal(res.ok, false)
    assert.match(res.error, /already authorised/i)
  })

  await test('4. migrateQaState preserves existing duplicate historical entries verbatim without deletion', () => {
    const saved = {
      coaReviews: [authorisedReview],
      qualityReleases: [],
      activities: [],
    }
    const migrated = qaStorage.migrateQaState(saved)
    assert.equal(migrated.coaReviews.length, 1)
    assert.equal(migrated.coaReviews[0].history.length, 2)
  })

  await test('5. Provider enforces existingReview before side effects and guards rapid same-tick updates', () => {
    const providerSrc = fs.readFileSync(
      path.resolve('src/modules/qa/context/QaProvider.jsx'),
      'utf8'
    )
    const fnStart = providerSrc.indexOf('const recordCoaDecision = useCallback')
    const fnEnd = providerSrc.indexOf('const recordQualityRelease = useCallback')
    assert.ok(fnStart >= 0 && fnEnd > fnStart)
    const body = providerSrc.slice(fnStart, fnEnd)

    // existingReview must be passed to validateQaCoaDecision before setState / appendAuditEntry / addNotification.
    const validateIdx = body.indexOf('validateQaCoaDecision({')
    const setStateIdx = body.indexOf('setState((prev)')
    const auditIdx = body.indexOf('appendAuditEntry({')
    const notifIdx = body.indexOf('addNotification({')

    assert.ok(validateIdx >= 0 && validateIdx < setStateIdx)
    assert.ok(validateIdx < auditIdx)
    assert.ok(validateIdx < notifIdx)
    assert.match(body, /existingReview/)
    assert.match(body, /if \(existing\?\.status === COA_QA_STATUS\.AUTHORISED\)\s*\{\s*return prev\s*\}/)
  })

  await test('6. CoaReviewModal locks both Authorise COA & Reject COA after authorisation and prevents rapid double-click', () => {
    const modalSrc = fs.readFileSync(
      path.resolve('src/modules/qa/components/CoaReviewModal.jsx'),
      'utf8'
    )
    assert.match(modalSrc, /const submittedRef = useRef\(false\)/)
    assert.match(modalSrc, /if \(submittedRef\.current\) return/)
    assert.match(modalSrc, /submittedRef\.current = true/)
    assert.match(modalSrc, /submittedRef\.current = false/)
    assert.match(modalSrc, /const isAlreadyAuthorised =/)
    assert.match(modalSrc, /const canReject = !isAlreadyAuthorised/)
    assert.match(modalSrc, /disabled=\{!canReject\}/)
    assert.match(modalSrc, /disabled=\{!canAuthorise\}/)
    assert.match(modalSrc, /COA Already Authorised/)
    assert.match(modalSrc, /getCoaAuthorisationBlockers\(record, record\.qaReview\)/)
  })

  const failed = results.filter((r) => r.status === 'FAIL').length
  console.log(`\nQA COA Finalisation Summary: ${results.length - failed}/${results.length} passed`)
  if (failed > 0) process.exitCode = 1
} finally {
  await server.close()
}
