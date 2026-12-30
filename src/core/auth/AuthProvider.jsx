import { useCallback, useEffect, useMemo, useState } from 'react'
import { readStorage, writeStorage } from '../storage/storageService'
import { AuthContext } from './AuthContext'
import { getRoleById } from './roles'

const STORAGE_SCOPE = 'core'
const SESSION_KEY = 'session'

function loadSession() {
  const saved = readStorage(STORAGE_SCOPE, SESSION_KEY, null)
  if (!saved?.roleId) return null
  const role = getRoleById(saved.roleId)
  if (!role) return null
  return {
    roleId: role.id,
    displayEmail: saved.displayEmail || role.demoUser.email,
    signedInAt: saved.signedInAt || new Date().toISOString(),
  }
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(() => loadSession())

  useEffect(() => {
    writeStorage(STORAGE_SCOPE, SESSION_KEY, session)
  }, [session])

  const loginAsRole = useCallback((roleId, options = {}) => {
    const role = getRoleById(roleId)
    if (!role) return false
    setSession({
      roleId: role.id,
      displayEmail: options.email?.trim() || role.demoUser.email,
      signedInAt: new Date().toISOString(),
    })
    return true
  }, [])

  const switchRole = useCallback((roleId) => {
    const role = getRoleById(roleId)
    if (!role) return false
    setSession({
      roleId: role.id,
      displayEmail: role.demoUser.email,
      signedInAt: new Date().toISOString(),
    })
    return true
  }, [])

  const logout = useCallback(() => {
    setSession(null)
  }, [])

  const value = useMemo(() => {
    const activeRole = session ? getRoleById(session.roleId) : null
    const user = activeRole
      ? {
          ...activeRole.demoUser,
          email: session.displayEmail || activeRole.demoUser.email,
          roleId: activeRole.id,
          roleLabel: activeRole.label,
          department: activeRole.department,
        }
      : null

    return {
      isAuthenticated: Boolean(activeRole),
      session,
      activeRole,
      user,
      loginAsRole,
      switchRole,
      logout,
    }
  }, [session, loginAsRole, switchRole, logout])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
