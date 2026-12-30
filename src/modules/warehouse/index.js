import { warehouseNavigation } from './navigation'
import { WAREHOUSE_PERMISSION_LIST } from './permissions'
import { warehouseRouteConfig } from './routes'

/**
 * Public Warehouse module manifest consumed by src/app/moduleRegistry.js.
 */
export const warehouseModule = {
  id: 'warehouse',
  name: 'Warehouse Management',
  description:
    'Material inward verification linked to Entry Gate, quarantine tracking, QC handover integration, inventory, issues, returns, and reports.',
  icon: 'Warehouse',
  version: '1.1',
  basePath: '/warehouse',
  enabled: true,
  requiredPermissions: WAREHOUSE_PERMISSION_LIST,
  navigation: warehouseNavigation,
  routes: warehouseRouteConfig,
}

export {
  getWarehouseQcHandovers,
  syncArNumberToWarehouse,
  syncQcOutcomeToWarehouse,
} from './services/warehouseQcBridge'
