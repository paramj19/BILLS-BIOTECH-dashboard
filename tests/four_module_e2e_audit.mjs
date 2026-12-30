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
  const mm = await server.ssrLoadModule('/src/core/materials/materialMasterService.js')
  const numSvc = await server.ssrLoadModule('/src/core/numbering/numberingService.js')
  const egStorage = await server.ssrLoadModule('/src/modules/entry-gate/services/entryGateStorage.js')
  const egReader = await server.ssrLoadModule('/src/modules/entry-gate/services/entryGateReader.js')
  const egDispatch = await server.ssrLoadModule('/src/modules/entry-gate/services/entryGateDispatchBridge.js')
  const whStorage = await server.ssrLoadModule('/src/modules/warehouse/services/warehouseStorage.js')
  const whBridge = await server.ssrLoadModule('/src/modules/warehouse/services/warehouseQcBridge.js')
  const cUtils = await server.ssrLoadModule('/src/modules/warehouse/utils/containerUtils.js')
  const qcStorage = await server.ssrLoadModule('/src/modules/qc/services/qcStorage.js')
  const qcReader = await server.ssrLoadModule('/src/modules/qc/services/qcReader.js')
  const qcRules = await server.ssrLoadModule('/src/modules/qc/utils/qcRules.js')
  const qaStorage = await server.ssrLoadModule('/src/modules/qa/services/qaStorage.js')
  const qaReader = await server.ssrLoadModule('/src/modules/qa/services/qaReader.js')
  const qaRules = await server.ssrLoadModule('/src/modules/qa/utils/qaRules.js')

  const year = new Date().getFullYear()

  // 1. Entry Gate arrival (no A.R.)
  egStorage.loadEntryGateState()
  const arrival = egReader.getIncomingMaterialArrivals()[0]
  assert.ok(arrival)
  assert.equal(arrival.arNumber, undefined)

  // 2. Material Master registration (provisional code)
  const reg = mm.registerMaterial({
    materialName: 'Audit Test Excipient',
    category: 'Excipient',
    unit: 'kg',
    materialClass: 'Raw Material (RM)',
  })
  assert.equal(reg.ok, true)
  const mat = reg.material
  assert.equal(mat.isProvisional, true)

  // 3. Warehouse inward -> Confirm receipt generates single A.R. -> Quarantine
  const wh = whStorage.loadWarehouseState()
  const inwId = 'AUDIT-INW-1'
  const qrnId = 'AUDIT-QRN-1'
  const qchId = 'AUDIT-QCH-1'
  const { arNumber } = numSvc.generateArNumberForInward(inwId, '')
  assert.match(arNumber, new RegExp(`^BB-${year}-\\d{3,}$`))
  // Repeated call stays identical
  assert.equal(numSvc.generateArNumberForInward(inwId, arNumber).arNumber, arNumber)
  assert.equal(numSvc.inheritBatchNumberFromAr(arNumber), arNumber)

  const lot = {
    id: qrnId,
    inwardId: inwId,
    arNumber,
    materialId: mat.id,
    materialCode: mat.materialCode,
    materialName: mat.materialName,
    batchNumber: '',
    receivedQty: 100,
    unit: mat.unit,
    containerCount: 2,
    storageLocation: 'Quarantine Zone A',
    qcStatus: 'Quarantined',
    updatedAt: new Date().toISOString(),
  }
  whStorage.saveWarehouseState({
    ...wh,
    inwardRecords: [
      { id: inwId, arNumber, materialId: mat.id, materialCode: mat.materialCode, materialName: mat.materialName, gateEntryId: arrival.gateEntryId, batchNumber: '', receivedQty: 100, unit: 'kg', status: 'Moved to Quarantine', quarantineId: qrnId },
      ...wh.inwardRecords,
    ],
    quarantineRecords: [lot, ...wh.quarantineRecords],
    qcHandovers: [
      { id: qchId, quarantineId: qrnId, inwardId: inwId, arNumber, materialCode: mat.materialCode, materialName: mat.materialName, batchNumber: '', quantity: 100, unit: 'kg', status: 'Awaiting QC' },
      ...wh.qcHandovers,
    ],
    containers: [...wh.containers, ...cUtils.buildContainersForLot(lot, 0)],
  })

  // 4. QC receives same A.R. + Material Code -> Testing -> Independent 2nd review -> QC Approved
  const handover = whBridge.getWarehouseQcHandovers().find((h) => h.warehouseHandoverId === qchId)
  assert.equal(handover.arNumber, arNumber)
  assert.equal(handover.materialCode, mat.materialCode)

  const tests = [{ id: 'AUDIT-T1', testName: 'Demo Check', track: 'Chemistry', analyst: 'Meera Kulkarni', observation: 'OK', result: 'Pass', unit: '', status: 'Completed' }]
  const rev = qcRules.validateSecondPersonReview({
    reviewerName: 'Rohan Deshmukh (Demo QC Reviewer)',
    relatedTests: tests,
    reviewRemark: 'Verified independently.',
  })
  assert.equal(rev.ok, true)

  const qcrId = 'AUDIT-QCR-1'
  const qcdId = 'AUDIT-QCD-1'
  const req = {
    id: qcrId,
    arNumber,
    batchNumber: '',
    materialCode: mat.materialCode,
    materialName: mat.materialName,
    receivedQty: 100,
    unit: 'kg',
    reviewedBy: rev.reviewer,
    reviewedAt: new Date().toISOString(),
    retestAttempt: 0,
  }
  assert.equal(
    qcRules.validateQcDecisionInput({
      request: req,
      relatedTests: tests,
      decision: 'QC Approved',
      releasedQty: 100,
      actorName: 'Meera Kulkarni',
    }).ok,
    true
  )

  const qc = qcStorage.loadQcState()
  qcStorage.saveQcState({
    ...qc,
    testingRequests: [req, ...qc.testingRequests],
    testRecords: tests.map((t) => ({ ...t, qcRequestId: qcrId, arNumber })),
    decisions: [
      { id: qcdId, qcRequestId: qcrId, arNumber, batchNumber: '', materialCode: mat.materialCode, materialName: mat.materialName, decision: 'QC Approved', decidedBy: 'Meera Kulkarni', decisionDate: new Date().toISOString(), releasedQty: 100, releasedUnit: 'kg', retestDate: '' },
      ...qc.decisions,
    ],
  })
  whBridge.syncQcOutcomeToWarehouse({
    warehouseHandoverId: qchId,
    quarantineId: qrnId,
    inwardId: inwId,
    qcRequestId: qcrId,
    arNumber,
    outcomeStatus: 'QC Approved',
    releasedQty: 100,
    decidedBy: 'Meera Kulkarni',
  })

  // 5. QA receives read-only COA -> Authorises -> Quality Release -> live status reflected back to QC
  const qcCoa = qcReader.getQcCoaRecords().find((c) => c.qcDecisionId === qcdId)
  assert.equal(qcCoa.arNumber, arNumber)
  assert.equal(qcCoa.materialCode, mat.materialCode)
  assert.equal(
    qaRules.validateQaCoaDecision({ qcRecord: qcCoa, decisionStatus: 'Authorised', reviewerName: 'Dr. Arjun Mehta' }).ok,
    true
  )
  qaStorage.saveQaState({
    coaReviews: [{ id: 'QA-COA-AUDIT', qcDecisionId: qcdId, status: 'Authorised', reviewer: 'Dr. Arjun Mehta', reviewedAt: new Date().toISOString(), remarks: 'OK' }],
    qualityReleases: [],
    activities: [],
  })
  assert.equal(qaReader.getQaCoaStatusForDecision(qcdId).status, 'Authorised')
  assert.equal(
    qaRules.validateQualityReleaseDecision({
      qcRecord: qcCoa,
      coaReview: { status: 'Authorised' },
      status: 'Released',
      reviewerName: 'Dr. Arjun Mehta',
    }).ok,
    true
  )

  // 6. Material cannot be deleted now because it is referenced across Warehouse & QC
  assert.equal(mm.isMaterialReferenced(mat.materialCode), true)
  assert.equal(mm.deleteMaterial(mat.id).ok, false)

  // 7. Entry Gate finished-goods dispatch unlocks ONLY after QA approval
  const pendingDisp = egDispatch.getOutgoingFinishedGoodsDispatches().find((d) => d.qaStatus === 'Pending')
  assert.ok(pendingDisp)
  assert.equal(egDispatch.applyQaDispatchDecision({ materialId: pendingDisp.materialId, approved: true, reviewer: 'Dr. Arjun Mehta' }).ok, true)
  assert.equal(egDispatch.getOutgoingFinishedGoodsDispatches().find((d) => d.materialId === pendingDisp.materialId).qaStatus, 'Approved')

  console.log('PASS  Complete 4-Module E2E Audit (Entry Gate -> Warehouse -> QC -> QA -> Dispatch)')
} finally {
  await server.close()
}
