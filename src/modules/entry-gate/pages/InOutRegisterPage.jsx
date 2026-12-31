import { useMemo, useState } from 'react'
import { Download, Search, X } from 'lucide-react'
import { Button } from '../../../components/common/Button'
import { Card } from '../../../components/common/Card'
import { DataTable } from '../../../components/common/DataTable'
import { PageHeader } from '../../../components/common/PageHeader'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { DetailDrawerModal } from '../components/DetailDrawerModal'
import { useEntryGate } from '../hooks/useEntryGate'
import { useNow } from '../hooks/useNow'
import { exportToCsv, formatDateTime, formatDuration, formatTimeOnly } from '../utils/formatters'

const MOVEMENT_TYPES = [
  'All',
  'Visitor',
  'Employee',
  'Vehicle',
  'Material - Incoming',
  'Material - Outgoing',
]

function getLocalDateKey(isoString) {
  if (!isoString) return ''
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return ''
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`
}

export function InOutRegisterPage() {
  const { visitors, vehicles, materials, gatePasses } = useEntryGate()

  const [search, setSearch] = useState('')
  const [movementType, setMovementType] = useState('All')
  const nowMs = useNow()
  const [statusFilter, setStatusFilter] = useState('All')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [selectedRecord, setSelectedRecord] = useState(null)

  const unifiedEntries = useMemo(() => {
    const visitorEntries = visitors.map((v) => ({
      id: v.id,
      movementType: 'Visitor',
      subject: v.name,
      organization: v.company,
      reference: v.passNumber || v.idReference,
      purpose: v.purpose,
      entryTime: v.entryTime || v.expectedArrival,
      exitTime: v.exitTime,
      duration: v.entryTime ? formatDuration(v.entryTime, v.exitTime, nowMs) : '—',
      timestamp: v.entryTime || v.expectedArrival || v.createdAt,
      status: v.status,
      tone:
        v.status === 'Inside Premises'
          ? 'success'
          : v.status === 'Rejected'
          ? 'danger'
          : v.status === 'Pending Host Approval'
          ? 'warning'
          : 'info',
      details: [
        { label: 'Record ID', value: v.id },
        { label: 'Department', value: v.department },
        { label: 'Host', value: v.hostName },
        { label: 'Mobile', value: v.mobile },
        { label: 'Vehicle', value: v.vehicleDetails || 'None' },
        { label: 'Gate Pass', value: v.passNumber || 'Not issued' },
        { label: 'Notes', value: v.remarks || '—', fullWidth: true },
      ],
    }))

    const employeeEntries = gatePasses
      .filter((p) => p.passType === 'Employee')
      .map((p) => ({
        id: p.passNumber,
        movementType: 'Employee',
        subject: p.personName,
        organization: p.department,
        reference: p.passNumber,
        purpose: p.purpose,
        entryTime: p.entryTime,
        exitTime: p.exitTime,
        timestamp: p.exitTime || p.entryTime || p.issuedAt,
        status: p.status,
        tone: p.status === 'Checked In' ? 'success' : p.status === 'Rejected' ? 'danger' : 'neutral',
        details: [
          { label: 'Pass Number', value: p.passNumber },
          { label: 'Approved By', value: p.hostName },
          { label: 'Department', value: p.department },
          { label: 'Issued At', value: formatDateTime(p.issuedAt) },
          { label: 'Notes', value: p.remarks || '—', fullWidth: true },
        ],
      }))

    const vehicleEntries = vehicles.map((v) => ({
      id: v.id,
      movementType: 'Vehicle',
      subject: `${v.registrationNumber} (${v.driverName})`,
      organization: v.company,
      reference: v.direction,
      purpose: v.purpose,
      entryTime: v.arrivalTime,
      exitTime: v.departureTime,
      duration: formatDuration(v.arrivalTime, v.departureTime, nowMs),
      timestamp: v.arrivalTime || v.createdAt,
      status: v.status,
      tone:
        v.status === 'Inside Premises'
          ? 'success'
          : v.status === 'Pending Inspection'
          ? 'warning'
          : 'info',
      details: [
        { label: 'Vehicle ID', value: v.id },
        { label: 'Vehicle Type', value: v.vehicleType },
        { label: 'Direction', value: v.direction },
        { label: 'Driver Mobile', value: v.driverMobile },
        { label: 'Checked By', value: v.inspectedBy || 'Pending' },
        { label: 'Notes', value: v.inspectionRemarks || '—', fullWidth: true },
      ],
    }))

    const materialEntries = materials.map((m) => ({
      id: m.id,
      movementType:
        m.direction === 'Incoming' ? 'Material - Incoming' : 'Material - Outgoing',
      subject: m.materialDescription,
      organization: m.direction === 'Incoming' ? m.supplierName : m.customerName,
      reference: m.direction === 'Incoming' ? m.poNumber : m.dispatchRef,
      purpose:
        m.direction === 'Incoming'
          ? m.packageCount
          : `${m.batchNumber ? `Batch ${m.batchNumber} • ` : ''}QA: ${m.qaStatus}`,
      entryTime: m.arrivalTime,
      exitTime: m.departureTime,
      timestamp: m.arrivalTime || m.createdAt,
      status: m.status,
      tone:
        m.qaStatus === 'Rejected'
          ? 'danger'
          : m.qaStatus === 'Pending'
          ? 'warning'
          : m.status.includes('Dispatched') || m.status.includes('Inside')
          ? 'success'
          : 'info',
      details: [
        { label: 'Movement ID', value: m.id },
        { label: 'Category', value: m.category },
        { label: 'Vehicle No.', value: m.vehicleNumber },
        { label: 'Driver', value: m.driverDetails },
        { label: 'QA Status', value: m.qaStatus },
        { label: 'Notes', value: m.remarks || '—', fullWidth: true },
      ],
    }))

    return [...visitorEntries, ...employeeEntries, ...vehicleEntries, ...materialEntries].sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    )
  }, [visitors, vehicles, materials, gatePasses, nowMs])

  const statusOptions = useMemo(() => {
    const unique = new Set(
      unifiedEntries
        .map((item) => String(item.status || '').trim())
        .filter((status) => status && status !== 'All')
    )
    return ['All', ...unique]
  }, [unifiedEntries])

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase()
    return unifiedEntries.filter((item) => {
      if (movementType !== 'All' && item.movementType !== movementType) return false
      if (statusFilter !== 'All' && item.status !== statusFilter) return false
      const itemDate = getLocalDateKey(item.timestamp)
      if (dateFrom && itemDate < dateFrom) return false
      if (dateTo && itemDate > dateTo) return false
      if (!q) return true
      return [item.id, item.subject, item.organization, item.reference, item.purpose, item.status]
        .filter(Boolean)
        .some((val) => val.toLowerCase().includes(q))
    })
  }, [unifiedEntries, movementType, statusFilter, dateFrom, dateTo, search])

  const handleExport = () => {
    exportToCsv(
      `bills-biotech-inout-register-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        { header: 'Record ID', key: 'id' },
        { header: 'Type', key: 'movementType' },
        { header: 'Subject', key: 'subject' },
        { header: 'Company / Dept', key: 'organization' },
        { header: 'Reference', key: 'reference' },
        { header: 'Details', key: 'purpose' },
        { header: 'Entry Time', accessor: (r) => formatDateTime(r.entryTime) },
        { header: 'Exit Time', accessor: (r) => formatDateTime(r.exitTime) },
        { header: 'Duration of Stay', accessor: (r) => r.duration || '—' },
        { header: 'Status', key: 'status' },
      ],
      filteredEntries
    )
  }

  const hasFilters =
    Boolean(search) ||
    movementType !== 'All' ||
    statusFilter !== 'All' ||
    Boolean(dateFrom) ||
    Boolean(dateTo)

  const columns = [
    {
      key: 'type',
      header: 'Type',
      render: (row) => <StatusBadge tone="neutral">{row.movementType}</StatusBadge>,
    },
    {
      key: 'subject',
      header: 'Name / Vehicle / Material',
      render: (row) => (
        <div>
          <div className="text-[13px] font-bold text-slate-900">{row.subject}</div>
          <div className="text-[13px] text-slate-600">
            {row.organization} • {row.reference}
          </div>
        </div>
      ),
    },
    {
      key: 'times',
      header: 'Time & Stay',
      render: (row) => (
        <div className="tabular-nums text-[13.5px] text-slate-700">
          <div>In: {formatTimeOnly(row.entryTime)}</div>
          <div>Out: {formatTimeOnly(row.exitTime)}</div>
          {row.duration && row.duration !== '—' && (
            <div className="mt-0.5 text-[13px] font-bold text-blue-800">
              Stay: {row.duration}
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <StatusBadge tone={row.tone} dot>
          {row.status}
        </StatusBadge>
      ),
    },
    {
      key: 'actions',
      header: 'View',
      align: 'right',
      render: (row) => (
        <Button variant="secondary" size="sm" onClick={() => setSelectedRecord(row)}>
          Details
        </Button>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Entry Gate"
        title="In / Out Register"
        subtitle="One combined log of all visitors, staff, vehicles, and materials."
        actions={
          <Button
            variant="secondary"
            size="lg"
            onClick={handleExport}
            disabled={filteredEntries.length === 0}
          >
            <Download className="h-5 w-5" />
            Export CSV ({filteredEntries.length})
          </Button>
        }
      />

      <Card className="overflow-hidden">
        <div className="space-y-3 border-b border-slate-100 p-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
            <div className="relative xl:col-span-2">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4.5 w-4.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, vehicle, PO, or batch..."
                className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-4 pl-9 text-[13.5px] text-slate-900 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 focus:outline-none"
              />
            </div>

            <select
              value={movementType}
              onChange={(e) => setMovementType(e.target.value)}
              className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-[13px] text-slate-800 focus:border-blue-600 focus:outline-none"
              aria-label="Filter by type"
            >
              {MOVEMENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t === 'All' ? 'All Types' : t}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-[13px] text-slate-800 focus:border-blue-600 focus:outline-none"
              aria-label="Filter by status"
            >
              {statusOptions.map((st) => (
                <option key={st} value={st}>
                  {st === 'All' ? 'All Statuses' : st}
                </option>
              ))}
            </select>

            <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="min-h-[40px] min-w-[130px] flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2.5 text-[13.5px] text-slate-800 focus:border-blue-600 focus:outline-none"
                aria-label="From date"
              />
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="min-h-[40px] min-w-[130px] flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2.5 text-[13.5px] text-slate-800 focus:border-blue-600 focus:outline-none"
                aria-label="To date"
              />
            </div>
          </div>

          {hasFilters && (
            <div className="flex items-center justify-between text-[13px] text-slate-600">
              <span>Showing {filteredEntries.length} of {unifiedEntries.length} entries</span>
              <button
                type="button"
                onClick={() => {
                  setSearch('')
                  setMovementType('All')
                  setStatusFilter('All')
                  setDateFrom('')
                  setDateTo('')
                }}
                className="inline-flex cursor-pointer items-center gap-1 font-semibold text-blue-700 hover:text-blue-800"
              >
                <X className="h-4 w-4" />
                Clear filters
              </button>
            </div>
          )}
        </div>

        <DataTable columns={columns} data={filteredEntries} />
      </Card>

      <DetailDrawerModal
        open={Boolean(selectedRecord)}
        onClose={() => setSelectedRecord(null)}
        title={selectedRecord?.subject}
        subtitle={`${selectedRecord?.movementType ?? ''} • ${selectedRecord?.id ?? ''}`}
        badge={selectedRecord?.status}
        badgeTone={selectedRecord?.tone ?? 'neutral'}
        fields={
          selectedRecord
            ? [
                { label: 'Company / Dept', value: selectedRecord.organization },
                { label: 'Reference', value: selectedRecord.reference },
                { label: 'Entry Time', value: formatDateTime(selectedRecord.entryTime) },
                { label: 'Exit Time', value: formatDateTime(selectedRecord.exitTime) },
                ...(selectedRecord.duration
                  ? [{ label: 'Duration of Stay', value: selectedRecord.duration }]
                  : []),
                ...(selectedRecord.details || []),
              ]
            : []
        }
      />
    </div>
  )
}
