import { useState } from 'react'
import { Button } from '../../../components/common/Button'
import { Input } from '../../../components/common/Input'
import { Modal } from '../../../components/common/Modal'
import { Select } from '../../../components/common/Select'
import { Textarea } from '../../../components/common/Textarea'
import { LAB_ITEM_STATUSES, LAB_ITEM_TYPES } from '../utils/constants'

function LabItemFormContent({ initialItem, onClose, onSave }) {
  const [form, setForm] = useState(() =>
    initialItem
      ? {
          itemName: initialItem.itemName || '',
          itemType: initialItem.itemType || LAB_ITEM_TYPES[0],
          referenceNo: initialItem.referenceNo || '',
          batchLotNo: initialItem.batchLotNo || '',
          status: initialItem.status || LAB_ITEM_STATUSES[0],
          receivedDate: initialItem.receivedDate || '',
          expiryOrDueDate: initialItem.expiryOrDueDate || '',
          remarks: initialItem.remarks || '',
        }
      : {
          itemName: '',
          itemType: LAB_ITEM_TYPES[0],
          referenceNo: '',
          batchLotNo: '',
          status: LAB_ITEM_STATUSES[0],
          receivedDate: '',
          expiryOrDueDate: '',
          remarks: '',
        }
  )
  const [error, setError] = useState('')

  const handleSubmit = (event) => {
    event.preventDefault()
    setError('')
    if (!form.itemName.trim() || !form.referenceNo.trim()) {
      setError('Item name and reference / ID number are required.')
      return
    }
    const res = onSave(form)
    if (res && res.ok === false) {
      setError(res.error)
      return
    }
    onClose()
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={initialItem ? `Edit Lab Item — ${initialItem.id}` : 'Add Lab Item (Demo)'}
      subtitle="Track reagents, reference standards, glassware, or media. No official limits or calibration rules invented."
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="qc-lab-item-form">
            {initialItem ? 'Save Changes' : 'Add Lab Item'}
          </Button>
        </>
      }
    >
      <form id="qc-lab-item-form" onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-[15.5px] font-medium text-rose-800">
            {error}
          </div>
        )}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            id="lab-name"
            label="Item Name"
            required
            className="sm:col-span-2"
            value={form.itemName}
            onChange={(e) => setForm((p) => ({ ...p, itemName: e.target.value }))}
            placeholder="e.g., Acetonitrile HPLC Grade (Demo)"
          />
          <Select
            id="lab-type"
            label="Type"
            required
            value={form.itemType}
            onChange={(e) => setForm((p) => ({ ...p, itemType: e.target.value }))}
            options={LAB_ITEM_TYPES}
          />
          <Select
            id="lab-status"
            label="Status"
            required
            value={form.status}
            onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
            options={LAB_ITEM_STATUSES}
          />
          <Input
            id="lab-ref"
            label="Reference / ID No."
            required
            value={form.referenceNo}
            onChange={(e) => setForm((p) => ({ ...p, referenceNo: e.target.value }))}
            placeholder="e.g., DEMO-RGT-025"
          />
          <Input
            id="lab-batch"
            label="Batch / Lot No. (Optional)"
            value={form.batchLotNo}
            onChange={(e) => setForm((p) => ({ ...p, batchLotNo: e.target.value }))}
            placeholder="e.g., LOT-DEMO-11"
          />
          <Input
            id="lab-rcv"
            label="Received Date (Optional)"
            type="date"
            value={form.receivedDate}
            onChange={(e) => setForm((p) => ({ ...p, receivedDate: e.target.value }))}
          />
          <Input
            id="lab-exp"
            label="Expiry / Due Date (Optional)"
            type="date"
            value={form.expiryOrDueDate}
            onChange={(e) => setForm((p) => ({ ...p, expiryOrDueDate: e.target.value }))}
          />
        </div>
        <Textarea
          id="lab-remarks"
          label="Usage / Observation Remarks (Optional)"
          rows={2}
          value={form.remarks}
          onChange={(e) => setForm((p) => ({ ...p, remarks: e.target.value }))}
          placeholder="Condition, storage notes, or usage remarks..."
        />
      </form>
    </Modal>
  )
}

export function LabItemModal({ open, onClose, initialItem, onSave }) {
  if (!open) return null
  return (
    <LabItemFormContent
      key={initialItem?.id ?? 'new-lab-item'}
      initialItem={initialItem}
      onClose={onClose}
      onSave={onSave}
    />
  )
}
