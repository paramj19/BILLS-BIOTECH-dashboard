import { useState } from 'react'
import { CheckSquare, ChevronDown, ChevronUp, Info, Square } from 'lucide-react'
import { Button } from '../../../components/common/Button'
import { Input } from '../../../components/common/Input'
import { MaterialMasterModal } from '../../../components/common/MaterialMasterModal'
import { MaterialSelector } from '../../../components/common/MaterialSelector'
import { Modal } from '../../../components/common/Modal'
import { Select } from '../../../components/common/Select'
import { Textarea } from '../../../components/common/Textarea'
import {
  listMaterials,
  registerMaterial,
} from '../../../core/materials/materialMasterService'
import { useAuth } from '../../../core/auth/useAuth'
import { CORE_PERMISSIONS } from '../../../core/permissions/permissions'
import { usePermission } from '../../../core/permissions/usePermission'
import { MATERIAL_CLASSES, STORAGE_LOCATIONS, UNITS } from '../utils/constants'
import { formatDateTime } from '../utils/formatters'
import { LockedTimestampBox } from './LockedTimestampBox'

function InwardFormContent({ gateArrival, initialInward, onClose, onSave }) {
  const { user } = useAuth()
  const { can } = usePermission()
  const canManageMaterials = can(CORE_PERMISSIONS.MATERIALS_MANAGE)

  const [materials, setMaterials] = useState(() => listMaterials({ includeInactive: true }))
  const [quickAddOpen, setQuickAddOpen] = useState(false)
  const [quickAddName, setQuickAddName] = useState('')

  const [form, setForm] = useState(() =>
    initialInward
      ? {
          materialId: initialInward.materialId || '',
          materialCode: initialInward.materialCode || '',
          materialClass: initialInward.materialClass || MATERIAL_CLASSES[0],
          receivedQty: String(initialInward.receivedQty ?? ''),
          unit: initialInward.unit || UNITS[0],
          packagesReceived: initialInward.packagesReceived || '',
          containerCount: String(initialInward.containerCount ?? 1),
          mfgDate: initialInward.mfgDate || '',
          expiryDate: initialInward.expiryDate || '',
          retestDate: initialInward.retestDate || '',
          coaRef: initialInward.coaRef || '',
          storageLocation: initialInward.storageLocation || STORAGE_LOCATIONS[0],
          poVerified: Boolean(initialInward.poVerified),
          invoiceVerified: Boolean(initialInward.invoiceVerified),
          deDusted: Boolean(initialInward.deDusted),
          conditionOk: Boolean(initialInward.conditionOk ?? true),
          hasDiscrepancy: Boolean(initialInward.hasDiscrepancy),
          discrepancyNotes: initialInward.discrepancyNotes || '',
          remarks: initialInward.remarks || '',
        }
      : {
          materialId: '',
          materialCode: '',
          materialClass: MATERIAL_CLASSES[0],
          receivedQty: '',
          unit: UNITS[0],
          packagesReceived: gateArrival?.packageCount || '',
          containerCount: '1',
          mfgDate: '',
          expiryDate: '',
          retestDate: '',
          coaRef: '',
          storageLocation: STORAGE_LOCATIONS[0],
          poVerified: false,
          invoiceVerified: false,
          deDusted: false,
          conditionOk: true,
          hasDiscrepancy: false,
          discrepancyNotes: '',
          remarks: '',
        }
  )
  const [errors, setErrors] = useState({})
  const [showOptional, setShowOptional] = useState(() =>
    Boolean(
      initialInward?.coaRef ||
        initialInward?.mfgDate ||
        initialInward?.expiryDate ||
        initialInward?.retestDate ||
        initialInward?.remarks ||
        initialInward?.deDusted ||
        (initialInward && initialInward.conditionOk === false) ||
        (initialInward?.containerCount && initialInward.containerCount > 1)
    )
  )

  const handleChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }))
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: '' }))
  }

  const handleSelectMaterial = (mat) => {
    setForm((prev) => ({
      ...prev,
      materialId: mat.id,
      materialCode: mat.materialCode,
      materialClass:
        mat.materialClass === 'Packaging Material (PM)'
          ? 'Packaging Material (PM)'
          : 'Raw Material (RM)',
      unit: UNITS.includes(mat.unit) ? mat.unit : prev.unit,
    }))
    if (errors.materialCode) setErrors((prev) => ({ ...prev, materialCode: '' }))
  }

  const handleQuickRegister = (payload) => {
    const res = registerMaterial({ ...payload, actor: user?.name || 'Warehouse Supervisor' })
    if (res.ok) {
      setMaterials(listMaterials({ includeInactive: true }))
      handleSelectMaterial(res.material)
    }
    return res
  }

  const handleSubmit = (event) => {
    event.preventDefault()
    const next = {}
    if (!form.materialCode.trim()) {
      next.materialCode = 'Select a registered material from Material Master.'
    }
    const qty = Number(form.receivedQty)
    if (!Number.isFinite(qty) || qty <= 0) next.receivedQty = 'Enter a valid quantity > 0.'
    if (!form.packagesReceived.trim()) next.packagesReceived = 'Enter packages received.'
    if (form.hasDiscrepancy && form.discrepancyNotes.trim().length < 5) {
      next.discrepancyNotes = 'Describe the discrepancy (min 5 characters).'
    }
    setErrors(next)
    if (Object.keys(next).length > 0) return

    // Official A.R. Number and Batch Number are NEVER entered or modified manually.
    // Material Code comes strictly from Material Master selection.
    onSave({
      ...form,
      containerCount: Math.max(1, Number.parseInt(form.containerCount, 10) || 1),
    })
    onClose()
  }

  const source = initialInward || gateArrival

  const primaryToggles = [
    { key: 'poVerified', label: 'Verified against PO', tone: 'blue' },
    { key: 'invoiceVerified', label: 'Invoice Verified', tone: 'blue' },
    { key: 'hasDiscrepancy', label: 'Discrepancy Found', tone: 'rose' },
  ]

  const extraToggles = [
    { key: 'deDusted', label: 'Material De-dusted', tone: 'blue' },
    { key: 'conditionOk', label: 'Drums / Bags Condition OK', tone: 'emerald' },
  ]

  const renderToggle = (item) => {
    const active = Boolean(form[item.key])
    const activeClass =
      item.tone === 'rose'
        ? 'border-rose-500 bg-rose-50 text-rose-950'
        : item.tone === 'emerald'
        ? 'border-emerald-600 bg-emerald-50 text-emerald-950'
        : 'border-blue-600 bg-blue-50 text-blue-950'
    return (
      <button
        key={item.key}
        type="button"
        onClick={() => handleChange(item.key, !active)}
        className={`flex min-h-[40px] cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors ${
          active ? activeClass : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
        }`}
      >
        {active ? (
          <CheckSquare className="h-6 w-6 shrink-0" />
        ) : (
          <Square className="h-6 w-6 shrink-0 text-slate-400" />
        )}
        <span className="text-[13px] font-semibold">{item.label}</span>
      </button>
    )
  }

  return (
    <>
      <Modal
        open
        onClose={onClose}
        title={initialInward ? `Edit Inward — ${initialInward.arNumber || initialInward.id}` : 'Warehouse Inward Verification'}
        subtitle="Select the registered material, verify quantity & PO, then confirm receipt to auto-assign the A.R. Number."
        size="xl"
        footer={
          <>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" form="inward-form">
              {initialInward ? 'Save Changes' : 'Save Inward Entry'}
            </Button>
          </>
        }
      >
        <form id="inward-form" onSubmit={handleSubmit} className="space-y-5">
          <div className="rounded-xl border border-slate-300 bg-slate-50 p-4">
            <div className="mb-2 text-[12.5px] font-bold tracking-wide text-blue-800 uppercase">
              From Entry Gate (Read-Only)
            </div>
            <div className="grid grid-cols-1 gap-2.5 text-[13.5px] sm:grid-cols-2 lg:grid-cols-3">
              <div><span className="text-slate-600">PO No.: </span><span className="font-mono font-semibold">{source.poNumber}</span></div>
              <div><span className="text-slate-600">Vehicle: </span><span className="font-mono font-semibold">{source.vehicleNumber}</span></div>
              <div><span className="text-slate-600">Gate Arrival: </span><span>{formatDateTime(source.gateArrivalTime)}</span></div>
              <div className="sm:col-span-2 lg:col-span-3"><span className="text-slate-600">Delivery Description: </span><span className="font-semibold">{source.materialName || source.materialDescription}</span></div>
            </div>
          </div>

          <MaterialSelector
            materials={materials}
            selectedCode={form.materialCode}
            onSelect={handleSelectMaterial}
            error={errors.materialCode}
            canAddNew={canManageMaterials}
            onAddNew={(typedQuery) => {
              setQuickAddName(typeof typedQuery === 'string' ? typedQuery : '')
              setQuickAddOpen(true)
            }}
          />

          <div className="flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-[12.5px] text-blue-950">
            <Info className="mt-0.5 h-5 w-5 shrink-0 text-blue-700" />
            <span>
              {initialInward?.arNumber ? (
                <>
                  <strong>A.R. Number (Locked):</strong>{' '}
                  <span className="font-mono font-bold">{initialInward.arNumber}</span> — generated automatically and cannot be edited.
                </>
              ) : (
                <>
                  <strong>Automatic A.R. Numbering:</strong> Generated automatically when you click <strong>Confirm Receipt</strong>. Batch Number inherits it later in Production.
                </>
              )}
            </span>
          </div>

          <LockedTimestampBox
            label="Warehouse Receipt Date & Time"
            recordedAt={initialInward?.receivedAt || null}
            helper="Stamped automatically from live time. Cannot be edited."
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              id="inw-qty"
              label="Actual Received Quantity"
              type="number"
              min="0"
              step="any"
              required
              value={form.receivedQty}
              onChange={(e) => handleChange('receivedQty', e.target.value)}
              error={errors.receivedQty}
              placeholder="e.g., 250"
            />
            <Select
              id="inw-unit"
              label="Unit"
              required
              value={form.unit}
              onChange={(e) => handleChange('unit', e.target.value)}
              options={UNITS}
            />
            <Input
              id="inw-pkgs"
              label="Packages Description"
              required
              value={form.packagesReceived}
              onChange={(e) => handleChange('packagesReceived', e.target.value)}
              error={errors.packagesReceived}
              placeholder="e.g., 12 HDPE Drums"
            />
            <Select
              id="inw-loc"
              label="Storage Location"
              required
              value={form.storageLocation}
              onChange={(e) => handleChange('storageLocation', e.target.value)}
              options={STORAGE_LOCATIONS}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {primaryToggles.map(renderToggle)}
          </div>

          {form.hasDiscrepancy && (
            <Textarea
              id="inw-disc"
              label="Discrepancy Details"
              required
              rows={2}
              value={form.discrepancyNotes}
              onChange={(e) => handleChange('discrepancyNotes', e.target.value)}
              error={errors.discrepancyNotes}
              placeholder="Describe damaged drums, short quantity, label mismatch..."
            />
          )}

          <div className="rounded-xl border border-slate-200 bg-slate-50/70">
            <button
              type="button"
              onClick={() => setShowOptional((prev) => !prev)}
              className="flex w-full cursor-pointer items-center justify-between px-4 py-3 text-left text-[13.5px] font-semibold text-slate-800"
            >
              <span>More Details (Optional: Dates, Supplier COA, Labels, Checklist)</span>
              {showOptional ? <ChevronUp className="h-5 w-5 shrink-0" /> : <ChevronDown className="h-5 w-5 shrink-0" />}
            </button>

            {showOptional && (
              <div className="space-y-4 border-t border-slate-200 p-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <Input
                    id="inw-coa"
                    label="Supplier COA Ref (External)"
                    value={form.coaRef}
                    onChange={(e) => handleChange('coaRef', e.target.value)}
                    placeholder="e.g., COA-SUP-881"
                  />
                  <Input
                    id="inw-cnt"
                    label="Containers (for labels)"
                    type="number"
                    min="1"
                    max="500"
                    value={form.containerCount}
                    onChange={(e) => handleChange('containerCount', e.target.value)}
                  />
                  <Input
                    id="inw-mfg"
                    label="Mfg Date"
                    type="date"
                    value={form.mfgDate}
                    onChange={(e) => handleChange('mfgDate', e.target.value)}
                  />
                  <Input
                    id="inw-exp"
                    label="Expiry Date (FIFO)"
                    type="date"
                    value={form.expiryDate}
                    onChange={(e) => handleChange('expiryDate', e.target.value)}
                  />
                  <Input
                    id="inw-retest"
                    label="Retest Date"
                    type="date"
                    value={form.retestDate}
                    onChange={(e) => handleChange('retestDate', e.target.value)}
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {extraToggles.map(renderToggle)}
                </div>

                <Textarea
                  id="inw-remarks"
                  label="Remarks"
                  rows={2}
                  value={form.remarks}
                  onChange={(e) => handleChange('remarks', e.target.value)}
                  placeholder="Receiving notes or handling precautions..."
                />
              </div>
            )}
          </div>
        </form>
      </Modal>

      <MaterialMasterModal
        open={quickAddOpen}
        onClose={() => setQuickAddOpen(false)}
        initialName={quickAddName}
        onSave={handleQuickRegister}
      />
    </>
  )
}

export function InwardFormModal({ open, onClose, gateArrival, initialInward, onSave }) {
  if (!open || (!gateArrival && !initialInward)) return null
  return (
    <InwardFormContent
      key={initialInward?.id ?? gateArrival?.gateEntryId}
      gateArrival={gateArrival}
      initialInward={initialInward}
      onClose={onClose}
      onSave={onSave}
    />
  )
}
