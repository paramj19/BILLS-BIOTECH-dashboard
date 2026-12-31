import { useState } from 'react'
import { AlertTriangle, CheckSquare, Square } from 'lucide-react'
import { Button } from '../../../components/common/Button'
import { Input } from '../../../components/common/Input'
import { Modal } from '../../../components/common/Modal'
import { Select } from '../../../components/common/Select'
import { Textarea } from '../../../components/common/Textarea'
import { ISSUE_DEPARTMENTS } from '../utils/constants'
import { LockedTimestampBox } from './LockedTimestampBox'

function MaterialIssueContent({ approvedLots, defaultLotId, onClose, onCreate }) {
  const [selectedId, setSelectedId] = useState(
    defaultLotId || approvedLots[0]?.id || ''
  )
  const [selectedContainerId, setSelectedContainerId] = useState('')
  const [requestedQty, setRequestedQty] = useState('')
  const [department, setDepartment] = useState(ISSUE_DEPARTMENTS[0])
  const [requestedBy, setRequestedBy] = useState('')
  const [weightSlipRef, setWeightSlipRef] = useState('')
  const [ipqaVerified, setIpqaVerified] = useState(false)
  const [eSignRemark, setESignRemark] = useState('')
  const [remarks, setRemarks] = useState('')
  const [error, setError] = useState('')

  const selectedLot = approvedLots.find((item) => item.id === selectedId)
  const openContainers = (selectedLot?.containers ?? []).filter(
    (c) => c.status !== 'Closed' && Number(c.remainingQty) > 0
  )
  const activeContainerId = selectedContainerId && openContainers.some((c) => c.id === selectedContainerId)
    ? selectedContainerId
    : ''
  const selectedContainer = openContainers.find((c) => c.id === activeContainerId)

  const submitIssue = (confirmImmediately) => {
    setError('')
    if (!selectedLot) {
      setError('No QC-approved stock is available to issue.')
      return
    }
    const qty = Number(requestedQty)
    if (!Number.isFinite(qty) || qty <= 0) {
      setError('Enter an issue quantity greater than 0.')
      return
    }
    if (selectedContainer && qty > Number(selectedContainer.remainingQty)) {
      setError(
        `Cannot withdraw ${qty} ${selectedLot.unit} from ${selectedContainer.id}. Only ${selectedContainer.remainingQty} ${selectedLot.unit} remaining in that container.`
      )
      return
    }
    if (qty > selectedLot.availableQty) {
      setError(
        `Cannot issue ${qty} ${selectedLot.unit}. Only ${selectedLot.availableQty} ${selectedLot.unit} available.`
      )
      return
    }
    if (!requestedBy.trim()) {
      setError('Enter the name of the person requesting the material.')
      return
    }

    const res = onCreate(
      {
        quarantineId: selectedId,
        requestedQty: qty,
        containerWithdrawals: selectedContainer
          ? [{ containerId: selectedContainer.id, qty }]
          : [],
        department,
        requestedBy,
        weightSlipRef,
        ipqaVerified,
        eSignRemark,
        remarks,
      },
      confirmImmediately
    )
    if (!res.ok) {
      setError(res.error)
      return
    }
    onClose()
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Issue QC-Approved Material"
      subtitle="Only QC-approved batches with available stock appear in this list."
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          {approvedLots.length > 0 && (
            <>
              <Button variant="secondary" onClick={() => submitIssue(false)}>
                Save Request
              </Button>
              <Button variant="primary" onClick={() => submitIssue(true)}>
                Confirm Issue
              </Button>
            </>
          )}
        </>
      }
    >
      {approvedLots.length === 0 ? (
        <div className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-[13px] text-amber-950">
          <AlertTriangle className="mt-0.5 h-5.5 w-5.5 shrink-0 text-amber-700" />
          <span>
            There is currently no <strong>QC-approved stock</strong> available to issue. Approve a quarantined lot in <strong>QC Handover</strong> first.
          </span>
        </div>
      ) : (
        <div className="space-y-4">
          {error && (
            <div className="rounded-lg border border-rose-300 bg-rose-50 px-4 py-3 text-[12.5px] font-medium text-rose-800">
              {error}
            </div>
          )}

          <Select
            id="iss-lot"
            label="Select QC-Approved Material & Batch"
            required
            value={selectedId}
            onChange={(e) => {
              setSelectedId(e.target.value)
              setSelectedContainerId('')
              setError('')
            }}
            options={approvedLots.map((lot) => ({
              value: lot.id,
              label: `${lot.materialName} — A.R. ${lot.arNumber || 'Pending'} (${lot.availableQty} ${lot.unit} free)`,
            }))}
          />

          {openContainers.length > 0 && (
            <Select
              id="iss-container"
              label="Withdraw from Drum / Bag (Optional — auto-FIFO if blank)"
              value={activeContainerId}
              onChange={(e) => {
                setSelectedContainerId(e.target.value)
                setError('')
              }}
              options={[
                { value: '', label: 'Auto-allocate FIFO from open containers' },
                ...openContainers.map((c) => ({
                  value: c.id,
                  label: `${c.id} (${c.containerNo} of ${c.totalContainers}) — ${c.remainingQty} ${c.unit} left`,
                })),
              ]}
            />
          )}

          {selectedLot && (
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-[12.5px]">
              <div>
                <div className="text-[13px] font-bold text-emerald-800 uppercase">Code</div>
                <div className="font-mono font-bold text-slate-900">{selectedLot.materialCode}</div>
              </div>
              <div>
                <div className="text-[13px] font-bold text-emerald-800 uppercase">Available Stock</div>
                <div className="font-bold text-emerald-900">
                  {selectedLot.availableQty} {selectedLot.unit}
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              id="iss-qty"
              label={`Issue Quantity (${selectedLot?.unit ?? ''})`}
              type="number"
              min="0"
              step="any"
              max={selectedLot?.availableQty}
              required
              value={requestedQty}
              onChange={(e) => {
                setRequestedQty(e.target.value)
                setError('')
              }}
              placeholder="e.g., 50"
            />
            <Select
              id="iss-dept"
              label="Department"
              required
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              options={ISSUE_DEPARTMENTS}
            />
            <Input
              id="iss-req-by"
              label="Requested By"
              required
              value={requestedBy}
              onChange={(e) => {
                setRequestedBy(e.target.value)
                setError('')
              }}
              placeholder="e.g., Kavita Sharma"
            />
            <Input
              id="iss-weight-slip"
              label="Weight Slip Ref (Optional)"
              value={weightSlipRef}
              onChange={(e) => setWeightSlipRef(e.target.value)}
              placeholder="e.g., DEMO-WS-104"
            />
            <Input
              id="iss-esign"
              label="E-Signature Remark (Optional)"
              className="sm:col-span-2"
              value={eSignRemark}
              onChange={(e) => setESignRemark(e.target.value)}
              placeholder="e.g., Issued open drum first; verified balance."
            />
          </div>

          <button
            type="button"
            onClick={() => setIpqaVerified((v) => !v)}
            className={`flex min-h-[40px] w-full cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors ${
              ipqaVerified
                ? 'border-emerald-600 bg-emerald-50 text-emerald-950'
                : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
            }`}
          >
            {ipqaVerified ? (
              <CheckSquare className="h-6 w-6 shrink-0 text-emerald-700" />
            ) : (
              <Square className="h-6 w-6 shrink-0 text-slate-400" />
            )}
            <span className="text-[13.5px] font-semibold">
              IPQA / QA cross-verified issued quantity (dispensing witness)
            </span>
          </button>

          <LockedTimestampBox
            label="Issue Date & Time"
            helper="Stamped automatically when confirmed."
          />

          <Textarea
            id="iss-remarks"
            label="Remarks (Optional)"
            rows={2}
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            placeholder="Batch or line reference (demo)..."
          />
        </div>
      )}
    </Modal>
  )
}

export function MaterialIssueModal({ open, onClose, approvedLots, defaultLotId, onCreate }) {
  if (!open) return null
  return (
    <MaterialIssueContent
      key={defaultLotId || 'new-issue'}
      approvedLots={approvedLots}
      defaultLotId={defaultLotId}
      onClose={onClose}
      onCreate={onCreate}
    />
  )
}
