import { WAREHOUSE_PERMISSIONS } from './permissions'

export const warehouseNavigation = [
  {
    id: 'warehouse-dashboard',
    label: 'Dashboard',
    path: '/warehouse',
    end: true,
    icon: 'LayoutDashboard',
    requiredPermission: WAREHOUSE_PERMISSIONS.VIEW,
  },
  {
    id: 'warehouse-inward',
    label: 'Inward',
    path: '/warehouse/inward',
    icon: 'ArrowDownToLine',
    requiredPermission: WAREHOUSE_PERMISSIONS.RECEIVE,
  },
  {
    id: 'warehouse-quarantine',
    label: 'Quarantine',
    path: '/warehouse/quarantine',
    icon: 'ShieldAlert',
    requiredPermission: WAREHOUSE_PERMISSIONS.MANAGE_QUARANTINE,
  },
  {
    id: 'warehouse-qc-handover',
    label: 'QC Handover',
    path: '/warehouse/qc-handover',
    icon: 'FlaskConical',
    requiredPermission: WAREHOUSE_PERMISSIONS.QC_HANDOVER,
  },
  {
    id: 'warehouse-inventory',
    label: 'Inventory',
    path: '/warehouse/inventory',
    icon: 'PackageCheck',
    requiredPermission: WAREHOUSE_PERMISSIONS.VIEW,
  },
  {
    id: 'warehouse-issues',
    label: 'Issue',
    path: '/warehouse/issues',
    icon: 'PackageMinus',
    requiredPermission: WAREHOUSE_PERMISSIONS.ISSUE,
  },
  {
    id: 'warehouse-returns',
    label: 'Returns',
    path: '/warehouse/returns',
    icon: 'RotateCcw',
    requiredPermission: WAREHOUSE_PERMISSIONS.RETURN,
  },
  {
    id: 'warehouse-reports',
    label: 'Reports',
    path: '/warehouse/reports',
    icon: 'FileSpreadsheet',
    requiredPermission: WAREHOUSE_PERMISSIONS.EXPORT,
  },
]
