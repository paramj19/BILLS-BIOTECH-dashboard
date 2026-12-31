import { useState } from 'react'
import { CheckSquare, Square } from 'lucide-react'
import { Button } from '../../../components/common/Button'
import { Modal } from '../../../components/common/Modal'
import { Textarea } from '../../../components/common/Textarea'
import { VEHICLE_INSPECTION_ITEMS } from '../utils/constants'

function VehicleInspectionContent({ vehicle, onClose, onSave }) {
  const [checks, setChecks] = useState(() => ({ ...vehicle.inspection }))
  const [remarks, setRemarks] = useState(() => vehicle.inspectionRemarks || '')

  const toggleItem = (key) => {
    setChecks((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  const passedCount = VEHICLE_INSPECTION_ITEMS.filter((item) => Boolean(checks[item.key])).length

  const handleSubmit = (event) => {
    event.preventDefault()
    onSave(vehicle.id, checks, remarks)
    onClose()
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Check Vehicle — ${vehicle.registrationNumber}`}
      subtitle={`Driver: ${vehicle.driverName} • ${vehicle.direction}`}
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="vehicle-inspection-form">
            Save Check ({passedCount}/{VEHICLE_INSPECTION_ITEMS.length} OK)
          </Button>
        </>
      }
    >
      <form id="vehicle-inspection-form" onSubmit={handleSubmit} className="space-y-5">
        <p className="text-[13.5px] text-slate-600">
          Tap each item that passes the gate check:
        </p>

        <ul className="space-y-2.5">
          {VEHICLE_INSPECTION_ITEMS.map((item) => {
            const checked = Boolean(checks[item.key])
            return (
              <li key={item.key}>
                <button
                  type="button"
                  onClick={() => toggleItem(item.key)}
                  className={`flex w-full cursor-pointer items-center gap-3.5 rounded-xl border px-4 py-3.5 text-left transition-colors ${
                    checked
                      ? 'border-blue-600 bg-blue-50 text-blue-950'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {checked ? (
                    <CheckSquare className="h-6 w-6 shrink-0 text-blue-700" />
                  ) : (
                    <Square className="h-6 w-6 shrink-0 text-slate-300" />
                  )}
                  <span className="text-[12.5px] font-semibold">{item.label}</span>
                </button>
              </li>
            )
          })}
        </ul>

        <Textarea
          id="inspection-remarks"
          label="Notes (Optional)"
          rows={2}
          value={remarks}
          onChange={(e) => setRemarks(e.target.value)}
          placeholder="Seal number or any issues noticed..."
        />
      </form>
    </Modal>
  )
}

export function VehicleInspectionModal({ open, onClose, vehicle, onSave }) {
  if (!open || !vehicle) return null
  return (
    <VehicleInspectionContent
      key={vehicle.id}
      vehicle={vehicle}
      onClose={onClose}
      onSave={onSave}
    />
  )
}
