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
  const mm = await server.ssrLoadModule('/src/core/materials/materialMasterService.js')
  const numSvc = await server.ssrLoadModule('/src/core/numbering/numberingService.js')
  const whStorage = await server.ssrLoadModule('/src/modules/warehouse/services/warehouseStorage.js')
  const qcStorage = await server.ssrLoadModule('/src/modules/qc/services/qcStorage.js')
  const whBridge = await server.ssrLoadModule('/src/modules/warehouse/services/warehouseQcBridge.js')
  const rolesMod = await server.ssrLoadModule('/src/core/auth/roles.js')
  const perms = await server.ssrLoadModule('/src/core/permissions/permissions.js')
  const nav = await server.ssrLoadModule('/src/app/navigation.js')
  const { ROLE_IDS } = rolesMod
  const { CORE_PERMISSIONS } = perms

  // 1. Preserves existing seeded codes & absorbs legacy materials safely
  await test('1. Preserves existing seeded material codes and absorbs legacy records safely', () => {
    store.clear()
    whStorage.saveWarehouseState({
      inwardRecords: [
        {
          id: 'LEGACY-INW-1',
          materialCode: 'LEGACY-EX-99',
          materialName: 'Legacy Excipient',
          unit: 'kg',
          materialClass: 'Raw Material (RM)',
          receivedQty: 100,
        },
      ],
      quarantineRecords: [],
      qcHandovers: [],
      issues: [],
      returns: [],
      activities: [],
    })
    const list = mm.listMaterials({ includeInactive: true })
    assert.ok(list.some((m) => m.materialCode === 'DEMO-RM-001' && !m.isProvisional))
    assert.ok(list.some((m) => m.materialCode === 'DEMO-PM-014' && !m.isProvisional))
    assert.ok(list.some((m) => m.materialCode === 'DEMO-RM-022' && !m.isProvisional))
    assert.ok(list.some((m) => m.materialCode === 'LEGACY-EX-99'))
  })

  // 2. Automatic provisional code assignment on new material registration
  await test('2. Registers new material with automatic provisional code (PROV-MAT-###)', () => {
    store.clear()
    const res1 = mm.registerMaterial({
      materialName: 'Sodium Chloride — Demo',
      category: 'Excipient',
      unit: 'kg',
      materialClass: 'Raw Material (RM)',
    })
    const res2 = mm.registerMaterial({
      materialName: 'Glass Vial 10 mL — Demo',
      category: 'Packaging Material',
      unit: 'Units',
      materialClass: 'Packaging Material (PM)',
    })
    assert.equal(res1.ok, true)
    assert.equal(res1.material.materialCode, 'PROV-MAT-001')
    assert.equal(res1.material.isProvisional, true)
    assert.equal(res2.ok, true)
    assert.equal(res2.material.materialCode, 'PROV-MAT-002')
  })

  // 3. Duplicate material name prevention
  await test('3. Blocks duplicate material names (case-insensitive)', () => {
    const dup = mm.registerMaterial({
      materialName: 'sodium chloride — demo',
      category: 'Excipient',
      unit: 'kg',
    })
    assert.equal(dup.ok, false)
    assert.match(dup.error, /already exists/i)
  })

  // 4. Search by Material Name and Material Code
  await test('4. Search matches both Material Name and Material Code', () => {
    const byName = mm.searchMaterials('sodium')
    assert.equal(byName.length, 1)
    assert.equal(byName[0].materialCode, 'PROV-MAT-001')
    const byCode = mm.searchMaterials('DEMO-PM-014')
    assert.equal(byCode.length, 1)
    assert.equal(byCode[0].materialName, 'Aluminium Flip-Off Seals — 20 mm (Demo)')
  })

  // 5. Update keeps Material Code immutable
  await test('5. Editing descriptive fields preserves immutable Material Code', () => {
    const target = mm.getMaterialByCode('PROV-MAT-001')
    const res = mm.updateMaterial(target.id, {
      materialName: 'Sodium Chloride USP — Demo',
      description: 'Updated description',
    })
    assert.equal(res.ok, true)
    assert.equal(res.material.materialCode, 'PROV-MAT-001')
    assert.equal(res.material.description, 'Updated description')
  })

  // 6. Active/inactive filtering works without losing historical records
  await test('6. Deactivating hides material from active-only selector while keeping record', () => {
    const target = mm.getMaterialByCode('PROV-MAT-002')
    const off = mm.setMaterialActiveStatus(target.id, false)
    assert.equal(off.ok, true)
    assert.equal(mm.searchMaterials('glass vial', { activeOnly: true }).length, 0)
    assert.equal(mm.searchMaterials('glass vial', { activeOnly: false }).length, 1)
  })

  // 7. Referenced materials cannot be deleted; unreferenced can
  await test('7. Protects historically referenced materials from deletion', () => {
    store.clear()
    whStorage.loadWarehouseState()
    qcStorage.loadQcState()
    const referenced = mm.getMaterialByCode('DEMO-RM-001')
    assert.equal(mm.isMaterialReferenced('DEMO-RM-001'), true)
    const blocked = mm.deleteMaterial(referenced.id)
    assert.equal(blocked.ok, false)
    assert.match(blocked.error, /deactivate/i)

    const added = mm.registerMaterial({ materialName: 'Temp Unused Item', unit: 'kg' })
    assert.equal(mm.isMaterialReferenced(added.material.materialCode), false)
    assert.equal(mm.deleteMaterial(added.material.id).ok, true)
  })

  // 8. Role permissions strictly control Material Master visibility & management
  await test('8. Role permissions restrict Material Master view & manage properly', () => {
    assert.equal(perms.roleHasPermission(ROLE_IDS.SECURITY, CORE_PERMISSIONS.MATERIALS_VIEW), false)
    assert.equal(perms.roleHasPermission(ROLE_IDS.SECURITY, CORE_PERMISSIONS.MATERIALS_MANAGE), false)
    assert.equal(perms.roleHasPermission(ROLE_IDS.WAREHOUSE, CORE_PERMISSIONS.MATERIALS_VIEW), true)
    assert.equal(perms.roleHasPermission(ROLE_IDS.WAREHOUSE, CORE_PERMISSIONS.MATERIALS_MANAGE), true)
    assert.equal(perms.roleHasPermission(ROLE_IDS.QC, CORE_PERMISSIONS.MATERIALS_VIEW), true)
    assert.equal(perms.roleHasPermission(ROLE_IDS.QC, CORE_PERMISSIONS.MATERIALS_MANAGE), false)
    assert.equal(perms.roleHasPermission(ROLE_IDS.QA, CORE_PERMISSIONS.MATERIALS_VIEW), true)
    assert.equal(perms.roleHasPermission(ROLE_IDS.QA, CORE_PERMISSIONS.MATERIALS_MANAGE), false)
    assert.equal(perms.roleHasPermission(ROLE_IDS.HR_ADMIN, CORE_PERMISSIONS.MATERIALS_MANAGE), true)

    // Sidebar visibility matches permissions
    const secNav = nav.buildNavigationForPermissions((p) => perms.roleHasPermission(ROLE_IDS.SECURITY, p))
    assert.equal(
      secNav.sections.flatMap((s) => s.items).some((i) => i.path === '/materials'),
      false
    )
    const whNav = nav.buildNavigationForPermissions((p) => perms.roleHasPermission(ROLE_IDS.WAREHOUSE, p))
    assert.equal(
      whNav.sections.flatMap((s) => s.items).some((i) => i.path === '/materials'),
      true
    )
  })

  // 9. Warehouse & QC share consistent Material Code + A.R. Number + Batch inheritance untouched
  await test('9. Warehouse, QC, and central numbering remain aligned after Material Master integration', () => {
    store.clear()
    whStorage.loadWarehouseState()
    const qc = qcStorage.loadQcState()
    const handovers = whBridge.getWarehouseQcHandovers()
    const h1 = handovers.find((h) => h.materialCode === 'DEMO-RM-001')
    const r1 = qc.testingRequests.find((r) => r.warehouseHandoverId === h1.warehouseHandoverId)
    assert.equal(h1.materialCode, r1.materialCode)
    assert.equal(h1.arNumber, r1.arNumber)
    assert.equal(numSvc.inheritBatchNumberFromAr(h1.arNumber), h1.arNumber)
  })
} finally {
  await server.close()
}

const passed = results.filter((r) => r.status === 'PASS').length
console.log(`\nSUMMARY: ${passed}/${results.length} passed`)
if (passed !== results.length) process.exitCode = 1
