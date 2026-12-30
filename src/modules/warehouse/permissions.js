/**
 * Warehouse module permission declarations.
 */

export const WAREHOUSE_PERMISSIONS = {
  VIEW: 'warehouse:view',
  RECEIVE: 'warehouse:receive',
  MANAGE_QUARANTINE: 'warehouse:manage_quarantine',
  QC_HANDOVER: 'warehouse:qc_handover',
  SIMULATE_QC: 'warehouse:simulate_qc',
  ISSUE: 'warehouse:issue',
  RETURN: 'warehouse:return',
  EXPORT: 'warehouse:export',
  RESET_DEMO: 'warehouse:reset_demo',
}

export const WAREHOUSE_PERMISSION_LIST = Object.values(WAREHOUSE_PERMISSIONS)
