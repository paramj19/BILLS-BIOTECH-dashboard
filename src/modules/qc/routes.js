import { lazy } from 'react'
import { QC_PERMISSIONS } from './permissions'

const QcShell = lazy(() =>
  import('./components/QcShell').then((m) => ({ default: m.QcShell }))
)
const QcDashboardPage = lazy(() =>
  import('./pages/QcDashboardPage').then((m) => ({ default: m.QcDashboardPage }))
)
const QcDecisionsPage = lazy(() =>
  import('./pages/QcDecisionsPage').then((m) => ({ default: m.QcDecisionsPage }))
)
const QcReportsPage = lazy(() =>
  import('./pages/QcReportsPage').then((m) => ({ default: m.QcReportsPage }))
)
const SamplingManagementPage = lazy(() =>
  import('./pages/SamplingManagementPage').then((m) => ({ default: m.SamplingManagementPage }))
)
const TestingRequestsPage = lazy(() =>
  import('./pages/TestingRequestsPage').then((m) => ({ default: m.TestingRequestsPage }))
)
const TestingResultsPage = lazy(() =>
  import('./pages/TestingResultsPage').then((m) => ({ default: m.TestingResultsPage }))
)

export const qcRouteConfig = {
  basePath: '/qc',
  requiredPermission: QC_PERMISSIONS.VIEW,
  shellComponent: QcShell,
  children: [
    { index: true, component: QcDashboardPage, requiredPermission: QC_PERMISSIONS.VIEW },
    { path: 'requests', component: TestingRequestsPage, requiredPermission: QC_PERMISSIONS.VIEW },
    { path: 'sampling', component: SamplingManagementPage, requiredPermission: QC_PERMISSIONS.VIEW },
    { path: 'testing', component: TestingResultsPage, requiredPermission: QC_PERMISSIONS.VIEW },
    { path: 'decisions', component: QcDecisionsPage, requiredPermission: QC_PERMISSIONS.VIEW },
    { path: 'reports', component: QcReportsPage, requiredPermission: QC_PERMISSIONS.EXPORT },
  ],
}
