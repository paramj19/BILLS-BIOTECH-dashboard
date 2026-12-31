import { ROLE_IDS } from '../auth/roles'
import {
  ENTRY_GATE_PERMISSIONS,
  ENTRY_GATE_PERMISSION_LIST,
} from '../../modules/entry-gate/permissions'
import {
  WAREHOUSE_PERMISSIONS,
  WAREHOUSE_PERMISSION_LIST,
} from '../../modules/warehouse/permissions'
import { QC_PERMISSIONS, QC_PERMISSION_LIST } from '../../modules/qc/permissions'
import {
  QA_PERMISSIONS,
  QA_PERMISSION_LIST,
} from '../../modules/qa/permissions'

/**
 * Central permission mapping — intentionally decoupled from navigation.
 *
 * Key separation of duties:
 * - Warehouse submits QC handover requests and views outcomes; CANNOT approve QC results.
 * - QC owns sampling, testing observations/results, and QC testing decisions.
 * - QA works exclusively inside the QA module (plus Material Master read-only) and
 *   receives QC/Entry Gate records strictly via read-only cross-module bridges.
 * - Security Office has NO access to Warehouse, QC, or QA.
 */

export const CORE_PERMISSIONS = {
  WORKSPACE_VIEW: 'workspace:view',
  NOTIFICATIONS_VIEW: 'notifications:view',
  MATERIALS_VIEW: 'materials:view',
  MATERIALS_MANAGE: 'materials:manage',
}

export const ROLE_PERMISSIONS = {
  [ROLE_IDS.SECURITY]: [
    CORE_PERMISSIONS.WORKSPACE_VIEW,
    CORE_PERMISSIONS.NOTIFICATIONS_VIEW,
    // Security handles gate operations only; real QA module now owns QA_VERIFY dispatch approval.
    ...ENTRY_GATE_PERMISSION_LIST.filter((p) => p !== ENTRY_GATE_PERMISSIONS.QA_VERIFY),
  ],
  [ROLE_IDS.WAREHOUSE]: [
    CORE_PERMISSIONS.WORKSPACE_VIEW,
    CORE_PERMISSIONS.NOTIFICATIONS_VIEW,
    CORE_PERMISSIONS.MATERIALS_VIEW,
    CORE_PERMISSIONS.MATERIALS_MANAGE,
    // Warehouse cannot independently approve QC results — remove SIMULATE_QC
    ...WAREHOUSE_PERMISSION_LIST.filter((p) => p !== WAREHOUSE_PERMISSIONS.SIMULATE_QC),
  ],
  [ROLE_IDS.QC]: [
    CORE_PERMISSIONS.WORKSPACE_VIEW,
    CORE_PERMISSIONS.NOTIFICATIONS_VIEW,
    CORE_PERMISSIONS.MATERIALS_VIEW,
    ...QC_PERMISSION_LIST,
  ],
  [ROLE_IDS.QA]: [
    CORE_PERMISSIONS.WORKSPACE_VIEW,
    CORE_PERMISSIONS.NOTIFICATIONS_VIEW,
    CORE_PERMISSIONS.MATERIALS_VIEW,
    ENTRY_GATE_PERMISSIONS.QA_VERIFY,
    ...QA_PERMISSION_LIST,
  ],
  [ROLE_IDS.HR_ADMIN]: [
    CORE_PERMISSIONS.WORKSPACE_VIEW,
    CORE_PERMISSIONS.NOTIFICATIONS_VIEW,
    CORE_PERMISSIONS.MATERIALS_VIEW,
    CORE_PERMISSIONS.MATERIALS_MANAGE,
    // Administrative oversight ONLY (view, export, demo reset) — no operational
    // Entry Gate / Warehouse / QC mutations and no bypassing independent QA approvals.
    ENTRY_GATE_PERMISSIONS.VIEW,
    ENTRY_GATE_PERMISSIONS.EXPORT,
    ENTRY_GATE_PERMISSIONS.RESET_DEMO,
    WAREHOUSE_PERMISSIONS.VIEW,
    WAREHOUSE_PERMISSIONS.EXPORT,
    WAREHOUSE_PERMISSIONS.RESET_DEMO,
    QC_PERMISSIONS.VIEW,
    QC_PERMISSIONS.EXPORT,
    QC_PERMISSIONS.RESET_DEMO,
    QA_PERMISSIONS.VIEW,
    QA_PERMISSIONS.EXPORT,
    QA_PERMISSIONS.RESET_DEMO,
  ],
}

export function getPermissionsForRole(roleId) {
  return ROLE_PERMISSIONS[roleId] ?? []
}

export function roleHasPermission(roleId, requiredPermission) {
  if (!requiredPermission) return true
  const granted = getPermissionsForRole(roleId)
  if (Array.isArray(requiredPermission)) {
    return requiredPermission.every((perm) => granted.includes(perm))
  }
  return granted.includes(requiredPermission)
}

export function roleHasAnyPermission(roleId, requiredPermissions = []) {
  if (!requiredPermissions || requiredPermissions.length === 0) return true
  const granted = getPermissionsForRole(roleId)
  return requiredPermissions.some((perm) => granted.includes(perm))
}
