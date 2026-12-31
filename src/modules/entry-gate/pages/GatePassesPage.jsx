import { useMemo, useState } from 'react'
import { Check, LogIn, LogOut, Plus, Printer, Search, X } from 'lucide-react'
import { Button } from '../../../components/common/Button'
import { Card } from '../../../components/common/Card'
import { DataTable } from '../../../components/common/DataTable'
import { PageHeader } from '../../../components/common/PageHeader'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { usePermission } from '../../../core/permissions/usePermission'
import { ENTRY_GATE_PERMISSIONS } from '../permissions'
import { GatePassFormModal } from '../components/GatePassFormModal'
import { GatePassPrintModal } from '../components/GatePassPrintModal'
import { RejectionModal } from '../components/RejectionModal'
import { useEntryGate } from '../hooks/useEntryGate'
import {
  GATE_PASS_STATUS,
  GATE_PASS_STATUS_TONE,
  GATE_PASS_TYPES,
} from '../utils/constants'
import { formatTimeOnly } from '../utils/formatters'

export function GatePassesPage() {
  const { can } = usePermission()
  const canCreate = can(ENTRY_GATE_PERMISSIONS.CREATE)
  const canEdit = can(ENTRY_GATE_PERMISSIONS.EDIT)
  const canApprove = can(ENTRY_GATE_PERMISSIONS.APPROVE)
  const {
    gatePasses,
    createGatePass,
    approveGatePass,
    rejectGatePass,
    markGatePassMovement,
    markVendorHandedOff,
  } = useEntryGate()

  const [typeFilter, setTypeFilter] = useState('All')
  const [search, setSearch] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [printPass, setPrintPass] = useState(null)
  const [rejectTarget, setRejectTarget] = useState(null)

  const filteredPasses = useMemo(() => {
    const q = search.trim().toLowerCase()
    return gatePasses.filter((p) => {
      if (typeFilter !== 'All' && p.passType !== typeFilter) return false
      if (!q) return true
      return [p.passNumber, p.personName, p.organization, p.department, p.hostName, p.purpose]
        .filter(Boolean)
        .some((val) => val.toLowerCase().includes(q))
    })
  }, [gatePasses, typeFilter, search])

  const columns = [
    {
      key: 'passNumber',
      header: 'Pass No.',
      render: (row) => (
        <div>
          <div className="font-mono text-[13px] font-bold text-blue-800">
            {row.passNumber}
          </div>
          <div className="text-[13px] text-slate-600">{row.passType} Pass</div>
        </div>
      ),
    },
    {
      key: 'person',
      header: 'Name & Company',
      render: (row) => (
        <div>
          <div className="text-[13.5px] font-bold text-slate-900">{row.personName}</div>
          <div className="text-[13px] text-slate-600">
            {row.organization} • Host: {row.hostName}
          </div>
        </div>
      ),
    },
    {
      key: 'times',
      header: 'Time',
      render: (row) => (
        <div className="tabular-nums text-[13.5px] text-slate-700">
          <div>In: {formatTimeOnly(row.entryTime)}</div>
          <div>Out: {formatTimeOnly(row.exitTime)}</div>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <StatusBadge tone={GATE_PASS_STATUS_TONE[row.status] ?? 'neutral'} dot>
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
          <Button variant="secondary" size="sm" onClick={() => setPrintPass(row)}>
            <Printer className="h-4 w-4 text-blue-700" />
            Print
          </Button>

          {canApprove && row.status === GATE_PASS_STATUS.PENDING && (
            <>
              <Button variant="success" size="sm" onClick={() => approveGatePass(row.passNumber)}>
                <Check className="h-4 w-4" />
                Approve
              </Button>
              <Button variant="danger-outline" size="sm" onClick={() => setRejectTarget(row)}>
                <X className="h-4 w-4" />
                Reject
              </Button>
            </>
          )}

          {canEdit && row.status === GATE_PASS_STATUS.APPROVED && (
            <Button variant="primary" size="sm" onClick={() => markGatePassMovement(row.passNumber, 'in')}>
              <LogIn className="h-4 w-4" />
              Check In
            </Button>
          )}

          {canEdit && row.status === GATE_PASS_STATUS.ACTIVE && (
            <>
              {row.passType === 'Vendor' && !row.handedOffAt && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => markVendorHandedOff(row.passNumber)}
                >
                  Handed to Host
                </Button>
              )}
              <Button variant="primary" size="sm" onClick={() => markGatePassMovement(row.passNumber, 'out')}>
                <LogOut className="h-4 w-4" />
                Check Out
              </Button>
            </>
          )}
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Entry Gate"
        title="Gate Passes"
        subtitle="Create, approve, check in/out, and print passes for Visitors, Vendors, and Staff."
        actions={
          canCreate ? (
            <Button size="lg" onClick={() => setFormOpen(true)}>
              <Plus className="h-5 w-5" />
              New Gate Pass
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
              placeholder="Search pass number, name, or host..."
              className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-4 pl-9 text-[13.5px] text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {['All', ...GATE_PASS_TYPES].map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setTypeFilter(type)}
                className={`cursor-pointer rounded-lg border px-4 py-2 text-[13.5px] font-semibold transition-colors ${
                  typeFilter === type
                    ? 'border-blue-700 bg-blue-700 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {type}
              </button>
            ))}
          </div>
        </div>

        <DataTable columns={columns} data={filteredPasses} />
      </Card>

      <GatePassFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSave={createGatePass}
      />

      <GatePassPrintModal
        open={Boolean(printPass)}
        onClose={() => setPrintPass(null)}
        pass={printPass}
      />

      <RejectionModal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title={`Reject Pass — ${rejectTarget?.passNumber ?? ''}`}
        onConfirm={(reason) => rejectGatePass(rejectTarget.passNumber, reason)}
      />
    </div>
  )
}
