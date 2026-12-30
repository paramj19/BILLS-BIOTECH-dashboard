import { QC_PERMISSIONS } from './permissions'

export const qcNavigation = [
  {
    id: 'qc-dashboard',
    label: 'Dashboard',
    path: '/qc',
    end: true,
    icon: 'LayoutDashboard',
    requiredPermission: QC_PERMISSIONS.VIEW,
  },
  {
    id: 'qc-requests',
    label: 'Testing Requests',
    path: '/qc/requests',
    icon: 'ClipboardList',
    requiredPermission: QC_PERMISSIONS.VIEW,
  },
  {
    id: 'qc-sampling',
    label: 'Sampling',
    path: '/qc/sampling',
    icon: 'TestTube2',
    requiredPermission: QC_PERMISSIONS.VIEW,
  },
  {
    id: 'qc-testing',
    label: 'Testing & Results',
    path: '/qc/testing',
    icon: 'FlaskConical',
    requiredPermission: QC_PERMISSIONS.VIEW,
  },
  {
    id: 'qc-decisions',
    label: 'QC Decisions',
    path: '/qc/decisions',
    icon: 'FileCheck2',
    requiredPermission: QC_PERMISSIONS.VIEW,
  },
  {
    id: 'qc-reports',
    label: 'Reports',
    path: '/qc/reports',
    icon: 'FileSpreadsheet',
    requiredPermission: QC_PERMISSIONS.EXPORT,
  },
]
