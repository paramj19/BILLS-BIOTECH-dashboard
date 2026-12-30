import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../core/auth/useAuth'
import { usePermission } from '../core/permissions/usePermission'

export function ProtectedRoute({ requiredPermission, children }) {
  const { isAuthenticated } = useAuth()
  const { can } = usePermission()
  const location = useLocation()

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  if (requiredPermission && !can(requiredPermission)) {
    return (
      <Navigate
        to="/unauthorized"
        state={{
          attemptedPath: location.pathname,
          requiredPermission,
        }}
        replace
      />
    )
  }

  return children
}
