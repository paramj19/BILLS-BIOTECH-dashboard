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
  const numSvc = await server.ssrLoadModule('/src/core/numbering/numberingService.js')
  const egStorage = await server.ssrLoadModule('/src/modules/entry-gate/services/entryGateStorage.js')
  const egReader = await server.ssrLoadModule('/src/modules/entry-gate/services/entryGateReader.js')
  const whStorage = await server.ssrLoadModule('/src/modules/warehouse/services/warehouseStorage.js')
  const whBridge = await server.ssrLoadModule('/src/modules/warehouse/services/warehouseQcBridge.js')
  const qcStorage = await server.ssrLoadModule('/src/modules/qc/services/qcStorage.js')
  const labelUtils = await server.ssrLoadModule('/src/components/common/containerLabelUtils.js')
  const year = new Date().getFullYear()

  // 1. Entry Gate arrival does NOT generate an A.R. Number
  await test('1. Entry Gate incoming arrivals carry NO A.R. Number', () => {
    store.clear()
    egStorage.loadEntryGateState()
    const arrivals = egReader.getIncomingMaterialArrivals()
    assert.ok(arrivals.length >= 2)
    for (const a of arrivals) {
      assert.equal(a.arNumber, undefined)
    }
  })

  // 2. Unconfirmed Warehouse inward does NOT generate an A.R. Number
  await test('2. Unconfirmed Warehouse inward has blank A.R. Number & blank Batch Number', () => {
    store.clear()
    const wh = whStorage.loadWarehouseState()
    // Seeded records are already confirmed/quarantined -> BB-YYYY-001..003
    assert.equal(wh.inwardRecords[0].arNumber, `BB-${year}-001`)
    assert.equal(wh.inwardRecords[0].batchNumber, '')
    // Verify unconfirmed migration never invents an A.R. Number
    const migrated = whStorage.migrateWarehouseState({
      inwardRecords: [
        { id: 'DEMO-INW-UNCONF-1', status: 'Pending Verification', arNumber: '', batchNumber: '', receivedQty: 10 },
      ],
      quarantineRecords: [],
      qcHandovers: [],
      issues: [],
      returns: [],
      activities: [],
    })
    assert.equal(migrated.inwardRecords[0].arNumber, '')
    assert.equal(migrated.inwardRecords[0].batchNumber, '')
  })

  // 3. Confirmed Warehouse inward generates exactly ONE sequential A.R. Number
  await test('3. Confirmed Warehouse inward generates sequential BB-YYYY-### A.R. Number', () => {
    store.clear()
    whStorage.loadWarehouseState() // seeds BB-YYYY-001, 002, 003 -> next is 004
    const first = numSvc.generateArNumberForInward('DEMO-INW-NEW-104', '')
    const second = numSvc.generateArNumberForInward('DEMO-INW-NEW-105', '')
    assert.equal(first.arNumber, `BB-${year}-004`)
    assert.equal(first.created, true)
    assert.equal(second.arNumber, `BB-${year}-005`)
    assert.equal(second.created, true)
  })

  // 4. Repeated confirmation is idempotent and never generates a second number
  await test('4. Repeated confirmation returns the exact same A.R. Number without incrementing', () => {
    const again = numSvc.generateArNumberForInward('DEMO-INW-NEW-104', '')
    const againWithExisting = numSvc.generateArNumberForInward('DEMO-INW-NEW-104', `BB-${year}-004`)
    assert.equal(again.arNumber, `BB-${year}-004`)
    assert.equal(again.created, false)
    assert.equal(againWithExisting.arNumber, `BB-${year}-004`)
    assert.equal(againWithExisting.created, false)
    // Counter should still be at 006
    const next = numSvc.generateArNumberForInward('DEMO-INW-NEW-106', '')
    assert.equal(next.arNumber, `BB-${year}-006`)
  })

  // 5. QC receives the exact same Warehouse-generated A.R. Number
  await test('5. QC handover bridge exposes the Warehouse-generated A.R. Number unchanged', () => {
    store.clear()
    whStorage.loadWarehouseState()
    const handovers = whBridge.getWarehouseQcHandovers()
    const h1 = handovers.find((h) => h.inwardId === `DEMO-WH-INW-${year}-101`)
    assert.ok(h1)
    assert.equal(h1.arNumber, `BB-${year}-001`)
  })

  // 6. QC testing, decisions, and seeded COA records preserve that exact A.R. Number
  await test('6. QC requests, samples, tests, and decisions all share the same A.R. Number', () => {
    store.clear()
    const qc = qcStorage.loadQcState()
    const req1 = qc.testingRequests.find((r) => r.warehouseHandoverId === `DEMO-QCH-${year}-101`)
    const smp1 = qc.samples.find((s) => s.qcRequestId === req1.id)
    const tst1 = qc.testRecords.find((t) => t.qcRequestId === req1.id)
    const dec1 = qc.decisions.find((d) => d.qcRequestId === req1.id)
    assert.equal(req1.arNumber, `BB-${year}-001`)
    assert.equal(smp1.arNumber, `BB-${year}-001`)
    assert.equal(tst1.arNumber, `BB-${year}-001`)
    assert.equal(dec1.arNumber, `BB-${year}-001`)
  })

  // 7. Batch Number inherits the exact same A.R. Number (future Production helper)
  await test('7. Batch Number inherits the exact same value as A.R. Number (never independent)', () => {
    assert.equal(numSvc.inheritBatchNumberFromAr(`BB-${year}-004`), `BB-${year}-004`)
    assert.equal(numSvc.inheritBatchNumberFromAr(''), '')
    assert.equal(numSvc.formatArLabel(''), 'Pending Confirmation')
    assert.equal(numSvc.hasAssignedBatchNumber(''), false)
    assert.equal(numSvc.hasAssignedBatchNumber(`BB-${year}-004`), true)
  })

  // 8. Legacy conflicts are flagged instead of silently overwriting identifiers
  await test('8. Legacy A.R. Number conflicts are flagged and existing numbers preserved', () => {
    store.clear()
    const migrated = whStorage.migrateWarehouseState({
      inwardRecords: [{ id: 'LEGACY-1', arNumber: `BB-${year}-010`, receivedQty: 10 }],
      quarantineRecords: [{ id: 'Q-LEGACY-1', inwardId: 'LEGACY-1', arNumber: `BB-${year}-099`, receivedQty: 10 }],
      qcHandovers: [],
      issues: [],
      returns: [],
      activities: [],
    })
    assert.equal(migrated.inwardRecords[0].arNumber, `BB-${year}-010`)
    assert.equal(migrated.quarantineRecords[0].arNumber, `BB-${year}-099`)
    assert.equal(migrated.inwardRecords[0].numberingConflict, true)
    assert.equal(migrated.quarantineRecords[0].numberingConflict, true)
    // Central conflict log recorded
    const numState = numSvc.getNumberingState()
    assert.ok(numState.conflicts.length >= 1)
  })

  // 9. QC migration NEVER invents new A.R. Numbers
  await test('9. QC migration preserves blank A.R. Numbers instead of inventing fake ones', () => {
    const qcMigrated = qcStorage.migrateQcState({
      testingRequests: [{ id: 'LEGACY-QCR', arNumber: '', warehouseHandoverId: 'WH-1' }],
      samples: [],
      testRecords: [],
      decisions: [],
      activities: [],
    })
    assert.equal(qcMigrated.testingRequests[0].arNumber, '')
  })

  // 10. Labels use the A.R. Number barcode & 1 of N numbering
  await test('10. Container labels derive barcode and numbering from A.R. Number', () => {
    const labels = labelUtils.buildContainerLabelNumbers({ arNumber: `BB-${year}-001`, containerCount: 3 })
    assert.equal(labels.length, 3)
    assert.equal(labels[0].barcode, `BB-${year}-001-1`)
    assert.equal(labels[2].numbering, '3 of 3')
  })
} finally {
  await server.close()
}

const passed = results.filter((r) => r.status === 'PASS').length
console.log(`\nSUMMARY: ${passed}/${results.length} passed`)
if (passed !== results.length) process.exitCode = 1
