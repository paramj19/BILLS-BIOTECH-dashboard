import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, CheckSquare, FlaskConical, Printer, Search, Square, TestTube2 } from 'lucide-react'
import { Button } from '../../../components/common/Button'
import { Card } from '../../../components/common/Card'
import { ContainerLabelModal } from '../../../components/common/ContainerLabelModal'
import { DataTable } from '../../../components/common/DataTable'
import { Modal } from '../../../components/common/Modal'
import { PageHeader } from '../../../components/common/PageHeader'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { Textarea } from '../../../components/common/Textarea'
import { usePermission } from '../../../core/permissions/usePermission'
import { QcDetailModal } from '../components/QcDetailModal'
import { useQc } from '../hooks/useQc'
import { QC_PERMISSIONS } from '../permissions'
import { SAMPLE_RECEIPT_CHECKS, SAMPLING_STATUS, SAMPLING_STATUS_TONE } from '../utils/constants'
import { formatDateTime } from '../utils/formatters'

function SampleReceiptCheckForm({ sample, onClose, onSave }) {
  const [checks, setChecks] = useState(() => ({
    labelOk: true,
    quantityOk: true,
    containerOk: true,
    temperatureOk: true,
    formOk: true,
    ...(sample.receiptChecks ?? {}),
  }))
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const allPassed = SAMPLE_RECEIPT_CHECKS.every((c) => Boolean(checks[c.key]))

  return (
    <Modal
      open
      onClose={onClose}
      title={`Sample Receipt Check — ${sample.id}`}
      subtitle="Step 7 check: verify label, quantity, container, temperature, and form."
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button
            variant="danger-outline"
            onClick={() => {
              if (reason.trim().length < 5) {
                setError('Enter a reason (min 5 chars) to reject & request re-sampling.')
                return
              }
              onSave(sample.id, checks, false, reason)
              onClose()
            }}
          >
            Reject & Re-sample
          </Button>
          <Button
            variant="success"
            disabled={!allPassed}
            onClick={() => {
              onSave(sample.id, checks, true, reason)
              onClose()
            }}
          >
            Accept Sample
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-[15.5px] font-medium text-rose-800">
            {error}
          </div>
        )}
        <ul className="space-y-2.5">
          {SAMPLE_RECEIPT_CHECKS.map((item) => {
            const checked = Boolean(checks[item.key])
            return (
              <li key={item.key}>
                <button
                  type="button"
                  onClick={() => setChecks((p) => ({ ...p, [item.key]: !p[item.key] }))}
                  className={`flex min-h-[50px] w-full cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-left ${
                    checked ? 'border-emerald-600 bg-emerald-50 text-emerald-950' : 'border-slate-300 bg-white text-slate-800'
                  }`}
                >
                  {checked ? <CheckSquare className="h-5.5 w-5.5 text-emerald-700" /> : <Square className="h-5.5 w-5.5 text-slate-400" />}
                  <span className="text-[16px] font-semibold">{item.label}</span>
                </button>
              </li>
            )
          })}
        </ul>
        <Textarea
          id="rcp-reason"
          label="Remarks / Rejection Reason"
          rows={2}
          value={reason}
          onChange={(e) => {
            setReason(e.target.value)
            setError('')
          }}
          placeholder="Required if rejecting for re-sample..."
        />
      </div>
    </Modal>
  )
}

