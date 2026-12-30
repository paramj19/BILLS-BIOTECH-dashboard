import { useMemo, useState } from 'react'
import { Download, Printer, Search } from 'lucide-react'
import { Button } from '../../../components/common/Button'
import { Card, CardHeader } from '../../../components/common/Card'
import { DataTable } from '../../../components/common/DataTable'
import { PageHeader } from '../../../components/common/PageHeader'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { useQa } from '../hooks/useQa'
import { COA_QA_STATUS_TONE, RELEASE_STATUS_TONE } from '../utils/constants'
import { exportToCsv, formatDateTime } from '../utils/formatters'

const TABS = [
  { id: 'coa', label: 'COA Reviews' },
  { id: 'release', label: 'Quality Releases' },
  { id: 'dispatch', label: 'Dispatch Decisions' },
]

export function QaReportsPage() {
  const { coaQueue, releaseQueue, dispatches } = useQa()
  const [activeTab, setActiveTab] = useState('coa')
  const [search, setSearch] = useState('')

  const report = useMemo(() => {
    if (activeTab === 'release') {
      return {
        title: 'QA Quality Release Report (Demo Format)',
        filename: 'demo-qa-quality-release-report.csv',
        rows: releaseQueue,
        columns: [
          { key: 'arNumber', header: 'A.R. Number', render: (r) => <span className="font-mono font-bold text-blue-800">{r.arNumber || '—'}</span> },
          { key: 'materialName', header: 'Material' },
          { key: 'releaseSourceType', header: 'Source' },
          { key: 'qcDecision', header: 'QC Decision' },
          { key: 'releaseStatus', header: 'QA Release', render: (r) => <StatusBadge tone={RELEASE_STATUS_TONE[r.releaseStatus]}>{r.releaseStatus}</StatusBadge> },
        ],
        csvColumns: [
          { header: 'A.R. Number', key: 'arNumber' },
          { header: 'Batch Number', key: 'batchNumber' },
          { header: 'Material Code', key: 'materialCode' },
          { header: 'Material Name', key: 'materialName' },
          { header: 'Source', key: 'releaseSourceType' },
          { header: 'QC Decision', key: 'qcDecision' },
          { header: 'QA Release Status', key: 'releaseStatus' },
          { header: 'Decided By', accessor: (r) => r.releaseRecord?.decidedBy || '' },
          { header: 'Decided At', accessor: (r) => formatDateTime(r.releaseRecord?.decidedAt) },
          { header: 'Remarks', accessor: (r) => r.releaseRecord?.remarks || '' },
        ],
      }
    }
    if (activeTab === 'dispatch') {
      return {
        title: 'QA Dispatch Decisions Report (Demo Format)',
        filename: 'demo-qa-dispatch-report.csv',
        rows: dispatches,
        columns: [
          { key: 'dispatchRef', header: 'Dispatch Ref', render: (r) => <span className="font-mono font-bold text-blue-800">{r.dispatchRef}</span> },
          { key: 'customerName', header: 'Customer' },
          { key: 'vehicleNumber', header: 'Vehicle' },
          { key: 'qaStatus', header: 'QA Status', render: (r) => <StatusBadge tone={r.qaStatus === 'Approved' ? 'success' : r.qaStatus === 'Rejected' ? 'danger' : 'warning'}>{r.qaStatus}</StatusBadge> },
          { key: 'qaVerifiedBy', header: 'Reviewer', render: (r) => r.qaVerifiedBy || '—' },
        ],
        csvColumns: [
          { header: 'Dispatch Ref', key: 'dispatchRef' },
          { header: 'Customer', key: 'customerName' },
          { header: 'Product', key: 'materialDescription' },
          { header: 'Vehicle', key: 'vehicleNumber' },
          { header: 'QA Status', key: 'qaStatus' },
          { header: 'Reviewer', key: 'qaVerifiedBy' },
          { header: 'Decision Time', accessor: (r) => formatDateTime(r.qaVerifiedAt) },
          { header: 'Hold Reason', key: 'qaRejectionReason' },
        ],
      }
    }
    return {
      title: 'QA COA Review Report (Demo Format)',
      filename: 'demo-qa-coa-review-report.csv',
      rows: coaQueue,
      columns: [
        { key: 'arNumber', header: 'A.R. Number', render: (r) => <span className="font-mono font-bold text-blue-800">{r.arNumber || '—'}</span> },
        { key: 'materialName', header: 'Material' },
        { key: 'qcDecision', header: 'QC Decision' },
        { key: 'qaStatus', header: 'QA COA Status', render: (r) => <StatusBadge tone={COA_QA_STATUS_TONE[r.qaStatus]}>{r.qaStatus}</StatusBadge> },
        { key: 'reviewer', header: 'Reviewer', render: (r) => r.qaReview?.reviewer || '—' },
      ],
      csvColumns: [
        { header: 'A.R. Number', key: 'arNumber' },
        { header: 'Batch Number', key: 'batchNumber' },
        { header: 'Material Code', key: 'materialCode' },
        { header: 'Material Name', key: 'materialName' },
        { header: 'QC Decision', key: 'qcDecision' },
        { header: 'QA COA Status', key: 'qaStatus' },
        { header: 'Reviewer', accessor: (r) => r.qaReview?.reviewer || '' },
        { header: 'Reviewed At', accessor: (r) => formatDateTime(r.qaReview?.reviewedAt) },
        { header: 'Remarks', accessor: (r) => r.qaReview?.remarks || '' },
      ],
    }
  }, [activeTab, coaQueue, releaseQueue, dispatches])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return report.rows
    return report.rows.filter((row) =>
      Object.values(row)
        .filter((v) => typeof v === 'string' || typeof v === 'number')
        .some((v) => String(v).toLowerCase().includes(q))
    )
  }, [report.rows, search])

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Quality Assurance"
        title="QA Reports"
        subtitle="Filter, print, and export demonstration QA review, release, and dispatch reports."
        actions={
          <>
            <Button variant="secondary" size="md" onClick={() => window.print()}>
              <Printer className="h-4.5 w-4.5" />
              Print
            </Button>
            <Button
              size="md"
              disabled={filtered.length === 0}
              onClick={() => exportToCsv(report.filename, report.csvColumns, filtered)}
            >
              <Download className="h-4.5 w-4.5" />
              Export CSV ({filtered.length})
            </Button>
          </>
        }
      />

      <div className="no-print flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`min-h-[44px] cursor-pointer rounded-xl border px-4 py-2 text-[15.5px] font-semibold transition-colors ${
              activeTab === t.id
                ? 'border-blue-700 bg-blue-700 text-white'
                : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <Card className="overflow-hidden">
        <CardHeader title={report.title} subtitle={`${filtered.length} record(s)`} />
        <div className="no-print border-b border-slate-200 p-4">
          <div className="relative w-full max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2 text-slate-500" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search records..."
              className="min-h-[52px] w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-4 pl-12 text-[17px] text-slate-950 focus:border-blue-700 focus:outline-none"
            />
          </div>
        </div>
        <DataTable columns={report.columns} data={filtered} />
      </Card>
    </div>
  )
}
