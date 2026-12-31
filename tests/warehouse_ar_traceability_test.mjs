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
  const whStorage = await server.ssrLoadModule('/src/modules/warehouse/services/warehouseStorage.js')

  await test('1. createMaterialIssue and createMaterialReturn inherit source A.R. Numbers', () => {
    const src = fs.readFileSync(
      path.resolve('src/modules/warehouse/context/WarehouseProvider.jsx'),
      'utf8'
    )

    const issueStart = src.indexOf('const createMaterialIssue = useCallback')
    const issueEnd = src.indexOf('const confirmPendingIssue = useCallback')
    assert.ok(issueStart >= 0 && issueEnd > issueStart)
    const issueBody = src.slice(issueStart, issueEnd)
    assert.match(issueBody, /arNumber:\s*lot\.arNumber \|\| ''/)
    assert.doesNotMatch(issueBody, /generateArNumberForInward/)

    const retStart = src.indexOf('const createMaterialReturn = useCallback')
    const retEnd = src.indexOf('const resetAllWarehouseDemoData = useCallback')
    assert.ok(retStart >= 0 && retEnd > retStart)
    const retBody = src.slice(retStart, retEnd)
    assert.match(retBody, /arNumber:\s*issue\.arNumber \|\| ''/)
    assert.doesNotMatch(retBody, /generateArNumberForInward/)
  })

  await test('2. migrateWarehouseState backfills missing A.R. Numbers strictly by quarantineId and issueId', () => {
    store.clear()
    const raw = {
      inwardRecords: [
        {
          id: 'INW-1',
          arNumber: 'BB-2026-010',
          materialName: 'Lactose Monohydrate',
          materialCode: 'DEMO-RM-001',
          receivedQty: 100,
          unit: 'kg',
        },
      ],
      quarantineRecords: [
        {
          id: 'QRN-1',
          inwardId: 'INW-1',
          arNumber: 'BB-2026-010',
          materialName: 'Lactose Monohydrate',
          materialCode: 'DEMO-RM-001',
          receivedQty: 100,
          unit: 'kg',
        },
      ],
      qcHandovers: [],
      issues: [
        {
          id: 'ISS-MISSING',
          quarantineId: 'QRN-1',
          arNumber: '',
          materialName: 'Lactose Monohydrate',
          issuedQty: 20,
          unit: 'kg',
          status: 'Issued',
        },
        {
          id: 'ISS-KEEP',
          quarantineId: 'QRN-1',
          arNumber: 'BB-2026-LEGACY-99',
          materialName: 'Lactose Monohydrate',
          issuedQty: 10,
          unit: 'kg',
          status: 'Issued',
        },
        {
          id: 'ISS-UNMATCHED',
          quarantineId: 'QRN-MISSING',
          arNumber: '',
          materialName: 'Lactose Monohydrate', // same name must NOT trigger backfill!
          issuedQty: 5,
          unit: 'kg',
          status: 'Issued',
        },
      ],
      returns: [
        {
          id: 'RET-FROM-BACKFILLED',
          issueId: 'ISS-MISSING',
          arNumber: '',
          materialName: 'Lactose Monohydrate',
          returnedQty: 2,
          unit: 'kg',
        },
        {
          id: 'RET-KEEP',
          issueId: 'ISS-MISSING',
          arNumber: 'BB-2026-RET-KEEP',
          materialName: 'Lactose Monohydrate',
          returnedQty: 1,
          unit: 'kg',
        },
        {
          id: 'RET-UNMATCHED',
          issueId: 'ISS-DOES-NOT-EXIST',
          arNumber: '',
          materialName: 'Lactose Monohydrate',
          returnedQty: 1,
          unit: 'kg',
        },
      ],
      activities: [],
      containers: [],
    }

    const first = whStorage.migrateWarehouseState(raw)

    assert.equal(first.issues.find((i) => i.id === 'ISS-MISSING').arNumber, 'BB-2026-010')
    assert.equal(first.issues.find((i) => i.id === 'ISS-KEEP').arNumber, 'BB-2026-LEGACY-99')
    assert.equal(first.issues.find((i) => i.id === 'ISS-UNMATCHED').arNumber, '')

    assert.equal(first.returns.find((r) => r.id === 'RET-FROM-BACKFILLED').arNumber, 'BB-2026-010')
    assert.equal(first.returns.find((r) => r.id === 'RET-KEEP').arNumber, 'BB-2026-RET-KEEP')
    assert.equal(first.returns.find((r) => r.id === 'RET-UNMATCHED').arNumber, '')

    // Confirm migration is completely idempotent.
    const second = whStorage.migrateWarehouseState(first)
    assert.deepEqual(
      second.issues.map((i) => ({ id: i.id, arNumber: i.arNumber })),
      first.issues.map((i) => ({ id: i.id, arNumber: i.arNumber }))
    )
    assert.deepEqual(
      second.returns.map((r) => ({ id: r.id, arNumber: r.arNumber })),
      first.returns.map((r) => ({ id: r.id, arNumber: r.arNumber }))
    )
    assert.equal(second.issues.length, 3)
    assert.equal(second.returns.length, 3)
  })

  await test('3. WarehouseReportsPage exposes A.R. Number in Material Issues and Returns tables & CSVs', () => {
    const src = fs.readFileSync(
      path.resolve('src/modules/warehouse/pages/WarehouseReportsPage.jsx'),
      'utf8'
    )

    const issuesStart = src.indexOf("case 'issues':")
    const returnsStart = src.indexOf("case 'returns':")
    assert.ok(issuesStart >= 0 && returnsStart > issuesStart)

    const issuesSection = src.slice(issuesStart, returnsStart)
    assert.match(issuesSection, /key:\s*'arNumber',\s*header:\s*'A\.R\. Number'/)
    assert.match(issuesSection, /header:\s*'A\.R\. Number',\s*key:\s*'arNumber'/)

    const returnsSection = src.slice(returnsStart, src.indexOf('const statusOptions'))
    assert.match(returnsSection, /key:\s*'arNumber',\s*header:\s*'A\.R\. Number'/)
    assert.match(returnsSection, /header:\s*'A\.R\. Number',\s*key:\s*'arNumber'/)
  })

  const failed = results.filter((r) => r.status === 'FAIL').length
  console.log(`\nWarehouse A.R. Traceability Summary: ${results.length - failed}/${results.length} passed`)
  if (failed > 0) process.exitCode = 1
} finally {
  await server.close()
}
