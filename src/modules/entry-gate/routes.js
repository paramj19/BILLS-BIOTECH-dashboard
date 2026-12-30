import { lazy } from 'react'
import { ENTRY_GATE_PERMISSIONS } from './permissions'

const EntryGateShell = lazy(() =>
  import('./components/EntryGateShell').then((m) => ({ default: m.EntryGateShell }))
)
const GateDashboardPage = lazy(() =>
  import('./pages/GateDashboardPage').then((m) => ({ default: m.GateDashboardPage }))
)
const GatePassesPage = lazy(() =>
  import('./pages/GatePassesPage').then((m) => ({ default: m.GatePassesPage }))
)
const GateReportsPage = lazy(() =>
  import('./pages/GateReportsPage').then((m) => ({ default: m.GateReportsPage }))
)
const InOutRegisterPage = lazy(() =>
  import('./pages/InOutRegisterPage').then((m) => ({ default: m.InOutRegisterPage }))
)
const MaterialMovementPage = lazy(() =>
  import('./pages/MaterialMovementPage').then((m) => ({ default: m.MaterialMovementPage }))
)
const VehicleManagementPage = lazy(() =>
  import('./pages/VehicleManagementPage').then((m) => ({ default: m.VehicleManagementPage }))
)
const VisitorManagementPage = lazy(() =>
  import('./pages/VisitorManagementPage').then((m) => ({ default: m.VisitorManagementPage }))
)

/**
 * Independent Entry Gate route definitions mounted under /entry-gate.
 * Loaded lazily in its own route chunk.
 */
export const entryGateRouteConfig = {
  basePath: '/entry-gate',
  requiredPermission: ENTRY_GATE_PERMISSIONS.VIEW,
  shellComponent: EntryGateShell,
  children: [
    { index: true, component: GateDashboardPage, requiredPermission: ENTRY_GATE_PERMISSIONS.VIEW },
    { path: 'visitors', component: VisitorManagementPage, requiredPermission: ENTRY_GATE_PERMISSIONS.VIEW },
    { path: 'vehicles', component: VehicleManagementPage, requiredPermission: ENTRY_GATE_PERMISSIONS.VIEW },
    { path: 'materials', component: MaterialMovementPage, requiredPermission: ENTRY_GATE_PERMISSIONS.VIEW },
    { path: 'passes', component: GatePassesPage, requiredPermission: ENTRY_GATE_PERMISSIONS.VIEW },
    { path: 'register', component: InOutRegisterPage, requiredPermission: ENTRY_GATE_PERMISSIONS.VIEW },
    { path: 'reports', component: GateReportsPage, requiredPermission: ENTRY_GATE_PERMISSIONS.EXPORT },
  ],
}
