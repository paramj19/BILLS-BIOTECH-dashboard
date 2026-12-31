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
  const egReader = await server.ssrLoadModule('/src/modules/entry-gate/services/entryGateReader.js')
  const egStorage = await server.ssrLoadModule('/src/modules/entry-gate/services/entryGateStorage.js')
  const egBridge = await server.ssrLoadModule('/src/modules/entry-gate/services/entryGateDispatchBridge.js')

  const { MATERIAL_DIRECTIONS, MATERIAL_STATUS, QA_STATUS } = egConst

  await test('1. MaterialMovementPage removes "Mark Exited" from incoming materials and shows "At Dock" -> "Warehouse Takes Over"', () => {
    const src = fs.readFileSync(
      path.resolve('src/modules/entry-gate/pages/MaterialMovementPage.jsx'),
      'utf8'
    )
    assert.doesNotMatch(src, /Mark Exited/, 'Incoming materials must not display Mark Exited')
    assert.doesNotMatch(
      src,
      /advanceIncomingMaterial\([^)]*MATERIAL_STATUS\.EXITED/,
      'Incoming materials must not trigger MATERIAL_STATUS.EXITED'
    )
    assert.match(src, /advanceIncomingMaterial\(row\.id, MATERIAL_STATUS\.RECEIVED\)/)
    assert.match(src, /At Dock/)
    assert.match(src, /Warehouse Takes Over/)
  })

  await test('2. EntryGateProvider blocks marking incoming materials as Exited and enforces Registered -> Received only', () => {
    const src = fs.readFileSync(
      path.resolve('src/modules/entry-gate/context/EntryGateProvider.jsx'),
      'utf8'
    )
    const start = src.indexOf('const advanceIncomingMaterial = useCallback')
    const end = src.indexOf('const clearOutgoingDispatch = useCallback')
    assert.ok(start >= 0 && end > start)
    const body = src.slice(start, end)

    assert.match(body, /target\.direction !== MATERIAL_DIRECTIONS\.INCOMING/)
    assert.match(body, /nextStatus !== MATERIAL_STATUS\.RECEIVED/)
    assert.match(body, /target\.status !== MATERIAL_STATUS\.REGISTERED/)
    assert.doesNotMatch(body, /departureTime:\s*nextStatus === MATERIAL_STATUS\.EXITED/)
  })

  await test('3. Warehouse incoming reader exposes Registered and At-Dock incoming records without requiring vehicle exit', () => {
    store.clear()
    egStorage.saveEntryGateState({
      visitors: [],
      vehicles: [],
      gatePasses: [],
      activities: [],
      materials: [
        {
          id: 'MAT-INC-1',
          direction: MATERIAL_DIRECTIONS.INCOMING,
          category: 'Raw Material / Excipient',
          supplierName: 'Demo Supplier',
          poNumber: 'PO-1',
          materialDescription: 'Demo Material A',
          vehicleNumber: 'MH-12-AA-0001',
          driverDetails: 'Driver A',
          packageCount: '5 Drums',
          arrivalTime: '2026-12-30T10:00:00.000Z',
          departureTime: null,
          status: MATERIAL_STATUS.REGISTERED,
        },
        {
          id: 'MAT-INC-2',
          direction: MATERIAL_DIRECTIONS.INCOMING,
          category: 'Raw Material / Excipient',
          supplierName: 'Demo Supplier',
          poNumber: 'PO-2',
          materialDescription: 'Demo Material B',
          vehicleNumber: 'MH-12-AA-0002',
          driverDetails: 'Driver B',
          packageCount: '8 Bags',
          arrivalTime: '2026-12-30T11:00:00.000Z',
          departureTime: null,
          status: MATERIAL_STATUS.RECEIVED,
        },
        {
          id: 'MAT-INC-LEGACY',
          direction: MATERIAL_DIRECTIONS.INCOMING,
          category: 'Raw Material / Excipient',
          supplierName: 'Legacy Supplier',
          poNumber: 'PO-LEGACY',
          materialDescription: 'Legacy Exited Record',
          vehicleNumber: 'MH-12-AA-0003',
          driverDetails: 'Driver C',
          packageCount: '2 Drums',
          arrivalTime: '2026-12-29T09:00:00.000Z',
          departureTime: '2026-12-29T12:00:00.000Z',
          status: MATERIAL_STATUS.EXITED,
        },
      ],
    })

    const arrivals = egReader.getIncomingMaterialArrivals()
    assert.equal(arrivals.length, 3)
    assert.equal(arrivals.find((a) => a.gateEntryId === 'MAT-INC-1').gateStatus, MATERIAL_STATUS.REGISTERED)
    assert.equal(arrivals.find((a) => a.gateEntryId === 'MAT-INC-2').gateStatus, MATERIAL_STATUS.RECEIVED)
    // Legacy Completed / Exited record remains preserved intact.
    assert.equal(arrivals.find((a) => a.gateEntryId === 'MAT-INC-LEGACY').gateStatus, MATERIAL_STATUS.EXITED)
  })

  await test('4. Outgoing finished-goods dispatch still enforces QA approval and supports Clear Exit after approval', () => {
    const providerSrc = fs.readFileSync(
      path.resolve('src/modules/entry-gate/context/EntryGateProvider.jsx'),
      'utf8'
    )
    const start = providerSrc.indexOf('const clearOutgoingDispatch = useCallback')
    const end = providerSrc.indexOf('// --- GATE PASSES WORKFLOW ---')
    assert.ok(start >= 0 && end > start)
    const body = providerSrc.slice(start, end)

    assert.match(body, /target\.category === 'Finished Goods'/)
    assert.match(body, /target\.qaStatus !== QA_STATUS\.APPROVED/)
    assert.match(body, /MATERIAL_STATUS\.DISPATCHED/)
    assert.match(body, /departureTime: timestamp/)

    const pageSrc = fs.readFileSync(
      path.resolve('src/modules/entry-gate/pages/MaterialMovementPage.jsx'),
      'utf8'
    )
    assert.match(pageSrc, /qaBlocked = isFinishedGoods && row\.qaStatus !== QA_STATUS\.APPROVED/)
    assert.match(pageSrc, /disabled=\{qaBlocked \|\| !canEdit\}/)
    assert.match(pageSrc, /clearOutgoingDispatch\(row\.id\)/)

    // Verify bridge allows approving a pending outgoing finished-goods dispatch.
    egStorage.saveEntryGateState({
      visitors: [],
      vehicles: [],
      gatePasses: [],
      activities: [],
      materials: [
        {
          id: 'MAT-OUT-1',
          direction: MATERIAL_DIRECTIONS.OUTGOING,
          category: 'Finished Goods',
          customerName: 'Demo Customer',
          dispatchRef: 'DSP-OUT-1',
          materialDescription: 'Demo FG',
          quantityDetails: '10 Cartons',
          vehicleNumber: 'MH-12-CC-1234',
          arrivalTime: '2026-12-30T12:00:00.000Z',
          qaStatus: QA_STATUS.PENDING,
          status: MATERIAL_STATUS.PENDING_QA,
        },
      ],
    })
    const res = egBridge.applyQaDispatchDecision({
      materialId: 'MAT-OUT-1',
      approved: true,
      reviewer: 'Dr. Arjun Mehta',
      remarks: 'Approved for dispatch exit.',
    })
    assert.equal(res.ok, true)
    const updated = egStorage.loadEntryGateState().materials[0]
    assert.equal(updated.qaStatus, QA_STATUS.APPROVED)
    assert.equal(updated.status, MATERIAL_STATUS.READY_FOR_DISPATCH)
  })

  const failed = results.filter((r) => r.status === 'FAIL').length
  console.log(`\nEntry Gate Incoming Workflow Summary: ${results.length - failed}/${results.length} passed`)
  if (failed > 0) process.exitCode = 1
} finally {
  await server.close()
}
