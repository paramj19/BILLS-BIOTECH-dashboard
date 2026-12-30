import { ENTRY_GATE_PERMISSIONS } from './permissions'

export const entryGateNavigation = [
  {
    id: 'entry-gate-dashboard',
    label: 'Dashboard',
    path: '/entry-gate',
    end: true,
    icon: 'LayoutDashboard',
    requiredPermission: ENTRY_GATE_PERMISSIONS.VIEW,
  },
  {
    id: 'entry-gate-visitors',
    label: 'Visitors',
    path: '/entry-gate/visitors',
    icon: 'Users',
    requiredPermission: ENTRY_GATE_PERMISSIONS.VIEW,
  },
  {
    id: 'entry-gate-vehicles',
    label: 'Vehicles',
    path: '/entry-gate/vehicles',
    icon: 'Truck',
    requiredPermission: ENTRY_GATE_PERMISSIONS.VIEW,
  },
  {
    id: 'entry-gate-materials',
    label: 'Material Movement',
    path: '/entry-gate/materials',
    icon: 'Package',
    requiredPermission: ENTRY_GATE_PERMISSIONS.VIEW,
  },
  {
    id: 'entry-gate-passes',
    label: 'Gate Passes',
    path: '/entry-gate/passes',
    icon: 'IdCard',
    requiredPermission: ENTRY_GATE_PERMISSIONS.VIEW,
  },
  {
    id: 'entry-gate-register',
    label: 'In / Out Register',
    path: '/entry-gate/register',
    icon: 'ClipboardList',
    requiredPermission: ENTRY_GATE_PERMISSIONS.VIEW,
  },
  {
    id: 'entry-gate-reports',
    label: 'Reports',
    path: '/entry-gate/reports',
    icon: 'FileSpreadsheet',
    requiredPermission: ENTRY_GATE_PERMISSIONS.EXPORT,
  },
]
