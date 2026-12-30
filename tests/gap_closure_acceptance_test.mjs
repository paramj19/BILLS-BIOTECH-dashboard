import assert from 'node:assert/strict'
import { createServer } from 'vite'

// Isolated in-memory localStorage mock — never touches browser user data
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
  const egStorage = await server.ssrLoadModule('/src/modules/entry-gate/services/entryGateStorage.js')
  const egReader = await server.ssrLoadModule('/src/modules/entry-gate/services/entryGateReader.js')
  const egFormat = await server.ssrLoadModule('/src/modules/entry-gate/utils/formatters.js')
  const whStorage = await server.ssrLoadModule('/src/modules/warehouse/services/warehouseStorage.js')
  const whBridge = await server.ssrLoadModule('/src/modules/warehouse/services/warehouseQcBridge.js')
  const whConst = await server.ssrLoadModule('/src/modules/warehouse/utils/constants.js')
  const cUtils = await server.ssrLoadModule('/src/modules/warehouse/utils/containerUtils.js')
  const qcStorage = await server.ssrLoadModule('/src/modules/qc/services/qcStorage.js')
  const qcRules = await server.ssrLoadModule('/src/modules/qc/utils/qcRules.js')
  const qcConst = await server.ssrLoadModule('/src/modules/qc/utils/constants.js')
  const labelMod = await server.ssrLoadModule('/src/components/common/containerLabelUtils.js')
  const rolesMod = await server.ssrLoadModule('/src/core/auth/roles.js')
  const perms = await server.ssrLoadModule('/src/core/permissions/permissions.js')
  const qcPerms = await server.ssrLoadModule('/src/modules/qc/permissions.js')
  const whPerms = await server.ssrLoadModule('/src/modules/warehouse/permissions.js')
  const egPerms = await server.ssrLoadModule('/src/modules/entry-gate/permissions.js')

  const { DECISION_OUTCOMES, REQUEST_STATUS, TEST_STATUS, FAILURE_CAUSE_CATEGORIES, LAB_ITEM_TYPES, SAMPLE_SOURCES } = qcConst
  const { QUARANTINE_STATUS, ISSUE_STATUS } = whConst
  const { ROLE_IDS } = rolesMod

  const baseReq = {
    id: 'DEMO-QCR-2026-901',
    arNumber: 'DEMO-AR-2026-901',
    receivedQty: 500,
    unit: 'kg',
    retestAttempt: 0,
    reviewedBy: '',
    reviewedAt: null,
  }
  const baseTests = [
    { id: 'DEMO-TST-1', analyst: 'Meera Kulkarni', status: TEST_STATUS.COMPLETED },
  ]

  // 1. QC approval blocked without second-person review
  await test('1. QC approval is blocked without second-person review', () => {
    const res = qcRules.validateQcDecisionInput({
      request: baseReq,
      relatedTests: baseTests,
      decision: DECISION_OUTCOMES.APPROVED,
      releasedQty: 500,
      actorName: 'Meera Kulkarni',
    })
    assert.equal(res.ok, false)
    assert.match(res.error, /second-person review/i)
  })

  // 2. Original analyst cannot act as second reviewer
  await test('2. Original analyst cannot act as second-person reviewer', () => {
    const res = qcRules.validateSecondPersonReview({
      reviewerName: 'Meera Kulkarni',
      relatedTests: baseTests,
      reviewRemark: 'Looks ok to me',
    })
    assert.equal(res.ok, false)
    assert.match(res.error, /self-review blocked/i)

    // Also block approval if reviewedBy somehow matched analyst
    const badReq = { ...baseReq, reviewedBy: 'Meera Kulkarni', reviewedAt: new Date().toISOString() }
    const badApprove = qcRules.validateQcDecisionInput({
      request: badReq,
      relatedTests: baseTests,
      decision: DECISION_OUTCOMES.APPROVED,
      releasedQty: 500,
      actorName: 'Ananya Joshi',
    })
    assert.equal(badApprove.ok, false)
  })

  // 3. QC approval succeeds after valid independent review
  await test('3. QC approval succeeds after valid independent review', () => {
    const rev = qcRules.validateSecondPersonReview({
      reviewerName: 'Rohan Deshmukh (Demo QC Reviewer)',
      relatedTests: baseTests,
      reviewRemark: 'Verified calculations and observations independently.',
    })
    assert.equal(rev.ok, true)

    const reviewedReq = { ...baseReq, reviewedBy: rev.reviewer, reviewedAt: new Date().toISOString() }
    const approveRes = qcRules.validateQcDecisionInput({
      request: reviewedReq,
      relatedTests: baseTests,
      decision: DECISION_OUTCOMES.APPROVED,
      releasedQty: 480,
      actorName: 'Meera Kulkarni',
    })
    assert.equal(approveRes.ok, true)
  })

  // 4. Released quantity cannot exceed eligible quantity or be <= 0
  await test('4. Released quantity cannot exceed eligible quantity or be zero/negative', () => {
    const reviewedReq = {
      ...baseReq,
      reviewedBy: 'Rohan Deshmukh (Demo QC Reviewer)',
      reviewedAt: new Date().toISOString(),
    }
    const over = qcRules.validateQcDecisionInput({
      request: reviewedReq,
      relatedTests: baseTests,
      decision: DECISION_OUTCOMES.APPROVED,
      releasedQty: 501,
      actorName: 'Meera Kulkarni',
    })
    assert.equal(over.ok, false)
    assert.match(over.error, /cannot exceed/i)

    const zero = qcRules.validateQcDecisionInput({
      request: reviewedReq,
      relatedTests: baseTests,
      decision: DECISION_OUTCOMES.APPROVED,
      releasedQty: 0,
      actorName: 'Meera Kulkarni',
    })
    assert.equal(zero.ok, false)
  })

  // 5. Retest date is stored & migrated on QC decisions and seed COA data
  await test('5. Retest date & released quantity persist on QC decision records', () => {
    store.clear()
    const qcState = qcStorage.loadQcState()
    const approved = qcState.decisions.find((d) => d.decision === DECISION_OUTCOMES.APPROVED)
    assert.ok(approved)
    assert.equal(approved.releasedQty, 500)
    assert.equal(approved.releasedUnit, 'kg')
    assert.ok(approved.retestDate)
    assert.equal(qcState.testingRequests[0].sourceType, SAMPLE_SOURCES.WAREHOUSE_INCOMING)
    const rejected = qcState.decisions.find((d) => d.decision === DECISION_OUTCOMES.REJECTED)
    assert.equal(rejected.releasedQty, 0)
    assert.equal(rejected.retestDate, '')
  })

  // 6. QC labels reuse shared ContainerLabelModal numbering logic
  await test('6. Shared container labels generate consistent 1 of N numbering & A.R. barcodes', () => {
    const labels = labelMod.buildContainerLabelNumbers({ arNumber: 'DEMO-AR-2026-101', containerCount: 4 })
    assert.equal(labels.length, 4)
    assert.equal(labels[0].numbering, '1 of 4')
    assert.equal(labels[3].numbering, '4 of 4')
    assert.equal(labels[0].barcode, 'DEMO-AR-2026-101-1')
  })

  // 7. Failure root-cause tags and remarks persist with Suspected default
  await test('7. Failure root-cause categories & persisted remarks work cleanly', () => {
    assert.ok(FAILURE_CAUSE_CATEGORIES.includes('Instrument-related'))
    assert.ok(FAILURE_CAUSE_CATEGORIES.includes('Pending investigation'))
    const qcState = qcStorage.loadQcState()
    const rej = qcState.decisions.find((d) => d.decision === DECISION_OUTCOMES.REJECTED)
    assert.equal(rej.causeTag.classification, 'Suspected')
    assert.ok(rej.causeTag.remarks.length > 0)
    assert.ok(Array.isArray(rej.causeHistory) && rej.causeHistory.length >= 1)
  })

  // 8. QC reagents / standards / glassware records persist safely
  await test('8. QC reagents, standards, and glassware records persist across reload', () => {
    assert.ok(LAB_ITEM_TYPES.includes('Reagent'))
    assert.ok(LAB_ITEM_TYPES.includes('Glassware'))
    const qcState = qcStorage.loadQcState()
    assert.ok(Array.isArray(qcState.labItems) && qcState.labItems.length >= 3)
    const next = {
      ...qcState,
      labItems: [
        {
          id: 'DEMO-LAB-2026-999',
          itemName: 'Test Pipette 10 mL',
          itemType: 'Glassware',
          referenceNo: 'DEMO-GLS-999',
          status: 'Available',
        },
        ...qcState.labItems,
      ],
    }
    qcStorage.saveQcState(next)
    const reloaded = qcStorage.loadQcState()
    assert.ok(reloaded.labItems.some((i) => i.id === 'DEMO-LAB-2026-999'))
  })

  // 9. Overdue badges calculate dynamically without mutating dueDate
  await test('9. Dynamic overdue badges handle Pending, Due Soon, Overdue, and Completed', () => {
    const now = Date.parse('2026-12-30T12:00:00Z')
    const past = '2026-12-30T10:00:00Z'
    const soon = '2026-12-30T18:00:00Z'
    const later = '2027-01-02T12:00:00Z'

    assert.equal(qcRules.getDueStatus(past, REQUEST_STATUS.IN_TESTING, now).label, 'Overdue')
    assert.equal(qcRules.getDueStatus(soon, REQUEST_STATUS.IN_TESTING, now).label, 'Due Soon')
    assert.equal(qcRules.getDueStatus(later, REQUEST_STATUS.IN_TESTING, now).label, 'Pending')
    assert.equal(qcRules.getDueStatus(past, REQUEST_STATUS.APPROVED, now).label, 'Completed')
    assert.equal(qcRules.getDueStatus(past, REQUEST_STATUS.REJECTED, now).isOverdue, false)
  })

  // 10 & 11. Warehouse-generated A.R. Number is protected from overwrite & searchable
  await test('10 & 11. Warehouse A.R. Number is protected from QC overwrite & searchable across records', () => {
    store.clear()
    const wh0 = whStorage.loadWarehouseState()
    const lot = wh0.quarantineRecords.find((q) => q.qcStatus === QUARANTINE_STATUS.QUARANTINED)
    assert.ok(lot)
    const originalAr = lot.arNumber
    assert.match(originalAr, /^BB-\d{4}-\d{3,}$/)

    // Attempt overwriting Warehouse's A.R. Number from QC — must NOT overwrite
    const conflictRes = whBridge.syncArNumberToWarehouse({
      quarantineId: lot.id,
      inwardId: lot.inwardId,
      arNumber: 'DEMO-AR-2026-888',
      actor: 'Meera Kulkarni',
    })
    assert.equal(conflictRes.conflict, true)
    assert.equal(conflictRes.changed, false)

    const wh1 = whStorage.loadWarehouseState()
    const updatedLot = wh1.quarantineRecords.find((q) => q.id === lot.id)
    const updatedInw = wh1.inwardRecords.find((r) => r.id === lot.inwardId)
    assert.equal(updatedLot.arNumber, originalAr)
    assert.equal(updatedInw.arNumber, originalAr)
    // Search simulation matches Warehouse A.R. number
    const found = wh1.quarantineRecords.filter((q) =>
      [q.materialName, q.grnNumber, q.arNumber, q.batchNumber]
        .filter(Boolean)
        .some((v) => v.toLowerCase().includes(originalAr.toLowerCase()))
    )
    assert.equal(found.length, 1)
    assert.equal(found[0].id, lot.id)
  })

  // 12, 13, 14, 15. Individual container balances, closure, overflow block, aggregate match
  await test('12-15. Individual container balances update, block over-withdrawal, close at 0, and match aggregate stock', () => {
    const lot = {
      id: 'DEMO-QRN-TEST-1',
      inwardId: 'DEMO-INW-TEST-1',
      materialCode: 'DEMO-RM-T1',
      materialName: 'Test Excipient',
      batchNumber: 'LOT-T1',
      receivedQty: 100,
      unit: 'kg',
      containerCount: 2,
      storageLocation: 'Approved RM Store',
      qcStatus: QUARANTINE_STATUS.QC_APPROVED,
    }
    const containers = cUtils.buildContainersForLot(lot, 0, new Date().toISOString())
    assert.equal(containers.length, 2)
    assert.equal(containers[0].remainingQty, 50)
    assert.equal(containers[1].remainingQty, 50)

    // Attempt over-withdrawal from container 1 (55 > 50)
    const tooMuch = cUtils.applyContainerWithdrawals(containers, lot, [{ containerId: containers[0].id, qty: 55 }], new Date().toISOString())
    assert.equal(tooMuch.ok, false)
    assert.match(tooMuch.error, /exceeds remaining balance/i)

    // Withdraw 2 kg from drum 1 -> 48 kg left (Partially Used), total = 98 kg
    const partial = cUtils.applyContainerWithdrawals(containers, lot, [{ containerId: containers[0].id, qty: 2 }], new Date().toISOString())
    assert.equal(partial.ok, true)
    assert.equal(partial.containers[0].remainingQty, 48)
    assert.equal(partial.containers[0].status, 'Partially Used')
    const sumPartial = cUtils.getLotContainerSummary(partial.containers, lot)
    assert.equal(sumPartial.totalRemaining, 98)

    // Withdraw remaining 48 kg from drum 1 -> Closed (history preserved!)
    const closeRes = cUtils.applyContainerWithdrawals(partial.containers, lot, [{ containerId: containers[0].id, qty: 48 }], new Date().toISOString())
    assert.equal(closeRes.ok, true)
    assert.equal(closeRes.containers.length, 2)
    assert.equal(closeRes.containers[0].remainingQty, 0)
    assert.equal(closeRes.containers[0].status, 'Closed')
    const sumClosed = cUtils.getLotContainerSummary(closeRes.containers, lot)
    assert.equal(sumClosed.closedCount, 1)
    assert.equal(sumClosed.openCount, 1)
    assert.equal(sumClosed.totalRemaining, 50)
  })

  // 16. FIFO remains functional
  await test('16. FIFO ordering prioritizes earliest expiry date first', () => {
    const sorted = cUtils.sortLotsByFifo([
      { id: 'late', expiryDate: '2028-06-01', quarantineDate: '2026-01-01' },
      { id: 'none', expiryDate: '', quarantineDate: '2026-02-01' },
      { id: 'early', expiryDate: '2027-01-15', quarantineDate: '2026-03-01' },
    ])
    assert.deepEqual(sorted.map((l) => l.id), ['early', 'late', 'none'])
  })

  // 17. Rejected, quarantined, and on-hold materials cannot be issued
  await test('17. Rejected, quarantined, and on-hold containers are blocked from withdrawal', () => {
    for (const status of [QUARANTINE_STATUS.QC_REJECTED, QUARANTINE_STATUS.QUARANTINED, QUARANTINE_STATUS.ON_HOLD]) {
      const lot = { id: 'LOT-BLK', receivedQty: 50, unit: 'kg', containerCount: 1, qcStatus: status }
      const containers = cUtils.buildContainersForLot(lot, 0)
      const res = cUtils.applyContainerWithdrawals(containers, lot, [{ containerId: containers[0].id, qty: 5 }], new Date().toISOString())
      assert.equal(res.ok, false)
    }
  })

  // 18. Repeated cross-module synchronization is idempotent (no duplicates)
  await test('18. Repeated cross-module QC sync is idempotent and creates no duplicate entries', () => {
    store.clear()
    const wh0 = whStorage.loadWarehouseState()
    const lot = wh0.quarantineRecords[1]
    const args = {
      quarantineId: lot.id,
      inwardId: lot.inwardId,
      qcRequestId: 'DEMO-QCR-IDEM-1',
      arNumber: 'DEMO-AR-IDEM-1',
      outcomeStatus: 'QC Approved',
      releasedQty: 5000,
      retestDate: '2028-01-01',
      decidedBy: 'Meera Kulkarni',
    }
    whBridge.syncQcOutcomeToWarehouse(args)
    const countAfterFirst = whStorage.loadWarehouseState().activities.length
    whBridge.syncQcOutcomeToWarehouse(args)
    const countAfterSecond = whStorage.loadWarehouseState().activities.length
    assert.equal(countAfterSecond, countAfterFirst)
    assert.equal(whStorage.loadWarehouseState().quarantineRecords.find((q) => q.id === lot.id).qcApprovedQty, 5000)
  })

  // 19. Existing Entry Gate workflows remain functional & readable by Warehouse
  await test('19. Entry Gate arrivals, duration formatter, and Warehouse reader remain functional', () => {
    store.clear()
    egStorage.loadEntryGateState()
    const arrivals = egReader.getIncomingMaterialArrivals()
    assert.ok(arrivals.length >= 2)
    assert.equal(egFormat.formatDuration('2026-12-30T08:00:00Z', '2026-12-30T09:30:00Z'), '1h 30m')
  })

  // 20. Role permissions remain enforced
  await test('20. Role permissions strictly isolate Entry Gate, Warehouse, QC, QA, and HR/Admin', () => {
    assert.equal(perms.roleHasPermission(ROLE_IDS.SECURITY, egPerms.ENTRY_GATE_PERMISSIONS.VIEW), true)
    assert.equal(perms.roleHasPermission(ROLE_IDS.SECURITY, qcPerms.QC_PERMISSIONS.VIEW), false)
    assert.equal(perms.roleHasPermission(ROLE_IDS.WAREHOUSE, whPerms.WAREHOUSE_PERMISSIONS.ISSUE), true)
    assert.equal(perms.roleHasPermission(ROLE_IDS.WAREHOUSE, qcPerms.QC_PERMISSIONS.DECIDE), false)
    assert.equal(perms.roleHasPermission(ROLE_IDS.QA, qcPerms.QC_PERMISSIONS.VIEW), false)
    assert.equal(perms.roleHasPermission(ROLE_IDS.QA, whPerms.WAREHOUSE_PERMISSIONS.VIEW), false)
    assert.equal(perms.roleHasPermission(ROLE_IDS.QA, qcPerms.QC_PERMISSIONS.TESTING), false)
    assert.equal(perms.roleHasPermission(ROLE_IDS.QA, qcPerms.QC_PERMISSIONS.DECIDE), false)
    assert.equal(perms.roleHasPermission(ROLE_IDS.QC, qcPerms.QC_PERMISSIONS.DECIDE), true)
    assert.equal(perms.roleHasPermission(ROLE_IDS.HR_ADMIN, whPerms.WAREHOUSE_PERMISSIONS.VIEW), true)
  })

  // Bonus: Warehouse migration properly deducts existing issued qty into container balances
  await test('Bonus: Warehouse migration reconciles seeded issued stock with container balances', () => {
    store.clear()
    const wh = whStorage.loadWarehouseState()
    const lactoseLot = wh.quarantineRecords.find((q) => q.materialCode === 'DEMO-RM-001')
    const issued = wh.issues
      .filter((i) => i.quarantineId === lactoseLot.id && i.status === ISSUE_STATUS.ISSUED)
      .reduce((s, i) => s + Number(i.issuedQty), 0)
    const summary = cUtils.getLotContainerSummary(wh.containers, lactoseLot)
    assert.equal(summary.totalOriginal, lactoseLot.receivedQty)
    assert.equal(summary.totalRemaining, lactoseLot.receivedQty - issued)
  })
} finally {
  await server.close()
}

const passed = results.filter((r) => r.status === 'PASS').length
console.log(`\nSUMMARY: ${passed}/${results.length} passed`)
if (passed !== results.length) {
  process.exitCode = 1
}
