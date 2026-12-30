import { lazy } from 'react'
import { QA_PERMISSIONS } from './permissions'

const QaShell = lazy(() =>
  import('./components/QaShell').then((m) => ({ default: m.QaShell }))
)
const QaDashboardPage = lazy(() =>
  import('./pages/QaDashboardPage').then((m) => ({ default: m.QaDashboardPage }))
)
const PendingReviewsPage = lazy(() =>
  import('./pages/PendingReviewsPage').then((m) => ({ default: m.PendingReviewsPage }))
)
const CoaReviewPage = lazy(() =>
  import('./pages/CoaReviewPage').then((m) => ({ default: m.CoaReviewPage }))
)
const QualityReleasePage = lazy(() =>
  import('./pages/QualityReleasePage').then((m) => ({ default: m.QualityReleasePage }))
)
const QaReportsPage = lazy(() =>
  import('./pages/QaReportsPage').then((m) => ({ default: m.QaReportsPage }))
)

export const qaRouteConfig = {
  basePath: '/qa',
  requiredPermission: QA_PERMISSIONS.VIEW,
  shellComponent: QaShell,
  children: [
    { index: true, component: QaDashboardPage, requiredPermission: QA_PERMISSIONS.VIEW },
    { path: 'pending', component: PendingReviewsPage, requiredPermission: QA_PERMISSIONS.VIEW },
    { path: 'coa-review', component: CoaReviewPage, requiredPermission: QA_PERMISSIONS.VIEW },
    { path: 'release', component: QualityReleasePage, requiredPermission: QA_PERMISSIONS.VIEW },
    { path: 'reports', component: QaReportsPage, requiredPermission: QA_PERMISSIONS.EXPORT },
  ],
}
