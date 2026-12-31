import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CheckSquare, LogIn, LogOut, Plus, Search } from 'lucide-react'
import { Button } from '../../../components/common/Button'
import { Card } from '../../../components/common/Card'
import { DataTable } from '../../../components/common/DataTable'
import { PageHeader } from '../../../components/common/PageHeader'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { usePermission } from '../../../core/permissions/usePermission'
import { ENTRY_GATE_PERMISSIONS } from '../permissions'
import { DetailDrawerModal } from '../components/DetailDrawerModal'
import { VehicleFormModal } from '../components/VehicleFormModal'
import { VehicleInspectionModal } from '../components/VehicleInspectionModal'
import { useEntryGate } from '../hooks/useEntryGate'
import { useNow } from '../hooks/useNow'
import {
  VEHICLE_INSPECTION_ITEMS,
  VEHICLE_STATUS,
  VEHICLE_STATUS_TONE,
} from '../utils/constants'
import { formatDateTime, formatDuration, formatTimeOnly } from '../utils/formatters'

export function VehicleManagementPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { can } = usePermission()
  const canCreate = can(ENTRY_GATE_PERMISSIONS.CREATE)
  const canEdit = can(ENTRY_GATE_PERMISSIONS.EDIT)
  const {
    vehicles,
    createVehicle,
    updateVehicle,
    saveVehicleInspection,
    checkInVehicle,
    checkOutVehicle,
  } = useEntryGate()

  const [search, setSearch] = useState('')
  const [directionFilter, setDirectionFilter] = useState('All')
  const nowMs = useNow()
  const [formOpen, setFormOpen] = useState(() => canCreate && searchParams.get('action') === 'new')
  const [editingVehicle, setEditingVehicle] = useState(null)
  const [inspectingVehicle, setInspectingVehicle] = useState(null)
  const [detailVehicle, setDetailVehicle] = useState(null)

  useEffect(() => {
    if (searchParams.get('action') === 'new') {
      const next = new URLSearchParams(searchParams)
      next.delete('action')
      setSearchParams(next, { replace: true })
    }
  }, [searchParams, setSearchParams])

  const filteredVehicles = useMemo(() => {
    const q = search.trim().toLowerCase()
    return vehicles.filter((v) => {
      if (directionFilter !== 'All' && v.direction !== directionFilter) return false
      if (!q) return true
      return [v.id, v.registrationNumber, v.driverName, v.company, v.vehicleType, v.purpose]
        .filter(Boolean)
        .some((val) => val.toLowerCase().includes(q))
    })
  }, [vehicles, search, directionFilter])

  const getPassedChecks = (inspection) =>
    VEHICLE_INSPECTION_ITEMS.filter((item) => Boolean(inspection?.[item.key])).length

  const columns = [
    {
      key: 'reg',
      header: 'Vehicle',
      render: (row) => (
        <div>
          <div className="font-mono text-[13.5px] font-bold text-slate-900">
            {row.registrationNumber}
          </div>
          <div className="text-[13px] text-slate-600">
            {row.direction} • {row.vehicleType}
          </div>
        </div>
      ),
    },
    {
      key: 'driver',
      header: 'Driver & Company',
      render: (row) => (
        <div>
          <div className="text-[13px] font-semibold text-slate-900">{row.driverName}</div>
          <div className="text-[13px] text-slate-600">{row.company}</div>
        </div>
      ),
    },
    {
      key: 'inspection',
      header: 'Check',
      render: (row) => {
        const count = getPassedChecks(row.inspection)
        const total = VEHICLE_INSPECTION_ITEMS.length
        return (
          <StatusBadge tone={count === total ? 'success' : count > 0 ? 'warning' : 'neutral'}>
            {count}/{total} OK
          </StatusBadge>
        )
      },
    },
    {
      key: 'time',
      header: 'Time & Stay',
      render: (row) => (
        <div className="tabular-nums text-[13.5px] text-slate-700">
          <div>In: {formatTimeOnly(row.arrivalTime)}</div>
          {row.departureTime && <div className="text-slate-600">Out: {formatTimeOnly(row.departureTime)}</div>}
          <div className="mt-0.5 text-[13px] font-bold text-blue-800">
            Stay: {formatDuration(row.arrivalTime, row.departureTime, nowMs)}
          </div>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <StatusBadge tone={VEHICLE_STATUS_TONE[row.status] ?? 'neutral'} dot>
          {row.status}
        </StatusBadge>
      ),
    },
    {
      key: 'actions',
      header: 'Next Step',
      align: 'right',
      render: (row) => (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {canEdit && row.status !== VEHICLE_STATUS.CHECKED_OUT && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setInspectingVehicle(row)}
            >
              <CheckSquare className="h-4 w-4 text-blue-700" />
              Inspect
            </Button>
          )}
          {canEdit &&
            (row.status === VEHICLE_STATUS.PENDING_INSPECTION ||
              row.status === VEHICLE_STATUS.INSPECTED) && (
              <Button variant="primary" size="sm" onClick={() => checkInVehicle(row.id)}>
                <LogIn className="h-4 w-4" />
                Check In
              </Button>
            )}
          {canEdit && row.status === VEHICLE_STATUS.INSIDE && (
            <Button variant="primary" size="sm" onClick={() => checkOutVehicle(row.id)}>
              <LogOut className="h-4 w-4" />
              Check Out
            </Button>
          )}
          <Button variant="secondary" size="sm" onClick={() => setDetailVehicle(row)}>
            Details
          </Button>
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Entry Gate"
        title="Vehicles"
        subtitle="Log arriving or leaving vehicles, complete the 5-point check, and mark Check In / Check Out."
        actions={
          canCreate ? (
            <Button
              size="lg"
              onClick={() => {
                setEditingVehicle(null)
                setFormOpen(true)
              }}
            >
              <Plus className="h-5 w-5" />
              New Vehicle
            </Button>
          ) : (
            <StatusBadge tone="neutral">Read-Only</StatusBadge>
          )
        }
      />

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4.5 w-4.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search vehicle number, driver, or company..."
              className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-4 pl-9 text-[13.5px] text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {['All', 'Incoming', 'Outgoing'].map((dir) => (
              <button
                key={dir}
                type="button"
                onClick={() => setDirectionFilter(dir)}
                className={`cursor-pointer rounded-lg border px-4 py-2 text-[13.5px] font-semibold transition-colors ${
                  directionFilter === dir
                    ? 'border-blue-700 bg-blue-700 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {dir}
              </button>
            ))}
          </div>
        </div>

        <DataTable columns={columns} data={filteredVehicles} />
      </Card>

      <VehicleFormModal
        open={formOpen}
        onClose={() => {
          setFormOpen(false)
          setEditingVehicle(null)
        }}
        initialData={editingVehicle}
        onSave={(payload) =>
          editingVehicle
            ? updateVehicle(editingVehicle.id, payload)
            : createVehicle(payload)
        }
      />

      <VehicleInspectionModal
        open={Boolean(inspectingVehicle)}
        onClose={() => setInspectingVehicle(null)}
        vehicle={inspectingVehicle}
        onSave={saveVehicleInspection}
      />

      <DetailDrawerModal
        open={Boolean(detailVehicle)}
        onClose={() => setDetailVehicle(null)}
        title={detailVehicle?.registrationNumber}
        subtitle={`Vehicle ID: ${detailVehicle?.id ?? ''}`}
        badge={detailVehicle?.status}
        badgeTone={VEHICLE_STATUS_TONE[detailVehicle?.status] ?? 'neutral'}
        footerActions={
          canEdit && detailVehicle && detailVehicle.status !== VEHICLE_STATUS.CHECKED_OUT && (
            <Button
              variant="secondary"
              onClick={() => {
                setEditingVehicle(detailVehicle)
                setDetailVehicle(null)
                setFormOpen(true)
              }}
            >
              Edit Details
            </Button>
          )
        }
        fields={
          detailVehicle
            ? [
                { label: 'Direction', value: detailVehicle.direction },
                { label: 'Vehicle Type', value: detailVehicle.vehicleType },
                { label: 'Driver Name', value: detailVehicle.driverName },
                { label: 'Driver Mobile', value: detailVehicle.driverMobile },
                { label: 'Company / Vendor', value: detailVehicle.company },
                { label: 'Checked By', value: detailVehicle.inspectedBy || 'Pending' },
                { label: 'Arrival Time', value: formatDateTime(detailVehicle.arrivalTime) },
                { label: 'Departure Time', value: formatDateTime(detailVehicle.departureTime) },
                {
                  label: 'Duration of Stay',
                  value: formatDuration(detailVehicle.arrivalTime, detailVehicle.departureTime, nowMs),
                },
                { label: 'Purpose', value: detailVehicle.purpose, fullWidth: true },
                { label: 'Notes', value: detailVehicle.inspectionRemarks || '—', fullWidth: true },
              ]
            : []
        }
        extraContent={
          detailVehicle && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="mb-2.5 text-[12px] font-bold tracking-wide text-slate-600 uppercase">
                Safety Checklist
              </div>
              <ul className="space-y-2 text-[13px]">
                {VEHICLE_INSPECTION_ITEMS.map((item) => {
                  const passed = Boolean(detailVehicle.inspection?.[item.key])
                  return (
                    <li key={item.key} className="flex items-center justify-between gap-2">
                      <span className="text-slate-700">{item.label}</span>
                      <StatusBadge tone={passed ? 'success' : 'neutral'}>
                        {passed ? 'OK' : 'Pending'}
                      </StatusBadge>
                    </li>
                  )
                })}
              </ul>
            </div>
          )
        }
      />
    </div>
  )
}
