import { useState } from 'react'
import { CheckSquare, ChevronDown, ChevronUp, Square } from 'lucide-react'
import { Button } from '../../../components/common/Button'
import { Input } from '../../../components/common/Input'
import { Modal } from '../../../components/common/Modal'
import { Select } from '../../../components/common/Select'
import { Textarea } from '../../../components/common/Textarea'
import { DEPARTMENTS, VISITOR_STATUS } from '../utils/constants'
import { LiveClockField } from './LiveClockField'

function getInitialForm(initialData) {
  if (initialData) {
    return {
      name: initialData.name || '',
      mobile: initialData.mobile || '',
      company: initialData.company || '',
      idReference: initialData.idReference || '',
      purpose: initialData.purpose || '',
      department: initialData.department || DEPARTMENTS[0],
      hostName: initialData.hostName || '',
      agencyVerified: Boolean(initialData.agencyVerified),
      vehicleDetails: initialData.vehicleDetails || '',
      remarks: initialData.remarks || '',
    }
  }
  return {
    name: '',
    mobile: '',
    company: '',
    idReference: '',
    purpose: '',
    department: DEPARTMENTS[0],
    hostName: '',
    agencyVerified: false,
    vehicleDetails: '',
    remarks: '',
  }
}

function VisitorFormContent({ initialData, onClose, onSave }) {
  const [form, setForm] = useState(() => getInitialForm(initialData))
  const [errors, setErrors] = useState({})
  const [showOptional, setShowOptional] = useState(() =>
    Boolean(initialData?.vehicleDetails || initialData?.idReference || initialData?.remarks)
  )

  const isEditing = Boolean(initialData)

  const handleChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }))
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: '' }))
  }

  const validate = () => {
    const next = {}
    if (!form.name.trim()) next.name = 'Enter visitor name.'
    if (!form.mobile.trim()) next.mobile = 'Enter mobile number.'
    if (!form.company.trim()) next.company = 'Enter company or agency.'
    if (!form.purpose.trim()) next.purpose = 'Enter reason for visit.'
    if (!form.hostName.trim()) next.hostName = 'Enter who they are meeting.'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const submitWithMode = (submitForApproval) => {
    if (!validate()) return
    // Timestamps are intentionally NOT sent from the form — EntryGateProvider stamps real-time clock values.
    onSave({ ...form }, submitForApproval)
    onClose()
  }

  const canSaveDraft =
    !isEditing || initialData?.status === VISITOR_STATUS.DRAFT

  return (
    <Modal
      open
      onClose={onClose}
      title={isEditing ? 'Edit Visitor' : 'New Visitor Entry'}
      subtitle="Fill the main details below and send for host approval."
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          {canSaveDraft && (
            <Button variant="secondary" onClick={() => submitWithMode(false)}>
              Save Draft
            </Button>
          )}
          <Button variant="primary" onClick={() => submitWithMode(true)}>
            Send for Approval
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <LiveClockField
          label={isEditing ? 'Recorded Arrival Time' : 'Arrival / Registration Time'}
          recordedAt={initialData?.entryTime || initialData?.expectedArrival || null}
          helper={
            isEditing
              ? 'Original arrival timestamp is locked and cannot be changed.'
              : 'Current real-time clock is stamped automatically on save. Exit time is stamped on Check Out.'
          }
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            id="visitor-name"
            label="Visitor Name"
            required
            value={form.name}
            onChange={(e) => handleChange('name', e.target.value)}
            error={errors.name}
            placeholder="Full name"
          />
          <Input
            id="visitor-mobile"
            label="Mobile Number"
            required
            value={form.mobile}
            onChange={(e) => handleChange('mobile', e.target.value)}
            error={errors.mobile}
            placeholder="10-digit number"
          />
          <Input
            id="visitor-company"
            label="Company / Agency"
            required
            className="sm:col-span-2"
            value={form.company}
            onChange={(e) => handleChange('company', e.target.value)}
            error={errors.company}
            placeholder="Where the visitor is from"
          />
          <Select
            id="visitor-dept"
            label="Department"
            required
            value={form.department}
            onChange={(e) => handleChange('department', e.target.value)}
            options={DEPARTMENTS}
          />
          <Input
            id="visitor-host"
            label="Person to Meet (Host)"
            required
            value={form.hostName}
            onChange={(e) => handleChange('hostName', e.target.value)}
            error={errors.hostName}
            placeholder="Employee name"
          />
          <Input
            id="visitor-purpose"
            label="Reason for Visit"
            required
            className="sm:col-span-2"
            value={form.purpose}
            onChange={(e) => handleChange('purpose', e.target.value)}
            error={errors.purpose}
            placeholder="e.g., Meeting, delivery, maintenance work"
          />

          <button
            type="button"
            onClick={() => handleChange('agencyVerified', !form.agencyVerified)}
            className={`sm:col-span-2 flex min-h-[40px] cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors ${
              form.agencyVerified
                ? 'border-emerald-500 bg-emerald-50 text-emerald-950'
                : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
            }`}
          >
            {form.agencyVerified ? (
              <CheckSquare className="h-6 w-6 shrink-0 text-emerald-700" />
            ) : (
              <Square className="h-6 w-6 shrink-0 text-slate-400" />
            )}
            <span className="text-[13.5px] font-semibold">
              Visitor agency / company cross-verified
            </span>
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70">
          <button
            type="button"
            onClick={() => setShowOptional((prev) => !prev)}
            className="flex w-full cursor-pointer items-center justify-between px-4 py-3 text-[13.5px] font-semibold text-slate-700"
          >
            <span>More Details (Optional: ID, Vehicle, Notes)</span>
            {showOptional ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
          </button>

          {showOptional && (
            <div className="grid grid-cols-1 gap-4 border-t border-slate-200 p-4 sm:grid-cols-2">
              <Input
                id="visitor-id-ref"
                label="ID Proof Number (Demo)"
                value={form.idReference}
                onChange={(e) => handleChange('idReference', e.target.value)}
                placeholder="e.g., DEMO-ID-1024"
              />
              <Input
                id="visitor-vehicle"
                label="Vehicle Number"
                value={form.vehicleDetails}
                onChange={(e) => handleChange('vehicleDetails', e.target.value)}
                placeholder="e.g., MH-12-AB-1234"
              />
              <Textarea
                id="visitor-remarks"
                label="Notes"
                className="sm:col-span-2"
                rows={2}
                value={form.remarks}
                onChange={(e) => handleChange('remarks', e.target.value)}
                placeholder="Any gate instructions..."
              />
            </div>
          )}
        </div>
      </div>
    </Modal>
  )
}

export function VisitorFormModal({ open, onClose, initialData, onSave }) {
  if (!open) return null
  return (
    <VisitorFormContent
      key={initialData?.id ?? 'new-visitor'}
      initialData={initialData}
      onClose={onClose}
      onSave={onSave}
    />
  )
}
