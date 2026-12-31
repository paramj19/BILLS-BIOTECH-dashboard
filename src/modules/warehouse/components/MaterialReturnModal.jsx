import { useState } from 'react'
import { AlertTriangle, Info } from 'lucide-react'
import { Button } from '../../../components/common/Button'
import { Input } from '../../../components/common/Input'
import { Modal } from '../../../components/common/Modal'
import { Select } from '../../../components/common/Select'
import { Textarea } from '../../../components/common/Textarea'
import { LockedTimestampBox } from './LockedTimestampBox'

function MaterialReturnContent({ issuedRecords, existingReturns, onClose, onCreate }) {
  const [issueId, setIssueId] = useState(issuedRecords[0]?.id || '')
  const [returnedQty, setReturnedQty] = useState('')
  const [reason, setReason] = useState('')
  const [remarks, setRemarks] = useState('')
  const [error, setError] = useState('')

  const selectedIssue = issuedRecords.find((i) => i.id === issueId)
  const alreadyReturned = selectedIssue
    ? existingReturns
        .filter((r) => r.issueId === selectedIssue.id)
        .reduce((sum, r) => sum + Number(r.returnedQty || 0), 0)
    : 0
  const maxReturnable = selectedIssue
    ? Math.max(0, Number(selectedIssue.issuedQty) - alreadyReturned)
    : 0

  const handleSubmit = (event) => {
    event.preventDefault()
    setError('')
    const qty = Number(returnedQty)
    if (!selectedIssue) {
      setError('Select an issued material reference.')
      return
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      setError('Enter a returned quantity greater than 0.')
      return
    }
    if (qty > maxReturnable) {
      setError(`Max returnable quantity is ${maxReturnable} ${selectedIssue.unit}.`)
      return
    }
    if (!reason.trim()) {
      setError('Enter a reason for return.')
      return
    }

    const res = onCreate({ issueId, returnedQty: qty, reason, remarks })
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
      title="Record Material Return"
      subtitle="Returned stock is held separately for assessment and NOT added back to available inventory."
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          {issuedRecords.length > 0 && (
            <Button type="submit" form="wh-return-form">
              Record Return
            </Button>
          )}
        </>
      }
    >
      {issuedRecords.length === 0 ? (
        <div className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-[13px] text-amber-950">
          <AlertTriangle className="mt-0.5 h-5.5 w-5.5 shrink-0 text-amber-700" />
          <span>No issued material records are available to return yet.</span>
        </div>
      ) : (
        <form id="wh-return-form" onSubmit={handleSubmit} className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-[13.5px] text-amber-950">
            <Info className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            <span>
              Returned stock stays marked <strong>Awaiting Assessment</strong> until reviewed separately.
            </span>
          </div>

          {error && (
            <div className="rounded-lg border border-rose-300 bg-rose-50 px-4 py-3 text-[12.5px] font-medium text-rose-800">
              {error}
            </div>
          )}

          <Select
            id="ret-issue"
            label="Original Material Issue Reference"
            required
            value={issueId}
            onChange={(e) => {
              setIssueId(e.target.value)
              setError('')
            }}
            options={issuedRecords.map((iss) => ({
              value: iss.id,
              label: `${iss.id} — ${iss.materialName} (${iss.batchNumber})`,
            }))}
          />

          {selectedIssue && (
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-[12.5px]">
              <div>
                <div className="text-[13px] font-bold text-slate-600 uppercase">Issued Qty</div>
                <div className="font-bold text-slate-900">
                  {selectedIssue.issuedQty} {selectedIssue.unit}
                </div>
              </div>
              <div>
                <div className="text-[13px] font-bold text-slate-600 uppercase">Max Returnable</div>
                <div className="font-bold text-blue-800">
                  {maxReturnable} {selectedIssue.unit}
                </div>
              </div>
            </div>
          )}

          <Input
            id="ret-qty"
            label={`Returned Quantity (${selectedIssue?.unit ?? ''})`}
            type="number"
            min="0"
            step="any"
            max={maxReturnable}
            required
            value={returnedQty}
            onChange={(e) => {
              setReturnedQty(e.target.value)
              setError('')
            }}
            placeholder="e.g., 10"
          />

          <Input
            id="ret-reason"
            label="Reason for Return"
            required
            value={reason}
            onChange={(e) => {
              setReason(e.target.value)
              setError('')
            }}
            placeholder="e.g., Excess quantity unused after batch"
          />

          <LockedTimestampBox
            label="Return Date & Time"
            helper="Stamped automatically when saved."
          />

          <Textarea
            id="ret-remarks"
            label="Remarks (Optional)"
            rows={2}
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            placeholder="Seal condition or container details..."
          />
        </form>
      )}
    </Modal>
  )
}

export function MaterialReturnModal({ open, onClose, issuedRecords, existingReturns, onCreate }) {
  if (!open) return null
  return (
    <MaterialReturnContent
      issuedRecords={issuedRecords}
      existingReturns={existingReturns}
      onClose={onClose}
      onCreate={onCreate}
    />
  )
}
