import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Check,
  IdCard,
  LogIn,
  LogOut,
  Plus,
  Search,
  Send,
  X,
} from 'lucide-react'
import { Button } from '../../../components/common/Button'
import { Card } from '../../../components/common/Card'
import { DataTable } from '../../../components/common/DataTable'
import { PageHeader } from '../../../components/common/PageHeader'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { usePermission } from '../../../core/permissions/usePermission'
import { ENTRY_GATE_PERMISSIONS } from '../permissions'
import { DetailDrawerModal } from '../components/DetailDrawerModal'
import { GatePassPrintModal } from '../components/GatePassPrintModal'
import { RejectionModal } from '../components/RejectionModal'
import { VisitorFormModal } from '../components/VisitorFormModal'
import { useEntryGate } from '../hooks/useEntryGate'
import { useNow } from '../hooks/useNow'
import { VISITOR_STATUS, VISITOR_STATUS_TONE } from '../utils/constants'
import { formatDateTime, formatDuration, formatTimeOnly } from '../utils/formatters'

const QUICK_TABS = [
  { key: 'All', label: 'All' },
  { key: VISITOR_STATUS.PENDING, label: 'Waiting' },
  { key: VISITOR_STATUS.APPROVED, label: 'Approved' },
  { key: VISITOR_STATUS.INSIDE, label: 'Inside' },
  { key: VISITOR_STATUS.CHECKED_OUT, label: 'Exited' },
  { key: VISITOR_STATUS.DRAFT, label: 'Drafts' },
  { key: VISITOR_STATUS.REJECTED, label: 'Rejected' },
]

