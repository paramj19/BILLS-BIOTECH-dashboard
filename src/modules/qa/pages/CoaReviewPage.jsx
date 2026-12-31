import { useEffect, useMemo, useState } from 'react'
import { FileCheck2, RefreshCw, Search } from 'lucide-react'
import { Button } from '../../../components/common/Button'
import { Card } from '../../../components/common/Card'
import { DataTable } from '../../../components/common/DataTable'
import { PageHeader } from '../../../components/common/PageHeader'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { usePermission } from '../../../core/permissions/usePermission'
import { CoaReviewModal } from '../components/CoaReviewModal'
import { useQa } from '../hooks/useQa'
import { QA_PERMISSIONS } from '../permissions'
import { COA_QA_STATUS, COA_QA_STATUS_TONE } from '../utils/constants'
import { formatDateTime } from '../utils/formatters'

export function CoaReviewPage() {
  const { can } = usePermission()
  const canReview = can(QA_PERMISSIONS.REVIEW_COA)
  const { coaQueue, refreshSources, recordCoaDecision } = useQa()

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [activeRecord, setActiveRecord] = useState(null)

  useEffect(() => {
    refreshSources()
  }, [refreshSources])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return coaQueue.filter((r) => {
      if (statusFilter !== 'All' && r.qaStatus !== statusFilter) return false
      if (!q) return true
      return [r.arNumber, r.batchNumber, r.materialCode, r.materialName, r.qcDecision, r.qaStatus]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    })
  }, [coaQueue, search, statusFilter])

  const columns = [
    {
      key: 'arNumber',
      header: 'A.R. Number',
      render: (r) => <span className="font-mono text-[13.5px] font-bold text-blue-800">{r.arNumber || '—'}</span>,
    },
    {
      key: 'material',
      header: 'Material & Code',
      render: (r) => (
        <div>
          <div className="text-[13.5px] font-bold text-slate-950">{r.materialName}</div>
          <div className="font-mono text-[12.5px] text-slate-600">
            {r.materialCode}{r.batchNumber ? ` • Batch ${r.batchNumber}` : ''}
          </div>
        </div>
      ),
    },
    {
      key: 'qc',
      header: 'QC Decision',
      render: (r) => (
        <div className="space-y-1">
          <StatusBadge tone={r.qcDecision === 'QC Approved' ? 'success' : 'danger'}>
            {r.qcDecision}
          </StatusBadge>
          {r.qcIntegrityWarning?.hasWarning && (
            <div>
              <StatusBadge tone="warning">Integrity Warning</StatusBadge>
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'qaStatus',
      header: 'QA COA Status',
      render: (r) => (
        <div>
          <StatusBadge tone={COA_QA_STATUS_TONE[r.qaStatus] ?? 'warning'} dot>
            {r.qaStatus}
          </StatusBadge>
          {r.qaReview?.reviewer && (
            <div className="mt-1 text-[12px] text-slate-600">
              {r.qaReview.reviewer} • {formatDateTime(r.qaReview.reviewedAt)}
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'action',
      header: 'Action',
      align: 'right',
      render: (r) => (
        <Button variant={r.qaStatus === COA_QA_STATUS.PENDING ? 'primary' : 'secondary'} size="sm" onClick={() => setActiveRecord(r)}>
          <FileCheck2 className="h-4.5 w-4.5" />
          {r.qaStatus === COA_QA_STATUS.PENDING && canReview ? 'Review COA' : 'Open COA'}
        </Button>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Quality Assurance"
        title="COA Review & Authorisation"
        subtitle="Inspect read-only QC results and authorise or reject COA release with remarks."
        actions={
          <Button variant="secondary" size="md" onClick={refreshSources}>
            <RefreshCw className="h-4.5 w-4.5" />
            Refresh
          </Button>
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
              placeholder="Search A.R. number, material, code..."
              className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-4 pl-9 text-[14px] text-slate-950 focus:border-blue-700 focus:outline-none"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-[13.5px] text-slate-900"
            aria-label="Filter COA QA status"
          >
            <option value="All">All Statuses</option>
            {Object.values(COA_QA_STATUS).map((st) => (
              <option key={st} value={st}>{st}</option>
            ))}
          </select>
        </div>

        <DataTable columns={columns} data={filtered} keyExtractor={(r) => r.qcDecisionId} />
      </Card>

      <CoaReviewModal
        open={Boolean(activeRecord)}
        onClose={() => setActiveRecord(null)}
        record={activeRecord}
        canReview={canReview}
        onDecide={recordCoaDecision}
      />
    </div>
  )
}
