import { useMemo, useState } from 'react'
import { Check, Plus, Search, X } from 'lucide-react'
import { Button } from '../../../components/common/Button'
import { Card } from '../../../components/common/Card'
import { DataTable } from '../../../components/common/DataTable'
import { PageHeader } from '../../../components/common/PageHeader'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { usePermission } from '../../../core/permissions/usePermission'
import { WAREHOUSE_PERMISSIONS } from '../permissions'
import { MaterialIssueModal } from '../components/MaterialIssueModal'
import { WarehouseDetailModal } from '../components/WarehouseDetailModal'
import { useWarehouse } from '../hooks/useWarehouse'
import { ISSUE_STATUS, ISSUE_STATUS_TONE } from '../utils/constants'
import { formatDateTime } from '../utils/formatters'

export function MaterialIssuePage() {
  const { can } = usePermission()
  const canIssue = can(WAREHOUSE_PERMISSIONS.ISSUE)
  const {
    inventoryItems,
    issues,
    createMaterialIssue,
    confirmPendingIssue,
    cancelPendingIssue,
  } = useWarehouse()

  const [modalOpen, setModalOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [detailTarget, setDetailTarget] = useState(null)

  const approvedLots = inventoryItems.filter(
    (item) => item.isApproved && item.availableQty > 0
  )

  const filteredIssues = useMemo(() => {
    const q = search.trim().toLowerCase()
    return issues.filter((iss) => {
      if (statusFilter !== 'All' && iss.status !== statusFilter) return false
      if (!q) return true
      return [iss.id, iss.materialName, iss.materialCode, iss.batchNumber, iss.department, iss.requestedBy]
        .filter(Boolean)
        .some((val) => val.toLowerCase().includes(q))
    })
  }, [issues, search, statusFilter])

  const columns = [
    {
      key: 'id',
      header: 'Issue Ref',
      render: (row) => <span className="font-mono text-[12.5px] font-bold text-blue-800">{row.id}</span>,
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
      header: 'Quantity',
      render: (row) => (
        <span className="tabular-nums text-[13px] font-bold text-slate-900">
          {row.issuedQty} {row.unit}
        </span>
      ),
    },
    {
      key: 'dept',
      header: 'Department & Requester',
      render: (row) => (
        <div>
          <div className="text-[12.5px] font-medium text-slate-900">{row.department}</div>
          <div className="text-[13px] text-slate-600">{row.requestedBy}</div>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <StatusBadge tone={ISSUE_STATUS_TONE[row.status] ?? 'neutral'} dot>
          {row.status}
        </StatusBadge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (row) => (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {canIssue && row.status === ISSUE_STATUS.PENDING && (
            <>
              <Button variant="success" size="sm" onClick={() => confirmPendingIssue(row.id)}>
                <Check className="h-4.5 w-4.5" />
                Confirm Issue
              </Button>
              <Button variant="danger-outline" size="sm" onClick={() => cancelPendingIssue(row.id)}>
                <X className="h-4.5 w-4.5" />
                Cancel
              </Button>
            </>
          )}
          <Button variant="secondary" size="sm" onClick={() => setDetailTarget(row)}>
            Details
          </Button>
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Warehouse"
        title="Material Issue"
        subtitle="Issue only QC-approved stock to departments. Quarantined and rejected lots are blocked, and quantities cannot exceed available balance."
        actions={
          canIssue ? (
            <Button size="lg" onClick={() => setModalOpen(true)}>
              <Plus className="h-5 w-5" />
              New Material Issue
            </Button>
          ) : (
            <StatusBadge tone="neutral">Read-Only</StatusBadge>
          )
        }
      />

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search issue ref, material, batch, dept..."
              className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-4 pl-9 text-[13.5px] text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {['All', ...Object.values(ISSUE_STATUS)].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`cursor-pointer rounded-lg border px-3.5 py-2 text-[13.5px] font-semibold transition-colors ${
                  statusFilter === st
                    ? 'border-blue-700 bg-blue-700 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <DataTable columns={columns} data={filteredIssues} />
      </Card>

      <MaterialIssueModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        approvedLots={approvedLots}
        onCreate={createMaterialIssue}
      />

      <WarehouseDetailModal
        open={Boolean(detailTarget)}
        onClose={() => setDetailTarget(null)}
        title={detailTarget?.id}
        subtitle={`Material Issue • ${detailTarget?.materialName ?? ''}`}
        badge={detailTarget?.status}
        badgeTone={ISSUE_STATUS_TONE[detailTarget?.status] ?? 'neutral'}
        fields={
          detailTarget
            ? [
                { label: 'Material Code', value: detailTarget.materialCode },
                { label: 'A.R. Number', value: detailTarget.arNumber || '—' },
                { label: 'Batch Number', value: detailTarget.batchNumber || 'Pending Production' },
                { label: 'Quantity', value: `${detailTarget.issuedQty} ${detailTarget.unit}` },
                { label: 'Department', value: detailTarget.department },
                { label: 'Requested By', value: detailTarget.requestedBy },
                { label: 'Issued By', value: detailTarget.issuedBy || 'Pending' },
                { label: 'Weight Slip Ref', value: detailTarget.weightSlipRef || '—' },
                { label: 'IPQA Cross-Verified', value: detailTarget.ipqaVerified ? 'Yes' : 'Not recorded' },
                { label: 'E-Sign Remark', value: detailTarget.eSignRemark || '—', fullWidth: true },
                { label: 'Issue Date', value: formatDateTime(detailTarget.issueDate) },
                { label: 'Created Date', value: formatDateTime(detailTarget.createdAt) },
                { label: 'Remarks', value: detailTarget.remarks || '—', fullWidth: true },
              ]
            : []
        }
      />
    </div>
  )
}
