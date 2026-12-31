import { entryGateNavigation } from './navigation'
import { ENTRY_GATE_PERMISSION_LIST } from './permissions'
import { entryGateRouteConfig } from './routes'

/**
 * Public module manifest consumed by src/app/moduleRegistry.js.
 * No other file outside this module needs to import Entry Gate pages directly.
 */
export const entryGateModule = {
  id: 'entry-gate',
  name: 'Entry Gate / Security Office',
  description:
    'Visitor approvals, vehicle inspection & logs, incoming/outgoing material control, printable gate passes, in/out register, and reports.',
  icon: 'DoorOpen',
  version: '1.0',
  basePath: '/entry-gate',
  enabled: true,
  requiredPermissions: ENTRY_GATE_PERMISSION_LIST,
  navigation: entryGateNavigation,
  routes: entryGateRouteConfig,
}

export { getIncomingMaterialArrivals } from './services/entryGateReader'
export {
  getOutgoingFinishedGoodsDispatches,
  applyQaDispatchDecision,
} from './services/entryGateDispatchBridge'
export { MATERIAL_STATUS } from './utils/constants'
