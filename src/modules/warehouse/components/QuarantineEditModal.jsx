import { useState } from 'react'
import { Button } from '../../../components/common/Button'
import { Modal } from '../../../components/common/Modal'
import { Select } from '../../../components/common/Select'
import { Textarea } from '../../../components/common/Textarea'
import { STORAGE_LOCATIONS } from '../utils/constants'

function QuarantineEditContent({ record, onClose, onSave }) {
  const [storageLocation, setStorageLocation] = useState(record.storageLocation)
  const [remarks, setRemarks] = useState(record.remarks || '')

  const handleSubmit = (event) => {
    event.preventDefault()
    onSave(record.id, { storageLocation, remarks })
    onClose()
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Update Quarantine — ${record.id}`}
      subtitle={`${record.materialName} • Batch ${record.batchNumber}`}
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="qrn-edit-form">
            Save Update
          </Button>
        </>
      }
    >
      <form id="qrn-edit-form" onSubmit={handleSubmit} className="space-y-4">
        <Select
          id="qrn-loc"
          label="Storage Location"
          required
          value={storageLocation}
          onChange={(e) => setStorageLocation(e.target.value)}
          options={STORAGE_LOCATIONS}
        />
        <Textarea
          id="qrn-remarks"
          label="Remarks"
          rows={3}
          value={remarks}
          onChange={(e) => setRemarks(e.target.value)}
          placeholder="Add tracking or handling notes..."
        />
      </form>
    </Modal>
  )
}

export function QuarantineEditModal({ open, onClose, record, onSave }) {
  if (!open || !record) return null
  return (
    <QuarantineEditContent
      key={record.id}
      record={record}
      onClose={onClose}
      onSave={onSave}
    />
  )
}
