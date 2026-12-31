import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FlaskConical, Printer, Search } from 'lucide-react'
import { Button } from '../../../components/common/Button'
import { Card } from '../../../components/common/Card'
import { DataTable } from '../../../components/common/DataTable'
import { PageHeader } from '../../../components/common/PageHeader'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { usePermission } from '../../../core/permissions/usePermission'
import { WAREHOUSE_PERMISSIONS } from '../permissions'
import { ContainerLabelModal } from '../components/ContainerLabelModal'
import { QuarantineEditModal } from '../components/QuarantineEditModal'
import { WarehouseDetailModal } from '../components/WarehouseDetailModal'
import { useWarehouse } from '../hooks/useWarehouse'
import { QUARANTINE_STATUS, QUARANTINE_STATUS_TONE } from '../utils/constants'
import { formatDateTime } from '../utils/formatters'

export function QuarantineManagementPage() {
  const navigate = useNavigate()
  const { can } = usePermission()
  const canQuarantine = can(WAREHOUSE_PERMISSIONS.MANAGE_QUARANTINE)
  const canHandover = can(WAREHOUSE_PERMISSIONS.QC_HANDOVER)
  const {
    quarantineRecords,
    qcHandovers,
    updateQuarantineDetails,
    createQcHandover,
    refreshFromStorage,
  } = useWarehouse()

  useEffect(() => {
    refreshFromStorage()
  }, [refreshFromStorage])

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [editTarget, setEditTarget] = useState(null)
  const [detailTarget, setDetailTarget] = useState(null)
  const [labelTarget, setLabelTarget] = useState(null)

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return quarantineRecords.filter((rec) => {
      if (statusFilter !== 'All' && rec.qcStatus !== statusFilter) return false
      if (!q) return true
      return [
        rec.id,
        rec.inwardId,
        rec.materialName,
        rec.materialCode,
        rec.grnNumber,
        rec.arNumber,
        rec.supplierName,
        rec.batchNumber,
        rec.poNumber,
        rec.storageLocation,
      ]
        .filter(Boolean)
        .some((val) => val.toLowerCase().includes(q))
    })
  }, [quarantineRecords, search, statusFilter])

  const handleSendToQc = (record) => {
    const handover = createQcHandover(record.id)
    if (handover) navigate('/warehouse/qc-handover')
  }

  const columns = [
    {
      key: 'material',
      header: 'Material & A.R. No.',
      render: (row) => (
        <div>
          <div className="text-[13px] font-bold text-slate-900">{row.materialName}</div>
          <div className="font-mono text-[12.5px] text-blue-800">
            A.R.: {row.arNumber || 'Pending'}{row.batchNumber ? ` • Batch ${row.batchNumber}` : ''}
          </div>
        </div>
      ),
    },
    {
      key: 'refs',
      header: 'Supplier & PO',
      render: (row) => (
        <div>
          <div className="text-[12.5px] font-medium text-slate-900">{row.supplierName}</div>
          <div className="font-mono text-[12.5px] text-slate-600">{row.poNumber}</div>
        </div>
      ),
    },
    {
      key: 'qty',
      header: 'Qty & Location',
      render: (row) => (
        <div>
          <div className="tabular-nums text-[13px] font-bold text-slate-900">
            {row.receivedQty} {row.unit}
          </div>
          <div className="text-[13px] text-slate-600">{row.storageLocation}</div>
        </div>
      ),
    },
    {
      key: 'qcStatus',
      header: 'QC Status',
      render: (row) => (
        <StatusBadge tone={QUARANTINE_STATUS_TONE[row.qcStatus] ?? 'neutral'} dot>
          {row.qcStatus}
        </StatusBadge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (row) => {
        const canSend =
          canHandover &&
          row.qcStatus === QUARANTINE_STATUS.QUARANTINED &&
          !qcHandovers.some((h) => h.quarantineId === row.id)

        return (
          <div className="flex flex-wrap items-center justify-end gap-2">
            {canSend && (
              <Button variant="primary" size="sm" onClick={() => handleSendToQc(row)}>
                <FlaskConical className="h-4.5 w-4.5" />
                Send to QC
              </Button>
            )}
            <Button variant="secondary" size="sm" onClick={() => setLabelTarget(row)}>
              <Printer className="h-4.5 w-4.5 text-blue-700" />
              Labels
            </Button>
            {canQuarantine && (
              <Button variant="secondary" size="sm" onClick={() => setEditTarget(row)}>
                Update
              </Button>
            )}
            <Button variant="secondary" size="sm" onClick={() => setDetailTarget(row)}>
              Details
            </Button>
          </div>
        )
      },
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Warehouse"
        title="Quarantine Management"
        subtitle="Track received lots placed in quarantine. Send lots to QC Handover — materials stay locked from issue until QC approves."
      />

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search material, code, batch, GRN, A.R. no., supplier..."
              className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-4 pl-9 text-[13.5px] text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 focus:outline-none"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-[13.5px] text-slate-800 focus:border-blue-600 focus:outline-none"
            aria-label="Filter quarantine QC status"
          >
            <option value="All">All QC Statuses</option>
            {Object.values(QUARANTINE_STATUS).map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        <DataTable columns={columns} data={filtered} />
      </Card>

      <QuarantineEditModal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        record={editTarget}
        onSave={updateQuarantineDetails}
      />

      <ContainerLabelModal
        open={Boolean(labelTarget)}
        onClose={() => setLabelTarget(null)}
        record={labelTarget}
      />

      <WarehouseDetailModal
        open={Boolean(detailTarget)}
        onClose={() => setDetailTarget(null)}
        title={detailTarget?.materialName}
        subtitle={`Quarantine Record • ${detailTarget?.id ?? ''}`}
        badge={detailTarget?.qcStatus}
        badgeTone={QUARANTINE_STATUS_TONE[detailTarget?.qcStatus] ?? 'neutral'}
        fields={
          detailTarget
            ? [
                { label: 'Material Code', value: detailTarget.materialCode },
                { label: 'A.R. Number (Auto)', value: detailTarget.arNumber || 'Pending Confirmation' },
                { label: 'Batch Number', value: detailTarget.batchNumber || 'Pending Production' },
                { label: 'Supplier', value: detailTarget.supplierName },
                { label: 'PO Number', value: detailTarget.poNumber },
                { label: 'Warehouse Inward Ref', value: detailTarget.inwardId },
                { label: 'Received Quantity', value: `${detailTarget.receivedQty} ${detailTarget.unit}` },
                { label: 'Package Count', value: detailTarget.packagesReceived },
                { label: 'Quarantine Date', value: formatDateTime(detailTarget.quarantineDate) },
                { label: 'Storage Location', value: detailTarget.storageLocation, fullWidth: true },
                { label: 'Remarks', value: detailTarget.remarks || '—', fullWidth: true },
              ]
            : []
        }
      />
    </div>
  )
}
