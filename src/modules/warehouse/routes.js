import { lazy } from 'react'
import { WAREHOUSE_PERMISSIONS } from './permissions'

const WarehouseShell = lazy(() =>
  import('./components/WarehouseShell').then((m) => ({ default: m.WarehouseShell }))
)
const InventoryManagementPage = lazy(() =>
  import('./pages/InventoryManagementPage').then((m) => ({ default: m.InventoryManagementPage }))
)
const MaterialInwardPage = lazy(() =>
  import('./pages/MaterialInwardPage').then((m) => ({ default: m.MaterialInwardPage }))
)
const MaterialIssuePage = lazy(() =>
  import('./pages/MaterialIssuePage').then((m) => ({ default: m.MaterialIssuePage }))
)
const MaterialReturnsPage = lazy(() =>
  import('./pages/MaterialReturnsPage').then((m) => ({ default: m.MaterialReturnsPage }))
)
const QcHandoverPage = lazy(() =>
  import('./pages/QcHandoverPage').then((m) => ({ default: m.QcHandoverPage }))
)
const QuarantineManagementPage = lazy(() =>
  import('./pages/QuarantineManagementPage').then((m) => ({ default: m.QuarantineManagementPage }))
)
const WarehouseDashboardPage = lazy(() =>
  import('./pages/WarehouseDashboardPage').then((m) => ({ default: m.WarehouseDashboardPage }))
)
const WarehouseReportsPage = lazy(() =>
  import('./pages/WarehouseReportsPage').then((m) => ({ default: m.WarehouseReportsPage }))
)

export const warehouseRouteConfig = {
  basePath: '/warehouse',
  requiredPermission: WAREHOUSE_PERMISSIONS.VIEW,
  shellComponent: WarehouseShell,
  children: [
    { index: true, component: WarehouseDashboardPage, requiredPermission: WAREHOUSE_PERMISSIONS.VIEW },
    { path: 'inward', component: MaterialInwardPage, requiredPermission: WAREHOUSE_PERMISSIONS.RECEIVE },
    { path: 'quarantine', component: QuarantineManagementPage, requiredPermission: WAREHOUSE_PERMISSIONS.MANAGE_QUARANTINE },
    { path: 'qc-handover', component: QcHandoverPage, requiredPermission: WAREHOUSE_PERMISSIONS.QC_HANDOVER },
    { path: 'inventory', component: InventoryManagementPage, requiredPermission: WAREHOUSE_PERMISSIONS.VIEW },
    { path: 'issues', component: MaterialIssuePage, requiredPermission: WAREHOUSE_PERMISSIONS.ISSUE },
    { path: 'returns', component: MaterialReturnsPage, requiredPermission: WAREHOUSE_PERMISSIONS.RETURN },
    { path: 'reports', component: WarehouseReportsPage, requiredPermission: WAREHOUSE_PERMISSIONS.EXPORT },
  ],
}
