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
  const nav = await server.ssrLoadModule('/src/app/navigation.js')
  const rolesMod = await server.ssrLoadModule('/src/core/auth/roles.js')
  const perms = await server.ssrLoadModule('/src/core/permissions/permissions.js')
  const egPerms = await server.ssrLoadModule('/src/modules/entry-gate/permissions.js')
  const whPerms = await server.ssrLoadModule('/src/modules/warehouse/permissions.js')
  const qcPerms = await server.ssrLoadModule('/src/modules/qc/permissions.js')
  const egStorage = await server.ssrLoadModule('/src/modules/entry-gate/services/entryGateStorage.js')
  const whStorage = await server.ssrLoadModule('/src/modules/warehouse/services/warehouseStorage.js')
  const whBridge = await server.ssrLoadModule('/src/modules/warehouse/services/warehouseQcBridge.js')
  const qcStorage = await server.ssrLoadModule('/src/modules/qc/services/qcStorage.js')
  const qcConst = await server.ssrLoadModule('/src/modules/qc/utils/constants.js')
  const whConst = await server.ssrLoadModule('/src/modules/warehouse/utils/constants.js')

  const { ROLE_IDS } = rolesMod
  const { roleHasPermission } = perms
  const { ENTRY_GATE_PERMISSIONS } = egPerms
  const { WAREHOUSE_PERMISSIONS } = whPerms
  const { QC_PERMISSIONS } = qcPerms
  const { DECISION_OUTCOMES } = qcConst
  const { QUARANTINE_STATUS } = whConst

  await test('Registry enables entry-gate, warehouse, qc, and qa; keeps 3 future modules disabled', () => {
    assert.deepEqual(registry.getEnabledModules().map((m) => m.id), ['entry-gate', 'warehouse', 'qc', 'qa'])
    assert.deepEqual(registry.getDisabledModules().map((m) => m.id), ['production', 'engineering', 'hr-admin'])
  })

  await test('Workflow A: Warehouse QC handover request appears in QC bridge reader', () => {
    store.clear()
    const wh = whStorage.loadWarehouseState()
    const year = new Date().getFullYear()
    const newHandover = {
      id: `DEMO-QCH-${year}-901`,
      quarantineId: `DEMO-QRN-${year}-102`,
      inwardId: `DEMO-WH-INW-${year}-102`,
      materialName: 'Aluminium Flip-Off Seals — 20 mm (Demo)',
      materialCode: 'DEMO-PM-014',
      batchNumber: 'DEMO-LOT-P408',
      supplierName: 'PureCap Packaging (Demo)',
      quantity: 10000,
      unit: 'Units',
      requestDate: new Date().toISOString(),
      requestedBy: 'Sanjay Verma',
      status: 'Awaiting QC',
      remarks: 'Synthetic acceptance handover',
    }
    wh.qcHandovers.unshift(newHandover)
    whStorage.saveWarehouseState(wh)

    const bridgeItems = whBridge.getWarehouseQcHandovers()
    assert.ok(bridgeItems.some((i) => i.warehouseHandoverId === newHandover.id))
  })

  await test('Workflow D: QC Approved syncs back to Warehouse lot as QC Approved', () => {
    const year = new Date().getFullYear()
    const qId = `DEMO-QRN-${year}-102`
    const hId = `DEMO-QCH-${year}-901`
    const ok = whBridge.syncQcOutcomeToWarehouse({
      warehouseHandoverId: hId,
      quarantineId: qId,
      qcRequestId: `DEMO-QCR-${year}-901`,
      outcomeStatus: DECISION_OUTCOMES.APPROVED,
      decidedBy: 'Meera Kulkarni',
      remarks: 'Approved in QC acceptance test',
    })
    assert.equal(ok, true)
    const wh = whStorage.loadWarehouseState()
    const lot = wh.quarantineRecords.find((q) => q.id === qId)
    assert.equal(lot.qcStatus, QUARANTINE_STATUS.QC_APPROVED)
    assert.equal(lot.storageLocation, 'Approved RM Store — Rack A')
  })

  await test('Workflow E: QC Rejected syncs back & locks lot in Rejected Hold Cage', () => {
    const year = new Date().getFullYear()
    const qId = `DEMO-QRN-${year}-102`
    const hId = `DEMO-QCH-${year}-901`
    whBridge.syncQcOutcomeToWarehouse({
      warehouseHandoverId: hId,
      quarantineId: qId,
      qcRequestId: `DEMO-QCR-${year}-901`,
      outcomeStatus: DECISION_OUTCOMES.REJECTED,
      decidedBy: 'Meera Kulkarni',
      rejectionReason: 'Demo rejection reason for test E',
    })
    const wh = whStorage.loadWarehouseState()
    const lot = wh.quarantineRecords.find((q) => q.id === qId)
    assert.equal(lot.qcStatus, QUARANTINE_STATUS.QC_REJECTED)
    assert.equal(lot.storageLocation, 'Rejected Hold Cage — Locked')
  })

  await test('Workflow F & G: On Hold & Further Testing Required keep lot non-approved/blocked', () => {
    const year = new Date().getFullYear()
    const qId = `DEMO-QRN-${year}-102`
    const hId = `DEMO-QCH-${year}-901`

    whBridge.syncQcOutcomeToWarehouse({
      warehouseHandoverId: hId,
      quarantineId: qId,
      qcRequestId: `DEMO-QCR-${year}-901`,
      outcomeStatus: DECISION_OUTCOMES.ON_HOLD,
      decidedBy: 'Meera Kulkarni',
      remarks: 'Held for review',
    })
    assert.equal(
      whStorage.loadWarehouseState().quarantineRecords.find((q) => q.id === qId).qcStatus,
      QUARANTINE_STATUS.ON_HOLD
    )

    whBridge.syncQcOutcomeToWarehouse({
      warehouseHandoverId: hId,
      quarantineId: qId,
      qcRequestId: `DEMO-QCR-${year}-902`,
      outcomeStatus: DECISION_OUTCOMES.FURTHER_TESTING,
      decidedBy: 'Meera Kulkarni',
      remarks: 'Retest required',
    })
    assert.equal(
      whStorage.loadWarehouseState().quarantineRecords.find((q) => q.id === qId).qcStatus,
      QUARANTINE_STATUS.FURTHER_TESTING
    )
  })

  await test('Workflow H: RBAC strictly enforces QC, QA (read-only), Warehouse (no approve), Security, HR/Admin', () => {
    const can = (r, p) => roleHasPermission(r, p)

    // QC staff: full QC, no Warehouse/Entry Gate
    assert.equal(can(ROLE_IDS.QC, QC_PERMISSIONS.TESTING), true)
    assert.equal(can(ROLE_IDS.QC, QC_PERMISSIONS.DECIDE), true)
    assert.equal(can(ROLE_IDS.QC, WAREHOUSE_PERMISSIONS.VIEW), false)
    assert.equal(can(ROLE_IDS.QC, ENTRY_GATE_PERMISSIONS.VIEW), false)

    // QA: strictly inside QA module (no direct /qc or /warehouse sidebar/route access)
    assert.equal(can(ROLE_IDS.QA, QC_PERMISSIONS.VIEW), false)
    assert.equal(can(ROLE_IDS.QA, QC_PERMISSIONS.EXPORT), false)
    assert.equal(can(ROLE_IDS.QA, WAREHOUSE_PERMISSIONS.VIEW), false)
    assert.equal(can(ROLE_IDS.QA, QC_PERMISSIONS.TESTING), false)
    assert.equal(can(ROLE_IDS.QA, QC_PERMISSIONS.SAMPLING), false)
    assert.equal(can(ROLE_IDS.QA, QC_PERMISSIONS.DECIDE), false)

    // Warehouse: cannot independently approve QC results
    assert.equal(can(ROLE_IDS.WAREHOUSE, WAREHOUSE_PERMISSIONS.SIMULATE_QC), false)
    assert.equal(can(ROLE_IDS.WAREHOUSE, QC_PERMISSIONS.DECIDE), false)
    assert.equal(can(ROLE_IDS.WAREHOUSE, WAREHOUSE_PERMISSIONS.QC_HANDOVER), true)

    // Security Office: no QC or Warehouse access
    assert.equal(can(ROLE_IDS.SECURITY, QC_PERMISSIONS.VIEW), false)
    assert.equal(can(ROLE_IDS.SECURITY, WAREHOUSE_PERMISSIONS.VIEW), false)
    assert.equal(can(ROLE_IDS.SECURITY, ENTRY_GATE_PERMISSIONS.VIEW), true)

    // HR/Admin: sees all 3 modules, still cannot bypass SIMULATE_QC
    assert.equal(can(ROLE_IDS.HR_ADMIN, ENTRY_GATE_PERMISSIONS.VIEW), true)
    assert.equal(can(ROLE_IDS.HR_ADMIN, WAREHOUSE_PERMISSIONS.VIEW), true)
    assert.equal(can(ROLE_IDS.HR_ADMIN, QC_PERMISSIONS.VIEW), true)
    assert.equal(can(ROLE_IDS.HR_ADMIN, WAREHOUSE_PERMISSIONS.SIMULATE_QC), false)
  })

  await test('Workflow I: QC storage isolation — resetting QC leaves Warehouse & Entry Gate intact', () => {
    const eg = egStorage.loadEntryGateState()
    eg.materials.unshift({ id: 'EG-KEEP-1', direction: 'Incoming', poNumber: 'PO-KEEP' })
    egStorage.saveEntryGateState(eg)

    const wh = whStorage.loadWarehouseState()
    wh.inwardRecords.unshift({ id: 'WH-KEEP-1', gateEntryId: 'EG-KEEP-1' })
    whStorage.saveWarehouseState(wh)

    const qc = qcStorage.loadQcState()
    qc.testingRequests.unshift({ id: 'QC-DROP-1' })
    qcStorage.saveQcState(qc)

    const resetQc = qcStorage.resetQcState()
    assert.equal(resetQc.testingRequests.some((r) => r.id === 'QC-DROP-1'), false)
    assert.equal(whStorage.loadWarehouseState().inwardRecords.some((r) => r.id === 'WH-KEEP-1'), true)
    assert.equal(egStorage.loadEntryGateState().materials.some((m) => m.id === 'EG-KEEP-1'), true)
  })

  await test('All 29 active routes resolve navigation breadcrumb metadata', () => {
    const paths = [
      '/dashboard',
      '/materials',
      '/notifications',
      '/entry-gate',
      '/entry-gate/visitors',
      '/entry-gate/vehicles',
      '/entry-gate/materials',
      '/entry-gate/passes',
      '/entry-gate/register',
      '/entry-gate/reports',
      '/warehouse',
      '/warehouse/inward',
      '/warehouse/quarantine',
      '/warehouse/qc-handover',
      '/warehouse/inventory',
      '/warehouse/issues',
      '/warehouse/returns',
      '/warehouse/reports',
      '/qc',
      '/qc/requests',
      '/qc/sampling',
      '/qc/testing',
      '/qc/decisions',
      '/qc/reports',
      '/qa',
      '/qa/pending',
      '/qa/coa-review',
      '/qa/release',
      '/qa/reports',
    ]
    for (const p of paths) {
      const meta = nav.findNavigationMeta(p)
      assert.notEqual(meta.label, 'Bills Biotech Portal', `Missing nav meta for ${p}`)
    }
  })

  const failed = results.filter((r) => r.status === 'FAIL')
  console.log(`\nSUMMARY: ${results.length - failed.length}/${results.length} passed`)
  if (failed.length > 0) process.exitCode = 1
} finally {
  await server.close()
}
