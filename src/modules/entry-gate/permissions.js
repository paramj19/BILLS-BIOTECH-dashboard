/**
 * Entry Gate module permission declarations.
 * Kept inside the module so future modules declare their own permission keys
 * independently without touching Entry Gate.
 */

export const ENTRY_GATE_PERMISSIONS = {
  VIEW: 'entry_gate:view',
  CREATE: 'entry_gate:create',
  EDIT: 'entry_gate:edit',
  APPROVE: 'entry_gate:approve',
  QA_VERIFY: 'entry_gate:qa_verify',
  EXPORT: 'entry_gate:export',
  RESET_DEMO: 'entry_gate:reset_demo',
}

export const ENTRY_GATE_PERMISSION_LIST = Object.values(ENTRY_GATE_PERMISSIONS)
