import { useState } from 'react'
import { Check, X } from 'lucide-react'
import { Button } from '../../../components/common/Button'
import { Modal } from '../../../components/common/Modal'
import { Textarea } from '../../../components/common/Textarea'

function DispatchDecisionContent({ dispatch, onClose, onDecide }) {
  const [remarks, setRemarks] = useState('')
  const [error, setError] = useState('')

  const handleAction = (approved) => {
    setError('')
    const res = onDecide({
      materialId: dispatch.materialId,
      approved,
      remarks,
    })
    if (!res?.ok) {
      setError(res?.error || 'Could not update dispatch clearance.')
      return
    }
    onClose()
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`QA Dispatch Clearance — ${dispatch.dispatchRef}`}
      subtitle={`${dispatch.customerName} • ${dispatch.vehicleNumber}`}
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger-outline" onClick={() => handleAction(false)}>
            <X className="h-4.5 w-4.5" />
            Hold Dispatch
          </Button>
          <Button variant="success" onClick={() => handleAction(true)}>
            <Check className="h-4.5 w-4.5" />
            Approve Exit
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="rounded-xl border border-slate-300 bg-slate-50 p-4 text-[15.5px] text-slate-800">
          <div><strong>Product:</strong> {dispatch.materialDescription}</div>
          <div><strong>Quantity:</strong> {dispatch.quantityDetails}</div>
          {dispatch.batchNumber && (
            <div><strong>Batch No.:</strong> <span className="font-mono">{dispatch.batchNumber}</span></div>
          )}
        </div>

        {error && (
          <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-[15px] font-medium text-rose-800">
            {error}
          </div>
        )}

        <Textarea
          id="qa-disp-remarks"
          label="Remarks (Mandatory to Hold Dispatch)"
          rows={3}
          value={remarks}
          onChange={(e) => {
            setRemarks(e.target.value)
            setError('')
          }}
          placeholder="Verification note or mandatory hold reason..."
        />
      </div>
    </Modal>
  )
}

export function DispatchDecisionModal({ open, onClose, dispatch, onDecide }) {
  if (!open || !dispatch) return null
  return (
    <DispatchDecisionContent
      key={dispatch.materialId}
      dispatch={dispatch}
      onClose={onClose}
      onDecide={onDecide}
    />
  )
}
