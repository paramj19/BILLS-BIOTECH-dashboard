import { useState } from 'react'
import { Button } from '../../../components/common/Button'
import { Modal } from '../../../components/common/Modal'
import { Textarea } from '../../../components/common/Textarea'

function DiscrepancyFormContent({ title, subtitle, confirmLabel, onClose, onConfirm }) {
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')

  const handleSubmit = (event) => {
    event.preventDefault()
    if (notes.trim().length < 5) {
      setError('Please enter a clear reason or note (at least 5 characters).')
      return
    }
    onConfirm(notes.trim())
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
          <Button variant="danger" type="submit" form="wh-reason-form">
            {confirmLabel}
          </Button>
        </>
      }
    >
      <form id="wh-reason-form" onSubmit={handleSubmit}>
        <Textarea
          id="wh-reason-input"
          label="Mandatory Details / Reason"
          required
          rows={4}
          value={notes}
          onChange={(e) => {
            setNotes(e.target.value)
            if (error) setError('')
          }}
          error={error}
          placeholder="Describe the discrepancy or rejection reason clearly..."
        />
      </form>
    </Modal>
  )
}

export function DiscrepancyModal({
  open,
  onClose,
  onConfirm,
  title = 'Record Discrepancy / Reason',
  subtitle = 'Required for traceability.',
  confirmLabel = 'Save Record',
}) {
  if (!open) return null
  return (
    <DiscrepancyFormContent
      title={title}
      subtitle={subtitle}
      confirmLabel={confirmLabel}
      onClose={onClose}
      onConfirm={onConfirm}
    />
  )
}
