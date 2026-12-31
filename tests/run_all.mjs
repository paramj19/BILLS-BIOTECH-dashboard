import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const testsDir = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(testsDir, '..')

const suites = [
  'qc_acceptance_test.mjs',
  'gap_closure_acceptance_test.mjs',
  'pre_qa_journey_test.mjs',
  'numbering_lifecycle_test.mjs',
  'material_master_test.mjs',
  'qa_module_test.mjs',
  'four_module_e2e_audit.mjs',
  'wave1_integrity_test.mjs',
  'wave1_1_audit_integrity_test.mjs',
  'hr_admin_permissions_test.mjs',
  'wave1_2_qc_review_integrity_test.mjs',
  'wave1_2_qa_coa_ui_test.mjs',
  'qa_coa_finalisation_test.mjs',
  'duplicate_react_key_test.mjs',
  'wave1_final_m01_m02_test.mjs',
  'entry_gate_incoming_workflow_test.mjs',
  'warehouse_ar_traceability_test.mjs',
]

const summary = []
let failed = 0

for (const suite of suites) {
  console.log(`\n=== Running ${suite} ===`)
  const result = spawnSync(process.execPath, [path.join(testsDir, suite)], {
    cwd: repoRoot,
    stdio: 'inherit',
  })

  if (result.error) {
    console.error(`ERROR  ${suite}: ${result.error.message}`)
    summary.push({ suite, status: 'FAIL' })
    failed += 1
  } else if (result.status !== 0) {
    summary.push({ suite, status: 'FAIL' })
    failed += 1
  } else {
    summary.push({ suite, status: 'PASS' })
  }
}

console.log('\n=== Test Suite Summary ===')
for (const entry of summary) {
  console.log(`${entry.status}  ${entry.suite}`)
}
console.log(`Total suites: ${summary.length - failed}/${summary.length} passed`)

if (failed > 0) {
  process.exit(1)
}
