import { qcNavigation } from './navigation'
import { QC_PERMISSION_LIST } from './permissions'
import { qcRouteConfig } from './routes'

/**
 * Public QC module manifest consumed by src/app/moduleRegistry.js.
 */
export const qcModule = {
  id: 'qc',
  name: 'Quality Control (QC)',
  description:
    'Warehouse testing requests, sampling tracking, demo lab testing & results, QC decisions synced to Warehouse, and QC reports.',
  icon: 'FlaskConical',
  version: '1.0',
  basePath: '/qc',
  enabled: true,
  requiredPermissions: QC_PERMISSION_LIST,
  navigation: qcNavigation,
  routes: qcRouteConfig,
}

export { getQcCoaRecords } from './services/qcReader'
