import { useState } from 'react'
import { Button } from '../../../components/common/Button'
import { Modal } from '../../../components/common/Modal'
import { Textarea } from '../../../components/common/Textarea'

function QcReasonForm({ title, subtitle, confirmLabel, label, onClose, onConfirm }) {
  const [text, setText] = useState('')
  const [error, setError] = useState('')

  const handleSubmit = (event) => {
    event.preventDefault()
    if (text.trim().length < 5) {
      setError('Please enter at least 5 characters.')
      return
    }
    onConfirm(text.trim())
    onClose()
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" type="submit" form="qc-reason-form">
            {confirmLabel}
          </Button>
        </>
      }
    >
      <form id="qc-reason-form" onSubmit={handleSubmit}>
        <Textarea
          id="qc-reason-input"
          label={label}
          required
          rows={4}
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            if (error) setError('')
          }}
          error={error}
          placeholder="Enter mandatory details..."
        />
      </form>
    </Modal>
  )
}

export function QcReasonModal({
  open,
  onClose,
  onConfirm,
  title = 'Mandatory Reason',
  subtitle = 'Required for traceability.',
  label = 'Reason / Remarks',
  confirmLabel = 'Confirm',
}) {
  if (!open) return null
  return (
    <QcReasonForm
      title={title}
      subtitle={subtitle}
      label={label}
      confirmLabel={confirmLabel}
      onClose={onClose}
      onConfirm={onConfirm}
    />
  )
}
