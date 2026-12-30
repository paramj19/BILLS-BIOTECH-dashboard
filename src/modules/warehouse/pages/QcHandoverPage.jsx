import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Info, Plus, RefreshCw } from 'lucide-react'
import { Button } from '../../../components/common/Button'
import { Card, CardHeader } from '../../../components/common/Card'
import { DataTable } from '../../../components/common/DataTable'
import { Modal } from '../../../components/common/Modal'
import { PageHeader } from '../../../components/common/PageHeader'
import { Select } from '../../../components/common/Select'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { Textarea } from '../../../components/common/Textarea'
import { usePermission } from '../../../core/permissions/usePermission'
import { QC_PERMISSIONS } from '../../qc/permissions'
import { WarehouseDetailModal } from '../components/WarehouseDetailModal'
import { useWarehouse } from '../hooks/useWarehouse'
import { WAREHOUSE_PERMISSIONS } from '../permissions'
import { QC_HANDOVER_STATUS, QC_HANDOVER_STATUS_TONE, QUARANTINE_STATUS } from '../utils/constants'
import { formatDateTime } from '../utils/formatters'

function NewHandoverForm({ eligibleLots, onClose, onCreate }) {
  const [lotId, setLotId] = useState(() => eligibleLots[0]?.id || '')
  const [remarks, setRemarks] = useState('')

  const handleSubmit = (event) => {
    event.preventDefault()
    if (!lotId) return
    onCreate(lotId, remarks)
    onClose()
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Send Material to QC"
      subtitle="Submit a quarantined batch to the Quality Control module for sampling & testing."
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          {eligibleLots.length > 0 && (
            <Button type="submit" form="qc-handover-form">
              Send Handover Request
            </Button>
          )}
        </>
      }
    >
      {eligibleLots.length === 0 ? (
        <p className="text-[17px] text-slate-700">
          All quarantined lots already have an active QC handover request.
        </p>
      ) : (
        <form id="qc-handover-form" onSubmit={handleSubmit} className="space-y-4">
          <Select
            id="qch-lot"
            label="Quarantined Material & Batch"
            required
            value={lotId}
            onChange={(e) => setLotId(e.target.value)}
            options={eligibleLots.map((lot) => ({
              value: lot.id,
              label: `${lot.materialName} — ${lot.batchNumber} (${lot.receivedQty} ${lot.unit})`,
            }))}
          />
          <Textarea
            id="qch-remarks"
            label="Remarks (Optional)"
            rows={3}
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            placeholder="Sampling instructions or priority note..."
          />
        </form>
      )}
    </Modal>
  )
}

function NewHandoverModal({ open, onClose, eligibleLots, onCreate }) {
  if (!open) return null
  return (
    <NewHandoverForm
      key={eligibleLots.map((l) => l.id).join(',') || 'empty'}
      eligibleLots={eligibleLots}
      onClose={onClose}
      onCreate={onCreate}
    />
  )
}