export function SamplingManagementPage() {
  const navigate = useNavigate()
  const { can } = usePermission()
  const canSample = can(QC_PERMISSIONS.SAMPLING)
  const { samples, testingRequests, updateSampleStatus, recordSampleReceiptCheck } = useQc()

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [detailTarget, setDetailTarget] = useState(null)
  const [receiptTarget, setReceiptTarget] = useState(null)
  const [labelTarget, setLabelTarget] = useState(null)

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return samples.filter((s) => {
      if (statusFilter !== 'All' && s.status !== statusFilter) return false
      if (!q) return true
      return [s.id, s.arNumber, s.qcRequestId, s.sampleIdentificationNo, s.materialName, s.batchNumber, s.supplierName]
        .filter(Boolean)
        .some((v) => v.toLowerCase().includes(q))
    })
  }, [samples, search, statusFilter])

  const columns = [
    {
      key: 'id',
      header: 'A.R. Number',
      render: (row) => (
        <div className="font-mono text-[16px] font-bold text-blue-800">
          {row.arNumber || '—'}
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
      header: 'Qty & Location',
      render: (row) => (
        <div>
          <div className="tabular-nums text-[16.5px] font-bold text-slate-950">
            {row.sampleQty} {row.unit}
          </div>
          <div className="text-[15px] text-slate-700">{row.samplingLocation}</div>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <StatusBadge tone={SAMPLING_STATUS_TONE[row.status] ?? 'neutral'} dot>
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
          {canSample && row.status === SAMPLING_STATUS.SCHEDULED && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => updateSampleStatus(row.id, SAMPLING_STATUS.COLLECTED)}
            >
              <TestTube2 className="h-4.5 w-4.5" />
              Mark Collected
            </Button>
          )}
          {canSample && row.status === SAMPLING_STATUS.COLLECTED && (
            <>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setReceiptTarget(row)}
              >
                Receipt Check
              </Button>
              <Button
                variant="success"
                size="sm"
                onClick={() => updateSampleStatus(row.id, SAMPLING_STATUS.COMPLETED)}
              >
                <Check className="h-4.5 w-4.5" />
                Complete Sampling
              </Button>
            </>
          )}
          {row.status === SAMPLING_STATUS.COMPLETED && (
            <Button variant="secondary" size="sm" onClick={() => navigate('/qc/testing')}>
              <FlaskConical className="h-4.5 w-4.5 text-blue-700" />
              Tests
            </Button>
          )}
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              const req = testingRequests.find((r) => r.id === row.qcRequestId)
              setLabelTarget({
                id: row.id,
                materialName: row.materialName,
                materialCode: row.materialCode,
                batchNumber: row.batchNumber,
                grnNumber: req?.grnNumber || '',
                arNumber: req?.arNumber || '',
                containerCount: req?.containerCount || 1,
                receivedQty: req?.receivedQty ?? row.sampleQty,
                unit: req?.unit || row.unit,
                mfgDate: req?.mfgDate || '',
                expiryDate: req?.expiryDate || '',
                retestDate: req?.retestDate || '',
                qcStatus: 'Under Test',
                storageLocation: row.samplingLocation,
              })
            }}
          >
            <Printer className="h-4.5 w-4.5 text-blue-700" />
            Labels
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setDetailTarget(row)}>
            History
          </Button>
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Quality Control (QC)"
        title="Sampling Management"
        subtitle="Track sample scheduling, collection, receipt checks, and history using demonstration values."
      />

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2 text-slate-500" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search sample ref, SID, material, batch..."
              className="min-h-[52px] w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-4 pl-12 text-[17.5px] text-slate-950 focus:border-blue-700 focus:outline-none"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="min-h-[52px] rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-[17px] text-slate-900 focus:border-blue-700 focus:outline-none"
            aria-label="Filter sampling status"
          >
            <option value="All">All Statuses</option>
            {Object.values(SAMPLING_STATUS).map((st) => (
              <option key={st} value={st}>{st}</option>
            ))}
          </select>
        </div>

        <DataTable columns={columns} data={filtered} />
      </Card>

      {receiptTarget && (
        <SampleReceiptCheckForm
          key={receiptTarget.id}
          sample={receiptTarget}
          onClose={() => setReceiptTarget(null)}
          onSave={recordSampleReceiptCheck}
        />
      )}

      <QcDetailModal
        open={Boolean(detailTarget)}
        onClose={() => setDetailTarget(null)}
        title={detailTarget?.id}
        subtitle={`Sampling History • ${detailTarget?.materialName ?? ''}`}
        badge={detailTarget?.status}
        badgeTone={SAMPLING_STATUS_TONE[detailTarget?.status] ?? 'neutral'}
        fields={
          detailTarget
            ? [
                { label: 'Sample ID Number', value: detailTarget.sampleIdentificationNo },
                { label: 'QC Request Ref', value: detailTarget.qcRequestId },
                { label: 'A.R. Number', value: detailTarget.arNumber || '—' },
                { label: 'Batch Number', value: detailTarget.batchNumber || 'Pending Production' },
                { label: 'Supplier', value: detailTarget.supplierName },
                { label: 'Sample Quantity', value: `${detailTarget.sampleQty} ${detailTarget.unit}` },
                { label: 'Sampled By', value: detailTarget.sampledBy || 'Pending' },
                { label: 'Scheduled At', value: formatDateTime(detailTarget.scheduledDate) },
                { label: 'Collected At', value: formatDateTime(detailTarget.samplingDate) },
                { label: 'Sampling Location', value: detailTarget.samplingLocation, fullWidth: true },
                { label: 'Remarks', value: detailTarget.remarks || '—', fullWidth: true },
              ]
            : []
        }
        extraContent={
          detailTarget?.history?.length > 0 && (
            <div className="rounded-xl border border-slate-300 bg-slate-50 p-4">
              <div className="mb-2.5 text-[14.5px] font-bold tracking-wide text-slate-700 uppercase">
                Status History
              </div>
              <ul className="space-y-2 text-[15.5px]">
                {detailTarget.history.map((h, i) => (
                  <li key={`${h.status}-${i}`} className="flex flex-wrap items-center justify-between gap-2">
                    <StatusBadge tone={SAMPLING_STATUS_TONE[h.status] ?? 'neutral'}>
                      {h.status}
                    </StatusBadge>
                    <span className="text-slate-700">
                      {h.by} • {formatDateTime(h.at)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )
        }
      />

      <ContainerLabelModal
        open={Boolean(labelTarget)}
        onClose={() => setLabelTarget(null)}
        record={labelTarget}
        sourceModule="QC Sampling"
      />
    </div>
  )
}
