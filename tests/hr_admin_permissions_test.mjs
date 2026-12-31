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
  const egPerms = await server.ssrLoadModule('/src/modules/entry-gate/permissions.js')
  const whPerms = await server.ssrLoadModule('/src/modules/warehouse/permissions.js')
  const qcPerms = await server.ssrLoadModule('/src/modules/qc/permissions.js')
  const qaPerms = await server.ssrLoadModule('/src/modules/qa/permissions.js')

  const { ROLE_IDS } = rolesMod
  const { CORE_PERMISSIONS, roleHasPermission } = perms
  const { ENTRY_GATE_PERMISSIONS } = egPerms
  const { WAREHOUSE_PERMISSIONS } = whPerms
  const { QC_PERMISSIONS } = qcPerms
  const { QA_PERMISSIONS } = qaPerms

  await test('1. HR_ADMIN has only administrative, view, export, Material Master, and demo-reset permissions', () => {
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
  })

  await test('2. Security Office preserves full Entry Gate operational access without QA_VERIFY or other modules', () => {
    for (const p of [
      ENTRY_GATE_PERMISSIONS.VIEW,
      ENTRY_GATE_PERMISSIONS.CREATE,
      ENTRY_GATE_PERMISSIONS.EDIT,
      ENTRY_GATE_PERMISSIONS.APPROVE,
      ENTRY_GATE_PERMISSIONS.EXPORT,
      ENTRY_GATE_PERMISSIONS.RESET_DEMO,
    ]) {
      assert.equal(roleHasPermission(ROLE_IDS.SECURITY, p), true, `Expected Security to have ${p}`)
    }
    assert.equal(roleHasPermission(ROLE_IDS.SECURITY, ENTRY_GATE_PERMISSIONS.QA_VERIFY), false)
    assert.equal(roleHasPermission(ROLE_IDS.SECURITY, WAREHOUSE_PERMISSIONS.VIEW), false)
    assert.equal(roleHasPermission(ROLE_IDS.SECURITY, QC_PERMISSIONS.VIEW), false)
    assert.equal(roleHasPermission(ROLE_IDS.SECURITY, QA_PERMISSIONS.VIEW), false)
  })

  await test('3. QA retains dispatch approval & release restrictions without direct Warehouse/QC access', () => {
    assert.equal(roleHasPermission(ROLE_IDS.QA, QA_PERMISSIONS.REVIEW_COA), true)
    assert.equal(roleHasPermission(ROLE_IDS.QA, QA_PERMISSIONS.RELEASE), true)
    assert.equal(roleHasPermission(ROLE_IDS.QA, ENTRY_GATE_PERMISSIONS.QA_VERIFY), true)
    assert.equal(roleHasPermission(ROLE_IDS.QA, WAREHOUSE_PERMISSIONS.VIEW), false)
    assert.equal(roleHasPermission(ROLE_IDS.QA, QC_PERMISSIONS.VIEW), false)
  })

  await test('4. Every Entry Gate mutation function enforces ensurePermission in EntryGateProvider', () => {
    const src = fs.readFileSync(
      path.resolve('src/modules/entry-gate/context/EntryGateProvider.jsx'),
      'utf8'
    )
    const guardedFns = [
      ['createVisitor', 'ENTRY_GATE_PERMISSIONS.CREATE'],
      ['updateVisitor', 'ENTRY_GATE_PERMISSIONS.EDIT'],
      ['approveVisitor', 'ENTRY_GATE_PERMISSIONS.APPROVE'],
      ['rejectVisitor', 'ENTRY_GATE_PERMISSIONS.APPROVE'],
      ['generateVisitorPass', 'ENTRY_GATE_PERMISSIONS.EDIT'],
      ['checkInVisitor', 'ENTRY_GATE_PERMISSIONS.EDIT'],
      ['checkOutVisitor', 'ENTRY_GATE_PERMISSIONS.EDIT'],
      ['createVehicle', 'ENTRY_GATE_PERMISSIONS.CREATE'],
      ['updateVehicle', 'ENTRY_GATE_PERMISSIONS.EDIT'],
      ['saveVehicleInspection', 'ENTRY_GATE_PERMISSIONS.EDIT'],
      ['checkInVehicle', 'ENTRY_GATE_PERMISSIONS.EDIT'],
      ['checkOutVehicle', 'ENTRY_GATE_PERMISSIONS.EDIT'],
      ['createMaterial', 'ENTRY_GATE_PERMISSIONS.CREATE'],
      ['updateMaterial', 'ENTRY_GATE_PERMISSIONS.EDIT'],
      ['advanceIncomingMaterial', 'ENTRY_GATE_PERMISSIONS.EDIT'],
      ['clearOutgoingDispatch', 'ENTRY_GATE_PERMISSIONS.EDIT'],
      ['createGatePass', 'ENTRY_GATE_PERMISSIONS.CREATE'],
      ['approveGatePass', 'ENTRY_GATE_PERMISSIONS.APPROVE'],
      ['rejectGatePass', 'ENTRY_GATE_PERMISSIONS.APPROVE'],
      ['markGatePassMovement', 'ENTRY_GATE_PERMISSIONS.EDIT'],
      ['markVendorHandedOff', 'ENTRY_GATE_PERMISSIONS.EDIT'],
      ['resetAllDemoData', 'ENTRY_GATE_PERMISSIONS.RESET_DEMO'],
    ]
    for (const [fnName, permKey] of guardedFns) {
      const re = new RegExp(`const ${fnName} = useCallback\\([\\s\\S]{0,220}ensurePermission\\(${permKey.replace('.', '\\.')}`)
      assert.match(src, re, `EntryGateProvider.${fnName} must enforce ${permKey}`)
    }
  })

  await test('5. Every Warehouse, QC, and QA mutation function enforces ensurePermission in its provider', () => {
    const checks = [
      [
        'src/modules/warehouse/context/WarehouseProvider.jsx',
        [
          ['createInwardFromGate', 'WAREHOUSE_PERMISSIONS.RECEIVE'],
          ['updateInwardRecord', 'WAREHOUSE_PERMISSIONS.RECEIVE'],
          ['verifyInwardPo', 'WAREHOUSE_PERMISSIONS.RECEIVE'],
          ['recordInwardDiscrepancy', 'WAREHOUSE_PERMISSIONS.RECEIVE'],
          ['confirmInwardReceipt', 'WAREHOUSE_PERMISSIONS.RECEIVE'],
          ['moveInwardToQuarantine', 'WAREHOUSE_PERMISSIONS.MANAGE_QUARANTINE'],
          ['updateQuarantineDetails', 'WAREHOUSE_PERMISSIONS.MANAGE_QUARANTINE'],
          ['createQcHandover', 'WAREHOUSE_PERMISSIONS.QC_HANDOVER'],
          ['createMaterialIssue', 'WAREHOUSE_PERMISSIONS.ISSUE'],
          ['confirmPendingIssue', 'WAREHOUSE_PERMISSIONS.ISSUE'],
          ['cancelPendingIssue', 'WAREHOUSE_PERMISSIONS.ISSUE'],
          ['createMaterialReturn', 'WAREHOUSE_PERMISSIONS.RETURN'],
          ['resetAllWarehouseDemoData', 'WAREHOUSE_PERMISSIONS.RESET_DEMO'],
        ],
      ],
      [
        'src/modules/qc/context/QcProvider.jsx',
        [
          ['importWarehouseRequest', 'QC_PERMISSIONS.MANAGE_REQUESTS'],
          ['acceptTestingRequest', 'QC_PERMISSIONS.MANAGE_REQUESTS'],
          ['rejectTestingRequest', 'QC_PERMISSIONS.MANAGE_REQUESTS'],
          ['scheduleSampling', 'QC_PERMISSIONS.SAMPLING'],
          ['updateSampleStatus', 'QC_PERMISSIONS.SAMPLING'],
          ['recordSampleReceiptCheck', 'QC_PERMISSIONS.SAMPLING'],
          ['createTestRecord', 'QC_PERMISSIONS.TESTING'],
          ['updateTestRecord', 'QC_PERMISSIONS.TESTING'],
          ['recordQcDecision', 'QC_PERMISSIONS.DECIDE'],
          ['markRequestReviewed', 'QC_PERMISSIONS.DECIDE'],
          ['addLabItem', 'QC_PERMISSIONS.TESTING'],
          ['updateLabItem', 'QC_PERMISSIONS.TESTING'],
          ['acquireInstrument', 'QC_PERMISSIONS.TESTING'],
          ['releaseInstrument', 'QC_PERMISSIONS.TESTING'],
          ['resetAllQcDemoData', 'QC_PERMISSIONS.RESET_DEMO'],
        ],
      ],
      [
        'src/modules/qa/context/QaProvider.jsx',
        [
          ['recordCoaDecision', 'QA_PERMISSIONS.REVIEW_COA'],
          ['recordQualityRelease', 'QA_PERMISSIONS.RELEASE'],
          ['decideEntryGateDispatch', 'QA_PERMISSIONS.RELEASE'],
          ['resetAllQaDemoData', 'QA_PERMISSIONS.RESET_DEMO'],
        ],
      ],
    ]

    for (const [rel, fns] of checks) {
      const src = fs.readFileSync(path.resolve(rel), 'utf8')
      for (const [fnName, permKey] of fns) {
        const re = new RegExp(`const ${fnName} = useCallback\\([\\s\\S]{0,360}ensurePermission\\(${permKey.replace('.', '\\.')}`)
        assert.match(src, re, `${rel} -> ${fnName} must enforce ${permKey}`)
      }
    }
  })

  await test('6. All operational pages in Entry Gate and Warehouse enforce UI permission checks', () => {
    const pages = [
      ['src/modules/entry-gate/pages/GateDashboardPage.jsx', 'ENTRY_GATE_PERMISSIONS'],
      ['src/modules/entry-gate/pages/VisitorManagementPage.jsx', 'ENTRY_GATE_PERMISSIONS'],
      ['src/modules/entry-gate/pages/VehicleManagementPage.jsx', 'ENTRY_GATE_PERMISSIONS'],
      ['src/modules/entry-gate/pages/MaterialMovementPage.jsx', 'ENTRY_GATE_PERMISSIONS'],
      ['src/modules/entry-gate/pages/GatePassesPage.jsx', 'ENTRY_GATE_PERMISSIONS'],
      ['src/modules/warehouse/pages/MaterialInwardPage.jsx', 'WAREHOUSE_PERMISSIONS'],
      ['src/modules/warehouse/pages/QuarantineManagementPage.jsx', 'WAREHOUSE_PERMISSIONS'],
      ['src/modules/warehouse/pages/QcHandoverPage.jsx', 'WAREHOUSE_PERMISSIONS.QC_HANDOVER'],
      ['src/modules/warehouse/pages/MaterialIssuePage.jsx', 'WAREHOUSE_PERMISSIONS'],
      ['src/modules/warehouse/pages/MaterialReturnsPage.jsx', 'WAREHOUSE_PERMISSIONS'],
    ]
    for (const [rel, permToken] of pages) {
      const src = fs.readFileSync(path.resolve(rel), 'utf8')
      assert.ok(src.includes('usePermission'), `${rel} must call usePermission()`)
      assert.ok(src.includes('can('), `${rel} must gate actions with can(...)`)
      assert.ok(src.includes(permToken), `${rel} must reference ${permToken}`)
    }
  })
} finally {
  await server.close()
}

const passed = results.filter((r) => r.status === 'PASS').length
console.log(`\nSUMMARY: ${passed}/${results.length} passed`)
if (passed !== results.length) process.exitCode = 1