export function QcHandoverPage() {
  const {
    quarantineRecords,
    qcHandovers,
    createQcHandover,
    refreshFromStorage,
  } = useWarehouse()
  const { can } = usePermission()
  const canOpenQc = can(QC_PERMISSIONS.VIEW)
  const canSendToQc = can(WAREHOUSE_PERMISSIONS.MANAGE_QUARANTINE)

  const [newOpen, setNewOpen] = useState(false)
  const [detailTarget, setDetailTarget] = useState(null)

  useEffect(() => {
    refreshFromStorage()
  }, [refreshFromStorage])

  const eligibleLots = quarantineRecords.filter(
    (lot) =>
      (lot.qcStatus === QUARANTINE_STATUS.QUARANTINED ||
        lot.qcStatus === QUARANTINE_STATUS.FURTHER_TESTING) &&
      !qcHandovers.some(
        (h) =>
          h.quarantineId === lot.id &&
          h.status !== QC_HANDOVER_STATUS.QC_REJECTED &&
          h.status !== QC_HANDOVER_STATUS.REQUEST_REJECTED
      )
  )

  const columns = [
    {
      key: 'id',
      header: 'A.R. Number',
      render: (row) => (
        <div className="font-mono text-[16px] font-bold text-blue-800">
          {row.arNumber || 'Pending Confirmation'}
        </div>
      ),
    },
    {
      key: 'material',
      header: 'Material & Supplier',
      render: (row) => (
        <div>
          <div className="text-[17px] font-bold text-slate-950">{row.materialName}</div>
          <div className="text-[15.5px] text-slate-700">
            {row.supplierName}{row.batchNumber ? ` • Batch ${row.batchNumber}` : ''}
          </div>
        </div>
      ),
    },
    {
      key: 'qty',
      header: 'Quantity',
      render: (row) => (
        <span className="tabular-nums text-[17px] font-bold text-slate-950">
          {row.quantity} {row.unit}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Live QC Status',
      render: (row) => (
        <StatusBadge tone={QC_HANDOVER_STATUS_TONE[row.status] ?? 'neutral'} dot>
          {row.status}
        </StatusBadge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (row) => (
        <Button variant="secondary" size="sm" onClick={() => setDetailTarget(row)}>
          Details
        </Button>
      ),
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Warehouse → QC"
        title="QC Handover"
        subtitle="Submit quarantined batches to the Quality Control module and track live QC outcomes."
        actions={
          <>
            <Button variant="secondary" size="md" onClick={refreshFromStorage}>
              <RefreshCw className="h-5 w-5" />
              Refresh Status
            </Button>
            {canSendToQc && (
              <Button size="md" onClick={() => setNewOpen(true)} disabled={eligibleLots.length === 0}>
                <Plus className="h-5 w-5" />
                Send to QC
              </Button>
            )}
          </>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-300 bg-blue-50 px-5 py-4 text-[16px] text-blue-950">
        <div className="flex items-start gap-3">
          <Info className="mt-0.5 h-5.5 w-5.5 shrink-0 text-blue-700" />
          <span>
            <strong>Quality Separation:</strong> Warehouse cannot approve material quality directly — sampling, testing, and QC decisions are performed in <strong>Quality Control (QC)</strong>.
          </span>
        </div>
        {canOpenQc && (
          <Link
            to="/qc/requests"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-[15.5px] font-semibold text-white hover:bg-blue-800"
          >
            Open QC Requests
            <ArrowRight className="h-4.5 w-4.5" />
          </Link>
        )}
      </div>

      <Card className="overflow-hidden">
        <CardHeader
          title={`Handover Requests (${qcHandovers.length})`}
          subtitle="QC decisions sync back automatically to update Warehouse Quarantine and Inventory availability."
        />
        <DataTable columns={columns} data={qcHandovers} />
      </Card>

      <NewHandoverModal
        open={newOpen}
        onClose={() => setNewOpen(false)}
        eligibleLots={eligibleLots}
        onCreate={createQcHandover}
      />

      <WarehouseDetailModal
        open={Boolean(detailTarget)}
        onClose={() => setDetailTarget(null)}
        title={detailTarget?.id}
        subtitle={`QC Handover • ${detailTarget?.materialName ?? ''}`}
        badge={detailTarget?.status}
        badgeTone={QC_HANDOVER_STATUS_TONE[detailTarget?.status] ?? 'neutral'}
        fields={
          detailTarget
            ? [
                { label: 'Material Name', value: detailTarget.materialName, fullWidth: true },
                { label: 'Material Code', value: detailTarget.materialCode },
                { label: 'A.R. Number (Auto)', value: detailTarget.arNumber || 'Pending Confirmation' },
                { label: 'Batch Number', value: detailTarget.batchNumber || 'Pending Production' },
                { label: 'Supplier', value: detailTarget.supplierName },
                { label: 'Quantity', value: `${detailTarget.quantity} ${detailTarget.unit}` },
                { label: 'Inward Ref', value: detailTarget.inwardId },
                { label: 'Quarantine Ref', value: detailTarget.quarantineId },
                { label: 'Linked QC Request', value: detailTarget.qcRequestId || 'Pending QC intake' },
                { label: 'Requested By', value: detailTarget.requestedBy },
                { label: 'Request Date', value: formatDateTime(detailTarget.requestDate) },
                { label: 'QC Decision By', value: detailTarget.simulatedBy || 'Pending' },
                { label: 'Decision Date', value: formatDateTime(detailTarget.decisionAt) },
                { label: 'Remarks', value: detailTarget.remarks || '—', fullWidth: true },
              ]
            : []
        }
        extraContent={
          detailTarget?.rejectionReason && (
            <div className="rounded-xl border border-rose-300 bg-rose-50 px-4.5 py-3.5 text-[16px] text-rose-950">
              <div className="text-[15.5px] font-bold tracking-wide text-rose-800 uppercase">
                QC Rejection Reason
              </div>
              <p className="mt-1">{detailTarget.rejectionReason}</p>
            </div>
          )
        }
      />
    </div>
  )
}
