import { useState } from 'react'
import { AlertTriangle, Info } from 'lucide-react'
import { Button } from '../../../components/common/Button'
import { Input } from '../../../components/common/Input'
import { Modal } from '../../../components/common/Modal'
import { Select } from '../../../components/common/Select'
import { Textarea } from '../../../components/common/Textarea'
import { MATERIAL_CATEGORIES, MATERIAL_DIRECTIONS } from '../utils/constants'
import { LiveClockField } from './LiveClockField'

function getInitialForm(defaultDirection, initialData) {
  if (initialData) {
    return {
      direction: initialData.direction,
      category: initialData.category || MATERIAL_CATEGORIES[0],
      supplierName: initialData.supplierName || '',
      poNumber: initialData.poNumber || '',
      packageCount: initialData.packageCount || '',
      customerName: initialData.customerName || '',
      dispatchRef: initialData.dispatchRef || '',
      batchNumber: initialData.batchNumber || '',
      quantityDetails: initialData.quantityDetails || '',
      materialDescription: initialData.materialDescription || '',
      vehicleNumber: initialData.vehicleNumber || '',
      driverDetails: initialData.driverDetails || '',
      remarks: initialData.remarks || '',
    }
  }
  const isIncoming = defaultDirection === MATERIAL_DIRECTIONS.INCOMING
  return {
    direction: defaultDirection,
    category: isIncoming ? 'Raw Material / Excipient' : 'Finished Goods',
    supplierName: '',
    poNumber: '',
    packageCount: '',
    customerName: '',
    dispatchRef: '',
    batchNumber: '',
    quantityDetails: '',
    materialDescription: '',
    vehicleNumber: '',
    driverDetails: '',
    remarks: '',
  }
}

