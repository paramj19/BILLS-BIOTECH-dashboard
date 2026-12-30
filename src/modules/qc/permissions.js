/**
 * Quality Control (QC) module permission declarations.
 */

export const QC_PERMISSIONS = {
  VIEW: 'qc:view',
  MANAGE_REQUESTS: 'qc:manage_requests',
  SAMPLING: 'qc:sampling',
  TESTING: 'qc:testing',
  DECIDE: 'qc:decide',
  EXPORT: 'qc:export',
  RESET_DEMO: 'qc:reset_demo',
}

export const QC_PERMISSION_LIST = Object.values(QC_PERMISSIONS)
