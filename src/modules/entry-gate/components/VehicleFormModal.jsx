import { useState } from 'react'
import { Button } from '../../../components/common/Button'
import { Input } from '../../../components/common/Input'
import { Modal } from '../../../components/common/Modal'
import { Select } from '../../../components/common/Select'
import { Textarea } from '../../../components/common/Textarea'
import { VEHICLE_DIRECTIONS, VEHICLE_TYPES } from '../utils/constants'
import { LiveClockField } from './LiveClockField'

function getInitialForm(initialData) {
  if (initialData) {
    return {
      registrationNumber: initialData.registrationNumber || '',
      vehicleType: initialData.vehicleType || VEHICLE_TYPES[0],
      direction: initialData.direction || VEHICLE_DIRECTIONS[0],
      driverName: initialData.driverName || '',
      driverMobile: initialData.driverMobile || '',
      company: initialData.company || '',
      purpose: initialData.purpose || '',
      inspectionRemarks: initialData.inspectionRemarks || '',
    }
  }
  return {
    registrationNumber: '',
    vehicleType: VEHICLE_TYPES[0],
    direction: 'Incoming',
    driverName: '',
    driverMobile: '',
    company: '',
    purpose: '',
    inspectionRemarks: '',
  }
}

function VehicleFormContent({ initialData, onClose, onSave }) {
  const [form, setForm] = useState(() => getInitialForm(initialData))
  const [errors, setErrors] = useState({})

  const handleChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }))
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: '' }))
  }

  const handleSubmit = (event) => {
    event.preventDefault()
    const next = {}
    if (!form.registrationNumber.trim()) next.registrationNumber = 'Registration number is required.'
    if (!form.driverName.trim()) next.driverName = 'Driver name is required.'
    if (!form.driverMobile.trim()) next.driverMobile = 'Driver mobile is required.'
    if (!form.company.trim()) next.company = 'Company/vendor is required.'
    if (!form.purpose.trim()) next.purpose = 'Purpose is required.'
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
      title={initialData ? `Edit Vehicle — ${initialData.registrationNumber}` : 'New Vehicle Entry'}
      subtitle="Arrival and departure times are locked to the live real-time clock."
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="vehicle-form">
            {initialData ? 'Save Changes' : 'Register Vehicle'}
          </Button>
        </>
      }
    >
      <form id="vehicle-form" onSubmit={handleSubmit} className="space-y-5">
        <LiveClockField
          label={initialData ? 'Recorded Arrival Time' : 'Arrival Time'}
          recordedAt={initialData?.arrivalTime || null}
          helper={
            initialData
              ? 'Arrival and departure times are locked and cannot be edited.'
              : 'Current real-time clock is stamped automatically. Departure time is stamped on Check Out.'
          }
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            id="veh-reg"
            label="Vehicle Number"
            required
            value={form.registrationNumber}
            onChange={(e) => handleChange('registrationNumber', e.target.value)}
            error={errors.registrationNumber}
            placeholder="e.g., MH-14-BT-4821"
          />
          <Select
            id="veh-direction"
            label="Direction"
            required
            value={form.direction}
            onChange={(e) => handleChange('direction', e.target.value)}
            options={VEHICLE_DIRECTIONS}
          />
          <Select
            id="veh-type"
            label="Vehicle Type"
            required
            value={form.vehicleType}
            onChange={(e) => handleChange('vehicleType', e.target.value)}
            options={VEHICLE_TYPES}
          />
          <Input
            id="veh-company"
            label="Company / Vendor"
            required
            value={form.company}
            onChange={(e) => handleChange('company', e.target.value)}
            error={errors.company}
            placeholder="e.g., Nova Logistics (Demo)"
          />
          <Input
            id="veh-driver"
            label="Driver Name"
            required
            value={form.driverName}
            onChange={(e) => handleChange('driverName', e.target.value)}
            error={errors.driverName}
            placeholder="e.g., Mahesh Pawar"
          />
          <Input
            id="veh-mobile"
            label="Driver Mobile"
            required
            value={form.driverMobile}
            onChange={(e) => handleChange('driverMobile', e.target.value)}
            error={errors.driverMobile}
            placeholder="e.g., 98222-30112"
          />
          <Input
            id="veh-purpose"
            label="Purpose of Visit"
            required
            className="sm:col-span-2"
            value={form.purpose}
            onChange={(e) => handleChange('purpose', e.target.value)}
            error={errors.purpose}
            placeholder="e.g., Raw material delivery (PO Ref)"
          />
          <Textarea
            id="veh-remarks"
            label="Notes (Optional)"
            className="sm:col-span-2"
            rows={2}
            value={form.inspectionRemarks}
            onChange={(e) => handleChange('inspectionRemarks', e.target.value)}
            placeholder="Seal notes or gate bay details..."
          />
        </div>
      </form>
    </Modal>
  )
}

export function VehicleFormModal({ open, onClose, initialData, onSave }) {
  if (!open) return null
  return (
    <VehicleFormContent
      key={initialData?.id ?? 'new-vehicle'}
      initialData={initialData}
      onClose={onClose}
      onSave={onSave}
    />
  )
}