function MaterialFormContent({ defaultDirection, initialData, onClose, onSave }) {
  const [form, setForm] = useState(() => getInitialForm(defaultDirection, initialData))
  const [errors, setErrors] = useState({})

  const isIncoming = form.direction === MATERIAL_DIRECTIONS.INCOMING

  const handleChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }))
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: '' }))
  }

  const handleSubmit = (event) => {
    event.preventDefault()
    const next = {}
    if (!form.materialDescription.trim()) next.materialDescription = 'Description is required.'
    if (!form.vehicleNumber.trim()) next.vehicleNumber = 'Vehicle number is required.'
    if (!form.driverDetails.trim()) next.driverDetails = 'Driver details are required.'

    if (isIncoming) {
      if (!form.supplierName.trim()) next.supplierName = 'Supplier name is required.'
      if (!form.poNumber.trim()) next.poNumber = 'PO number is required.'
      if (!form.packageCount.trim()) next.packageCount = 'Package/drum count is required.'
    } else {
      if (!form.customerName.trim()) next.customerName = 'Customer name is required.'
      if (!form.dispatchRef.trim()) next.dispatchRef = 'Dispatch reference is required.'
      if (!form.quantityDetails.trim()) next.quantityDetails = 'Quantity details are required.'
    }

    setErrors(next)
    if (Object.keys(next).length > 0) return

    // Timestamps are locked and stamped strictly by EntryGateProvider.
    onSave({ ...form })
    onClose()
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={
        initialData
          ? `Edit ${isIncoming ? 'Incoming Material' : 'Outgoing Dispatch'}`
          : isIncoming
          ? 'New Incoming Material'
          : 'New Outgoing Dispatch'
      }
      subtitle="Arrival and departure times are locked to the live real-time clock."
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="material-form">
            {initialData ? 'Save Changes' : isIncoming ? 'Save & Notify Warehouse' : 'Save Dispatch'}
          </Button>
        </>
      }
    >
      <form id="material-form" onSubmit={handleSubmit} className="space-y-4">
        {isIncoming ? (
          <div className="flex items-start gap-2.5 rounded-lg border border-blue-200 bg-blue-50/70 px-4 py-2.5 text-[15.5px] text-blue-900">
            <Info className="mt-0.5 h-4.5 w-4.5 shrink-0 text-blue-700" />
            <span>Saving this automatically alerts the <strong>Warehouse</strong> team.</span>
          </div>
        ) : (
          form.category === 'Finished Goods' && (
            <div className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-[15.5px] text-amber-950">
              <AlertTriangle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-amber-700" />
              <span>
                Finished goods stay locked until <strong>QA approves</strong> before exit.
              </span>
            </div>
          )
        )}

        <LiveClockField
          label={
            initialData
              ? isIncoming
                ? 'Recorded Arrival Time'
                : 'Recorded Staging Time'
              : isIncoming
              ? 'Arrival Time'
              : 'Gate Staging Time'
          }
          recordedAt={initialData?.arrivalTime || null}
          helper={
            initialData
              ? 'Original arrival and departure times are locked and cannot be edited.'
              : 'Stamped automatically on save. Departure time is stamped automatically when cleared to exit.'
          }
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            id="mat-category"
            label="Material Category"
            required
            disabled={Boolean(initialData)}
            value={form.category}
            onChange={(e) => handleChange('category', e.target.value)}
            options={MATERIAL_CATEGORIES}
          />
          <Input
            id="mat-vehicle"
            label="Vehicle Number"
            required
            value={form.vehicleNumber}
            onChange={(e) => handleChange('vehicleNumber', e.target.value)}
            error={errors.vehicleNumber}
            placeholder="e.g., MH-14-BT-4821"
          />

          {isIncoming ? (
            <>
              <Input
                id="mat-supplier"
                label="Supplier Name"
                required
                value={form.supplierName}
                onChange={(e) => handleChange('supplierName', e.target.value)}
                error={errors.supplierName}
                placeholder="e.g., Nova Excipients (Demo)"
              />
              <Input
                id="mat-po"
                label="PO Number"
                required
                value={form.poNumber}
                onChange={(e) => handleChange('poNumber', e.target.value)}
                error={errors.poNumber}
                placeholder="e.g., PO-DEMO-2026-901"
              />
              <Input
                id="mat-packages"
                label="Number of Packages / Drums"
                required
                value={form.packageCount}
                onChange={(e) => handleChange('packageCount', e.target.value)}
                error={errors.packageCount}
                placeholder="e.g., 16 HDPE Drums"
              />
            </>
          ) : (
            <>
              <Input
                id="mat-customer"
                label="Customer Name"
                required
                value={form.customerName}
                onChange={(e) => handleChange('customerName', e.target.value)}
                error={errors.customerName}
                placeholder="e.g., Apex Distributors (Demo)"
              />
              <Input
                id="mat-dispatch-ref"
                label="Dispatch Reference (External)"
                required
                value={form.dispatchRef}
                onChange={(e) => handleChange('dispatchRef', e.target.value)}
                error={errors.dispatchRef}
                placeholder="e.g., DSP-DEMO-2026-112"
              />
              <Input
                id="mat-qty"
                label="Quantity & Packaging"
                required
                value={form.quantityDetails}
                onChange={(e) => handleChange('quantityDetails', e.target.value)}
                error={errors.quantityDetails}
                placeholder="e.g., 30 Shipper Cartons"
              />
              <div className="sm:col-span-2 rounded-lg border border-blue-200 bg-blue-50/70 px-4 py-2.5 text-[14.5px] text-blue-950">
                {form.batchNumber ? (
                  <>
                    <strong>Batch Number (Read-Only):</strong>{' '}
                    <span className="font-mono font-bold">{form.batchNumber}</span>
                  </>
                ) : (
                  <>
                    <strong>Batch Number:</strong> Assigned automatically from the A.R. Number when Production creates the batch (no manual entry).
                  </>
                )}
              </div>
            </>
          )}

          <Input
            id="mat-driver"
            label="Driver Details"
            required
            value={form.driverDetails}
            onChange={(e) => handleChange('driverDetails', e.target.value)}
            error={errors.driverDetails}
            placeholder="Name & mobile number"
          />
          <Input
            id="mat-desc"
            label={isIncoming ? 'Material Description' : 'Product / Material Description'}
            required
            className="sm:col-span-2"
            value={form.materialDescription}
            onChange={(e) => handleChange('materialDescription', e.target.value)}
            error={errors.materialDescription}
            placeholder="Describe the material or product"
          />
          <Textarea
            id="mat-remarks"
            label="Notes (Optional)"
            className="sm:col-span-2"
            rows={2}
            value={form.remarks}
            onChange={(e) => handleChange('remarks', e.target.value)}
            placeholder="Challan number or bay note..."
          />
        </div>
      </form>
    </Modal>
  )
}

export function MaterialFormModal({
  open,
  onClose,
  defaultDirection = MATERIAL_DIRECTIONS.INCOMING,
  initialData,
  onSave,
}) {
  if (!open) return null
  return (
    <MaterialFormContent
      key={`${defaultDirection}-${initialData?.id ?? 'new'}`}
      defaultDirection={defaultDirection}
      initialData={initialData}
      onClose={onClose}
      onSave={onSave}
    />
  )
}
