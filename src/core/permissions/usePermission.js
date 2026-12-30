import { useCallback } from 'react'
import { useAuth } from '../auth/useAuth'
import {
  getPermissionsForRole,
  roleHasAnyPermission,
  roleHasPermission,
} from './permissions'

export function usePermission() {
  const { activeRole } = useAuth()
  const roleId = activeRole?.id ?? null

  const can = useCallback(
    (permission) => roleHasPermission(roleId, permission),
    [roleId]
  )

  const canAny = useCallback(
    (permissions) => roleHasAnyPermission(roleId, permissions),
    [roleId]
  )

  return {
    can,
    canAny,
    permissions: getPermissionsForRole(roleId),
  }
}
