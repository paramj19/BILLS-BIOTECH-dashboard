import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

const results = []
function test(name, fn) {
  try {
    fn()
    results.push({ name, status: 'PASS' })
    console.log(`PASS  ${name}`)
  } catch (err) {
    results.push({ name, status: 'FAIL', error: err.message })
    console.error(`FAIL  ${name}: ${err.message}`)
  }
}

function buildUniqueOptions(values) {
  const unique = new Set(
    values.map((v) => String(v || '').trim()).filter((v) => v && v !== 'All')
  )
  return ['All', ...unique]
}

test('1. NotificationsPage deduplicates targetDepartment "All" and filters empty values', () => {
  const src = fs.readFileSync(path.resolve('src/pages/NotificationsPage.jsx'), 'utf8')
  assert.match(src, /filter\(\(dept\) => dept && dept !== 'All'\)/)

  const seeded = ['All', 'Warehouse', 'QA', 'All', '', null, '  Warehouse  ']
  const options = buildUniqueOptions(seeded)
  assert.deepEqual(options, ['All', 'Warehouse', 'QA'])
  assert.equal(new Set(options).size, options.length)
})

test('2. NotificationProvider seed data retains targetDepartment "All" unchanged', () => {
  const src = fs.readFileSync(
    path.resolve('src/core/notifications/NotificationProvider.jsx'),
    'utf8'
  )
  assert.match(src, /targetDepartment: 'All'/)
})

test('3. All dynamic filter option builders across active modules exclude duplicate "All" keys', () => {
  const targets = [
    'src/modules/entry-gate/pages/InOutRegisterPage.jsx',
    'src/modules/qc/pages/QcReportsPage.jsx',
    'src/modules/warehouse/pages/WarehouseReportsPage.jsx',
  ]
  for (const rel of targets) {
    const src = fs.readFileSync(path.resolve(rel), 'utf8')
    assert.match(src, /!== 'All'/, `${rel} must exclude 'All' before prepending 'All'`)
  }
})

test('4. Static filter lists using "All" contain no duplicate entries', () => {
  const egConstants = fs.readFileSync(
    path.resolve('src/modules/entry-gate/utils/constants.js'),
    'utf8'
  )
  assert.doesNotMatch(egConstants, /GATE_PASS_TYPES\s*=\s*\[[^\]]*'All'/)

  const whConstants = fs.readFileSync(
    path.resolve('src/modules/warehouse/utils/constants.js'),
    'utf8'
  )
  assert.doesNotMatch(whConstants, /ISSUE_STATUS\s*=\s*\{[^}]*:\s*'All'/)

  const inOutSrc = fs.readFileSync(
    path.resolve('src/modules/entry-gate/pages/InOutRegisterPage.jsx'),
    'utf8'
  )
  const movementMatch = inOutSrc.match(/const MOVEMENT_TYPES = \[([\s\S]*?)\]/)
  assert.ok(movementMatch)
  const items = Array.from(movementMatch[1].matchAll(/'([^']+)'/g)).map((m) => m[1])
  assert.equal(items.filter((x) => x === 'All').length, 1)
  assert.equal(new Set(items).size, items.length)
})

const failed = results.filter((r) => r.status === 'FAIL').length
console.log(`\nDuplicate React Key Summary: ${results.length - failed}/${results.length} passed`)
if (failed > 0) process.exit(1)
