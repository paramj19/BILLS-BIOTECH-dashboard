import { appendAuditEntry, diffRecordChanges } from '../audit/auditLogService'
import { readStorage, writeStorage } from '../storage/storageService'

/**
 * Central Material Master Service (`bbms:core:materials_v1`).
 *
 * Single source of truth for material identity across Warehouse, QC, and future
 * Production / QA modules.
 *
 * Important boundaries:
 * - Material Code is a material-identification code — distinct from A.R. Number
 *   and Batch Number (which remain in src/core/numbering/numberingService.js).
 * - Existing codes (`DEMO-RM-001`, `DEMO-PM-014`, `DEMO-RM-022`, etc.) are
 *   preserved verbatim and never reassigned.
 * - Newly registered materials receive a clearly marked PROVISIONAL demo code
 *   (`PROV-MAT-###`) until the official plant code convention is confirmed.
 * - Materials referenced by historical transactions cannot be deleted.
 */

const SCOPE = 'core'
const KEY = 'materials_v1'
const PROV_REGEX = /^PROV-MAT-(\d{3,})$/

export const MATERIAL_MASTER_CATEGORIES = [
  'Raw Material',
  'Packaging Material',
  'Excipient',
  'Solvent',
  'Consumable',
  'Other',
]

export const MATERIAL_MASTER_CLASSES = [
  'Raw Material (RM)',
  'Packaging Material (PM)',
  'N/A',
]

export const MATERIAL_MASTER_UNITS = ['kg', 'L', 'Drums', 'Boxes', 'Packs', 'Units']

function nowIso() {
  return new Date().toISOString()
}

function createSeedMaterials() {
  const ts = nowIso()
  return [
    {
      id: 'mat-demo-rm-001',
      materialCode: 'DEMO-RM-001',
      materialName: 'Lactose Monohydrate — Grade Demo',
      category: 'Excipient',
      description: 'Seeded demonstration raw material (preserved legacy demo code).',
      unit: 'kg',
      materialClass: 'Raw Material (RM)',
      isActive: true,
      isProvisional: false,
      createdAt: ts,
      updatedAt: ts,
    },
    {
      id: 'mat-demo-pm-014',
      materialCode: 'DEMO-PM-014',
      materialName: 'Aluminium Flip-Off Seals — 20 mm (Demo)',
      category: 'Packaging Material',
      description: 'Seeded demonstration packaging material (preserved legacy demo code).',
      unit: 'Units',
      materialClass: 'Packaging Material (PM)',
      isActive: true,
      isProvisional: false,
      createdAt: ts,
      updatedAt: ts,
    },
    {
      id: 'mat-demo-rm-022',
      materialCode: 'DEMO-RM-022',
      materialName: 'Isopropyl Alcohol — Demo Lot',
      category: 'Solvent',
      description: 'Seeded demonstration solvent (preserved legacy demo code).',
      unit: 'L',
      materialClass: 'Raw Material (RM)',
      isActive: true,
      isProvisional: false,
      createdAt: ts,
      updatedAt: ts,
    },
  ]
}

function defaultState() {
  return {
    materials: createSeedMaterials(),
    nextProvisionalSeq: 1,
  }
}

/**
 * Safely collects any legacy material codes already stored in Warehouse or QC
 * so no historical transaction ever loses its Material Master link.
 */
