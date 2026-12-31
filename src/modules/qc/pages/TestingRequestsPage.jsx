import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, Download, RefreshCw, Search, TestTube2, X } from 'lucide-react'
import { Button } from '../../../components/common/Button'
import { Card, CardHeader } from '../../../components/common/Card'
import { DataTable } from '../../../components/common/DataTable'
import { PageHeader } from '../../../components/common/PageHeader'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { usePermission } from '../../../core/permissions/usePermission'
import { QcDetailModal } from '../components/QcDetailModal'
import { QcReasonModal } from '../components/QcReasonModal'
import { SamplingFormModal } from '../components/SamplingFormModal'
import { useQc } from '../hooks/useQc'
import { QC_PERMISSIONS } from '../permissions'
import { REQUEST_STATUS, REQUEST_STATUS_TONE, SAMPLE_SOURCES } from '../utils/constants'
import { formatDateTime } from '../utils/formatters'
import { getDueStatus } from '../utils/qcRules'

export function TestingRequestsPage() {
  const navigate = useNavigate()
  const { can } = usePermission()
  const canManage = can(QC_PERMISSIONS.MANAGE_REQUESTS)
  const canSample = can(QC_PERMISSIONS.SAMPLING)

  const {
    incomingWarehouseRequests,
    testingRequests,
    samples,
    refreshWarehouseHandovers,
    importWarehouseRequest,
    acceptTestingRequest,
    rejectTestingRequest,
    scheduleSampling,
  } = useQc()

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [detailTarget, setDetailTarget] = useState(null)
  const [rejectTarget, setRejectTarget] = useState(null)
  const [samplingTarget, setSamplingTarget] = useState(null)

  useEffect(() => {
    refreshWarehouseHandovers()
  }, [refreshWarehouseHandovers])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return testingRequests.filter((r) => {
      if (statusFilter !== 'All' && r.status !== statusFilter) return false
      if (!q) return true
      return [r.id, r.arNumber, r.warehouseHandoverId, r.inwardId, r.materialName, r.materialCode, r.batchNumber, r.supplierName]
        .filter(Boolean)
        .some((v) => v.toLowerCase().includes(q))
    })
  }, [testingRequests, search, statusFilter])

  const incomingColumns = [
    {
      key: 'ref',
      header: 'A.R. Number',
      render: (row) => (
        <div className="font-mono text-[13.5px] font-bold text-blue-800">
          {row.arNumber || 'Pending in Warehouse'}
        </div>
      ),
    },
    {
      key: 'mat',
      header: 'Material & Supplier',
      render: (row) => (
        <div>
          <div className="text-[14px] font-bold text-slate-950">{row.materialName}</div>
          <div className="text-[13px] text-slate-700">
            {row.supplierName}{row.batchNumber ? ` • Batch ${row.batchNumber}` : ''}
          </div>
        </div>
      ),
    },
    {
      key: 'qty',
      header: 'Supplier & Qty',
      render: (row) => (
        <div>
          <div className="text-[13.5px] font-medium text-slate-900">{row.supplierName}</div>
          <div className="tabular-nums text-[12.5px] font-semibold text-slate-700">
            {row.receivedQty} {row.unit}
          </div>
        </div>
      ),
    },
    {
      key: 'action',
      header: 'Action',
      align: 'right',
      render: (row) =>
        canManage ? (
          <Button size="sm" onClick={() => importWarehouseRequest(row)}>
            <Download className="h-4.5 w-4.5" />
            Receive in QC
          </Button>
        ) : (
          <StatusBadge tone="neutral">Read-Only</StatusBadge>
        ),
    },
  ]

  const requestColumns = [
    {
      key: 'id',
      header: 'A.R. Number',
      render: (row) => (
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[13.5px] font-bold text-blue-800">
            {row.arNumber || 'Pending'}
          </span>
          {row.isFollowUp && <StatusBadge tone="indigo">Follow-Up</StatusBadge>}
        </div>
      ),
    },
    {
      key: 'material',
      header: 'Material & Supplier',
      render: (row) => (
        <div>
          <div className="text-[14px] font-bold text-slate-950">{row.materialName}</div>
          <div className="text-[13px] text-slate-700">
            {row.supplierName}{row.batchNumber ? ` • Batch ${row.batchNumber}` : ''}
          </div>
        </div>
      ),
    },
    {
      key: 'qty',
      header: 'Qty',
      render: (row) => (
        <span className="tabular-nums text-[14px] font-bold text-slate-950">
          {row.receivedQty} {row.unit}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status / Due',
      render: (row) => {
        const due = getDueStatus(row.dueDate, row.status)
        return (
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusBadge tone={REQUEST_STATUS_TONE[row.status] ?? 'neutral'} dot>
              {row.status}
            </StatusBadge>
            <StatusBadge tone={due.tone}>{due.label}</StatusBadge>
          </div>
        )
      },
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (row) => {
        const hasSample = samples.some((s) => s.qcRequestId === row.id)
        return (
          <div className="flex flex-wrap items-center justify-end gap-2">
            {canManage && row.status === REQUEST_STATUS.PENDING && (
              <>
                <Button variant="success" size="sm" onClick={() => acceptTestingRequest(row.id)}>
                  <Check className="h-4.5 w-4.5" />
                  Accept
                </Button>
                <Button variant="danger-outline" size="sm" onClick={() => setRejectTarget(row)}>
                  <X className="h-4.5 w-4.5" />
                  Reject
                </Button>
              </>
            )}
            {canSample && row.status === REQUEST_STATUS.ACCEPTED && !hasSample && (
              <Button variant="primary" size="sm" onClick={() => setSamplingTarget(row)}>
                <TestTube2 className="h-4.5 w-4.5" />
                Schedule Sampling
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
        eyebrow="Quality Control (QC)"
        title="Testing Requests"
        subtitle="Receive Warehouse handover requests, accept or reject with reason, and schedule sampling. Duplicates are blocked."
        actions={
          <Button variant="secondary" size="md" onClick={refreshWarehouseHandovers}>
            <RefreshCw className="h-5 w-5" />
            Refresh from Warehouse
          </Button>
        }
      />

      <Card className="overflow-hidden border-amber-300">
        <CardHeader
          title={`Incoming Warehouse Handovers (${incomingWarehouseRequests.length})`}
          subtitle="Requests sent by Warehouse awaiting QC intake."
          className="bg-amber-50/60"
        />
        <DataTable
          columns={incomingColumns}
          data={incomingWarehouseRequests}
          keyExtractor={(r) => r.warehouseHandoverId}
          emptyTitle="No new Warehouse handovers"
          emptyDescription="Send a quarantined batch to QC from Warehouse > QC Handover to see it here."
        />
      </Card>

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search QC ref, Warehouse ref, batch..."
              className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-4 pl-9 text-[14px] text-slate-950 focus:border-blue-700 focus:outline-none"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-[14px] text-slate-900 focus:border-blue-700 focus:outline-none"
            aria-label="Filter request status"
          >
            <option value="All">All Statuses</option>
            {Object.values(REQUEST_STATUS).map((st) => (
              <option key={st} value={st}>{st}</option>
            ))}
          </select>
        </div>

        <DataTable columns={requestColumns} data={filtered} />
      </Card>

      <SamplingFormModal
        open={Boolean(samplingTarget)}
        onClose={() => setSamplingTarget(null)}
        request={samplingTarget}
        onSave={(reqId, payload) => {
          const smp = scheduleSampling(reqId, payload)
          if (smp) navigate('/qc/sampling')
        }}
      />

      <QcReasonModal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title={`Reject Request — ${rejectTarget?.id ?? ''}`}
        subtitle="A mandatory reason is required and will notify Warehouse."
        label="Rejection Reason"
        confirmLabel="Confirm Rejection"
        onConfirm={(reason) => rejectTestingRequest(rejectTarget.id, reason)}
      />

      <QcDetailModal
        open={Boolean(detailTarget)}
        onClose={() => setDetailTarget(null)}
        title={detailTarget?.id}
        subtitle={`Testing Request • ${detailTarget?.materialName ?? ''}`}
        badge={detailTarget?.status}
        badgeTone={REQUEST_STATUS_TONE[detailTarget?.status] ?? 'neutral'}
        fields={
          detailTarget
            ? [
                { label: 'Warehouse Handover Ref', value: detailTarget.warehouseHandoverId },
                { label: 'Warehouse Inward Ref', value: detailTarget.inwardId },
                { label: 'Sample Source', value: detailTarget.sourceType || SAMPLE_SOURCES.WAREHOUSE_INCOMING },
                { label: 'A.R. Number (Warehouse)', value: detailTarget.arNumber || 'Pending in Warehouse' },
                { label: 'Batch Number', value: detailTarget.batchNumber || 'Pending Production' },
                {
                  label: 'Due Date / Status',
                  value: `${formatDateTime(detailTarget.dueDate)} (${getDueStatus(detailTarget.dueDate, detailTarget.status).label})`,
                },
                { label: 'Retest Attempt', value: `${detailTarget.retestAttempt ?? 0} / 2` },
                { label: 'Material Code', value: detailTarget.materialCode },
                { label: 'Batch / Lot No.', value: detailTarget.batchNumber },
                { label: 'Supplier', value: detailTarget.supplierName },
                { label: 'PO Number', value: detailTarget.poNumber },
                { label: 'Received Quantity', value: `${detailTarget.receivedQty} ${detailTarget.unit}` },
                { label: 'Requested By', value: detailTarget.requestedBy },
                { label: 'Request Date', value: formatDateTime(detailTarget.requestDate) },
                { label: 'Accepted By', value: detailTarget.acceptedBy || 'Pending' },
                ...(detailTarget.parentRequestId
                  ? [{ label: 'Parent Request (Follow-Up)', value: detailTarget.parentRequestId }]
                  : []),
                { label: 'Remarks', value: detailTarget.remarks || '—', fullWidth: true },
              ]
            : []
        }
        extraContent={
          detailTarget?.requestRejectionReason && (
            <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-[13.5px] text-rose-950">
              <div className="text-[12px] font-bold tracking-wide text-rose-800 uppercase">
                Request Rejection Reason
              </div>
              <p className="mt-1">{detailTarget.requestRejectionReason}</p>
            </div>
          )
        }
      />
    </div>
  )
}
