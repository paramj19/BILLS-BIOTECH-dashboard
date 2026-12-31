import { useState } from 'react'
import { Info } from 'lucide-react'
import { Button } from '../../../components/common/Button'
import { Input } from '../../../components/common/Input'
import { Modal } from '../../../components/common/Modal'
import { Select } from '../../../components/common/Select'
import { Textarea } from '../../../components/common/Textarea'
import { formatArLabel } from '../../../core/numbering/numberingService'
import { SAMPLE_UNITS, SAMPLING_LOCATIONS } from '../utils/constants'

function SamplingFormContent({ request, onClose, onSave }) {
  const [form, setForm] = useState({
    sampleQty: '50',
    unit: SAMPLE_UNITS[0],
    samplingLocation: SAMPLING_LOCATIONS[0],
    remarks: '',
  })
  const [error, setError] = useState('')

  const handleSubmit = (event) => {
    event.preventDefault()
    const qty = Number(form.sampleQty)
    if (!Number.isFinite(qty) || qty <= 0) {
      setError('Sample quantity must be greater than 0.')
      return
    }
    onSave(request.id, form)
    onClose()
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Schedule Sampling — ${formatArLabel(request.arNumber)}`}
      subtitle={request.materialName}
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="qc-sampling-form">
            Schedule Sampling
          </Button>
        </>
      }
    >
      <form id="qc-sampling-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-[12.5px] text-blue-950">
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-blue-700" />
          <span>
            Uses Warehouse A.R. Number <strong className="font-mono">{formatArLabel(request.arNumber)}</strong>. No manual sample number entry is required.
          </span>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-[13px] font-medium text-rose-800">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            id="smp-qty"
            label="Sample Quantity (Demo)"
            type="number"
            min="0"
            step="any"
            required
            value={form.sampleQty}
            onChange={(e) => {
              setForm((p) => ({ ...p, sampleQty: e.target.value }))
              setError('')
            }}
          />
          <Select
            id="smp-unit"
            label="Unit"
            required
            value={form.unit}
            onChange={(e) => setForm((p) => ({ ...p, unit: e.target.value }))}
            options={SAMPLE_UNITS}
          />
        </div>

        <Select
          id="smp-loc"
          label="Sampling Location"
          required
          value={form.samplingLocation}
          onChange={(e) => setForm((p) => ({ ...p, samplingLocation: e.target.value }))}
          options={SAMPLING_LOCATIONS}
        />

        <Textarea
          id="smp-remarks"
          label="Remarks (Optional)"
          rows={2}
          value={form.remarks}
          onChange={(e) => setForm((p) => ({ ...p, remarks: e.target.value }))}
          placeholder="Container or sampling note..."
        />
      </form>
    </Modal>
  )
}

export function SamplingFormModal({ open, onClose, request, onSave }) {
  if (!open || !request) return null
  return (
    <SamplingFormContent
      key={request.id}
      request={request}
      onClose={onClose}
      onSave={onSave}
    />
  )
}
