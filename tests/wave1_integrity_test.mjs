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
  const rolesMod = await server.ssrLoadModule('/src/core/auth/roles.js')
  const perms = await server.ssrLoadModule('/src/core/permissions/permissions.js')
  const audit = await server.ssrLoadModule('/src/core/audit/auditLogService.js')
  const egPerms = await server.ssrLoadModule('/src/modules/entry-gate/permissions.js')
  const whPerms = await server.ssrLoadModule('/src/modules/warehouse/permissions.js')
  const qcPerms = await server.ssrLoadModule('/src/modules/qc/permissions.js')
  const qaPerms = await server.ssrLoadModule('/src/modules/qa/permissions.js')
  const egStorage = await server.ssrLoadModule('/src/modules/entry-gate/services/entryGateStorage.js')
  const egBridge = await server.ssrLoadModule('/src/modules/entry-gate/services/entryGateDispatchBridge.js')
  const qcRules = await server.ssrLoadModule('/src/modules/qc/utils/qcRules.js')
  const qcStorage = await server.ssrLoadModule('/src/modules/qc/services/qcStorage.js')
  const qcConst = await server.ssrLoadModule('/src/modules/qc/utils/constants.js')

  const { ROLE_IDS } = rolesMod
  const { CORE_PERMISSIONS, roleHasPermission } = perms
  const { ENTRY_GATE_PERMISSIONS } = egPerms
  const { WAREHOUSE_PERMISSIONS } = whPerms
  const { QC_PERMISSIONS } = qcPerms
  const { QA_PERMISSIONS } = qaPerms
  const { REQUEST_STATUS } = qcConst

  // 1. CR-01: HR_ADMIN strictly oversight + Material Master, NO operational/QA mutations
  await test('CR-01: HR_ADMIN retains oversight/export/reset/materials only — no bypass or operational mutations', () => {
    const allowed = [
      CORE_PERMISSIONS.WORKSPACE_VIEW,
      CORE_PERMISSIONS.NOTIFICATIONS_VIEW,
      CORE_PERMISSIONS.MATERIALS_VIEW,
      CORE_PERMISSIONS.MATERIALS_MANAGE,
      ENTRY_GATE_PERMISSIONS.VIEW,
      ENTRY_GATE_PERMISSIONS.EXPORT,
      ENTRY_GATE_PERMISSIONS.RESET_DEMO,
      WAREHOUSE_PERMISSIONS.VIEW,
      WAREHOUSE_PERMISSIONS.EXPORT,
      WAREHOUSE_PERMISSIONS.RESET_DEMO,
      QC_PERMISSIONS.VIEW,
      QC_PERMISSIONS.EXPORT,
      QC_PERMISSIONS.RESET_DEMO,
      QA_PERMISSIONS.VIEW,
      QA_PERMISSIONS.EXPORT,
      QA_PERMISSIONS.RESET_DEMO,
    ]
    for (const p of allowed) {
      assert.equal(roleHasPermission(ROLE_IDS.HR_ADMIN, p), true, `Expected HR_ADMIN to have ${p}`)
    }

    const denied = [
      ENTRY_GATE_PERMISSIONS.CREATE,
      ENTRY_GATE_PERMISSIONS.EDIT,
      ENTRY_GATE_PERMISSIONS.APPROVE,
      ENTRY_GATE_PERMISSIONS.QA_VERIFY,
      WAREHOUSE_PERMISSIONS.RECEIVE,
      WAREHOUSE_PERMISSIONS.MANAGE_QUARANTINE,
      WAREHOUSE_PERMISSIONS.QC_HANDOVER,
      WAREHOUSE_PERMISSIONS.SIMULATE_QC,
      WAREHOUSE_PERMISSIONS.ISSUE,
      WAREHOUSE_PERMISSIONS.RETURN,
      QC_PERMISSIONS.MANAGE_REQUESTS,
      QC_PERMISSIONS.SAMPLING,
      QC_PERMISSIONS.TESTING,
      QC_PERMISSIONS.DECIDE,
      QA_PERMISSIONS.REVIEW_COA,
      QA_PERMISSIONS.RELEASE,
    ]
    for (const p of denied) {
      assert.equal(roleHasPermission(ROLE_IDS.HR_ADMIN, p), false, `Expected HR_ADMIN NOT to have ${p}`)
    }

    // QA still owns QA approvals and Entry Gate dispatch verification
    assert.equal(roleHasPermission(ROLE_IDS.QA, QA_PERMISSIONS.REVIEW_COA), true)
    assert.equal(roleHasPermission(ROLE_IDS.QA, QA_PERMISSIONS.RELEASE), true)
    assert.equal(roleHasPermission(ROLE_IDS.QA, ENTRY_GATE_PERMISSIONS.QA_VERIFY), true)
    assert.equal(roleHasPermission(ROLE_IDS.SECURITY, ENTRY_GATE_PERMISSIONS.QA_VERIFY), false)
  })

  // 2. EG-06: Legacy "QA OK (Demo)" bypass removed; bridge records audit entry
  await test('EG-06: Entry Gate legacy QA bypass removed; dispatch bridge writes audit trail', () => {
    const providerSrc = fs.readFileSync(
      path.resolve('src/modules/entry-gate/context/EntryGateProvider.jsx'),
      'utf8'
    )
    const pageSrc = fs.readFileSync(
      path.resolve('src/modules/entry-gate/pages/MaterialMovementPage.jsx'),
      'utf8'
    )
    assert.equal(providerSrc.includes('recordMaterialQaDecision'), false)
    assert.equal(pageSrc.includes('QA OK (Demo)'), false)
    assert.equal(pageSrc.includes('recordMaterialQaDecision'), false)

    store.clear()
    egStorage.loadEntryGateState()
    const pending = egBridge.getOutgoingFinishedGoodsDispatches().find((d) => d.qaStatus === 'Pending')
    assert.ok(pending)

    // Hold requires min 5-char remarks
    const shortHold = egBridge.applyQaDispatchDecision({
      materialId: pending.materialId,
      approved: false,
      reviewer: 'Dr. Arjun Mehta',
      remarks: 'no',
    })
    assert.equal(shortHold.ok, false)

    const hold = egBridge.applyQaDispatchDecision({
      materialId: pending.materialId,
      approved: false,
      reviewer: 'Dr. Arjun Mehta',
      remarks: 'Label batch verification incomplete.',
    })
    assert.equal(hold.ok, true)

    const log = audit.getAuditLog({ module: 'Entry Gate', entity: 'Dispatch', recordId: pending.materialId })
    assert.equal(log.length, 1)
    assert.equal(log[0].actor, 'Dr. Arjun Mehta')
    assert.equal(log[0].reason, 'Label batch verification incomplete.')
    assert.ok(log[0].changes.some((c) => c.field === 'qaStatus' && c.before === 'Pending' && c.after === 'Rejected'))
  })

  // 3. QC-03: Edit lock after 2nd-person review, final decision, or QA authorisation
  await test('QC-03: evaluateTestEditLock blocks edits after review, decision, or QA COA authorisation', () => {
    const openReq = { id: 'QCR-1', status: REQUEST_STATUS.IN_TESTING, reviewedBy: '', reviewedAt: null }
    assert.equal(qcRules.evaluateTestEditLock({ request: openReq }).locked, false)

    const reviewedReq = {
      ...openReq,
      reviewedBy: 'Rohan Deshmukh (Demo QC Reviewer)',
      reviewedAt: '2026-12-31T10:00:00.000Z',
    }
    const revLock = qcRules.evaluateTestEditLock({ request: reviewedReq })
    assert.equal(revLock.locked, true)
    assert.match(revLock.reason, /second-person review/i)

    const decLock = qcRules.evaluateTestEditLock({
      request: openReq,
      decisions: [{ id: 'QCD-1', qcRequestId: 'QCR-1', decision: 'On Hold' }],
    })
    assert.equal(decLock.locked, true)
    assert.match(decLock.reason, /final qc decision/i)

    const qaLock = qcRules.evaluateTestEditLock({
      request: openReq,
      qaCoaStatus: { status: 'Authorised' },
    })
    assert.equal(qaLock.locked, true)
    assert.match(qaLock.reason, /qa coa/i)

    const qaRejLock = qcRules.evaluateTestEditLock({
      request: openReq,
      qaCoaStatus: { status: 'Rejected' },
    })
    assert.equal(qaRejLock.locked, true)
    assert.match(qaRejLock.reason, /rejected/i)

    for (const st of [
      REQUEST_STATUS.APPROVED,
      REQUEST_STATUS.REJECTED,
      REQUEST_STATUS.ON_HOLD,
      REQUEST_STATUS.FURTHER_TESTING,
    ]) {
      assert.equal(qcRules.evaluateTestEditLock({ request: { ...openReq, status: st } }).locked, true)
    }

    // Legacy migration preserves backward compatibility with editHistory: []
    const migrated = qcStorage.migrateQcState({
      testingRequests: [{ id: 'QCR-LEGACY-1', arNumber: 'BB-2026-099' }],
      samples: [],
      testRecords: [{ id: 'TST-LEGACY-1', qcRequestId: 'QCR-LEGACY-1', observation: 'Old' }],
      decisions: [],
      activities: [],
    })
    assert.deepEqual(migrated.testRecords[0].editHistory, [])
  })

  // 4. CR-03: Shared non-silently-truncating audit log + diff helper + no provider .slice caps
  await test('CR-03: auditLogService retains 150+ entries without truncation and tracks before/after diffs', () => {
    store.clear()
    for (let i = 1; i <= 150; i += 1) {
      audit.appendAuditEntry({
        module: 'QC',
        entity: 'TestRecord',
        recordId: `TST-${i}`,
        action: 'Test Record Updated',
        actor: 'Meera Kulkarni',
        reason: `Edit #${i}`,
        changes: [{ field: 'result', before: `v${i - 1}`, after: `v${i}` }],
      })
    }
    assert.equal(audit.getAuditLogCount(), 150)
    const all = audit.getAuditLog()
    assert.equal(all.length, 150)
    assert.equal(all[0].recordId, 'TST-150')
    assert.equal(all[149].recordId, 'TST-1')

    const filtered = audit.getAuditLog({ recordId: 'TST-42' })
    assert.equal(filtered.length, 1)
    assert.equal(filtered[0].reason, 'Edit #42')

    const diff = audit.diffRecordChanges(
      { observation: 'Clear', result: '99.1', updatedAt: 't1', editHistory: ['a'] },
      { observation: 'Slightly hazy', result: '99.1', updatedAt: 't2', editHistory: ['a', 'b'] }
    )
    assert.deepEqual(diff, [{ field: 'observation', before: 'Clear', after: 'Slightly hazy' }])

    // Verify activity arrays no longer silently truncate at 80 or 100
    const checkedFiles = [
      'src/modules/entry-gate/context/EntryGateProvider.jsx',
      'src/modules/entry-gate/services/entryGateDispatchBridge.js',
      'src/modules/warehouse/context/WarehouseProvider.jsx',
      'src/modules/warehouse/services/warehouseQcBridge.js',
      'src/modules/qc/context/QcProvider.jsx',
      'src/modules/qa/context/QaProvider.jsx',
    ]
    for (const rel of checkedFiles) {
      const src = fs.readFileSync(path.resolve(rel), 'utf8')
      assert.equal(/\.slice\(0,\s*(80|100)\)/.test(src), false, `Found silent truncation cap in ${rel}`)
    }
  })

  // 5. QC-03 wiring check inside QcProvider & TestingResultsPage
  await test('QC-03: QcProvider guards both createTestRecord and updateTestRecord with lock state', () => {
    const qcProviderSrc = fs.readFileSync(
      path.resolve('src/modules/qc/context/QcProvider.jsx'),
      'utf8'
    )
    const lockCalls = qcProviderSrc.match(/getTestLockState\(/g) ?? []
    assert.ok(lockCalls.length >= 2, 'Expected getTestLockState to guard both create & update')
    assert.ok(qcProviderSrc.includes('diffRecordChanges('))
    assert.ok(qcProviderSrc.includes('nextRecord.editHistory'))
  })
} finally {
  await server.close()
}

const passed = results.filter((r) => r.status === 'PASS').length
console.log(`\nSUMMARY: ${passed}/${results.length} passed`)
if (passed !== results.length) process.exitCode = 1
