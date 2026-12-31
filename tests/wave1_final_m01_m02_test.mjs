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
  const egConst = await server.ssrLoadModule('/src/modules/entry-gate/utils/constants.js')
  const egBridge = await server.ssrLoadModule('/src/modules/entry-gate/services/entryGateDispatchBridge.js')
  const egStorage = await server.ssrLoadModule('/src/modules/entry-gate/services/entryGateStorage.js')
  const audit = await server.ssrLoadModule('/src/core/audit/auditLogService.js')
  const qaRules = await server.ssrLoadModule('/src/modules/qa/utils/qaRules.js')
  const qaConst = await server.ssrLoadModule('/src/modules/qa/utils/constants.js')

  const { MATERIAL_DIRECTIONS, MATERIAL_STATUS, QA_STATUS } = egConst
  const { COA_QA_STATUS, RELEASE_STATUS } = qaConst

  await test('M-01.1: MATERIAL_STATUS.DISPATCHED is recognised as "Cleared & Dispatched" and flagged by reader', () => {
    assert.equal(MATERIAL_STATUS.DISPATCHED, 'Cleared & Dispatched')
    store.clear()
    egStorage.saveEntryGateState({
      visitors: [],
      vehicles: [],
      gatePasses: [],
      activities: [],
      materials: [
        {
          id: 'MAT-EXITED-1',
          direction: MATERIAL_DIRECTIONS.OUTGOING,
          category: 'Finished Goods',
          dispatchRef: 'DSP-EXITED-1',
          customerName: 'Alpha Pharma',
          materialDescription: 'Demo Finished Product',
          quantityDetails: '100 Boxes',
          vehicleNumber: 'MH-12-AA-1111',
          arrivalTime: '2026-12-30T10:00:00.000Z',
          qaStatus: QA_STATUS.APPROVED,
          qaVerifiedBy: 'Dr. Arjun Mehta',
          qaVerifiedAt: '2026-12-30T10:05:00.000Z',
          status: MATERIAL_STATUS.DISPATCHED,
        },
        {
          id: 'MAT-PEND-1',
          direction: MATERIAL_DIRECTIONS.OUTGOING,
          category: 'Finished Goods',
          dispatchRef: 'DSP-PEND-1',
          customerName: 'Beta Pharma',
          materialDescription: 'Demo Pending Product',
          quantityDetails: '50 Boxes',
          vehicleNumber: 'MH-12-BB-2222',
          arrivalTime: '2026-12-30T11:00:00.000Z',
          qaStatus: QA_STATUS.PENDING,
          status: MATERIAL_STATUS.AWAITING_QA,
        },
      ],
    })

    const dispatches = egBridge.getOutgoingFinishedGoodsDispatches()
    const exited = dispatches.find((d) => d.materialId === 'MAT-EXITED-1')
    const pending = dispatches.find((d) => d.materialId === 'MAT-PEND-1')
    assert.equal(exited.isDispatched, true)
    assert.equal(pending.isDispatched, false)
  })

  await test('M-01.2: applyQaDispatchDecision blocks changes after goods exit Entry Gate without mutating history/audit', () => {
    const beforeAudit = audit.getAuditLogCount()
    const beforeState = egStorage.loadEntryGateState()

    const holdAttempt = egBridge.applyQaDispatchDecision({
      materialId: 'MAT-EXITED-1',
      approved: false,
      reviewer: 'Dr. Arjun Mehta',
      remarks: 'Trying to hold after exit',
    })
    assert.equal(holdAttempt.ok, false)
    assert.match(holdAttempt.error, /exited Entry Gate/i)

    const approveAttempt = egBridge.applyQaDispatchDecision({
      materialId: 'MAT-EXITED-1',
      approved: true,
      reviewer: 'Dr. Arjun Mehta',
      remarks: 'Trying to re-approve after exit',
    })
    assert.equal(approveAttempt.ok, false)
    assert.match(approveAttempt.error, /exited Entry Gate/i)

    const afterState = egStorage.loadEntryGateState()
    const exitedRec = afterState.materials.find((m) => m.id === 'MAT-EXITED-1')
    assert.equal(exitedRec.qaStatus, QA_STATUS.APPROVED)
    assert.equal(exitedRec.status, MATERIAL_STATUS.DISPATCHED)
    assert.equal(afterState.activities.length, beforeState.activities.length)
    assert.equal(audit.getAuditLogCount(), beforeAudit)
  })

  await test('M-01.3: Normal pending dispatch decision still succeeds and writes audit entry', () => {
    const beforeAudit = audit.getAuditLogCount()
    const res = egBridge.applyQaDispatchDecision({
      materialId: 'MAT-PEND-1',
      approved: true,
      reviewer: 'Dr. Arjun Mehta',
      remarks: 'Cleared for exit.',
    })
    assert.equal(res.ok, true)
    const afterState = egStorage.loadEntryGateState()
    const rec = afterState.materials.find((m) => m.id === 'MAT-PEND-1')
    assert.equal(rec.qaStatus, QA_STATUS.APPROVED)
    assert.equal(rec.status, MATERIAL_STATUS.READY_FOR_DISPATCH)
    assert.equal(audit.getAuditLogCount(), beforeAudit + 1)
  })

  await test('M-01.4: QualityReleasePage and DispatchDecisionModal use MATERIAL_STATUS.DISPATCHED and lock exited rows', () => {
    const pageSrc = fs.readFileSync(
      path.resolve('src/modules/qa/pages/QualityReleasePage.jsx'),
      'utf8'
    )
    assert.doesNotMatch(pageSrc, /!==\s*'Dispatched'/, 'Must not hardcode incorrect "Dispatched" string')
    assert.match(pageSrc, /MATERIAL_STATUS\.DISPATCHED/)
    assert.match(pageSrc, /Exited \(Locked\)/)

    const modalSrc = fs.readFileSync(
      path.resolve('src/modules/qa/components/DispatchDecisionModal.jsx'),
      'utf8'
    )
    assert.match(modalSrc, /MATERIAL_STATUS\.DISPATCHED/)
    assert.match(modalSrc, /const submittedRef = useRef\(false\)/)
    assert.match(modalSrc, /disabled=\{isDispatched\}/)
  })

  const validAt = '2026-12-30T10:00:00.000Z'
  const validQc = {
    qcDecisionId: 'QCD-REL-1',
    qcDecision: 'QC Approved',
    qcDecidedBy: 'Meera Kulkarni',
    qcSecondReviewer: 'Rohan Deshmukh (Demo QC Reviewer)',
    qcSecondReviewedAt: validAt,
    tests: [{ id: 'T1', analyst: 'Meera Kulkarni', status: 'Completed' }],
  }
  const authCoa = { status: COA_QA_STATUS.AUTHORISED, reviewer: 'Dr. Arjun Mehta', reviewedAt: validAt }
  const releasedRecord = { id: 'QA-REL-1', qcDecisionId: 'QCD-REL-1', status: RELEASE_STATUS.RELEASED }

  await test('M-02.1: First-time Release works; Released -> Released / Hold / Reject are all blocked', () => {
    const first = qaRules.validateQualityReleaseDecision({
      qcRecord: validQc,
      coaReview: authCoa,
      status: RELEASE_STATUS.RELEASED,
      reviewerName: 'Dr. Arjun Mehta',
      remarks: 'Initial QA release.',
      existingRelease: null,
    })
    assert.equal(first.ok, true)

    for (const attempted of [RELEASE_STATUS.RELEASED, RELEASE_STATUS.HELD, RELEASE_STATUS.REJECTED]) {
      const blocked = qaRules.validateQualityReleaseDecision({
        qcRecord: validQc,
        coaReview: authCoa,
        status: attempted,
        reviewerName: 'Dr. Arjun Mehta',
        remarks: `Attempting ${attempted} after release`,
        existingRelease: releasedRecord,
      })
      assert.equal(blocked.ok, false, `Expected ${attempted} after Released to be blocked`)
      assert.match(blocked.error, /already Released/i)
    }

    // Also blocks when releaseStatus is set on the joined record directly.
    const joinedBlocked = qaRules.validateQualityReleaseDecision({
      qcRecord: { ...validQc, releaseStatus: RELEASE_STATUS.RELEASED },
      coaReview: authCoa,
      status: RELEASE_STATUS.HELD,
      reviewerName: 'Dr. Arjun Mehta',
      remarks: 'Attempting hold on joined released record',
    })
    assert.equal(joinedBlocked.ok, false)
  })

  await test('M-02.2: QaProvider enforces existingRelease before side effects and guards rapid same-tick duplicates', () => {
    const providerSrc = fs.readFileSync(
      path.resolve('src/modules/qa/context/QaProvider.jsx'),
      'utf8'
    )
    const start = providerSrc.indexOf('const recordQualityRelease = useCallback')
    const end = providerSrc.indexOf('const decideEntryGateDispatch = useCallback')
    assert.ok(start >= 0 && end > start)
    const body = providerSrc.slice(start, end)

    const validateIdx = body.indexOf('validateQualityReleaseDecision({')
    const setStateIdx = body.indexOf('setState((prev)')
    const auditIdx = body.indexOf('appendAuditEntry({')
    const notifIdx = body.indexOf('addNotification({')

    assert.ok(validateIdx >= 0 && validateIdx < setStateIdx)
    assert.ok(validateIdx < auditIdx)
    assert.ok(validateIdx < notifIdx)
    assert.match(body, /existingRelease/)
    assert.match(body, /if \(existing\?\.status === RELEASE_STATUS\.RELEASED\)\s*\{\s*return prev\s*\}/)
  })

  await test('M-02.3: ReleaseDecisionForm locks Hold/Reject/Release, shows Already Released notice, and prevents double-click', () => {
    const pageSrc = fs.readFileSync(
      path.resolve('src/modules/qa/pages/QualityReleasePage.jsx'),
      'utf8'
    )
    assert.match(pageSrc, /const submittedRef = useRef\(false\)/)
    assert.match(pageSrc, /if \(submittedRef\.current\) return/)
    assert.match(pageSrc, /const isAlreadyReleased =/)
    assert.match(pageSrc, /disabled=\{isAlreadyReleased\}/)
    assert.match(pageSrc, /disabled=\{isAlreadyReleased \|\| !eligibility\.eligible\}/)
    assert.match(pageSrc, /Already Released/)
  })

  await test('M-02.4: Existing QA COA finalisation remains intact', () => {
    const coaBlocked = qaRules.validateQaCoaDecision({
      qcRecord: validQc,
      decisionStatus: COA_QA_STATUS.REJECTED,
      reviewerName: 'Dr. Arjun Mehta',
      remarks: 'Attempt reject after authorised',
      existingReview: authCoa,
    })
    assert.equal(coaBlocked.ok, false)
    assert.match(coaBlocked.error, /already authorised/i)
  })

  const failed = results.filter((r) => r.status === 'FAIL').length
  console.log(`\nWave 1 Final M-01/M-02 Summary: ${results.length - failed}/${results.length} passed`)
  if (failed > 0) process.exitCode = 1
} finally {
  await server.close()
}
