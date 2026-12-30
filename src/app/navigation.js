import { CORE_PERMISSIONS } from '../core/permissions/permissions'
import { getDisabledModules, getEnabledModules } from './moduleRegistry'

/**
 * Generates sidebar navigation dynamically from core workspace entries
 * and enabled modules registered in moduleRegistry.js.
 */
const CORE_WORKSPACE_ITEMS = [
  {
    id: 'workspace-dashboard',
    label: 'Workspace Home',
    path: '/dashboard',
    icon: 'LayoutDashboard',
    requiredPermission: CORE_PERMISSIONS.WORKSPACE_VIEW,
  },
  {
    id: 'workspace-materials',
    label: 'Material Master',
    path: '/materials',
    icon: 'Boxes',
    requiredPermission: CORE_PERMISSIONS.MATERIALS_VIEW,
  },
  {
    id: 'workspace-notifications',
    label: 'Notifications',
    path: '/notifications',
    icon: 'Bell',
    requiredPermission: CORE_PERMISSIONS.NOTIFICATIONS_VIEW,
  },
]

export function buildNavigationForPermissions(can) {
  const sections = []

  const workspaceItems = CORE_WORKSPACE_ITEMS.filter((item) =>
    can(item.requiredPermission)
  )
  if (workspaceItems.length > 0) {
    sections.push({
      id: 'core-workspace',
      label: 'Workspace',
      items: workspaceItems,
    })
  }

  for (const mod of getEnabledModules()) {
    const visibleItems = (mod.navigation ?? []).filter((item) =>
      can(item.requiredPermission)
    )
    if (visibleItems.length > 0) {
      sections.push({
        id: mod.id,
        label: mod.name,
        items: visibleItems,
      })
    }
  }

  return {
    sections,
    upcomingModules: getDisabledModules(),
  }
}

export function findNavigationMeta(pathname) {
  const coreMatch = CORE_WORKSPACE_ITEMS.find((item) => item.path === pathname)
  if (coreMatch) {
    return { sectionLabel: 'Workspace', label: coreMatch.label }
  }

  for (const mod of getEnabledModules()) {
    const itemMatch = (mod.navigation ?? []).find((item) => item.path === pathname)
    if (itemMatch) {
      return { sectionLabel: mod.name, label: itemMatch.label }
    }
  }

  if (pathname === '/unauthorized') {
    return { sectionLabel: 'System', label: 'Access Restricted' }
  }

  return { sectionLabel: 'Workspace', label: 'Bills Biotech Portal' }
}
