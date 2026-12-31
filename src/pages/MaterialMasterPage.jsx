import { useMemo, useState } from 'react'
import { Pencil, Plus, Power, Search, Trash2 } from 'lucide-react'
import { Button } from '../components/common/Button'
import { Card } from '../components/common/Card'
import { DataTable } from '../components/common/DataTable'
import { MaterialMasterModal } from '../components/common/MaterialMasterModal'
import { PageHeader } from '../components/common/PageHeader'
import { StatusBadge } from '../components/common/StatusBadge'
import {
  deleteMaterial,
  isMaterialReferenced,
  listMaterials,
  registerMaterial,
  setMaterialActiveStatus,
  updateMaterial,
} from '../core/materials/materialMasterService'
import { useAuth } from '../core/auth/useAuth'
import { useNotifications } from '../core/notifications/useNotifications'
import { CORE_PERMISSIONS } from '../core/permissions/permissions'
import { usePermission } from '../core/permissions/usePermission'

export function MaterialMasterPage() {
  const { user } = useAuth()
  const { can } = usePermission()
  const { pushToast } = useNotifications()
  const canManage = can(CORE_PERMISSIONS.MATERIALS_MANAGE)
  const actorName = user?.name || 'Material Master'

  const [materials, setMaterials] = useState(() => listMaterials({ includeInactive: true }))
  const [search, setSearch] = useState('')
  const [showInactive, setShowInactive] = useState(true)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)

  const refresh = () => setMaterials(listMaterials({ includeInactive: true }))

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return materials.filter((m) => {
      if (!showInactive && m.isActive === false) return false
      if (!q) return true
      return (
        String(m.materialName || '').toLowerCase().includes(q) ||
        String(m.materialCode || '').toLowerCase().includes(q) ||
        String(m.category || '').toLowerCase().includes(q)
      )
    })
  }, [materials, search, showInactive])

  const handleSave = (payload) => {
    const res = editing
      ? updateMaterial(editing.id, { ...payload, actor: actorName })
      : registerMaterial({ ...payload, actor: actorName })
    if (res.ok) {
      refresh()
      pushToast({
        title: editing ? 'Material Updated' : 'Material Registered',
        message: editing
          ? `${res.material.materialCode} updated.`
          : `${res.material.materialName} assigned provisional code ${res.material.materialCode}.`,
        severity: 'success',
      })
    }
    return res
  }

  const handleToggleActive = (mat) => {
    const res = setMaterialActiveStatus(mat.id, !mat.isActive, actorName)
    if (res.ok) {
      refresh()
      pushToast({
        title: res.material.isActive ? 'Material Activated' : 'Material Deactivated',
        message: `${res.material.materialCode} is now ${res.material.isActive ? 'Active' : 'Inactive'}.`,
        severity: 'info',
      })
    }
  }

  const handleDelete = (mat) => {
    const res = deleteMaterial(mat.id, actorName)
    if (!res.ok) {
      pushToast({ title: 'Cannot Delete Material', message: res.error, severity: 'warning' })
      return
    }
    refresh()
    pushToast({
      title: 'Material Deleted',
      message: `${mat.materialCode} removed from Material Master.`,
      severity: 'info',
    })
  }

  const columns = [
    {
      key: 'code',
      header: 'Material Code',
      render: (row) => (
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[13.5px] font-bold text-blue-800">{row.materialCode}</span>
          {row.isProvisional && <StatusBadge tone="warning">Provisional</StatusBadge>}
        </div>
      ),
    },
    {
      key: 'name',
      header: 'Material Name & Description',
      render: (row) => (
        <div>
          <div className="text-[13.5px] font-bold text-slate-950">{row.materialName}</div>
          {row.description && (
            <div className="text-[12.5px] text-slate-600">{row.description}</div>
          )}
        </div>
      ),
    },
    {
      key: 'meta',
      header: 'Class / Category / Unit',
      render: (row) => (
        <div className="text-[13px] text-slate-800">
          <div className="font-semibold">{row.category}</div>
          <div className="text-[12.5px] text-slate-600">
            {row.materialClass} • {row.unit}
          </div>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <StatusBadge tone={row.isActive ? 'success' : 'neutral'} dot>
          {row.isActive ? 'Active' : 'Inactive'}
        </StatusBadge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (row) => {
        if (!canManage) return <StatusBadge tone="neutral">Read-Only</StatusBadge>
        const referenced = isMaterialReferenced(row.materialCode)
        return (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setEditing(row)
                setModalOpen(true)
              }}
            >
              <Pencil className="h-4 w-4" />
              Edit
            </Button>
            <Button variant="secondary" size="sm" onClick={() => handleToggleActive(row)}>
              <Power className="h-4 w-4" />
              {row.isActive ? 'Deactivate' : 'Activate'}
            </Button>
            {!referenced && (
              <Button variant="danger-outline" size="sm" onClick={() => handleDelete(row)}>
                <Trash2 className="h-4 w-4" />
                Delete
              </Button>
            )}
          </div>
        )
      },
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Core Master Data"
        title="Material Master"
        subtitle="Single shared list of materials for Warehouse, QC, and future modules. Codes are system-managed; referenced items cannot be deleted."
        actions={
          canManage && (
            <Button
              size="lg"
              onClick={() => {
                setEditing(null)
                setModalOpen(true)
              }}
            >
              <Plus className="h-5 w-5" />
              Add Material
            </Button>
          )
        }
      />

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by material name, code, or category..."
              className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-4 pl-9 text-[14px] text-slate-950 focus:border-blue-700 focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => setShowInactive((p) => !p)}
            className={`min-h-[36px] cursor-pointer rounded-xl border px-4 py-2 text-[13px] font-semibold transition-colors ${
              !showInactive
                ? 'border-blue-700 bg-blue-700 text-white'
                : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
            }`}
          >
            {showInactive ? 'Showing All' : 'Active Only'}
          </button>
        </div>

        <DataTable
          columns={columns}
          data={filtered}
          emptyTitle="No materials found"
          emptyDescription="Add a material to register a provisional demo code."
        />
      </Card>

      <MaterialMasterModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false)
          setEditing(null)
        }}
        initialMaterial={editing}
        onSave={handleSave}
      />
    </div>
  )
}
