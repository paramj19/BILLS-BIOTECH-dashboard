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
  const audit = await server.ssrLoadModule('/src/core/audit/auditLogService.js')
  const mm = await server.ssrLoadModule('/src/core/materials/materialMasterService.js')
  const numSvc = await server.ssrLoadModule('/src/core/numbering/numberingService.js')
  const egStorage = await server.ssrLoadModule('/src/modules/entry-gate/services/entryGateStorage.js')
  const egBridge = await server.ssrLoadModule('/src/modules/entry-gate/services/entryGateDispatchBridge.js')
  const whStorage = await server.ssrLoadModule('/src/modules/warehouse/services/warehouseStorage.js')
  const whBridge = await server.ssrLoadModule('/src/modules/warehouse/services/warehouseQcBridge.js')
  const qcStorage = await server.ssrLoadModule('/src/modules/qc/services/qcStorage.js')
  const qaStorage = await server.ssrLoadModule('/src/modules/qa/services/qaStorage.js')

  const providers = [
    'src/modules/entry-gate/context/EntryGateProvider.jsx',
    'src/modules/warehouse/context/WarehouseProvider.jsx',
    'src/modules/qc/context/QcProvider.jsx',
    'src/modules/qa/context/QaProvider.jsx',
  ]

  // 1. StrictMode safety: zero appendAuditEntry calls inside appendActivity or setState updaters
  await test('1. All 4 providers keep appendActivity pure and never call appendAuditEntry inside setState updaters', () => {
    for (const rel of providers) {
      const src = fs.readFileSync(path.resolve(rel), 'utf8')
      const appendActMatch = src.match(/const appendActivity = useCallback\([\s\S]*?\n\s*\)/)
      assert.ok(appendActMatch, `Missing appendActivity in ${rel}`)
      assert.equal(
        appendActMatch[0].includes('appendAuditEntry'),
        false,
        `appendActivity must remain pure (no appendAuditEntry) in ${rel}`
      )
      // Verify no setState((prev) => ... appendAuditEntry ...) block exists
      const setterCalls = [...src.matchAll(/setState\(\(prev\) =>[\s\S]*?\n\s*\}\)/g)]
      for (const m of setterCalls) {
        assert.equal(
          m[0].includes('appendAuditEntry'),
          false,
          `Found side-effect appendAuditEntry inside setState updater in ${rel}`
        )
      }
      // Verify no setState calls inside appendAuditEntry args
      assert.ok(src.includes('appendAuditEntry({'), `Expected structured appendAuditEntry calls in ${rel}`)
    }

    // Confirm simulated StrictMode double-updater execution writes exactly 1 audit entry
    store.clear()
    let memState = { items: [] }
    const pureUpdater = (prev) => ({ items: [...prev.items, 'x'] })
    memState = pureUpdater(memState)
    memState = pureUpdater(memState) // simulated StrictMode 2nd invoke
    audit.appendAuditEntry({ module: 'Core', entity: 'Test', recordId: 'SM-1', action: 'Single', actor: 'Tester' })
    assert.equal(audit.getAuditLog({ recordId: 'SM-1' }).length, 1)
  })

  // 2. Material Master actions audited with structured diffs
  await test('2. Material Master register, update, activate/deactivate, and delete emit structured audit entries', () => {
    store.clear()
    const reg = mm.registerMaterial({
      materialName: 'Audit MM Excipient',
      category: 'Excipient',
      unit: 'kg',
      actor: 'Sanjay Verma',
    })
    assert.equal(reg.ok, true)
    const code = reg.material.materialCode

    mm.updateMaterial(reg.material.id, { description: 'Updated desc', actor: 'Sanjay Verma' })
    mm.setMaterialActiveStatus(reg.material.id, false, 'Sanjay Verma')
    mm.setMaterialActiveStatus(reg.material.id, true, 'Sanjay Verma')
    mm.deleteMaterial(reg.material.id, 'Sanjay Verma')

    const entries = audit.getAuditLog({ module: 'Core', entity: 'MaterialMaster', recordId: code })
    assert.equal(entries.length, 5)
    assert.deepEqual(
      entries.map((e) => e.action).reverse(),
      [
        'Material Registered',
        'Material Updated',
        'Material Deactivated',
        'Material Activated',
        'Material Deleted',
      ]
    )
    const upd = entries.find((e) => e.action === 'Material Updated')
    assert.ok(upd.changes.some((c) => c.field === 'description' && c.after === 'Updated desc'))
    assert.equal(upd.actor, 'Sanjay Verma')
  })

  // 3. Numbering assignment & conflicts audited without spamming duplicates on idempotent retries
  await test('3. Central Numbering audits A.R. assignment and conflicts without duplicating idempotent retries', () => {
    store.clear()
    const first = numSvc.generateArNumberForInward('INW-AUD-1', '', 'Sanjay Verma')
    assert.equal(first.created, true)
    // Repeated call is idempotent — must NOT emit another assignment audit entry
    const retry = numSvc.generateArNumberForInward('INW-AUD-1', '', 'Sanjay Verma')
    assert.equal(retry.arNumber, first.arNumber)
    assert.equal(retry.created, false)

    const assignedLogs = audit.getAuditLog({
      module: 'Core',
      entity: 'Numbering',
      recordId: 'INW-AUD-1',
    })
    assert.equal(assignedLogs.length, 1)
    assert.equal(assignedLogs[0].action, 'A.R. Number Assigned')
    assert.equal(assignedLogs[0].changes[0].after, first.arNumber)

    // Conflict via generateArNumberForInward
    const conflict = numSvc.generateArNumberForInward('INW-AUD-1', 'BB-2099-999', 'Sanjay Verma')
    assert.equal(conflict.conflict, true)
    // Conflict via syncSequenceWithExisting
    numSvc.syncSequenceWithExisting([{ id: 'INW-AUD-1', arNumber: 'BB-2099-888' }])

    const conflictLogs = audit
      .getAuditLog({ module: 'Core', entity: 'Numbering', recordId: 'INW-AUD-1' })
      .filter((e) => e.action === 'Numbering Conflict Flagged')
    assert.equal(conflictLogs.length, 2)
    assert.ok(conflictLogs.every((e) => e.reason.length > 10))
  })

  // 4. AuthProvider audits loginAsRole, switchRole, and logout outside setSession without credentials
  await test('4. AuthProvider audits sign-in, role switch, and sign-out without logging credentials or emails', () => {
    const authSrc = fs.readFileSync(path.resolve('src/core/auth/AuthProvider.jsx'), 'utf8')
    assert.ok(authSrc.includes("action: 'Sign In'"))
    assert.ok(authSrc.includes("action: 'Role Switched'"))
    assert.ok(authSrc.includes("action: 'Sign Out'"))
    assert.ok(authSrc.includes("entity: 'Session'"))
    const codeWithoutComments = authSrc.replace(/\/\/.*$/gm, '')
    assert.equal(/\bpassword\b/i.test(codeWithoutComments), false)
    // Ensure appendAuditEntry is not inside setSession(...)
    const setSessionBlocks = [...authSrc.matchAll(/setSession\([\s\S]*?\)/g)]
    for (const m of setSessionBlocks) {
      assert.equal(m[0].includes('appendAuditEntry'), false)
    }
    // Ensure email address is never passed to appendAuditEntry
    const auditBlocks = [...authSrc.matchAll(/appendAuditEntry\(\{[\s\S]*?\}\)/g)]
    assert.equal(auditBlocks.length, 3)
    for (const m of auditBlocks) {
      assert.equal(m[0].includes('email'), false)
      assert.equal(m[0].includes('displayEmail'), false)
    }
  })

  // 5. Structured metadata on key actions across all 4 modules + Warehouse QC sync diffs
  await test('5. Approvals, rejections, reviews, decisions, issues, returns & QC sync carry structured metadata', () => {
    const egSrc = fs.readFileSync(path.resolve(providers[0]), 'utf8')
    const whSrc = fs.readFileSync(path.resolve(providers[1]), 'utf8')
    const qcSrc = fs.readFileSync(path.resolve(providers[2]), 'utf8')
    const qaSrc = fs.readFileSync(path.resolve(providers[3]), 'utf8')

    // All audit entries in providers supply explicit recordId & changes
    for (const [label, src] of [['EG', egSrc], ['WH', whSrc], ['QC', qcSrc], ['QA', qaSrc]]) {
      const blocks = [...src.matchAll(/appendAuditEntry\(\{[\s\S]*?\}\)/g)]
      assert.ok(blocks.length > 0, `No audit calls in ${label}`)
      for (const b of blocks) {
        assert.ok(b[0].includes('recordId:'), `Missing recordId in ${label}: ${b[0].slice(0, 80)}`)
        assert.ok(/\baction\s*[:,]/.test(b[0]), `Missing action in ${label}`)
        assert.ok(b[0].includes('actor:'), `Missing actor in ${label}`)
      }
    }

    // Verify warehouseQcBridge records field-level changes on sync
    store.clear()
    const wh = whStorage.loadWarehouseState()
    const lot = wh.quarantineRecords[1]
    whBridge.syncQcOutcomeToWarehouse({
      quarantineId: lot.id,
      inwardId: lot.inwardId,
      qcRequestId: 'QCR-META-1',
      arNumber: lot.arNumber,
      outcomeStatus: 'QC Rejected',
      decidedBy: 'Meera Kulkarni',
      rejectionReason: 'Metadata verification rejection.',
    })
    const syncLogs = audit.getAuditLog({ module: 'Warehouse', entity: 'Quarantine', recordId: lot.id })
    assert.ok(syncLogs.length >= 1)
    assert.equal(syncLogs[0].reason, 'Metadata verification rejection.')
    assert.ok(syncLogs[0].changes.some((c) => c.field === 'qcStatus' && c.after === 'QC Rejected'))
  })

  // 6. QA dispatch creates exactly 1 authoritative audit entry (no duplicate inside QaProvider)
  await test('6. QA dispatch decision writes exactly ONE authoritative structured audit entry', () => {
    const qaSrc = fs.readFileSync(path.resolve('src/modules/qa/context/QaProvider.jsx'), 'utf8')
    const fnMatch = qaSrc.match(/const decideEntryGateDispatch = useCallback\([\s\S]*?\n\s*\)/)
    assert.ok(fnMatch)
    assert.equal(
      fnMatch[0].includes('appendAuditEntry'),
      false,
      'QaProvider.decideEntryGateDispatch must not write a duplicate audit entry'
    )

    store.clear()
    egStorage.loadEntryGateState()
    const pending = egBridge.getOutgoingFinishedGoodsDispatches().find((d) => d.qaStatus === 'Pending')
    assert.ok(pending)
    const res = egBridge.applyQaDispatchDecision({
      materialId: pending.materialId,
      approved: true,
      reviewer: 'Dr. Arjun Mehta',
      remarks: 'Verified dispatch docs.',
    })
    assert.equal(res.ok, true)
    const entries = audit.getAuditLog({ recordId: pending.materialId })
    assert.equal(entries.length, 1)
    assert.equal(entries[0].module, 'Entry Gate')
    assert.equal(entries[0].entity, 'Dispatch')
    assert.equal(entries[0].action, 'QA Approved Dispatch')
  })

  // 7. Audit history survives all four module demo resets
  await test('7. Audit history survives all four module demo resets', () => {
    store.clear()
    audit.appendAuditEntry({
      module: 'Core',
      entity: 'Sentinel',
      recordId: 'KEEP-ALL',
      action: 'Sentinel Entry',
      actor: 'Tester',
    })
    egStorage.resetEntryGateState()
    whStorage.resetWarehouseState()
    qcStorage.resetQcState()
    qaStorage.resetQaState()
    const kept = audit.getAuditLog({ recordId: 'KEEP-ALL' })
    assert.equal(kept.length, 1)
    assert.equal(kept[0].action, 'Sentinel Entry')
  })
} finally {
  await server.close()
}

const passed = results.filter((r) => r.status === 'PASS').length
console.log(`\nSUMMARY: ${passed}/${results.length} passed`)
if (passed !== results.length) process.exitCode = 1
