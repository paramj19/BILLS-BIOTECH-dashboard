import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  Check,
  Lock,
  Plus,
  Search,
  Truck,
  X,
} from 'lucide-react'
import { Button } from '../../../components/common/Button'
import { Card } from '../../../components/common/Card'
import { DataTable } from '../../../components/common/DataTable'
import { PageHeader } from '../../../components/common/PageHeader'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { DetailDrawerModal } from '../components/DetailDrawerModal'
import { MaterialFormModal } from '../components/MaterialFormModal'
import { RejectionModal } from '../components/RejectionModal'
import { usePermission } from '../../../core/permissions/usePermission'
import { ENTRY_GATE_PERMISSIONS } from '../permissions'
import { useEntryGate } from '../hooks/useEntryGate'
import {
  MATERIAL_DIRECTIONS,
  MATERIAL_STATUS,
  MATERIAL_STATUS_TONE,
  QA_STATUS,
  QA_STATUS_TONE,
} from '../utils/constants'
import { formatDateTime } from '../utils/formatters'

export function MaterialMovementPage() {
  const { can } = usePermission()
  const canQaVerify = can(ENTRY_GATE_PERMISSIONS.QA_VERIFY)
  const [searchParams, setSearchParams] = useSearchParams()
  const {
    materials,
    createMaterial,
    updateMaterial,
    recordMaterialQaDecision,
    advanceIncomingMaterial,
    clearOutgoingDispatch,
  } = useEntryGate()

  const initialTab =
    searchParams.get('tab') === 'outgoing'
      ? MATERIAL_DIRECTIONS.OUTGOING
      : MATERIAL_DIRECTIONS.INCOMING

  const [activeTab, setActiveTab] = useState(initialTab)
  const [search, setSearch] = useState('')
  const [formOpen, setFormOpen] = useState(() => searchParams.get('action') === 'new')
  const [editingMaterial, setEditingMaterial] = useState(null)
  const [detailMaterial, setDetailMaterial] = useState(null)
  const [qaRejectTarget, setQaRejectTarget] = useState(null)

  useEffect(() => {
    if (searchParams.get('action') === 'new') {
      const next = new URLSearchParams(searchParams)
      next.delete('action')
      setSearchParams(next, { replace: true })
    }
  }, [searchParams, setSearchParams])

  const incomingCount = materials.filter(
    (m) => m.direction === MATERIAL_DIRECTIONS.INCOMING
  ).length
  const outgoingCount = materials.filter(
    (m) => m.direction === MATERIAL_DIRECTIONS.OUTGOING
  ).length

  const filteredMaterials = useMemo(() => {
    const q = search.trim().toLowerCase()
    return materials.filter((m) => {
      if (m.direction !== activeTab) return false
      if (!q) return true
      return [
        m.id,
        m.supplierName,
        m.poNumber,
        m.customerName,
        m.dispatchRef,
        m.batchNumber,
        m.materialDescription,
        m.vehicleNumber,
      ]
        .filter(Boolean)
        .some((val) => val.toLowerCase().includes(q))
    })
  }, [materials, activeTab, search])

  const incomingColumns = [
    {
      key: 'supplier',
      header: 'Supplier & PO',
      render: (row) => (
        <div>
          <div className="text-[16px] font-bold text-slate-900">{row.supplierName}</div>
          <div className="font-mono text-[15.5px] text-slate-600">{row.poNumber}</div>
        </div>
      ),
    },
    {
      key: 'material',
      header: 'Material & Count',
      render: (row) => (
        <div>
          <div className="text-[15.5px] font-medium text-slate-800">{row.materialDescription}</div>
          <div className="text-[15.5px] text-slate-600">
            {row.packageCount} • <span className="font-mono">{row.vehicleNumber}</span>
          </div>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <StatusBadge tone={MATERIAL_STATUS_TONE[row.status] ?? 'neutral'} dot>
          {row.status}
        </StatusBadge>
      ),
    },
    {
      key: 'actions',
      header: 'Next Step',
      align: 'right',
      render: (row) => (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {row.status === MATERIAL_STATUS.REGISTERED && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => advanceIncomingMaterial(row.id, MATERIAL_STATUS.RECEIVED)}
            >
              At Dock
            </Button>
          )}
          {row.status === MATERIAL_STATUS.RECEIVED && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => advanceIncomingMaterial(row.id, MATERIAL_STATUS.EXITED)}
            >
              Mark Exited
            </Button>
          )}
          <Button variant="secondary" size="sm" onClick={() => setDetailMaterial(row)}>
            Details
          </Button>
        </div>
      ),
    },
  ]

  const outgoingColumns = [
    {
      key: 'customer',
      header: 'Customer & Dispatch',
      render: (row) => (
        <div>
          <div className="text-[16px] font-bold text-slate-900">{row.customerName}</div>
          <div className="font-mono text-[15.5px] text-slate-600">
            {row.dispatchRef}{row.batchNumber ? ` • Batch ${row.batchNumber}` : ''}
          </div>
        </div>
      ),
    },
    {
      key: 'vehicle',
      header: 'Vehicle & Qty',
      render: (row) => (
        <div>
          <div className="font-mono text-[15.5px] font-semibold text-slate-800">
            {row.vehicleNumber}
          </div>
          <div className="text-[15.5px] text-slate-600">{row.quantityDetails}</div>
        </div>
      ),
    },
    {
      key: 'qa',
      header: 'QA Check',
      render: (row) => (
        <StatusBadge tone={QA_STATUS_TONE[row.qaStatus] ?? 'neutral'} dot>
          {row.qaStatus}
        </StatusBadge>
      ),
    },
    {
      key: 'actions',
      header: 'Next Step',
      align: 'right',
      render: (row) => {
        const isFinishedGoods = row.category === 'Finished Goods'
        const qaBlocked = isFinishedGoods && row.qaStatus !== QA_STATUS.APPROVED
        const isDispatched = row.status === MATERIAL_STATUS.DISPATCHED

        return (
          <div className="flex flex-wrap items-center justify-end gap-2">
            {isFinishedGoods && !isDispatched && row.qaStatus !== QA_STATUS.APPROVED && canQaVerify && (
              <>
                <Button
                  variant="success"
                  size="sm"
                  onClick={() => recordMaterialQaDecision(row.id, QA_STATUS.APPROVED)}
                >
                  <Check className="h-4 w-4" />
                  QA OK (Demo)
                </Button>
                <Button
                  variant="danger-outline"
                  size="sm"
                  onClick={() => setQaRejectTarget(row)}
                >
                  <X className="h-4 w-4" />
                  Hold
                </Button>
              </>
            )}

            {!isDispatched && (
              <Button
                variant={qaBlocked ? 'secondary' : 'primary'}
                size="sm"
                disabled={qaBlocked}
                title={qaBlocked ? 'QA must approve finished goods first' : 'Clear truck exit'}
                onClick={() => clearOutgoingDispatch(row.id)}
              >
                {qaBlocked ? <Lock className="h-4 w-4 text-amber-600" /> : <Truck className="h-4 w-4" />}
                {qaBlocked ? 'QA Locked' : 'Clear Exit'}
              </Button>
            )}

            {isDispatched && <StatusBadge tone="success">Exited</StatusBadge>}

            <Button variant="secondary" size="sm" onClick={() => setDetailMaterial(row)}>
              Details
            </Button>
          </div>
        )
      },
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Entry Gate"
        title="Material Movement"
        subtitle="Incoming deliveries alert Warehouse automatically. Outgoing finished goods stay locked until QA approves."
        actions={
          <Button
            size="lg"
            onClick={() => {
              setEditingMaterial(null)
              setFormOpen(true)
            }}
          >
            <Plus className="h-5 w-5" />
            {activeTab === MATERIAL_DIRECTIONS.INCOMING ? 'New Incoming' : 'New Dispatch'}
          </Button>
        }
      />

      {activeTab === MATERIAL_DIRECTIONS.OUTGOING && (
        <div className="flex items-center gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-[15.5px] font-medium text-amber-950">
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-700" />
          <span>
            Finished goods cannot exit the gate until <strong>QA Check</strong> is marked <strong>Approved</strong>.
          </span>
        </div>
      )}

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setActiveTab(MATERIAL_DIRECTIONS.INCOMING)}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-lg px-4 py-2 text-[16px] font-semibold transition-colors ${
                activeTab === MATERIAL_DIRECTIONS.INCOMING
                  ? 'bg-white text-blue-800 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ArrowDownToLine className="h-4.5 w-4.5" />
              Incoming ({incomingCount})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab(MATERIAL_DIRECTIONS.OUTGOING)}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-lg px-4 py-2 text-[16px] font-semibold transition-colors ${
                activeTab === MATERIAL_DIRECTIONS.OUTGOING
                  ? 'bg-white text-blue-800 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ArrowUpFromLine className="h-4.5 w-4.5" />
              Outgoing ({outgoingCount})
            </button>
          </div>

          <div className="relative w-full max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4.5 w-4.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                activeTab === MATERIAL_DIRECTIONS.INCOMING
                  ? 'Search PO, supplier, or vehicle...'
                  : 'Search customer, batch, or vehicle...'
              }
              className="min-h-[52px] w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-4 pl-10 text-[16px] text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 focus:outline-none"
            />
          </div>
        </div>

        <DataTable
          columns={
            activeTab === MATERIAL_DIRECTIONS.INCOMING
              ? incomingColumns
              : outgoingColumns
          }
          data={filteredMaterials}
        />
      </Card>

      <MaterialFormModal
        open={formOpen}
        onClose={() => {
          setFormOpen(false)
          setEditingMaterial(null)
        }}
        defaultDirection={activeTab}
        initialData={editingMaterial}
        onSave={(payload) =>
          editingMaterial
            ? updateMaterial(editingMaterial.id, payload)
            : createMaterial(payload)
        }
      />

      <RejectionModal
        open={Boolean(qaRejectTarget)}
        onClose={() => setQaRejectTarget(null)}
        title={`QA Hold — ${qaRejectTarget?.dispatchRef ?? ''}`}
        subtitle="Enter the reason for holding this dispatch."
        confirmLabel="Confirm QA Hold"
        onConfirm={(reason) =>
          recordMaterialQaDecision(qaRejectTarget.id, QA_STATUS.REJECTED, reason)
        }
      />

      <DetailDrawerModal
        open={Boolean(detailMaterial)}
        onClose={() => setDetailMaterial(null)}
        title={
          detailMaterial?.direction === MATERIAL_DIRECTIONS.INCOMING
            ? detailMaterial?.poNumber
            : detailMaterial?.dispatchRef
        }
        subtitle={`${detailMaterial?.direction ?? ''} Material • ${detailMaterial?.id ?? ''}`}
        badge={detailMaterial?.status}
        badgeTone={MATERIAL_STATUS_TONE[detailMaterial?.status] ?? 'neutral'}
        footerActions={
          detailMaterial &&
          detailMaterial.status !== MATERIAL_STATUS.EXITED &&
          detailMaterial.status !== MATERIAL_STATUS.DISPATCHED && (
            <Button
              variant="secondary"
              onClick={() => {
                setEditingMaterial(detailMaterial)
                setDetailMaterial(null)
                setFormOpen(true)
              }}
            >
              Edit Details
            </Button>
          )
        }
        fields={
          detailMaterial
            ? detailMaterial.direction === MATERIAL_DIRECTIONS.INCOMING
              ? [
                  { label: 'Supplier', value: detailMaterial.supplierName },
                  { label: 'PO Number', value: detailMaterial.poNumber },
                  { label: 'Category', value: detailMaterial.category },
                  { label: 'Packages / Drums', value: detailMaterial.packageCount },
                  { label: 'Vehicle Number', value: detailMaterial.vehicleNumber },
                  { label: 'Driver', value: detailMaterial.driverDetails },
                  { label: 'Arrival Time', value: formatDateTime(detailMaterial.arrivalTime) },
                  { label: 'Exit Time', value: formatDateTime(detailMaterial.departureTime) },
                  { label: 'Material', value: detailMaterial.materialDescription, fullWidth: true },
                  { label: 'Notes', value: detailMaterial.remarks || '—', fullWidth: true },
                ]
              : [
                  { label: 'Customer', value: detailMaterial.customerName },
                  { label: 'Dispatch Ref', value: detailMaterial.dispatchRef },
                  { label: 'Batch Number', value: detailMaterial.batchNumber || 'Pending Production' },
                  { label: 'Quantity', value: detailMaterial.quantityDetails },
                  { label: 'Vehicle Number', value: detailMaterial.vehicleNumber },
                  { label: 'Driver', value: detailMaterial.driverDetails },
                  { label: 'QA Status', value: detailMaterial.qaStatus },
                  { label: 'QA Verified By', value: detailMaterial.qaVerifiedBy || 'Pending' },
                  { label: 'Staging Time', value: formatDateTime(detailMaterial.arrivalTime) },
                  { label: 'Exit Time', value: formatDateTime(detailMaterial.departureTime) },
                  { label: 'Product', value: detailMaterial.materialDescription, fullWidth: true },
                  { label: 'Notes', value: detailMaterial.remarks || '—', fullWidth: true },
                ]
            : []
        }
        extraContent={
          detailMaterial?.qaRejectionReason && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-[15.5px] text-rose-900">
              <div className="text-[12px] font-bold tracking-wide text-rose-700 uppercase">
                QA Hold Reason
              </div>
              <p className="mt-1">{detailMaterial.qaRejectionReason}</p>
            </div>
          )
        }
      />
    </div>
  )
}
