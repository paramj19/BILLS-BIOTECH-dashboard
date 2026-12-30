/**
 * Quality Assurance (QA) module permission declarations.
 * Strictly separated from QC testing and decision permissions.
 */

export const QA_PERMISSIONS = {
  VIEW: 'qa:view',
  REVIEW_COA: 'qa:review_coa',
  RELEASE: 'qa:release',
  EXPORT: 'qa:export',
  RESET_DEMO: 'qa:reset_demo',
}

export const QA_PERMISSION_LIST = Object.values(QA_PERMISSIONS)
