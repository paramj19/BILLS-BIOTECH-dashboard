import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Check,
  Package,
  RotateCcw,
  Truck,
  UserPlus,
  X,
} from 'lucide-react'
import { Button } from '../../../components/common/Button'
import { Card, CardContent, CardHeader } from '../../../components/common/Card'
import { ConfirmDialog } from '../../../components/common/ConfirmDialog'
import { PageHeader } from '../../../components/common/PageHeader'
import { StatCard } from '../../../components/common/StatCard'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { usePermission } from '../../../core/permissions/usePermission'
import { ENTRY_GATE_PERMISSIONS } from '../permissions'
import { RejectionModal } from '../components/RejectionModal'
import { useEntryGate } from '../hooks/useEntryGate'
import {
  MATERIAL_DIRECTIONS,
  QA_STATUS,
  VEHICLE_STATUS,
  VISITOR_STATUS,
} from '../utils/constants'
import { formatTimeOnly, isSameLocalDay } from '../utils/formatters'

export function GateDashboardPage() {
  const navigate = useNavigate()
  const { can } = usePermission()
  const canCreate = can(ENTRY_GATE_PERMISSIONS.CREATE)
  const canApprove = can(ENTRY_GATE_PERMISSIONS.APPROVE)
  const canReset = can(ENTRY_GATE_PERMISSIONS.RESET_DEMO)
  const {
    visitors,
    vehicles,
    materials,
    activities,
    approveVisitor,
    rejectVisitor,
    resetAllDemoData,
  } = useEntryGate()

  const [rejectTarget, setRejectTarget] = useState(null)
  const [confirmResetOpen, setConfirmResetOpen] = useState(false)

  const totalVisitorsToday = visitors.filter(
    (v) => isSameLocalDay(v.createdAt) || isSameLocalDay(v.expectedArrival)
  ).length
  const insideVisitors = visitors.filter(
    (v) => v.status === VISITOR_STATUS.INSIDE
  ).length
  const totalVehiclesToday = vehicles.filter((v) =>
    isSameLocalDay(v.arrivalTime)
  ).length
  const incomingMaterialVehicles = materials.filter(
    (m) => m.direction === MATERIAL_DIRECTIONS.INCOMING
  ).length
  const outgoingDispatchVehicles = materials.filter(
    (m) => m.direction === MATERIAL_DIRECTIONS.OUTGOING
  ).length
  const pendingHostApprovals = visitors.filter(
    (v) => v.status === VISITOR_STATUS.PENDING
  )
  const pendingQaDispatches = materials.filter(
    (m) =>
      m.direction === MATERIAL_DIRECTIONS.OUTGOING &&
      m.category === 'Finished Goods' &&
      m.qaStatus === QA_STATUS.PENDING
  )
  const vehiclesInside = vehicles.filter(
    (v) => v.status === VEHICLE_STATUS.INSIDE
  ).length

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Security Office"
        title="Entry Gate Dashboard"
        subtitle="Quickly register visitors, vehicles, and materials or check today's gate status."
        actions={
          canReset && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setConfirmResetOpen(true)}
            >
              <RotateCcw className="h-4 w-4" />
              Reset Demo
            </Button>
          )
        }
      />

      {/* Big Primary Action Buttons right at the top */}
      {canCreate && (
      <section aria-label="Quick gate actions" className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <button
          type="button"
          onClick={() => navigate('/entry-gate/visitors?action=new')}
          className="flex cursor-pointer items-center gap-4 rounded-xl border-2 border-blue-700 bg-blue-700 px-4 py-2.5.5 text-left text-white shadow-sm transition-colors hover:bg-blue-800"
        >
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15">
            <UserPlus className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <div className="text-[14px] font-bold">+ New Visitor</div>
            <div className="text-[13px] text-blue-100">Log entry & get pass</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigate('/entry-gate/vehicles?action=new')}
          className="flex cursor-pointer items-center gap-4 rounded-xl border-2 border-slate-200 bg-white px-4 py-2.5.5 text-left text-slate-900 shadow-sm transition-colors hover:border-blue-500 hover:bg-blue-50/40"
        >
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
            <Truck className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <div className="text-[14px] font-bold">+ New Vehicle</div>
            <div className="text-[13px] text-slate-600">Arrival & checklist</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigate('/entry-gate/materials?action=new')}
          className="flex cursor-pointer items-center gap-4 rounded-xl border-2 border-slate-200 bg-white px-4 py-2.5.5 text-left text-slate-900 shadow-sm transition-colors hover:border-blue-500 hover:bg-blue-50/40"
        >
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
            <Package className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <div className="text-[14px] font-bold">+ Material Entry</div>
            <div className="text-[13px] text-slate-600">Incoming or dispatch</div>
          </div>
        </button>
      </section>
      )}

      {/* 4 Headline KPIs */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Visitors Inside"
          value={insideVisitors}
          badge={insideVisitors > 0 ? 'Active' : 'None'}
          trend={insideVisitors > 0 ? 'up' : 'neutral'}
          helper={`${totalVisitorsToday} registered today`}
          icon="UserCheck"
        />
        <StatCard
          label="Waiting Approval"
          value={pendingHostApprovals.length}
          badge={pendingHostApprovals.length > 0 ? 'Action Needed' : 'All Clear'}
          trend={pendingHostApprovals.length > 0 ? 'warning' : 'up'}
          helper="Host confirmation needed"
          icon="Clock"
        />
        <StatCard
          label="Vehicles Inside"
          value={vehiclesInside}
          badge={`${totalVehiclesToday} today`}
          trend="info"
          helper={`${incomingMaterialVehicles} incoming • ${outgoingDispatchVehicles} dispatch`}
          icon="Truck"
        />
        <StatCard
          label="QA Held Dispatches"
          value={pendingQaDispatches.length}
          badge={pendingQaDispatches.length > 0 ? 'Held' : 'Clear'}
          trend={pendingQaDispatches.length > 0 ? 'warning' : 'up'}
          helper={`${outgoingDispatchVehicles} outgoing total`}
          icon="ArrowUpFromLine"
        />
      </section>

      {/* Action Needed Lists */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {/* Waiting Host Approvals */}
        <Card>
          <CardHeader
            title="Visitors Waiting Approval"
            subtitle="Tap Approve or Reject after calling the host."
            action={
              <StatusBadge tone={pendingHostApprovals.length > 0 ? 'warning' : 'success'}>
                {pendingHostApprovals.length} Waiting
              </StatusBadge>
            }
          />
          <CardContent className="p-0">
            {pendingHostApprovals.length === 0 ? (
              <p className="px-6 py-8 text-center text-[12.5px] text-slate-600">
                No visitors waiting right now.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {pendingHostApprovals.map((v) => (
                  <li key={v.id} className="space-y-3 px-4 py-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[13.5px] font-bold text-slate-900">{v.name}</div>
                        <div className="text-[13px] text-slate-600">
                          {v.company} • Meeting <strong>{v.hostName}</strong>
                        </div>
                      </div>
                      <span className="shrink-0 tabular-nums text-[13px] font-medium text-slate-600">
                        {formatTimeOnly(v.expectedArrival)}
                      </span>
                    </div>
                    {canApprove && (
                    <div className="flex flex-wrap gap-2.5">
                      <Button
                        variant="success"
                        size="sm"
                        onClick={() => approveVisitor(v.id)}
                      >
                        <Check className="h-4 w-4" />
                        Approve
                      </Button>
                      <Button
                        variant="danger-outline"
                        size="sm"
                        onClick={() => setRejectTarget(v)}
                      >
                        <X className="h-4 w-4" />
                        Reject
                      </Button>
                    </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Dispatches Held for QA + Recent Activity */}
        <div className="space-y-4">
          <Card>
            <CardHeader
              title="Trucks Waiting for QA Approval"
              subtitle="Finished goods cannot exit until QA approves."
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => navigate('/entry-gate/materials?tab=outgoing')}
                >
                  Open Dispatch
                </Button>
              }
            />
            <CardContent className="p-0">
              {pendingQaDispatches.length === 0 ? (
                <p className="px-6 py-6 text-center text-[12.5px] text-slate-600">
                  No trucks currently waiting for QA.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {pendingQaDispatches.map((m) => (
                    <li key={m.id} className="px-4 py-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-[12.5px] font-bold text-slate-900">
                          {m.vehicleNumber}
                        </span>
                        <StatusBadge tone="warning" dot>
                          QA Pending
                        </StatusBadge>
                      </div>
                      <p className="mt-1 text-[13.5px] font-medium text-slate-700">
                        {m.customerName}{m.batchNumber ? ` • Batch ${m.batchNumber}` : ''}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader
              title="Recent Gate Updates"
              action={
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => navigate('/entry-gate/register')}
                >
                  Full Log →
                </Button>
              }
            />
            <CardContent className="p-0">
              <ul className="divide-y divide-slate-100">
                {activities.slice(0, 5).map((act) => (
                  <li key={act.id} className="flex items-start justify-between gap-3 px-6 py-3.5">
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold text-slate-900">
                        {act.action}
                      </div>
                      <p className="text-[13.5px] text-slate-600">{act.summary}</p>
                    </div>
                    <span className="shrink-0 tabular-nums text-[13px] font-medium text-slate-600">
                      {formatTimeOnly(act.timestamp)}
                    </span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>
      </div>

      <RejectionModal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title={`Reject Visitor — ${rejectTarget?.name ?? ''}`}
        onConfirm={(reason) => rejectVisitor(rejectTarget.id, reason)}
      />

      <ConfirmDialog
        open={confirmResetOpen}
        onClose={() => setConfirmResetOpen(false)}
        onConfirm={resetAllDemoData}
        title="Reset Demo Data?"
        message="This will restore the original sample visitors, vehicles, materials, and gate passes."
        confirmLabel="Yes, Reset Data"
      />
    </div>
  )
}
