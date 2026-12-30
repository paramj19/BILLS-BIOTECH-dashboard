import { entryGateModule } from '../modules/entry-gate'
import { warehouseModule } from '../modules/warehouse'
import { qcModule } from '../modules/qc'
import { qaModule } from '../modules/qa'

/**
 * Central Module Registry for the Bills Biotech Management System.
 *
 * Adding a new module in the future requires ONLY:
 * 1. Creating src/modules/<module-id>/ with index.js, routes.js, navigation.js, permissions.js
 * 2. Granting its permissions to roles in src/core/permissions/permissions.js
 * 3. Replacing/adding its manifest entry in MODULE_REGISTRY below with enabled: true
 */
export const MODULE_REGISTRY = [
  entryGateModule,
  warehouseModule,
  qcModule,
  qaModule,
  {
    id: 'production',
    name: 'Production',
    description: 'Batch schedules, line clearance, in-process checks, and shift handovers.',
    icon: 'Factory',
    basePath: '/production',
    enabled: false,
    requiredPermissions: [],
    navigation: [],
    routes: null,
  },
  {
    id: 'engineering',
    name: 'Engineering',
    description: 'Preventive maintenance, calibrations, utilities, and work orders.',
    icon: 'Wrench',
    basePath: '/engineering',
    enabled: false,
    requiredPermissions: [],
    navigation: [],
    routes: null,
  },
  {
    id: 'hr-admin',
    name: 'HR / Admin',
    description: 'Personnel records, shift rosters, training matrix, and workspace admin.',
    icon: 'Users',
    basePath: '/hr-admin',
    enabled: false,
    requiredPermissions: [],
    navigation: [],
    routes: null,
  },
]

export function getEnabledModules() {
  return MODULE_REGISTRY.filter((mod) => mod.enabled)
}

export function getDisabledModules() {
  return MODULE_REGISTRY.filter((mod) => !mod.enabled)
}
