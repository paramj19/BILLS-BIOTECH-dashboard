import { useMemo, useState } from 'react'
import { AlertTriangle, Plus, Search } from 'lucide-react'
import { Button } from '../../../components/common/Button'
import { Card } from '../../../components/common/Card'
import { DataTable } from '../../../components/common/DataTable'
import { PageHeader } from '../../../components/common/PageHeader'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { usePermission } from '../../../core/permissions/usePermission'
import { WAREHOUSE_PERMISSIONS } from '../permissions'
import { MaterialReturnModal } from '../components/MaterialReturnModal'
import { WarehouseDetailModal } from '../components/WarehouseDetailModal'
import { useWarehouse } from '../hooks/useWarehouse'
import { ISSUE_STATUS } from '../utils/constants'
import { formatDateTime } from '../utils/formatters'

export function MaterialReturnsPage() {
  const { can } = usePermission()
  const canReturn = can(WAREHOUSE_PERMISSIONS.RETURN)
  const { issues, returns, createMaterialReturn } = useWarehouse()
  const [modalOpen, setModalOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [detailTarget, setDetailTarget] = useState(null)

  const issuedRecords = issues.filter((i) => i.status === ISSUE_STATUS.ISSUED)

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return returns
    return returns.filter((r) =>
      [r.id, r.issueId, r.materialName, r.materialCode, r.batchNumber, r.reason, r.recordedBy]
        .filter(Boolean)
        .some((val) => val.toLowerCase().includes(q))
    )
  }, [returns, search])

  const columns = [
    {
      key: 'id',
      header: 'Return & Issue Ref',
      render: (row) => (
        <div>
          <div className="font-mono text-[12.5px] font-bold text-amber-800">{row.id}</div>
          <div className="font-mono text-[13px] text-slate-600">From {row.issueId}</div>
        </div>
      ),
    },
    {
      key: 'material',
      header: 'Material & A.R.',
      render: (row) => (
        <div>
          <div className="text-[13px] font-bold text-slate-900">{row.materialName}</div>
          <div className="font-mono text-[12.5px] text-blue-800">
            A.R.: {row.arNumber || '—'}{row.batchNumber ? ` • Batch ${row.batchNumber}` : ''}
          </div>
        </div>
      ),
    },
    {
      key: 'qty',
      header: 'Returned Qty',
      render: (row) => (
        <span className="tabular-nums text-[13px] font-bold text-amber-900">
          {row.returnedQty} {row.unit}
        </span>
      ),
    },
    {
      key: 'reason',
      header: 'Reason',
      render: (row) => <span className="text-[13.5px] text-slate-700">{row.reason}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <StatusBadge tone="warning" dot>
          {row.status}
        </StatusBadge>
      ),
    },
    {
      key: 'actions',
      header: 'View',
      align: 'right',
      render: (row) => (
        <Button variant="secondary" size="sm" onClick={() => setDetailTarget(row)}>
          Details
        </Button>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Warehouse"
        title="Material Returns"
        subtitle="Record unused or returned material linked to its original issue reference."
        actions={
          canReturn ? (
            <Button size="lg" onClick={() => setModalOpen(true)}>
              <Plus className="h-5 w-5" />
              Record Return
            </Button>
          ) : (
            <StatusBadge tone="neutral">Read-Only</StatusBadge>
          )
        }
      />

      <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-[12.5px] text-amber-950">
        <AlertTriangle className="mt-0.5 h-5.5 w-5.5 shrink-0 text-amber-700" />
        <span>
          <strong>Important Control:</strong> Returned material does <strong>not</strong> automatically re-enter available inventory. It is held separately as <strong>Awaiting Assessment</strong>.
        </span>
      </div>

      <Card className="overflow-hidden">
        <div className="border-b border-slate-100 p-4">
          <div className="relative w-full max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search return ref, issue ref, material, batch..."
              className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-4 pl-9 text-[13.5px] text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 focus:outline-none"
            />
          </div>
        </div>

        <DataTable columns={columns} data={filtered} />
      </Card>

      <MaterialReturnModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        issuedRecords={issuedRecords}
        existingReturns={returns}
        onCreate={createMaterialReturn}
      />

      <WarehouseDetailModal
        open={Boolean(detailTarget)}
        onClose={() => setDetailTarget(null)}
        title={detailTarget?.id}
        subtitle={`Material Return • From ${detailTarget?.issueId ?? ''}`}
        badge={detailTarget?.status}
        badgeTone="warning"
        fields={
          detailTarget
            ? [
                { label: 'Material Name', value: detailTarget.materialName, fullWidth: true },
                { label: 'Material Code', value: detailTarget.materialCode },
                { label: 'A.R. Number', value: detailTarget.arNumber || '—' },
                { label: 'Batch Number', value: detailTarget.batchNumber || 'Pending Production' },
                { label: 'Returned Quantity', value: `${detailTarget.returnedQty} ${detailTarget.unit}` },
                { label: 'Recorded By', value: detailTarget.recordedBy },
                { label: 'Return Date', value: formatDateTime(detailTarget.returnDate), fullWidth: true },
                { label: 'Reason for Return', value: detailTarget.reason, fullWidth: true },
                { label: 'Remarks', value: detailTarget.remarks || '—', fullWidth: true },
              ]
            : []
        }
      />
    </div>
  )
}