function absorbLegacyMaterials(state) {
  let changed = false
  const existingCodes = new Set(
    state.materials.map((m) => String(m.materialCode || '').trim().toUpperCase())
  )

  const wh = readStorage('warehouse', 'state_v1', null)
  const qc = readStorage('qc', 'state_v1', null)

  const candidates = [
    ...(wh?.inwardRecords ?? []),
    ...(wh?.quarantineRecords ?? []),
    ...(qc?.testingRequests ?? []),
  ]

  const ts = nowIso()
  for (const rec of candidates) {
    const code = String(rec?.materialCode || '').trim().toUpperCase()
    const name = String(rec?.materialName || '').trim()
    if (!code || !name || existingCodes.has(code)) continue
    existingCodes.add(code)
    state.materials.push({
      id: `mat-legacy-${code.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      materialCode: code,
      materialName: name,
      category: rec?.materialClass?.includes('PM') ? 'Packaging Material' : 'Raw Material',
      description: 'Imported automatically from existing transaction history.',
      unit: rec?.unit || 'kg',
      materialClass: rec?.materialClass || 'Raw Material (RM)',
      isActive: true,
      isProvisional: code.startsWith('PROV-MAT-'),
      createdAt: ts,
      updatedAt: ts,
    })
    changed = true
  }

  // Keep provisional sequence strictly ahead of any existing PROV-MAT-### code.
  let maxSeq = Number(state.nextProvisionalSeq || 1) - 1
  for (const m of state.materials) {
    const match = String(m.materialCode || '').match(PROV_REGEX)
    if (match) {
      const seq = Number.parseInt(match[1], 10)
      if (Number.isFinite(seq) && seq > maxSeq) maxSeq = seq
    }
  }
  if (maxSeq + 1 > Number(state.nextProvisionalSeq || 1)) {
    state.nextProvisionalSeq = maxSeq + 1
    changed = true
  }

  return { state, changed }
}

export function loadMaterialMasterState() {
  const saved = readStorage(SCOPE, KEY, null)
  const base =
    saved && Array.isArray(saved.materials)
      ? {
          materials: [...saved.materials],
          nextProvisionalSeq: Number(saved.nextProvisionalSeq || 1),
        }
      : defaultState()

  const { state, changed } = absorbLegacyMaterials(base)
  if (!saved || changed) {
    writeStorage(SCOPE, KEY, state)
  }
  return state
}

function saveMaterialMasterState(state) {
  writeStorage(SCOPE, KEY, state)
}

export function listMaterials({ includeInactive = true } = {}) {
  const { materials } = loadMaterialMasterState()
  const filtered = includeInactive ? materials : materials.filter((m) => m.isActive !== false)
  return [...filtered].sort((a, b) => a.materialName.localeCompare(b.materialName))
}

export function searchMaterials(query, { activeOnly = false } = {}) {
  const items = listMaterials({ includeInactive: !activeOnly })
  const q = String(query || '').trim().toLowerCase()
  if (!q) return items
  return items.filter(
    (m) =>
      String(m.materialName || '').toLowerCase().includes(q) ||
      String(m.materialCode || '').toLowerCase().includes(q) ||
      String(m.category || '').toLowerCase().includes(q)
  )
}

export function getMaterialByCode(code) {
  const target = String(code || '').trim().toUpperCase()
  if (!target) return null
  return (
    loadMaterialMasterState().materials.find(
      (m) => String(m.materialCode || '').trim().toUpperCase() === target
    ) ?? null
  )
}

export function getMaterialById(id) {
  if (!id) return null
  return loadMaterialMasterState().materials.find((m) => m.id === id) ?? null
}

/**
 * Registers a new material with a system-generated provisional demo code
 * (`PROV-MAT-###`). Prevents duplicate names and codes.
 */
export function registerMaterial({
  materialName,
  category = 'Raw Material',
  description = '',
  unit = 'kg',
  materialClass = 'Raw Material (RM)',
  actor = 'Material Master',
}) {
  const name = String(materialName || '').trim()
  if (!name) {
    return { ok: false, error: 'Material name is required.' }
  }
  if (!unit) {
    return { ok: false, error: 'Unit of measurement is required.' }
  }

  const state = loadMaterialMasterState()
  const nameExists = state.materials.some(
    (m) => String(m.materialName || '').trim().toLowerCase() === name.toLowerCase()
  )
  if (nameExists) {
    return {
      ok: false,
      error: `A material named "${name}" already exists in the Material Master.`,
    }
  }

  const seq = Number(state.nextProvisionalSeq || 1)
  let materialCode = `PROV-MAT-${String(seq).padStart(3, '0')}`
  let nextSeq = seq + 1
  const codes = new Set(state.materials.map((m) => String(m.materialCode || '').toUpperCase()))
  while (codes.has(materialCode)) {
    materialCode = `PROV-MAT-${String(nextSeq).padStart(3, '0')}`
    nextSeq += 1
  }

  const ts = nowIso()
  const created = {
    id: `mat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    materialCode,
    materialName: name,
    category,
    description: String(description || '').trim(),
    unit,
    materialClass,
    isActive: true,
    isProvisional: true,
    createdAt: ts,
    updatedAt: ts,
  }

  state.materials = [created, ...state.materials]
  state.nextProvisionalSeq = nextSeq
  saveMaterialMasterState(state)

  appendAuditEntry({
    module: 'Core',
    entity: 'MaterialMaster',
    recordId: created.materialCode,
    action: 'Material Registered',
    actor,
    summary: `Registered ${created.materialName} (${created.materialCode}, provisional).`,
    changes: diffRecordChanges({}, created, ['materialCode', 'materialName', 'category', 'description', 'unit', 'materialClass', 'isActive']),
    timestamp: ts,
  })

  return { ok: true, material: created }
}

/**
 * Updates descriptive details ONLY. `materialCode` and `id` are immutable
 * so historical transactions across Warehouse and QC never break.
 */
export function updateMaterial(
  id,
  { materialName, category, description, unit, materialClass, actor = 'Material Master' }
) {
  const state = loadMaterialMasterState()
  const target = state.materials.find((m) => m.id === id)
  if (!target) {
    return { ok: false, error: 'Material record not found.' }
  }

  const name = String(materialName ?? target.materialName).trim()
  if (!name) {
    return { ok: false, error: 'Material name is required.' }
  }
  const duplicateName = state.materials.some(
    (m) =>
      m.id !== id &&
      String(m.materialName || '').trim().toLowerCase() === name.toLowerCase()
  )
  if (duplicateName) {
    return { ok: false, error: `Another material named "${name}" already exists.` }
  }

  const ts = nowIso()
  const updated = {
    ...target,
    materialName: name,
    category: category ?? target.category,
    description: String(description ?? target.description).trim(),
    unit: unit ?? target.unit,
    materialClass: materialClass ?? target.materialClass,
    // Strictly preserve immutable identity fields
    id: target.id,
    materialCode: target.materialCode,
    isProvisional: target.isProvisional,
    updatedAt: ts,
  }

  state.materials = state.materials.map((m) => (m.id === id ? updated : m))
  saveMaterialMasterState(state)

  appendAuditEntry({
    module: 'Core',
    entity: 'MaterialMaster',
    recordId: updated.materialCode,
    action: 'Material Updated',
    actor,
    summary: `Updated descriptive fields for ${updated.materialName} (${updated.materialCode}).`,
    changes: diffRecordChanges(target, updated, ['materialName', 'category', 'description', 'unit', 'materialClass']),
    timestamp: ts,
  })

  return { ok: true, material: updated }
}

export function setMaterialActiveStatus(id, isActive, actor = 'Material Master') {
  const state = loadMaterialMasterState()
  const target = state.materials.find((m) => m.id === id)
  if (!target) return { ok: false, error: 'Material record not found.' }

  const ts = nowIso()
  const updated = { ...target, isActive: Boolean(isActive), updatedAt: ts }
  state.materials = state.materials.map((m) => (m.id === id ? updated : m))
  saveMaterialMasterState(state)

  appendAuditEntry({
    module: 'Core',
    entity: 'MaterialMaster',
    recordId: updated.materialCode,
    action: updated.isActive ? 'Material Activated' : 'Material Deactivated',
    actor,
    summary: `${updated.isActive ? 'Activated' : 'Deactivated'} ${updated.materialName} (${updated.materialCode}).`,
    changes: diffRecordChanges(target, updated, ['isActive']),
    timestamp: ts,
  })

  return { ok: true, material: updated }
}

/**
 * Checks whether a Material Code is referenced anywhere in Warehouse or QC history.
 */
export function isMaterialReferenced(materialCode) {
  const code = String(materialCode || '').trim().toUpperCase()
  if (!code) return false

  const wh = readStorage('warehouse', 'state_v1', null)
  const qc = readStorage('qc', 'state_v1', null)

  const list = [
    ...(wh?.inwardRecords ?? []),
    ...(wh?.quarantineRecords ?? []),
    ...(wh?.qcHandovers ?? []),
    ...(wh?.issues ?? []),
    ...(wh?.returns ?? []),
    ...(qc?.testingRequests ?? []),
    ...(qc?.samples ?? []),
    ...(qc?.decisions ?? []),
  ]
  return list.some((rec) => String(rec?.materialCode || '').trim().toUpperCase() === code)
}

export function deleteMaterial(id, actor = 'Material Master') {
  const state = loadMaterialMasterState()
  const target = state.materials.find((m) => m.id === id)
  if (!target) return { ok: false, error: 'Material record not found.' }

  if (isMaterialReferenced(target.materialCode)) {
    return {
      ok: false,
      error: `Cannot delete "${target.materialName}" (${target.materialCode}) because it is referenced by existing records. Deactivate it instead.`,
    }
  }

  state.materials = state.materials.filter((m) => m.id !== id)
  saveMaterialMasterState(state)

  appendAuditEntry({
    module: 'Core',
    entity: 'MaterialMaster',
    recordId: target.materialCode,
    action: 'Material Deleted',
    actor,
    summary: `Deleted unreferenced material ${target.materialName} (${target.materialCode}).`,
    changes: [{ field: 'materialCode', before: target.materialCode, after: null }],
  })

  return { ok: true }
}
