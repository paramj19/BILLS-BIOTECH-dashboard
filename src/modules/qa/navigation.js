import { QA_PERMISSIONS } from './permissions'

export const qaNavigation = [
  {
    id: 'qa-dashboard',
    label: 'Dashboard',
    path: '/qa',
    end: true,
    icon: 'LayoutDashboard',
    requiredPermission: QA_PERMISSIONS.VIEW,
  },
  {
    id: 'qa-pending',
    label: 'Pending Reviews',
    path: '/qa/pending',
    icon: 'Clock',
    requiredPermission: QA_PERMISSIONS.VIEW,
  },
  {
    id: 'qa-coa',
    label: 'COA Review',
    path: '/qa/coa-review',
    icon: 'FileCheck2',
    requiredPermission: QA_PERMISSIONS.VIEW,
  },
  {
    id: 'qa-release',
    label: 'Quality Release',
    path: '/qa/release',
    icon: 'ShieldCheck',
    requiredPermission: QA_PERMISSIONS.VIEW,
  },
  {
    id: 'qa-reports',
    label: 'Reports',
    path: '/qa/reports',
    icon: 'FileSpreadsheet',
    requiredPermission: QA_PERMISSIONS.EXPORT,
  },
]
