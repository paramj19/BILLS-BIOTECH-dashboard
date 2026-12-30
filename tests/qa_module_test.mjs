import assert from 'node:assert/strict'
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
  const registry = await server.ssrLoadModule('/src/app/moduleRegistry.js')
  const rolesMod = await server.ssrLoadModule('/src/core/auth/roles.js')
  const perms = await server.ssrLoadModule('/src/core/permissions/permissions.js')
  const qaPerms = await server.ssrLoadModule('/src/modules/qa/permissions.js')
  const qcPerms = await server.ssrLoadModule('/src/modules/qc/permissions.js')
  const egPerms = await server.ssrLoadModule('/src/modules/entry-gate/permissions.js')
  const qaRules = await server.ssrLoadModule('/src/modules/qa/utils/qaRules.js')
  const qaConst = await server.ssrLoadModule('/src/modules/qa/utils/constants.js')
  const qaStorage = await server.ssrLoadModule('/src/modules/qa/services/qaStorage.js')
  const qaReader = await server.ssrLoadModule('/src/modules/qa/services/qaReader.js')
  const qcStorage = await server.ssrLoadModule('/src/modules/qc/services/qcStorage.js')
  const qcReader = await server.ssrLoadModule('/src/modules/qc/services/qcReader.js')
  const egStorage = await server.ssrLoadModule('/src/modules/entry-gate/services/entryGateStorage.js')
  const egBridge = await server.ssrLoadModule('/src/modules/entry-gate/services/entryGateDispatchBridge.js')

  const { ROLE_IDS } = rolesMod
  const { COA_QA_STATUS, RELEASE_STATUS } = qaConst

  // 1. Module Registry mounts QA as 4th active module
  await test('1. Registry mounts entry-gate, warehouse, qc, and qa (3 future disabled)', () => {
    assert.deepEqual(
      registry.getEnabledModules().map((m) => m.id),
      ['entry-gate', 'warehouse', 'qc', 'qa']
    )
    assert.deepEqual(
      registry.getDisabledModules().map((m) => m.id),
      ['production', 'engineering', 'hr-admin']
    )
  })

  // 2. Strict RBAC separation & sidebar visibility
  await test('2. QA permissions isolate QA, QC, Warehouse, Security, and HR/Admin (sidebar & routes)', async () => {
    const nav = await server.ssrLoadModule('/src/app/navigation.js')
    const qaSections = nav
      .buildNavigationForPermissions((p) => perms.roleHasPermission(ROLE_IDS.QA, p))
      .sections.map((s) => s.id)
    assert.deepEqual(qaSections, ['core-workspace', 'qa'])

    const whSections = nav
      .buildNavigationForPermissions((p) => perms.roleHasPermission(ROLE_IDS.WAREHOUSE, p))
      .sections.map((s) => s.id)
    assert.deepEqual(whSections, ['core-workspace', 'warehouse'])

    const qcSections = nav
      .buildNavigationForPermissions((p) => perms.roleHasPermission(ROLE_IDS.QC, p))
      .sections.map((s) => s.id)
    assert.deepEqual(qcSections, ['core-workspace', 'qc'])

    // QA owns COA review, quality release & Entry Gate QA_VERIFY — NO direct /warehouse or /qc routes
    assert.equal(perms.roleHasPermission(ROLE_IDS.QA, qaPerms.QA_PERMISSIONS.REVIEW_COA), true)
    assert.equal(perms.roleHasPermission(ROLE_IDS.QA, qaPerms.QA_PERMISSIONS.RELEASE), true)
    assert.equal(perms.roleHasPermission(ROLE_IDS.QA, egPerms.ENTRY_GATE_PERMISSIONS.QA_VERIFY), true)
    assert.equal(perms.roleHasPermission(ROLE_IDS.QA, qcPerms.QC_PERMISSIONS.VIEW), false)
    assert.equal(perms.roleHasPermission(ROLE_IDS.QA, qcPerms.QC_PERMISSIONS.TESTING), false)
    assert.equal(perms.roleHasPermission(ROLE_IDS.QA, qcPerms.QC_PERMISSIONS.DECIDE), false)

    // Security, Warehouse & QC have NO QA approval permissions
    assert.equal(perms.roleHasPermission(ROLE_IDS.SECURITY, egPerms.ENTRY_GATE_PERMISSIONS.QA_VERIFY), false)
    assert.equal(perms.roleHasPermission(ROLE_IDS.SECURITY, qaPerms.QA_PERMISSIONS.REVIEW_COA), false)
    assert.equal(perms.roleHasPermission(ROLE_IDS.WAREHOUSE, qaPerms.QA_PERMISSIONS.REVIEW_COA), false)
    assert.equal(perms.roleHasPermission(ROLE_IDS.QC, qaPerms.QA_PERMISSIONS.REVIEW_COA), false)
    assert.equal(perms.roleHasPermission(ROLE_IDS.QC, qaPerms.QA_PERMISSIONS.RELEASE), false)

    // HR/Admin gets oversight WITHOUT bypassing independent QA approvals
    assert.equal(perms.roleHasPermission(ROLE_IDS.HR_ADMIN, qaPerms.QA_PERMISSIONS.VIEW), true)
    assert.equal(perms.roleHasPermission(ROLE_IDS.HR_ADMIN, qaPerms.QA_PERMISSIONS.REVIEW_COA), false)
    assert.equal(perms.roleHasPermission(ROLE_IDS.HR_ADMIN, qaPerms.QA_PERMISSIONS.RELEASE), false)
  })

  // 3. QC-to-QA COA handover (read-only)
  await test('3. QC-to-QA bridge exposes COA decisions with read-only tests & A.R. Numbers', () => {
    store.clear()
    qcStorage.loadQcState()
    const coas = qcReader.getQcCoaRecords()
    assert.ok(coas.length >= 2)
    const approved = coas.find((c) => c.qcDecision === 'QC Approved')
    assert.ok(approved)
    assert.match(approved.arNumber, /^BB-\d{4}-\d{3,}$/)
    assert.ok(approved.tests.length >= 1)
    assert.ok(approved.qcSecondReviewer)
  })

  // 4. Independent reviewer enforcement on COA authorisation
  await test('4. Blocks COA authorisation if reviewer participated in QC testing or decision', () => {
    const coas = qcReader.getQcCoaRecords()
    const approved = coas.find((c) => c.qcDecision === 'QC Approved')
    const selfQc = qaRules.validateQaCoaDecision({
      qcRecord: approved,
      decisionStatus: COA_QA_STATUS.AUTHORISED,
      reviewerName: approved.qcDecidedBy,
    })
    assert.equal(selfQc.ok, false)
    assert.match(selfQc.error, /independent review/i)

    const validQa = qaRules.validateQaCoaDecision({
      qcRecord: approved,
      decisionStatus: COA_QA_STATUS.AUTHORISED,
      reviewerName: 'Dr. Arjun Mehta',
    })
    assert.equal(validQa.ok, true)
  })

  // 5. QC Rejected can NEVER be QA-authorised or released
  await test('5. QC Rejected COA cannot be authorised or released by QA', () => {
    const coas = qcReader.getQcCoaRecords()
    const rejected = coas.find((c) => c.qcDecision === 'QC Rejected')
    const authAttempt = qaRules.validateQaCoaDecision({
      qcRecord: rejected,
      decisionStatus: COA_QA_STATUS.AUTHORISED,
      reviewerName: 'Dr. Arjun Mehta',
    })
    assert.equal(authAttempt.ok, false)
    assert.match(authAttempt.error, /cannot authorise/i)

    const relAttempt = qaRules.validateQualityReleaseDecision({
      qcRecord: rejected,
      coaReview: { status: COA_QA_STATUS.AUTHORISED },
      status: RELEASE_STATUS.RELEASED,
      reviewerName: 'Dr. Arjun Mehta',
    })
    assert.equal(relAttempt.ok, false)
  })

  // 6. Mandatory remarks for COA rejection & quality hold/rejection
  await test('6. Rejection and hold require mandatory remarks (min 5 chars)', () => {
    const coas = qcReader.getQcCoaRecords()
    const approved = coas.find((c) => c.qcDecision === 'QC Approved')
    assert.equal(
      qaRules.validateQaCoaDecision({
        qcRecord: approved,
        decisionStatus: COA_QA_STATUS.REJECTED,
        reviewerName: 'Dr. Arjun Mehta',
        remarks: 'No',
      }).ok,
      false
    )
    assert.equal(
      qaRules.validateQaCoaDecision({
        qcRecord: approved,
        decisionStatus: COA_QA_STATUS.REJECTED,
        reviewerName: 'Dr. Arjun Mehta',
        remarks: 'Clarify attachment before COA release.',
      }).ok,
      true
    )
  })

  // 7. Incomplete QC testing blocks QA authorisation & release
  await test('7. Incomplete QC testing blocks COA authorisation and Quality Release', () => {
    const badRecord = {
      qcDecision: 'QC Approved',
      qcDecidedBy: 'Meera Kulkarni',
      qcSecondReviewer: 'Rohan Deshmukh',
      qcSecondReviewedAt: new Date().toISOString(),
      tests: [{ id: 'T1', analyst: 'Meera Kulkarni', status: 'In Progress' }],
    }
    const check = qaRules.evaluateReleaseEligibility({
      qcRecord: badRecord,
      coaReview: { status: COA_QA_STATUS.AUTHORISED },
    })
    assert.equal(check.eligible, false)
    assert.ok(check.reasons.some((r) => /incomplete/i.test(r)))
  })

  // 8. Quality release requires authorised COA + live reader back to QC COA
  await test('8. Quality release blocks until COA is authorised; live reader exposes QA status to QC', () => {
    store.clear()
    qcStorage.loadQcState()
    qaStorage.loadQaState()
    const approved = qcReader.getQcCoaRecords().find((c) => c.qcDecision === 'QC Approved')

    assert.equal(
      qaRules.evaluateReleaseEligibility({ qcRecord: approved, coaReview: null }).eligible,
      false
    )

    qaStorage.saveQaState({
      coaReviews: [
        {
          id: 'QA-COA-1',
          qcDecisionId: approved.qcDecisionId,
          status: COA_QA_STATUS.AUTHORISED,
          reviewer: 'Dr. Arjun Mehta',
          reviewedAt: new Date().toISOString(),
          remarks: 'Verified and authorised.',
        },
      ],
      qualityReleases: [],
      activities: [],
    })

    const liveStatus = qaReader.getQaCoaStatusForDecision(approved.qcDecisionId)
    assert.equal(liveStatus.status, 'Authorised')
    assert.equal(liveStatus.reviewer, 'Dr. Arjun Mehta')
    assert.equal(
      qaRules.evaluateReleaseEligibility({
        qcRecord: approved,
        coaReview: { status: COA_QA_STATUS.AUTHORISED },
      }).eligible,
      true
    )
  })

  // 9. Entry Gate dispatch integration
  await test('9. QA dispatch bridge approves/holds Entry Gate finished-goods dispatches cleanly', () => {
    store.clear()
    egStorage.loadEntryGateState()
    const dispatches = egBridge.getOutgoingFinishedGoodsDispatches()
    const pending = dispatches.find((d) => d.qaStatus === 'Pending')
    assert.ok(pending)

    // Hold without remarks blocked
    assert.equal(
      egBridge.applyQaDispatchDecision({
        materialId: pending.materialId,
        approved: false,
        reviewer: 'Dr. Arjun Mehta',
        remarks: '',
      }).ok,
      false
    )

    // Valid approval updates Entry Gate record
    assert.equal(
      egBridge.applyQaDispatchDecision({
        materialId: pending.materialId,
        approved: true,
        reviewer: 'Dr. Arjun Mehta',
        remarks: 'Checked release documentation.',
      }).ok,
      true
    )
    const after = egBridge.getOutgoingFinishedGoodsDispatches().find((d) => d.materialId === pending.materialId)
    assert.equal(after.qaStatus, 'Approved')
    assert.equal(after.qaVerifiedBy, 'Dr. Arjun Mehta')
  })

  // 10. QA storage isolation & migration
  await test('10. Resetting QA storage preserves Entry Gate, Warehouse, and QC data', () => {
    qcStorage.loadQcState()
    egStorage.loadEntryGateState()
    const qcBefore = qcStorage.loadQcState().decisions.length
    const egBefore = egStorage.loadEntryGateState().materials.length

    qaStorage.resetQaState()
    assert.equal(qaStorage.loadQaState().coaReviews.length, 0)
    assert.equal(qcStorage.loadQcState().decisions.length, qcBefore)
    assert.equal(egStorage.loadEntryGateState().materials.length, egBefore)
  })
} finally {
  await server.close()
}

const passed = results.filter((r) => r.status === 'PASS').length
console.log(`\nSUMMARY: ${passed}/${results.length} passed`)
if (passed !== results.length) process.exitCode = 1
