import { useRef, useState } from 'react'
import { Check, Lock, X } from 'lucide-react'
import { Button } from '../../../components/common/Button'
import { Modal } from '../../../components/common/Modal'
import { Textarea } from '../../../components/common/Textarea'
import { MATERIAL_STATUS } from '../../entry-gate'

function DispatchDecisionContent({ dispatch, onClose, onDecide }) {
  const [remarks, setRemarks] = useState('')
  const [error, setError] = useState('')
  const submittedRef = useRef(false)
  const isDispatched = Boolean(dispatch.isDispatched || dispatch.gateStatus === MATERIAL_STATUS.DISPATCHED)

  const handleAction = (approved) => {
    if (submittedRef.current) return
    setError('')
    if (isDispatched) {
      setError('Cannot change QA decision after the finished goods have exited Entry Gate (Cleared & Dispatched).')
      return
    }
    submittedRef.current = true
    const res = onDecide({
      materialId: dispatch.materialId,
      approved,
      remarks,
    })
    if (!res?.ok) {
      submittedRef.current = false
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
          <Button variant="danger-outline" disabled={isDispatched} onClick={() => handleAction(false)}>
            <X className="h-4.5 w-4.5" />
            Hold Dispatch
          </Button>
          <Button variant="success" disabled={isDispatched} onClick={() => handleAction(true)}>
            <Check className="h-4.5 w-4.5" />
            Approve Exit
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="rounded-xl border border-slate-300 bg-slate-50 p-4 text-[13px] text-slate-800">
          <div><strong>Product:</strong> {dispatch.materialDescription}</div>
          <div><strong>Quantity:</strong> {dispatch.quantityDetails}</div>
          {dispatch.batchNumber && (
            <div><strong>Batch No.:</strong> <span className="font-mono">{dispatch.batchNumber}</span></div>
          )}
        </div>

        {isDispatched && (
          <div className="flex items-start gap-2 rounded-xl border border-slate-300 bg-slate-100 px-4 py-3 text-[13px] text-slate-800">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-slate-600" />
            <span>
              <strong>Dispatch Exited & Locked:</strong> These finished goods have already left Entry Gate ({MATERIAL_STATUS.DISPATCHED}). QA dispatch clearance cannot be changed.
            </span>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-[12.5px] font-medium text-rose-800">
            {error}
          </div>
        )}

        {!isDispatched && (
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
        )}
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
