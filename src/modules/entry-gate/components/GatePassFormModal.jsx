import { useState } from 'react'
import { Button } from '../../../components/common/Button'
import { Input } from '../../../components/common/Input'
import { Modal } from '../../../components/common/Modal'
import { Select } from '../../../components/common/Select'
import { Textarea } from '../../../components/common/Textarea'
import { DEPARTMENTS, GATE_PASS_TYPES } from '../utils/constants'

const DEFAULT_FORM = {
  passType: 'Vendor',
  personName: '',
  organization: '',
  department: DEPARTMENTS[0],
  purpose: '',
  hostName: '',
  remarks: '',
}

function GatePassFormContent({ onClose, onSave }) {
  const [form, setForm] = useState(DEFAULT_FORM)
  const [errors, setErrors] = useState({})

  const handleChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }))
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: '' }))
  }

  const handleSubmit = (event) => {
    event.preventDefault()
    const next = {}
    if (!form.personName.trim()) next.personName = 'Person name is required.'
    if (!form.organization.trim()) next.organization = 'Company/department is required.'
    if (!form.purpose.trim()) next.purpose = 'Purpose is required.'
    if (!form.hostName.trim()) next.hostName = 'Host / approving authority is required.'
    setErrors(next)
    if (Object.keys(next).length > 0) return

    onSave(form)
    onClose()
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Issue New Demonstration Gate Pass"
      subtitle="Supports Visitor, Vendor, and Employee temporary movement passes."
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="gate-pass-form">
            Create Gate Pass
          </Button>
        </>
      }
    >
      <form id="gate-pass-form" onSubmit={handleSubmit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Select
          id="gp-type"
          label="Pass Type"
          required
          value={form.passType}
          onChange={(e) => handleChange('passType', e.target.value)}
          options={GATE_PASS_TYPES}
        />
        <Select
          id="gp-dept"
          label="Department"
          required
          value={form.department}
          onChange={(e) => handleChange('department', e.target.value)}
          options={DEPARTMENTS}
        />
        <Input
          id="gp-person"
          label="Person's Name"
          required
          value={form.personName}
          onChange={(e) => handleChange('personName', e.target.value)}
          error={errors.personName}
          placeholder="Name (or Employee ID for staff)"
        />
        <Input
          id="gp-org"
          label="Company / Organization"
          required
          value={form.organization}
          onChange={(e) => handleChange('organization', e.target.value)}
          error={errors.organization}
          placeholder="e.g., Bills Biotech — Internal"
        />
        <Input
          id="gp-host"
          label="Host / Approving Authority"
          required
          className="sm:col-span-2"
          value={form.hostName}
          onChange={(e) => handleChange('hostName', e.target.value)}
          error={errors.hostName}
          placeholder="e.g., Rohan Deshmukh"
        />
        <Input
          id="gp-purpose"
          label="Purpose of Entry / Temporary Movement"
          required
          className="sm:col-span-2"
          value={form.purpose}
          onChange={(e) => handleChange('purpose', e.target.value)}
          error={errors.purpose}
          placeholder="Describe the authorized activity"
        />
        <Textarea
          id="gp-remarks"
          label="Remarks"
          className="sm:col-span-2"
          rows={2}
          value={form.remarks}
          onChange={(e) => handleChange('remarks', e.target.value)}
          placeholder="Expected return time, safety briefing, or escort notes..."
        />
      </form>
    </Modal>
  )
}

export function GatePassFormModal({ open, onClose, onSave }) {
  if (!open) return null
  return <GatePassFormContent onClose={onClose} onSave={onSave} />
}