export function VisitorManagementPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { can } = usePermission()
  const canCreate = can(ENTRY_GATE_PERMISSIONS.CREATE)
  const canEdit = can(ENTRY_GATE_PERMISSIONS.EDIT)
  const canApprove = can(ENTRY_GATE_PERMISSIONS.APPROVE)
  const {
    visitors,
    gatePasses,
    createVisitor,
    updateVisitor,
    approveVisitor,
    rejectVisitor,
    generateVisitorPass,
    checkInVisitor,
    checkOutVisitor,
  } = useEntryGate()

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const nowMs = useNow()
  const [formOpen, setFormOpen] = useState(() => canCreate && searchParams.get('action') === 'new')
  const [editingVisitor, setEditingVisitor] = useState(null)
  const [detailVisitor, setDetailVisitor] = useState(null)
  const [rejectTarget, setRejectTarget] = useState(null)
  const [printPass, setPrintPass] = useState(null)

  useEffect(() => {
    if (searchParams.get('action') === 'new') {
      const next = new URLSearchParams(searchParams)
      next.delete('action')
      setSearchParams(next, { replace: true })
    }
  }, [searchParams, setSearchParams])

  const filteredVisitors = useMemo(() => {
    const q = search.trim().toLowerCase()
    return visitors.filter((v) => {
      if (statusFilter !== 'All' && v.status !== statusFilter) return false
      if (!q) return true
      return [v.id, v.name, v.company, v.hostName, v.department, v.mobile, v.passNumber]
        .filter(Boolean)
        .some((val) => val.toLowerCase().includes(q))
    })
  }, [visitors, search, statusFilter])

  const handleSave = (payload, submitForApproval) => {
    if (editingVisitor) {
      updateVisitor(editingVisitor.id, payload, submitForApproval)
    } else {
      createVisitor(payload, submitForApproval)
    }
    setEditingVisitor(null)
  }

  const handleOpenOrGeneratePass = (visitor) => {
    if (visitor.passNumber) {
      const existing = gatePasses.find((p) => p.passNumber === visitor.passNumber)
      if (existing) {
        setPrintPass(existing)
        return
      }
    }
    const created = generateVisitorPass(visitor.id)
    if (created) setPrintPass(created)
  }

  const columns = [
    {
      key: 'name',
      header: 'Visitor',
      render: (row) => (
        <div>
          <div className="text-[13.5px] font-bold text-slate-900">{row.name}</div>
          <div className="text-[13px] text-slate-600">
            {row.company} • {row.mobile}
          </div>
        </div>
      ),
    },
    {
      key: 'host',
      header: 'Meeting With',
      render: (row) => (
        <div>
          <div className="text-[13px] font-semibold text-slate-800">{row.hostName}</div>
          <div className="text-[13px] text-slate-600">{row.department}</div>
        </div>
      ),
    },
    {
      key: 'time',
      header: 'Time & Stay',
      render: (row) => (
        <div className="tabular-nums text-[13.5px] text-slate-700">
          {row.entryTime ? (
            <div className="font-semibold text-emerald-700">In: {formatTimeOnly(row.entryTime)}</div>
          ) : (
            <div>Logged: {formatTimeOnly(row.expectedArrival)}</div>
          )}
          {row.exitTime && (
            <div className="text-slate-600">Out: {formatTimeOnly(row.exitTime)}</div>
          )}
          {row.entryTime && (
            <div className="mt-0.5 text-[13px] font-bold text-blue-800">
              Stay: {formatDuration(row.entryTime, row.exitTime, nowMs)}
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <StatusBadge tone={VISITOR_STATUS_TONE[row.status] ?? 'neutral'} dot>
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
          {canEdit && row.status === VISITOR_STATUS.DRAFT && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => updateVisitor(row.id, {}, true)}
            >
              <Send className="h-4 w-4" />
              Submit
            </Button>
          )}

          {canApprove && row.status === VISITOR_STATUS.PENDING && (
            <>
              <Button
                variant="success"
                size="sm"
                onClick={() => approveVisitor(row.id)}
              >
                <Check className="h-4 w-4" />
                Approve
              </Button>
              <Button
                variant="danger-outline"
                size="sm"
                onClick={() => setRejectTarget(row)}
              >
                <X className="h-4 w-4" />
                Reject
              </Button>
            </>
          )}

          {row.status === VISITOR_STATUS.APPROVED && (
            <>
              {(row.passNumber || canEdit) && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => handleOpenOrGeneratePass(row)}
                >
                  <IdCard className="h-4 w-4 text-blue-700" />
                  {row.passNumber ? 'Print Pass' : 'Make Pass'}
                </Button>
              )}
              {canEdit && (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => checkInVisitor(row.id)}
                >
                  <LogIn className="h-4 w-4" />
                  Check In
                </Button>
              )}
            </>
          )}

          {canEdit && row.status === VISITOR_STATUS.INSIDE && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => checkOutVisitor(row.id)}
            >
              <LogOut className="h-4 w-4" />
              Check Out
            </Button>
          )}

          <Button
            variant="secondary"
            size="sm"
            onClick={() => setDetailVisitor(row)}
          >
            Details
          </Button>
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Entry Gate"
        title="Visitors"
        subtitle="Add visitors, record host approval, issue passes, and mark Check In / Check Out."
        actions={
          canCreate ? (
            <Button
              size="lg"
              onClick={() => {
                setEditingVisitor(null)
                setFormOpen(true)
              }}
            >
              <Plus className="h-5 w-5" />
              New Visitor
            </Button>
          ) : (
            <StatusBadge tone="neutral">Read-Only</StatusBadge>
          )
        }
      />

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4.5 w-4.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, company, phone, or host..."
              className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-4 pl-9 text-[13.5px] text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {QUICK_TABS.map((tab) => {
              const count =
                tab.key === 'All'
                  ? visitors.length
                  : visitors.filter((v) => v.status === tab.key).length
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setStatusFilter(tab.key)}
                  className={`cursor-pointer rounded-lg border px-3.5 py-2 text-[13px] font-semibold transition-colors ${
                    statusFilter === tab.key
                      ? 'border-blue-700 bg-blue-700 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {tab.label} ({count})
                </button>
              )
            })}
          </div>
        </div>

        <DataTable
          columns={columns}
          data={filteredVisitors}
          emptyTitle="No visitors found"
          emptyDescription="Tap New Visitor to log someone arriving at the gate."
        />
      </Card>

      <VisitorFormModal
        open={formOpen}
        onClose={() => {
          setFormOpen(false)
          setEditingVisitor(null)
        }}
        initialData={editingVisitor}
        onSave={handleSave}
      />

      <RejectionModal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title={`Reject Visitor — ${rejectTarget?.name ?? ''}`}
        onConfirm={(reason) => rejectVisitor(rejectTarget.id, reason)}
      />

      <GatePassPrintModal
        open={Boolean(printPass)}
        onClose={() => setPrintPass(null)}
        pass={printPass}
      />

      <DetailDrawerModal
        open={Boolean(detailVisitor)}
        onClose={() => setDetailVisitor(null)}
        title={detailVisitor?.name}
        subtitle={`Visitor ID: ${detailVisitor?.id ?? ''}`}
        badge={detailVisitor?.status}
        badgeTone={VISITOR_STATUS_TONE[detailVisitor?.status] ?? 'neutral'}
        footerActions={
          detailVisitor && (
            <>
              {canEdit &&
                (detailVisitor.status === VISITOR_STATUS.DRAFT ||
                  detailVisitor.status === VISITOR_STATUS.PENDING ||
                  detailVisitor.status === VISITOR_STATUS.REJECTED) && (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setEditingVisitor(detailVisitor)
                    setDetailVisitor(null)
                    setFormOpen(true)
                  }}
                >
                  Edit Details
                </Button>
              )}
              {detailVisitor.passNumber && (
                <Button
                  variant="primary"
                  onClick={() => {
                    const v = detailVisitor
                    setDetailVisitor(null)
                    handleOpenOrGeneratePass(v)
                  }}
                >
                  <IdCard className="h-4 w-4" />
                  Print Pass
                </Button>
              )}
            </>
          )
        }
        fields={
          detailVisitor
            ? [
                { label: 'Company / Agency', value: detailVisitor.company },
                { label: 'Mobile Number', value: detailVisitor.mobile },
                { label: 'ID Proof (Demo)', value: detailVisitor.idReference },
                { label: 'Agency Cross-Verified', value: detailVisitor.agencyVerified ? 'Yes' : 'Not recorded' },
                { label: 'Gate Pass No.', value: detailVisitor.passNumber || 'Not issued yet' },
                { label: 'Department', value: detailVisitor.department },
                { label: 'Host Name', value: detailVisitor.hostName },
                { label: 'Expected Arrival', value: formatDateTime(detailVisitor.expectedArrival) },
                { label: 'Vehicle', value: detailVisitor.vehicleDetails || 'None' },
                { label: 'Entry Time', value: formatDateTime(detailVisitor.entryTime) },
                { label: 'Exit Time', value: formatDateTime(detailVisitor.exitTime) },
                {
                  label: 'Duration of Stay',
                  value: formatDuration(detailVisitor.entryTime, detailVisitor.exitTime, nowMs),
                },
                { label: 'Reason for Visit', value: detailVisitor.purpose, fullWidth: true },
                { label: 'Notes', value: detailVisitor.remarks || '—', fullWidth: true },
              ]
            : []
        }
        extraContent={
          detailVisitor?.rejectionReason && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-[13px] text-rose-900">
              <div className="text-[12px] font-bold tracking-wide text-rose-700 uppercase">
                Rejection Reason
              </div>
              <p className="mt-1">{detailVisitor.rejectionReason}</p>
            </div>
          )
        }
      />
    </div>
  )
}
