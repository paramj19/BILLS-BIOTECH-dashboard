import { useState } from 'react'
import { Info } from 'lucide-react'
import { Button } from './Button'
import { Input } from './Input'
import { Modal } from './Modal'
import { Select } from './Select'
import { Textarea } from './Textarea'
import {
  MATERIAL_MASTER_CATEGORIES,
  MATERIAL_MASTER_CLASSES,
  MATERIAL_MASTER_UNITS,
} from '../../core/materials/materialMasterService'

function MaterialMasterFormContent({ initialMaterial, initialName = '', onClose, onSave }) {
  const [form, setForm] = useState(() =>
    initialMaterial
      ? {
          materialName: initialMaterial.materialName || '',
          category: initialMaterial.category || MATERIAL_MASTER_CATEGORIES[0],
          materialClass: initialMaterial.materialClass || MATERIAL_MASTER_CLASSES[0],
          unit: initialMaterial.unit || MATERIAL_MASTER_UNITS[0],
          description: initialMaterial.description || '',
        }
      : {
          materialName: initialName,
          category: MATERIAL_MASTER_CATEGORIES[0],
          materialClass: MATERIAL_MASTER_CLASSES[0],
          unit: MATERIAL_MASTER_UNITS[0],
          description: '',
        }
  )
  const [error, setError] = useState('')

  const handleSubmit = (event) => {
    event.preventDefault()
    setError('')
    if (!form.materialName.trim()) {
      setError('Material name is required.')
      return
    }
    const res = onSave(form)
    if (!res?.ok) {
      setError(res?.error || 'Could not save material.')
      return
    }
    onClose()
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={initialMaterial ? `Edit Material — ${initialMaterial.materialCode}` : 'Register New Material'}
      subtitle="Material Master is the single source of truth shared across Warehouse, QC, and future modules."
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="material-master-form">
            {initialMaterial ? 'Save Changes' : 'Register Material'}
          </Button>
        </>
      }
    >
      <form id="material-master-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-[15px] text-blue-950">
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-blue-700" />
          <span>
            {initialMaterial ? (
              <>
                <strong>Material Code (Locked):</strong>{' '}
                <span className="font-mono font-bold">{initialMaterial.materialCode}</span>
                {initialMaterial.isProvisional ? ' (Provisional Demo Code)' : ''} — cannot be changed so historical records stay linked.
              </>
            ) : (
              <>
                <strong>Automatic Code Assignment:</strong> A unique provisional demo code (e.g., <span className="font-mono font-semibold">PROV-MAT-001</span>) is assigned automatically. Official plant codes can be confirmed later.
              </>
            )}
          </span>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-[15.5px] font-medium text-rose-800">
            {error}
          </div>
        )}

        <Input
          id="mm-name"
          label="Material Name"
          required
          value={form.materialName}
          onChange={(e) => {
            setForm((p) => ({ ...p, materialName: e.target.value }))
            setError('')
          }}
          placeholder="e.g., Microcrystalline Cellulose — Demo"
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            id="mm-cat"
            label="Category"
            required
            value={form.category}
            onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
            options={MATERIAL_MASTER_CATEGORIES}
          />
          <Select
            id="mm-class"
            label="Classification (RM / PM)"
            required
            value={form.materialClass}
            onChange={(e) => setForm((p) => ({ ...p, materialClass: e.target.value }))}
            options={MATERIAL_MASTER_CLASSES}
          />
        </div>

        <Select
          id="mm-unit"
          label="Unit of Measurement"
          required
          value={form.unit}
          onChange={(e) => setForm((p) => ({ ...p, unit: e.target.value }))}
          options={MATERIAL_MASTER_UNITS}
        />

        <Textarea
          id="mm-desc"
          label="Description (Optional)"
          rows={2}
          value={form.description}
          onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
          placeholder="Brief general description (no official specs invented)..."
        />
      </form>
    </Modal>
  )
}

export function MaterialMasterModal({
  open,
  onClose,
  initialMaterial,
  initialName = '',
  onSave,
}) {
  if (!open) return null
  return (
    <MaterialMasterFormContent
      key={initialMaterial?.id ?? `new-${initialName}`}
      initialMaterial={initialMaterial}
      initialName={initialName}
      onClose={onClose}
      onSave={onSave}
    />
  )
}
