import { useState } from 'react'
import { Button } from '../../../components/common/Button'
import { Modal } from '../../../components/common/Modal'
import { Textarea } from '../../../components/common/Textarea'

export function RejectionModal({
  open,
  onClose,
  onConfirm,
  title = 'Record Rejection',
  subtitle = 'A rejection reason is mandatory for audit traceability.',
  confirmLabel = 'Confirm Rejection',
}) {
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')

  const handleClose = () => {
    setReason('')
    setError('')
    onClose?.()
  }

  const handleSubmit = (event) => {
    event.preventDefault()
    if (!reason.trim() || reason.trim().length < 5) {
      setError('Please enter a clear rejection reason (minimum 5 characters).')
      return
    }
    onConfirm?.(reason.trim())
    handleClose()
  }

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={title}
      subtitle={subtitle}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={handleClose}>
            Cancel
          </Button>
          <Button variant="danger" type="submit" form="rejection-form">
            {confirmLabel}
          </Button>
        </>
      }
    >
      <form id="rejection-form" onSubmit={handleSubmit} className="space-y-3">
        <Textarea
          id="rejection-reason-input"
          label="Mandatory Rejection Reason"
          required
          rows={4}
          value={reason}
          onChange={(e) => {
            setReason(e.target.value)
            if (error) setError('')
          }}
          error={error}
          placeholder="State why this request is being rejected or held..."
        />
      </form>
    </Modal>
  )
}
