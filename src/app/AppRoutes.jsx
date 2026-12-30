import { Suspense, lazy } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { PageLoader } from '../components/common/PageLoader'
import { AppLayout } from '../components/layout/AppLayout'
import { CORE_PERMISSIONS } from '../core/permissions/permissions'
import { ProtectedRoute } from '../routes/ProtectedRoute'
import { getEnabledModules } from './moduleRegistry'

const LoginPage = lazy(() =>
  import('../pages/LoginPage').then((m) => ({ default: m.LoginPage }))
)
const MaterialMasterPage = lazy(() =>
  import('../pages/MaterialMasterPage').then((m) => ({ default: m.MaterialMasterPage }))
)
const NotFoundPage = lazy(() =>
  import('../pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage }))
)
const NotificationsPage = lazy(() =>
  import('../pages/NotificationsPage').then((m) => ({ default: m.NotificationsPage }))
)
const UnauthorizedPage = lazy(() =>
  import('../pages/UnauthorizedPage').then((m) => ({ default: m.UnauthorizedPage }))
)
const WorkspaceDashboardPage = lazy(() =>
  import('../pages/WorkspaceDashboardPage').then((m) => ({ default: m.WorkspaceDashboardPage }))
)

/**
 * Dynamic router mounting all enabled modules declared in moduleRegistry.js.
 * Each module shell and page is code-split via React.lazy + Suspense.
 */
export function AppRoutes() {
  const enabledModules = getEnabledModules()

  return (
    <Suspense fallback={<PageLoader label="Loading page..." />}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />

        <Route
          element={
            <ProtectedRoute>
              <AppLayout />
            </ProtectedRoute>
          }
        >
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<WorkspaceDashboardPage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
          <Route
            path="/materials"
            element={
              <ProtectedRoute requiredPermission={CORE_PERMISSIONS.MATERIALS_VIEW}>
                <MaterialMasterPage />
              </ProtectedRoute>
            }
          />

          {enabledModules.map((mod) => {
            const routeConfig = mod.routes
            if (!routeConfig) return null
            const ShellComponent = routeConfig.shellComponent

            return (
              <Route
                key={mod.id}
                path={routeConfig.basePath}
                element={
                  <ProtectedRoute requiredPermission={routeConfig.requiredPermission}>
                    <Suspense fallback={<PageLoader label={`Loading ${mod.name}...`} />}>
                      <ShellComponent />
                    </Suspense>
                  </ProtectedRoute>
                }
              >
                {routeConfig.children.map((child, index) => {
                  const PageComponent = child.component
                  return (
                    <Route
                      key={child.path ?? `index-${index}`}
                      index={Boolean(child.index)}
                      path={child.index ? undefined : child.path}
                      element={
                        <ProtectedRoute requiredPermission={child.requiredPermission}>
                          <Suspense fallback={<PageLoader label="Loading view..." />}>
                            <PageComponent />
                          </Suspense>
                        </ProtectedRoute>
                      }
                    />
                  )
                })}
              </Route>
            )
          })}

          <Route path="/unauthorized" element={<UnauthorizedPage />} />
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  )
}
