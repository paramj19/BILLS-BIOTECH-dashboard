import { useMemo, useState } from 'react'
import { Download, Printer, Search, X } from 'lucide-react'
import { Button } from '../../../components/common/Button'
import { Card, CardHeader } from '../../../components/common/Card'
import { DataTable } from '../../../components/common/DataTable'
import { PageHeader } from '../../../components/common/PageHeader'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { useWarehouse } from '../hooks/useWarehouse'
import {
  INWARD_STATUS_TONE,
  ISSUE_STATUS_TONE,
  QC_HANDOVER_STATUS_TONE,
  QUARANTINE_STATUS_TONE,
} from '../utils/constants'
import { exportToCsv, formatDateTime } from '../utils/formatters'

const REPORT_TABS = [
  { id: 'inward', label: 'Material Inward' },
  { id: 'quarantine', label: 'Quarantine' },
  { id: 'qc', label: 'QC Handover' },
  { id: 'inventory', label: 'Inventory' },
  { id: 'issues', label: 'Material Issue' },
  { id: 'returns', label: 'Material Returns' },
]

function dateKey(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`
}

export function WarehouseReportsPage() {
  const {
    inwardRecords,
    quarantineRecords,
    qcHandovers,
    inventoryItems,
    issues,
    returns,
  } = useWarehouse()

  const [activeTab, setActiveTab] = useState('inward')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')

  const baseReport = useMemo(() => {
    switch (activeTab) {
      case 'inward':
        return {
          title: 'Material Inward Report (Demo Format)',
          filename: 'demo-warehouse-inward-report.csv',
          rows: inwardRecords,
          getStatus: (r) => r.status,
          getDate: (r) => r.receivedAt,
          columns: [
            { key: 'arNumber', header: 'A.R. Number', render: (r) => <span className="font-mono font-bold text-blue-800">{r.arNumber || 'Pending Confirmation'}</span> },
            { key: 'poNumber', header: 'PO No.', render: (r) => <span className="font-mono">{r.poNumber}</span> },
            { key: 'materialName', header: 'Material' },
            { key: 'supplierName', header: 'Supplier' },
            { key: 'qty', header: 'Qty', render: (r) => `${r.receivedQty} ${r.unit}` },
            { key: 'status', header: 'Status', render: (r) => <StatusBadge tone={INWARD_STATUS_TONE[r.status]}>{r.status}</StatusBadge> },
          ],
          csvColumns: [
            { header: 'Inward Ref', key: 'id' },
            { header: 'GRN Number', key: 'grnNumber' },
            { header: 'A.R. Number', key: 'arNumber' },
            { header: 'Gate Ref', key: 'gateEntryId' },
            { header: 'PO Number', key: 'poNumber' },
            { header: 'Supplier', key: 'supplierName' },
            { header: 'Material', key: 'materialName' },
            { header: 'Material Code', key: 'materialCode' },
            { header: 'Batch', key: 'batchNumber' },
            { header: 'Received Qty', accessor: (r) => `${r.receivedQty} ${r.unit}` },
            { header: 'Receipt Time', accessor: (r) => formatDateTime(r.receivedAt) },
            { header: 'Status', key: 'status' },
          ],
        }
      case 'quarantine':
        return {
          title: 'Quarantine Report (Demo Format)',
          filename: 'demo-warehouse-quarantine-report.csv',
          rows: quarantineRecords,
          getStatus: (r) => r.qcStatus,
          getDate: (r) => r.quarantineDate,
          columns: [
            { key: 'arNumber', header: 'A.R. Number', render: (r) => <span className="font-mono font-bold text-blue-800">{r.arNumber || 'Pending'}</span> },
            { key: 'materialName', header: 'Material' },
            { key: 'qty', header: 'Qty', render: (r) => `${r.receivedQty} ${r.unit}` },
            { key: 'storageLocation', header: 'Location' },
            { key: 'qcStatus', header: 'QC Status', render: (r) => <StatusBadge tone={QUARANTINE_STATUS_TONE[r.qcStatus]}>{r.qcStatus}</StatusBadge> },
          ],
          csvColumns: [
            { header: 'Quarantine Ref', key: 'id' },
            { header: 'GRN Number', key: 'grnNumber' },
            { header: 'A.R. Number', key: 'arNumber' },
            { header: 'Inward Ref', key: 'inwardId' },
            { header: 'Material', key: 'materialName' },
            { header: 'Code', key: 'materialCode' },
            { header: 'Batch', key: 'batchNumber' },
            { header: 'Supplier', key: 'supplierName' },
            { header: 'Qty', accessor: (r) => `${r.receivedQty} ${r.unit}` },
            { header: 'Location', key: 'storageLocation' },
            { header: 'Quarantine Date', accessor: (r) => formatDateTime(r.quarantineDate) },
            { header: 'QC Status', key: 'qcStatus' },
          ],
        }
      case 'qc':
        return {
          title: 'QC Handover Report (Demo Format)',
          filename: 'demo-warehouse-qc-handover-report.csv',
          rows: qcHandovers,
          getStatus: (r) => r.status,
          getDate: (r) => r.requestDate,
          columns: [
            { key: 'arNumber', header: 'A.R. Number', render: (r) => <span className="font-mono font-bold text-blue-800">{r.arNumber || 'Pending'}</span> },
            { key: 'materialName', header: 'Material' },
            { key: 'qty', header: 'Qty', render: (r) => `${r.quantity} ${r.unit}` },
            { key: 'requestedBy', header: 'Requested By' },
            { key: 'status', header: 'Status', render: (r) => <StatusBadge tone={QC_HANDOVER_STATUS_TONE[r.status]}>{r.status}</StatusBadge> },
          ],
          csvColumns: [
            { header: 'A.R. Number', key: 'arNumber' },
            { header: 'Internal Handover Ref', key: 'id' },
            { header: 'Material', key: 'materialName' },
            { header: 'Batch', key: 'batchNumber' },
            { header: 'Qty', accessor: (r) => `${r.quantity} ${r.unit}` },
            { header: 'Requested By', key: 'requestedBy' },
            { header: 'Request Date', accessor: (r) => formatDateTime(r.requestDate) },
            { header: 'Status', key: 'status' },
          ],
        }
      case 'inventory':
        return {
          title: 'Inventory Stock Report (Demo Format)',
          filename: 'demo-warehouse-inventory-report.csv',
          rows: inventoryItems,
          getStatus: (r) => r.qcStatus,
          getDate: (r) => r.quarantineDate,
          columns: [
            { key: 'arNumber', header: 'A.R. Number', render: (r) => <span className="font-mono font-bold text-blue-800">{r.arNumber || 'Pending'}</span> },
            { key: 'materialName', header: 'Material' },
            { key: 'available', header: 'Available', render: (r) => `${r.availableQty} ${r.unit}` },
            { key: 'issued', header: 'Issued', render: (r) => `${r.issuedQty} ${r.unit}` },
            { key: 'returned', header: 'Ret. Hold', render: (r) => `${r.returnedAwaitingQty} ${r.unit}` },
            { key: 'qcStatus', header: 'QC Status', render: (r) => <StatusBadge tone={QUARANTINE_STATUS_TONE[r.qcStatus]}>{r.qcStatus}</StatusBadge> },
          ],
          csvColumns: [
            { header: 'Material Code', key: 'materialCode' },
            { header: 'A.R. Number', key: 'arNumber' },
            { header: 'Material Name', key: 'materialName' },
            { header: 'Batch', key: 'batchNumber' },
            { header: 'Supplier', key: 'supplierName' },
            { header: 'Received Qty', key: 'receivedQty' },
            { header: 'Available Qty', key: 'availableQty' },
            { header: 'Issued Qty', key: 'issuedQty' },
            { header: 'Returned Hold Qty', key: 'returnedAwaitingQty' },
            { header: 'Unit', key: 'unit' },
            { header: 'Location', key: 'storageLocation' },
            { header: 'QC Status', key: 'qcStatus' },
          ],
        }
      case 'issues':
        return {
          title: 'Material Issue Report (Demo Format)',
          filename: 'demo-warehouse-issue-report.csv',
          rows: issues,
          getStatus: (r) => r.status,
          getDate: (r) => r.issueDate || r.createdAt,
          columns: [
            { key: 'id', header: 'Issue Ref', render: (r) => <span className="font-mono font-bold text-blue-800">{r.id}</span> },
            { key: 'arNumber', header: 'A.R. Number', render: (r) => <span className="font-mono font-bold text-blue-800">{r.arNumber || '—'}</span> },
            { key: 'materialName', header: 'Material' },
            { key: 'batchNumber', header: 'Batch', render: (r) => <span className="font-mono">{r.batchNumber}</span> },
            { key: 'qty', header: 'Qty', render: (r) => `${r.issuedQty} ${r.unit}` },
            { key: 'department', header: 'Department' },
            { key: 'status', header: 'Status', render: (r) => <StatusBadge tone={ISSUE_STATUS_TONE[r.status]}>{r.status}</StatusBadge> },
          ],
          csvColumns: [
            { header: 'Issue Ref', key: 'id' },
            { header: 'A.R. Number', key: 'arNumber' },
            { header: 'Material', key: 'materialName' },
            { header: 'Code', key: 'materialCode' },
            { header: 'Batch', key: 'batchNumber' },
            { header: 'Qty', accessor: (r) => `${r.issuedQty} ${r.unit}` },
            { header: 'Department', key: 'department' },
            { header: 'Requested By', key: 'requestedBy' },
            { header: 'Issue Date', accessor: (r) => formatDateTime(r.issueDate) },
            { header: 'Status', key: 'status' },
          ],
        }
      case 'returns':
      default:
        return {
          title: 'Material Returns Report (Demo Format)',
          filename: 'demo-warehouse-returns-report.csv',
          rows: returns,
          getStatus: (r) => r.status,
          getDate: (r) => r.returnDate,
          columns: [
            { key: 'id', header: 'Return Ref', render: (r) => <span className="font-mono font-bold text-amber-800">{r.id}</span> },
            { key: 'issueId', header: 'Issue Ref', render: (r) => <span className="font-mono">{r.issueId}</span> },
            { key: 'arNumber', header: 'A.R. Number', render: (r) => <span className="font-mono font-bold text-blue-800">{r.arNumber || '—'}</span> },
            { key: 'materialName', header: 'Material' },
            { key: 'batchNumber', header: 'Batch', render: (r) => <span className="font-mono">{r.batchNumber}</span> },
            { key: 'qty', header: 'Qty', render: (r) => `${r.returnedQty} ${r.unit}` },
            { key: 'status', header: 'Status', render: (r) => <StatusBadge tone="warning">{r.status}</StatusBadge> },
          ],
          csvColumns: [
            { header: 'Return Ref', key: 'id' },
            { header: 'Original Issue Ref', key: 'issueId' },
            { header: 'A.R. Number', key: 'arNumber' },
            { header: 'Material', key: 'materialName' },
            { header: 'Code', key: 'materialCode' },
            { header: 'Batch', key: 'batchNumber' },
            { header: 'Returned Qty', accessor: (r) => `${r.returnedQty} ${r.unit}` },
            { header: 'Reason', key: 'reason' },
            { header: 'Return Date', accessor: (r) => formatDateTime(r.returnDate) },
            { header: 'Recorded By', key: 'recordedBy' },
            { header: 'Status', key: 'status' },
          ],
        }
    }
  }, [activeTab, inwardRecords, quarantineRecords, qcHandovers, inventoryItems, issues, returns])

  const statusOptions = useMemo(() => {
    const unique = new Set(
      baseReport.rows
        .map((r) => String(baseReport.getStatus(r) || '').trim())
        .filter((v) => v && v !== 'All')
    )
    return ['All', ...unique]
  }, [baseReport])

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return baseReport.rows.filter((row) => {
      if (statusFilter !== 'All' && baseReport.getStatus(row) !== statusFilter) return false
      const dk = dateKey(baseReport.getDate(row))
      if (dateFrom && dk < dateFrom) return false
      if (dateTo && dk > dateTo) return false
      if (!q) return true
      return Object.values(row)
        .filter((v) => typeof v === 'string' || typeof v === 'number')
        .some((v) => String(v).toLowerCase().includes(q))
    })
  }, [baseReport, search, statusFilter, dateFrom, dateTo])

  const handleTabChange = (tabId) => {
    setActiveTab(tabId)
    setStatusFilter('All')
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Warehouse"
        title="Warehouse Reports"
        subtitle="Filter, print, and export demonstration registers across all Warehouse workflows."
        actions={
          <>
            <Button variant="secondary" size="md" onClick={() => window.print()}>
              <Printer className="h-5 w-5" />
              Print
            </Button>
            <Button
              size="md"
              disabled={filteredRows.length === 0}
              onClick={() =>
                exportToCsv(baseReport.filename, baseReport.csvColumns, filteredRows)
              }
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
            className={`cursor-pointer rounded-xl border px-4 py-2.5 text-[13.5px] font-semibold transition-colors ${
              activeTab === tab.id
                ? 'border-blue-700 bg-blue-700 text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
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

        <div className="no-print grid grid-cols-1 gap-3 border-b border-slate-100 p-4 md:grid-cols-2 xl:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search records..."
              className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-4 pl-9 text-[13.5px] text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-[13.5px] text-slate-800 focus:border-blue-600 focus:outline-none"
            aria-label="Filter report status"
          >
            {statusOptions.map((st) => (
              <option key={st} value={st}>
                {st === 'All' ? 'All Statuses' : st}
              </option>
            ))}
          </select>

          <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap xl:col-span-2">
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="min-h-[40px] min-w-[140px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-[12.5px] text-slate-800"
              aria-label="From date"
            />
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="min-h-[40px] min-w-[140px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-[12.5px] text-slate-800"
              aria-label="To date"
            />
            {(search || statusFilter !== 'All' || dateFrom || dateTo) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearch('')
                  setStatusFilter('All')
                  setDateFrom('')
                  setDateTo('')
                }}
              >
                <X className="h-4.5 w-4.5" />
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
