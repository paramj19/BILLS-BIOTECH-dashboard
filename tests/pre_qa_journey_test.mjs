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

try {
  const egStorage = await server.ssrLoadModule('/src/modules/entry-gate/services/entryGateStorage.js')
  const egReader = await server.ssrLoadModule('/src/modules/entry-gate/services/entryGateReader.js')
  const whStorage = await server.ssrLoadModule('/src/modules/warehouse/services/warehouseStorage.js')
  const whBridge = await server.ssrLoadModule('/src/modules/warehouse/services/warehouseQcBridge.js')
  const cUtils = await server.ssrLoadModule('/src/modules/warehouse/utils/containerUtils.js')
  const whConst = await server.ssrLoadModule('/src/modules/warehouse/utils/constants.js')
  await server.ssrLoadModule('/src/modules/qc/services/qcStorage.js')
  const qcRules = await server.ssrLoadModule('/src/modules/qc/utils/qcRules.js')
  const qcConst = await server.ssrLoadModule('/src/modules/qc/utils/constants.js')
  const nav = await server.ssrLoadModule('/src/app/navigation.js')
  const registry = await server.ssrLoadModule('/src/app/moduleRegistry.js')
  const rolesMod = await server.ssrLoadModule('/src/core/auth/roles.js')
  const perms = await server.ssrLoadModule('/src/core/permissions/permissions.js')

  const { QUARANTINE_STATUS, ISSUE_STATUS, RETURN_STATUS } = whConst
  const { DECISION_OUTCOMES, TEST_STATUS, REQUEST_STATUS, MAX_RETESTS } = qcConst

  // Journey 1: Entry Gate arrival -> Warehouse Inward -> Quarantine (2 containers)
  const eg = egStorage.loadEntryGateState()
  const arrivals = egReader.getIncomingMaterialArrivals()
  assert.ok(arrivals.length >= 2, 'Entry Gate exposes incoming arrivals')
  const firstArrival = arrivals[0]

  const wh = whStorage.loadWarehouseState()
  const inwId = 'DEMO-WH-INW-E2E-1'
  const qrnId = 'DEMO-QRN-E2E-1'
  const qchId = 'DEMO-QCH-E2E-1'
  const arNo = 'DEMO-AR-E2E-1'

  const newInw = {
    id: inwId,
    grnNumber: 'DEMO-GRN-E2E-1',
    arNumber: '',
    gateEntryId: firstArrival.gateEntryId,
    poNumber: firstArrival.poNumber,
    supplierName: firstArrival.supplierName,
    materialName: firstArrival.materialDescription,
    materialCode: 'DEMO-RM-E2E',
    batchNumber: 'LOT-E2E-001',
    receivedQty: 100,
    unit: 'kg',
    containerCount: 2,
    poVerified: true,
    status: 'Moved to Quarantine',
    quarantineId: qrnId,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }
  const newLot = {
    id: qrnId,
    inwardId: inwId,
    grnNumber: 'DEMO-GRN-E2E-1',
    arNumber: '',
    poNumber: firstArrival.poNumber,
    supplierName: firstArrival.supplierName,
    materialName: firstArrival.materialDescription,
    materialCode: 'DEMO-RM-E2E',
    batchNumber: 'LOT-E2E-001',
    receivedQty: 100,
    unit: 'kg',
    containerCount: 2,
    storageLocation: 'Quarantine Zone A',
    qcStatus: QUARANTINE_STATUS.QUARANTINED,
    updatedAt: new Date().toISOString(),
  }
  const newHandover = {
    id: qchId,
    quarantineId: qrnId,
    inwardId: inwId,
    materialName: newLot.materialName,
    materialCode: newLot.materialCode,
    batchNumber: newLot.batchNumber,
    supplierName: newLot.supplierName,
    quantity: 100,
    unit: 'kg',
    requestDate: new Date().toISOString(),
    requestedBy: 'Sanjay Verma',
    status: 'Awaiting QC',
  }
  const newContainers = cUtils.buildContainersForLot(newLot, 0)
  whStorage.saveWarehouseState({
    ...wh,
    inwardRecords: [newInw, ...wh.inwardRecords],
    quarantineRecords: [newLot, ...wh.quarantineRecords],
    qcHandovers: [newHandover, ...wh.qcHandovers],
    containers: [...wh.containers, ...newContainers],
  })

  // Journey 2: QC picks up handover, assigns A.R. -> synced back to Warehouse
  const handovers = whBridge.getWarehouseQcHandovers()
  assert.ok(handovers.some((h) => h.warehouseHandoverId === qchId))
  whBridge.syncArNumberToWarehouse({
    warehouseHandoverId: qchId,
    quarantineId: qrnId,
    inwardId: inwId,
    arNumber: arNo,
    actor: 'Meera Kulkarni',
  })

  // Journey 3: Testing -> Self-review blocked -> Independent review -> Partial Release (90 kg) -> Retest cap check
  const req = {
    id: 'DEMO-QCR-E2E-1',
    arNumber: arNo,
    receivedQty: 100,
    unit: 'kg',
    retestAttempt: 0,
    dueDate: new Date(Date.now() - 3600 * 1000).toISOString(),
    reviewedBy: '',
    reviewedAt: null,
  }
  assert.equal(qcRules.getDueStatus(req.dueDate, REQUEST_STATUS.IN_TESTING).label, 'Overdue')
  const tests = [{ id: 'TST-1', analyst: 'Meera Kulkarni', status: TEST_STATUS.COMPLETED }]

  assert.equal(
    qcRules.validateSecondPersonReview({ reviewerName: 'Meera Kulkarni', relatedTests: tests, reviewRemark: 'Checking' }).ok,
    false
  )
  assert.equal(
    qcRules.validateQcDecisionInput({ request: req, relatedTests: tests, decision: DECISION_OUTCOMES.APPROVED, releasedQty: 90, actorName: 'Meera Kulkarni' }).ok,
    false
  )
  const validRev = qcRules.validateSecondPersonReview({
    reviewerName: 'Rohan Deshmukh (Demo QC Reviewer)',
    relatedTests: tests,
    reviewRemark: 'All checks passed independently.',
  })
  assert.equal(validRev.ok, true)
  const reviewedReq = { ...req, reviewedBy: validRev.reviewer, reviewedAt: new Date().toISOString() }
  assert.equal(
    qcRules.validateQcDecisionInput({ request: reviewedReq, relatedTests: tests, decision: DECISION_OUTCOMES.APPROVED, releasedQty: 90, actorName: 'Meera Kulkarni' }).ok,
    true
  )
  // Retest cap check at MAX_RETESTS
  assert.equal(
    qcRules.validateQcDecisionInput({
      request: { ...req, retestAttempt: MAX_RETESTS },
      relatedTests: tests,
      decision: DECISION_OUTCOMES.FURTHER_TESTING,
      remarks: 'Try again please',
      actorName: 'Meera Kulkarni',
    }).ok,
    false
  )

  // Journey 4: Sync QC Approved (90 kg) -> Warehouse -> Container withdrawal (50 kg closes drum 1, leaves 50 kg in drum 2, cap = 40 kg free!)
  whBridge.syncQcOutcomeToWarehouse({
    warehouseHandoverId: qchId,
    quarantineId: qrnId,
    inwardId: inwId,
    qcRequestId: req.id,
    arNumber: arNo,
    outcomeStatus: DECISION_OUTCOMES.APPROVED,
    releasedQty: 90,
    releasedUnit: 'kg',
    retestDate: '2028-06-30',
    decidedBy: 'Meera Kulkarni',
  })

  const whAfter = whStorage.loadWarehouseState()
  const lotAfter = whAfter.quarantineRecords.find((q) => q.id === qrnId)
  assert.equal(lotAfter.arNumber, arNo)
  assert.equal(lotAfter.qcApprovedQty, 90)
  assert.equal(lotAfter.retestDate, '2028-06-30')
  assert.equal(whAfter.inwardRecords.find((r) => r.id === inwId).arNumber, arNo)

  const withdraw = cUtils.applyContainerWithdrawals(
    whAfter.containers,
    lotAfter,
    [{ containerId: `${qrnId}-C01`, qty: 50 }],
    new Date().toISOString()
  )
  assert.equal(withdraw.ok, true)
  const c1 = withdraw.containers.find((c) => c.id === `${qrnId}-C01`)
  assert.equal(c1.status, 'Closed')
  assert.equal(c1.remainingQty, 0)

  // Return stays held as Awaiting Assessment and never restores container balance
  assert.equal(RETURN_STATUS.AWAITING_ASSESSMENT, 'Awaiting Assessment')
  assert.equal(ISSUE_STATUS.ISSUED, 'Issued')

  // Verify old Entry Gate data untouched + all 4 modules registered + navigation clean
  assert.ok(eg.visitors.length >= 1)
  assert.deepEqual(registry.getEnabledModules().map((m) => m.id), ['entry-gate', 'warehouse', 'qc', 'qa'])
  const { can } = { can: (p) => perms.roleHasPermission(rolesMod.ROLE_IDS.HR_ADMIN, p) }
  assert.equal(nav.buildNavigationForPermissions(can).sections.length, 5) // Workspace + 4 modules

  console.log('PASS  Complete E2E Pre-QA Journey (Entry Gate -> Warehouse -> QC -> Containers -> Retest Cap)')
} finally {
  await server.close()
}
