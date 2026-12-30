import { qaNavigation } from './navigation'
import { QA_PERMISSION_LIST } from './permissions'
import { qaRouteConfig } from './routes'

/**
 * Public QA module manifest consumed by src/app/moduleRegistry.js.
 */
export const qaModule = {
  id: 'qa',
  name: 'Quality Assurance (QA)',
  description:
    'Independent COA review & authorisation, quality release decisions, Entry Gate dispatch approvals, and QA reports.',
  icon: 'ShieldCheck',
  version: '1.0',
  basePath: '/qa',
  enabled: true,
  requiredPermissions: QA_PERMISSION_LIST,
  navigation: qaNavigation,
  routes: qaRouteConfig,
}

export { getQaCoaStatusForDecision } from './services/qaReader'
