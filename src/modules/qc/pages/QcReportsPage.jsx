import { useMemo, useState } from 'react'
import { Download, Printer, Search, X } from 'lucide-react'
import { Button } from '../../../components/common/Button'
import { Card, CardHeader } from '../../../components/common/Card'
import { DataTable } from '../../../components/common/DataTable'
import { PageHeader } from '../../../components/common/PageHeader'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { useQc } from '../hooks/useQc'
import {
  DECISION_OUTCOMES,
  DECISION_TONE,
  REQUEST_STATUS_TONE,
  SAMPLING_STATUS_TONE,
  TEST_STATUS_TONE,
} from '../utils/constants'
import { exportToCsv, formatDateTime } from '../utils/formatters'

const REPORT_TABS = [
  { id: 'requests', label: 'Testing Requests' },
  { id: 'sampling', label: 'Sampling Records' },
  { id: 'tests', label: 'Test Records' },
  { id: 'decisions', label: 'QC Decisions' },
  { id: 'approved', label: 'Approved Materials' },
  { id: 'rejected', label: 'Rejected Materials' },
  { id: 'on-hold', label: 'On-Hold / Retest' },
]

function dateKey(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`
}

export function QcReportsPage() {
  const { testingRequests, samples, testRecords, decisions } = useQc()

  const [activeTab, setActiveTab] = useState('requests')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [materialFilter, setMaterialFilter] = useState('All')
  const [batchFilter, setBatchFilter] = useState('All')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')

  const baseReport = useMemo(() => {
    const decisionCols = [
      { key: 'arNumber', header: 'A.R. Number', render: (r) => <span className="font-mono font-bold text-blue-800">{r.arNumber || '—'}</span> },
      { key: 'materialName', header: 'Material' },
      { key: 'batchNumber', header: 'Batch', render: (r) => <span className="font-mono">{r.batchNumber || 'Pending Production'}</span> },
      { key: 'decidedBy', header: 'By' },
      { key: 'decisionDate', header: 'Date', render: (r) => formatDateTime(r.decisionDate) },
      { key: 'decision', header: 'Outcome', render: (r) => <StatusBadge tone={DECISION_TONE[r.decision]}>{r.decision}</StatusBadge> },
    ]
    const decisionCsv = [
      { header: 'Decision Ref', key: 'id' },
      { header: 'A.R. Number', key: 'arNumber' },
      { header: 'QC Request', key: 'qcRequestId' },
      { header: 'Sample Ref', key: 'sampleId' },
      { header: 'Material', key: 'materialName' },
      { header: 'Batch', key: 'batchNumber' },
      { header: 'Outcome', key: 'decision' },
      { header: 'Released Qty', accessor: (r) => `${r.releasedQty ?? 0} ${r.releasedUnit || ''}`.trim() },
      { header: 'Retest Date', accessor: (r) => r.retestDate || 'Not Specified' },
      { header: 'Failure Cause', accessor: (r) => (r.causeTag ? `${r.causeTag.category} (${r.causeTag.classification})` : '') },
      { header: 'Decided By', key: 'decidedBy' },
      { header: 'Decision Date', accessor: (r) => formatDateTime(r.decisionDate) },
      { header: 'Remarks', key: 'remarks' },
      { header: 'Rejection Reason', key: 'rejectionReason' },
    ]

    switch (activeTab) {
      case 'requests':
        return {
          title: 'QC Testing Requests Report (Demo Format)',
          filename: 'demo-qc-requests-report.csv',
          rows: testingRequests,
          getStatus: (r) => r.status,
          getDate: (r) => r.requestDate,
          columns: [
            { key: 'arNumber', header: 'A.R. Number', render: (r) => <span className="font-mono font-bold text-blue-800">{r.arNumber || 'Pending'}</span> },
            { key: 'materialName', header: 'Material' },
            { key: 'supplierName', header: 'Supplier' },
            { key: 'qty', header: 'Qty', render: (r) => `${r.receivedQty} ${r.unit}` },
            { key: 'status', header: 'Status', render: (r) => <StatusBadge tone={REQUEST_STATUS_TONE[r.status]}>{r.status}</StatusBadge> },
          ],
          csvColumns: [
            { header: 'QC Request', key: 'id' },
            { header: 'A.R. Number', key: 'arNumber' },
            { header: 'Warehouse Handover', key: 'warehouseHandoverId' },
            { header: 'Inward Ref', key: 'inwardId' },
            { header: 'Material', key: 'materialName' },
            { header: 'Batch', key: 'batchNumber' },
            { header: 'Supplier', key: 'supplierName' },
            { header: 'Qty', accessor: (r) => `${r.receivedQty} ${r.unit}` },
            { header: 'Request Date', accessor: (r) => formatDateTime(r.requestDate) },
            { header: 'Due Date', accessor: (r) => formatDateTime(r.dueDate) },
            { header: 'Status', key: 'status' },
          ],
        }
      case 'sampling':
        return {
          title: 'Sampling Records Report (Demo Format)',
          filename: 'demo-qc-sampling-report.csv',
          rows: samples,
          getStatus: (r) => r.status,
          getDate: (r) => r.samplingDate || r.scheduledDate,
          columns: [
            { key: 'arNumber', header: 'A.R. Number', render: (r) => <span className="font-mono font-bold text-blue-800">{r.arNumber || '—'}</span> },
            { key: 'materialName', header: 'Material' },
            { key: 'samplingLocation', header: 'Location' },
            { key: 'qty', header: 'Qty', render: (r) => `${r.sampleQty} ${r.unit}` },
            { key: 'status', header: 'Status', render: (r) => <StatusBadge tone={SAMPLING_STATUS_TONE[r.status]}>{r.status}</StatusBadge> },
          ],
          csvColumns: [
            { header: 'A.R. Number', key: 'arNumber' },
            { header: 'Internal Sample Ref', key: 'id' },
            { header: 'Material', key: 'materialName' },
            { header: 'Batch', key: 'batchNumber' },
            { header: 'Qty', accessor: (r) => `${r.sampleQty} ${r.unit}` },
            { header: 'Location', key: 'samplingLocation' },
            { header: 'Sampled By', key: 'sampledBy' },
            { header: 'Collected At', accessor: (r) => formatDateTime(r.samplingDate) },
            { header: 'Status', key: 'status' },
          ],
        }
      case 'tests':
        return {
          title: 'Test Records Report (Demo Format)',
          filename: 'demo-qc-test-records-report.csv',
          rows: testRecords,
          getStatus: (r) => r.status,
          getDate: (r) => r.testDate,
          columns: [
            { key: 'arNumber', header: 'A.R. Number', render: (r) => <span className="font-mono font-bold text-blue-800">{r.arNumber || '—'}</span> },
            { key: 'testName', header: 'Test Name' },
            { key: 'materialName', header: 'Material' },
            { key: 'result', header: 'Result (Demo)' },
            { key: 'status', header: 'Status', render: (r) => <StatusBadge tone={TEST_STATUS_TONE[r.status]}>{r.status}</StatusBadge> },
          ],
          csvColumns: [
            { header: 'A.R. Number', key: 'arNumber' },
            { header: 'Internal Test Ref', key: 'id' },
            { header: 'Test Name', key: 'testName' },
            { header: 'Material', key: 'materialName' },
            { header: 'Batch', key: 'batchNumber' },
            { header: 'Analyst', key: 'analyst' },
            { header: 'Observation', key: 'observation' },
            { header: 'Result', key: 'result' },
            { header: 'Status', key: 'status' },
          ],
        }
      case 'approved':
        return {
          title: 'QC-Approved Materials Report (Demo Format)',
          filename: 'demo-qc-approved-report.csv',
          rows: decisions.filter((d) => d.decision === DECISION_OUTCOMES.APPROVED),
          getStatus: (r) => r.decision,
          getDate: (r) => r.decisionDate,
          columns: decisionCols,
          csvColumns: decisionCsv,
        }
      case 'rejected':
        return {
          title: 'QC-Rejected Materials Report (Demo Format)',
          filename: 'demo-qc-rejected-report.csv',
          rows: decisions.filter((d) => d.decision === DECISION_OUTCOMES.REJECTED),
          getStatus: (r) => r.decision,
          getDate: (r) => r.decisionDate,
          columns: decisionCols,
          csvColumns: decisionCsv,
        }
      case 'on-hold':
        return {
          title: 'On-Hold / Further Testing Report (Demo Format)',
          filename: 'demo-qc-on-hold-report.csv',
          rows: decisions.filter(
            (d) =>
              d.decision === DECISION_OUTCOMES.ON_HOLD ||
              d.decision === DECISION_OUTCOMES.FURTHER_TESTING
          ),
          getStatus: (r) => r.decision,
          getDate: (r) => r.decisionDate,
          columns: decisionCols,
          csvColumns: decisionCsv,
        }
      case 'decisions':
      default:
        return {
          title: 'QC Decisions Report (Demo Format)',
          filename: 'demo-qc-decisions-report.csv',
          rows: decisions,
          getStatus: (r) => r.decision,
          getDate: (r) => r.decisionDate,
          columns: decisionCols,
          csvColumns: decisionCsv,
        }
    }
  }, [activeTab, testingRequests, samples, testRecords, decisions])

  const statusOptions = useMemo(
    () => [
      'All',
      ...new Set(
        baseReport.rows
          .map((r) => String(baseReport.getStatus(r) || '').trim())
          .filter((v) => v && v !== 'All')
      ),
    ],
    [baseReport]
  )
  const materialOptions = useMemo(
    () => [
      'All',
      ...new Set(
        baseReport.rows
          .map((r) => String(r.materialName || '').trim())
          .filter((v) => v && v !== 'All')
      ),
    ],
    [baseReport]
  )
  const batchOptions = useMemo(
    () => [
      'All',
      ...new Set(
        baseReport.rows
          .map((r) => String(r.batchNumber || '').trim())
          .filter((v) => v && v !== 'All')
      ),
    ],
    [baseReport]
  )

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return baseReport.rows.filter((row) => {
      if (statusFilter !== 'All' && baseReport.getStatus(row) !== statusFilter) return false
      if (materialFilter !== 'All' && row.materialName !== materialFilter) return false
      if (batchFilter !== 'All' && row.batchNumber !== batchFilter) return false
      const dk = dateKey(baseReport.getDate(row))
      if (dateFrom && dk < dateFrom) return false
      if (dateTo && dk > dateTo) return false
      if (!q) return true
      return Object.values(row)
        .filter((v) => typeof v === 'string' || typeof v === 'number')
        .some((v) => String(v).toLowerCase().includes(q))
    })
  }, [baseReport, search, statusFilter, materialFilter, batchFilter, dateFrom, dateTo])

  const handleTabChange = (tabId) => {
    setActiveTab(tabId)
    setStatusFilter('All')
    setMaterialFilter('All')
    setBatchFilter('All')
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Quality Control (QC)"
        title="QC Reports"
        subtitle="Filter, print, and export demonstration reports across all QC workflows."
        actions={
          <>
            <Button variant="secondary" size="md" onClick={() => window.print()}>
              <Printer className="h-5 w-5" />
              Print
            </Button>
            <Button
              size="md"
              disabled={filteredRows.length === 0}
              onClick={() => exportToCsv(baseReport.filename, baseReport.csvColumns, filteredRows)}
            >
              <Download className="h-5 w-5" />
              Export CSV ({filteredRows.length})
            </Button>
          </>
        }
      />

      <div className="no-print flex flex-wrap gap-2">
        {REPORT_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => handleTabChange(tab.id)}
            className={`min-h-[36px] cursor-pointer rounded-xl border px-4 py-2 text-[13px] font-semibold transition-colors ${
              activeTab === tab.id
                ? 'border-blue-700 bg-blue-700 text-white'
                : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <Card className="overflow-hidden">
        <CardHeader
          title={baseReport.title}
          subtitle={`${filteredRows.length} of ${baseReport.rows.length} records`}
        />

        <div className="no-print grid grid-cols-1 gap-3 border-b border-slate-200 p-4 md:grid-cols-2 xl:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search records..."
              className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-4 pl-9 text-[14px] text-slate-950 focus:border-blue-700 focus:outline-none"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-[14px] text-slate-900"
            aria-label="Filter status"
          >
            {statusOptions.map((st) => (
              <option key={st} value={st}>{st === 'All' ? 'All Statuses' : st}</option>
            ))}
          </select>

          <select
            value={materialFilter}
            onChange={(e) => setMaterialFilter(e.target.value)}
            className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-[14px] text-slate-900"
            aria-label="Filter material"
          >
            {materialOptions.map((m) => (
              <option key={m} value={m}>{m === 'All' ? 'All Materials' : m}</option>
            ))}
          </select>

          <select
            value={batchFilter}
            onChange={(e) => setBatchFilter(e.target.value)}
            className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-[14px] text-slate-900"
            aria-label="Filter batch"
          >
            {batchOptions.map((b) => (
              <option key={b} value={b}>{b === 'All' ? 'All Batches' : b}</option>
            ))}
          </select>

          <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap xl:col-span-2">
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="min-h-[40px] min-w-[140px] flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-[13.5px] text-slate-900"
              aria-label="From date"
            />
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="min-h-[40px] min-w-[140px] flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-[13.5px] text-slate-900"
              aria-label="To date"
            />
            {(search || statusFilter !== 'All' || materialFilter !== 'All' || batchFilter !== 'All' || dateFrom || dateTo) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearch('')
                  setStatusFilter('All')
                  setMaterialFilter('All')
                  setBatchFilter('All')
                  setDateFrom('')
                  setDateTo('')
                }}
              >
                <X className="h-5 w-5" />
                Clear
              </Button>
            )}
          </div>
        </div>

        <DataTable columns={baseReport.columns} data={filteredRows} />
      </Card>
    </div>
  )
}
