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
  const qcReader = await server.ssrLoadModule('/src/modules/qc/services/qcReader.js')
  const qcConst = await server.ssrLoadModule('/src/modules/qc/utils/constants.js')

  const { COA_QA_STATUS } = qaConst
  const { DECISION_OUTCOMES, REQUEST_STATUS, TEST_STATUS } = qcConst
  const validAt = '2026-12-30T10:00:00.000Z'

  const baseValidRecord = {
    qcDecisionId: 'DEMO-QCD-2026-200',
    qcRequestId: 'DEMO-QCR-2026-200',
    arNumber: 'BB-2026-200',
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
        { reviewedBy: 'Rohan Deshmukh (Demo QC Reviewer)', reviewedAt: validAt, reviewRemark: 'OK' },
      ],
      issues: [],
    },
    qcReviewHistory: [
      { reviewedBy: 'Rohan Deshmukh (Demo QC Reviewer)', reviewedAt: validAt, reviewRemark: 'OK' },
    ],
    qcIntegrityWarning: null,
    tests: [
      { id: 'T1', analyst: 'Meera Kulkarni', status: TEST_STATUS.COMPLETED },
      { id: 'T2', analyst: 'Meera Kulkarni', status: TEST_STATUS.COMPLETED },
    ],
  }

  await test('1. Missing second-person reviewer alone is reported and blocks QA authorisation', () => {
    const rec = {
      ...baseValidRecord,
      qcSecondReviewer: '',
      qcSecondReviewedAt: null,
      qcSecondReviewStatus: {
        isComplete: false,
        hasAnyReview: false,
        hasInconsistency: false,
        reviewer: '',
        reviewedAt: null,
        reviewHistory: [],
        issues: [],
      },
      qcReviewHistory: [],
    }
    const blockers = qaRules.getCoaAuthorisationBlockers(rec)
    assert.equal(blockers.length, 1)
    assert.match(blockers[0], /second-person review is not recorded/i)

    const res = qaRules.validateQaCoaDecision({
      qcRecord: rec,
      decisionStatus: COA_QA_STATUS.AUTHORISED,
      reviewerName: 'Dr. Arjun Mehta',
      remarks: 'Attempted approve',
    })
    assert.equal(res.ok, false)
    assert.match(res.error, /second-person review is not recorded/i)
  })

  await test('2. Incomplete tests alone are reported and block QA authorisation', () => {
    const rec = {
      ...baseValidRecord,
      tests: [
        { id: 'T1', analyst: 'Meera Kulkarni', status: TEST_STATUS.REQUIRES_REVIEW },
        { id: 'T2', analyst: 'Meera Kulkarni', status: TEST_STATUS.COMPLETED },
      ],
    }
    const blockers = qaRules.getCoaAuthorisationBlockers(rec)
    assert.equal(blockers.length, 1)
    assert.match(blockers[0], /1 test record\(s\) not marked Completed/i)

    const res = qaRules.validateQaCoaDecision({
      qcRecord: rec,
      decisionStatus: COA_QA_STATUS.AUTHORISED,
      reviewerName: 'Dr. Arjun Mehta',
      remarks: 'Attempted approve',
    })
    assert.equal(res.ok, false)
    assert.match(res.error, /incomplete qc testing/i)
  })

  await test('3. DEMO-AR-2026-102 (missing reviewer + Requires Review test) reports BOTH blockers together and keeps Reject COA permitted', () => {
    store.clear()
    store.set(
      'bbms:qc:state_v1',
      JSON.stringify({
        testingRequests: [
          {
            id: 'DEMO-QCR-2026-101',
            arNumber: 'DEMO-AR-2026-102',
            materialName: 'Lactose Monohydrate — Grade Demo',
            materialCode: 'DEMO-RM-001',
            receivedQty: 500,
            unit: 'kg',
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
            testName: 'Demo Visual Check',
            analyst: 'Meera Kulkarni',
            status: TEST_STATUS.REQUIRES_REVIEW,
          },
          {
            id: 'DEMO-TST-2026-102',
            qcRequestId: 'DEMO-QCR-2026-101',
            testName: 'Demo ID Check',
            analyst: 'Meera Kulkarni',
            status: TEST_STATUS.COMPLETED,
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
      })
    )

    const [coa] = qcReader.getQcCoaRecords()
    const blockers = qaRules.getCoaAuthorisationBlockers(coa)
    assert.ok(blockers.length >= 2, `Expected >= 2 blockers, got: ${JSON.stringify(blockers)}`)
    assert.ok(blockers.some((b) => /1 test record\(s\) not marked Completed/i.test(b)))
    assert.ok(blockers.some((b) => /second-person review is not recorded/i.test(b)))

    const authRes = qaRules.validateQaCoaDecision({
      qcRecord: coa,
      decisionStatus: COA_QA_STATUS.AUTHORISED,
      reviewerName: 'Dr. Arjun Mehta',
      remarks: 'Attempted approve',
    })
    assert.equal(authRes.ok, false)
    assert.ok(authRes.blockers.length >= 2)
    assert.match(authRes.error, /not marked Completed/i)
    assert.match(authRes.error, /second-person review is not recorded/i)

    // Reject COA remains allowed with mandatory remarks.
    const rejectRes = qaRules.validateQaCoaDecision({
      qcRecord: coa,
      decisionStatus: COA_QA_STATUS.REJECTED,
      reviewerName: 'Dr. Arjun Mehta',
      remarks: 'Missing second-person review and incomplete test record.',
    })
    assert.equal(rejectRes.ok, true)
  })

  await test('4. Valid complete COA passes getCoaAuthorisationBlockers and validateQaCoaDecision', () => {
    const blockers = qaRules.getCoaAuthorisationBlockers(baseValidRecord)
    assert.deepEqual(blockers, [])

    const res = qaRules.validateQaCoaDecision({
      qcRecord: baseValidRecord,
      decisionStatus: COA_QA_STATUS.AUTHORISED,
      reviewerName: 'Dr. Arjun Mehta',
      remarks: 'All QC checks and review verified.',
    })
    assert.equal(res.ok, true)
  })

  await test('5. UI level safeguards: disabled attribute, click handler guard, all blockers rendered, Reject COA kept available', () => {
    const modalSrc = fs.readFileSync(
      path.resolve('src/modules/qa/components/CoaReviewModal.jsx'),
      'utf8'
    )
    const buttonSrc = fs.readFileSync(
      path.resolve('src/components/common/Button.jsx'),
      'utf8'
    )

    assert.match(buttonSrc, /<button[\s\S]*disabled=\{disabled\}/, 'Button must forward disabled to native <button>')
    assert.match(modalSrc, /getCoaAuthorisationBlockers\(record/, 'Modal must use shared blocker helper')
    assert.match(modalSrc, /disabled=\{!canAuthorise\}/, 'Authorise COA button must be disabled when !canAuthorise')
    assert.match(
      modalSrc,
      /decisionStatus === COA_QA_STATUS\.AUTHORISED && !canAuthorise/,
      'Click handler must independently block Authorised when !canAuthorise'
    )
    assert.match(modalSrc, /blockers\.map\(/, 'Modal must display all blocking reasons together')
    assert.doesNotMatch(
      modalSrc,
      /variant="danger-outline"[^>]*disabled=\{!canAuthorise\}/,
      'Reject COA must remain available even when authorisation is blocked'
    )
  })

  const failed = results.filter((r) => r.status === 'FAIL').length
  console.log(`\nWave 1.2 QA COA UI Verification Summary: ${results.length - failed}/${results.length} passed`)
  if (failed > 0) process.exitCode = 1
} finally {
  await server.close()
}
