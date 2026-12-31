import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowDownToLine,
  FlaskConical,
  PackageMinus,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react'
import { Button } from '../../../components/common/Button'
import { Card, CardContent, CardHeader } from '../../../components/common/Card'
import { ConfirmDialog } from '../../../components/common/ConfirmDialog'
import { PageHeader } from '../../../components/common/PageHeader'
import { StatCard } from '../../../components/common/StatCard'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { useWarehouse } from '../hooks/useWarehouse'
import { usePermission } from '../../../core/permissions/usePermission'
import { WAREHOUSE_PERMISSIONS } from '../permissions'
import {
  INWARD_STATUS,
  ISSUE_STATUS,
  QUARANTINE_STATUS,
} from '../utils/constants'
import { formatDateTime } from '../utils/formatters'

export function WarehouseDashboardPage() {
  const navigate = useNavigate()
  const {
    pendingGateArrivals,
    inwardRecords,
    quarantineRecords,
    inventoryItems,
    issues,
    returns,
    activities,
    refreshFromStorage,
    resetAllWarehouseDemoData,
  } = useWarehouse()

  useEffect(() => {
    refreshFromStorage()
  }, [refreshFromStorage])

  const [confirmReset, setConfirmReset] = useState(false)
  const { can } = usePermission()
  const canReceive = can(WAREHOUSE_PERMISSIONS.RECEIVE)
  const canQuarantine = can(WAREHOUSE_PERMISSIONS.MANAGE_QUARANTINE)
  const canQc = can(WAREHOUSE_PERMISSIONS.QC_HANDOVER)
  const canIssue = can(WAREHOUSE_PERMISSIONS.ISSUE)
  const canReset = can(WAREHOUSE_PERMISSIONS.RESET_DEMO)

  const pendingInwardCount =
    pendingGateArrivals.length +
    inwardRecords.filter(
      (r) =>
        r.status === INWARD_STATUS.PENDING_VERIFICATION ||
        r.status === INWARD_STATUS.VERIFIED ||
        r.status === INWARD_STATUS.DISCREPANCY
    ).length

  const totalInwardCount = inwardRecords.length

  const inQuarantineCount = quarantineRecords.filter(
    (q) =>
      q.qcStatus === QUARANTINE_STATUS.PENDING_VERIFICATION ||
      q.qcStatus === QUARANTINE_STATUS.QUARANTINED
  ).length

  const awaitingQcCount = quarantineRecords.filter(
    (q) =>
      q.qcStatus === QUARANTINE_STATUS.AWAITING_SAMPLING ||
      q.qcStatus === QUARANTINE_STATUS.QC_TESTING
  ).length

  const qcApprovedCount = quarantineRecords.filter(
    (q) => q.qcStatus === QUARANTINE_STATUS.QC_APPROVED
  ).length

  const qcRejectedCount = quarantineRecords.filter(
    (q) => q.qcStatus === QUARANTINE_STATUS.QC_REJECTED
  ).length

  const availableApprovedLots = inventoryItems.filter(
    (item) => item.isApproved && item.availableQty > 0
  ).length

  const pendingIssueRequests = issues.filter(
    (i) => i.status === ISSUE_STATUS.PENDING
  ).length

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Warehouse Management"
        badges={<StatusBadge tone="info" dot>Active Module</StatusBadge>}
        title="Warehouse Dashboard"
        subtitle="Track incoming arrivals, quarantine lots, QC handovers, approved stock, issues, and returns."
        actions={
          canReset && (
            <Button variant="secondary" size="sm" onClick={() => setConfirmReset(true)}>
              <RotateCcw className="h-4.5 w-4.5" />
              Reset Warehouse Demo
            </Button>
          )
        }
      />

      {/* Big Quick Actions (filtered by role permissions) */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {canReceive && (
          <button
            type="button"
            onClick={() => navigate('/warehouse/inward')}
            className="flex cursor-pointer items-center gap-3.5 rounded-xl border-2 border-blue-700 bg-blue-700 px-4 py-2.5 text-left text-white shadow-sm transition-colors hover:bg-blue-800"
          >
            <ArrowDownToLine className="h-6 w-6 shrink-0" />
            <div className="min-w-0">
              <div className="text-[14px] font-bold">Material Inward</div>
              <div className="text-[13px] text-blue-100">
                {pendingGateArrivals.length} from Entry Gate
              </div>
            </div>
          </button>
        )}

        {canQuarantine && (
          <button
            type="button"
            onClick={() => navigate('/warehouse/quarantine')}
            className="flex cursor-pointer items-center gap-3.5 rounded-xl border-2 border-slate-200 bg-white px-4 py-2.5 text-left text-slate-900 shadow-sm transition-colors hover:border-blue-500 hover:bg-blue-50/40"
          >
            <ShieldAlert className="h-6 w-6 shrink-0 text-amber-600" />
            <div className="min-w-0">
              <div className="text-[14px] font-bold">Quarantine</div>
              <div className="text-[13px] text-slate-600">{inQuarantineCount} lots waiting</div>
            </div>
          </button>
        )}

        {canQc && (
          <button
            type="button"
            onClick={() => navigate('/warehouse/qc-handover')}
            className="flex cursor-pointer items-center gap-3.5 rounded-xl border-2 border-slate-200 bg-white px-4 py-2.5 text-left text-slate-900 shadow-sm transition-colors hover:border-blue-500 hover:bg-blue-50/40"
          >
            <FlaskConical className="h-6 w-6 shrink-0 text-blue-700" />
            <div className="min-w-0">
              <div className="text-[14px] font-bold">QC Handover</div>
              <div className="text-[13px] text-slate-600">{awaitingQcCount} lots with QC</div>
            </div>
          </button>
        )}

        {canIssue && (
          <button
            type="button"
            onClick={() => navigate('/warehouse/issues')}
            className="flex cursor-pointer items-center gap-3.5 rounded-xl border-2 border-slate-200 bg-white px-4 py-2.5 text-left text-slate-900 shadow-sm transition-colors hover:border-blue-500 hover:bg-blue-50/40"
          >
            <PackageMinus className="h-6 w-6 shrink-0 text-emerald-700" />
            <div className="min-w-0">
              <div className="text-[14px] font-bold">Issue Material</div>
              <div className="text-[13px] text-slate-600">{availableApprovedLots} approved lots</div>
            </div>
          </button>
        )}
      </section>

      {/* 4 Headline KPIs */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Pending Inward"
          value={pendingInwardCount}
          badge={`${pendingGateArrivals.length} at gate`}
          trend={pendingInwardCount > 0 ? 'warning' : 'up'}
          helper={`${totalInwardCount} verified total`}
          icon="ArrowDownToLine"
        />
        <StatCard
          label="In Quarantine"
          value={inQuarantineCount}
          badge={`${awaitingQcCount} in QC`}
          trend={inQuarantineCount > 0 ? 'warning' : 'neutral'}
          helper="Held until QC decision"
          icon="ShieldAlert"
        />
        <StatCard
          label="Available Approved"
          value={availableApprovedLots}
          badge={`${qcApprovedCount} approved`}
          trend="up"
          helper={`${pendingIssueRequests} pending issues`}
          icon="PackageCheck"
        />
        <StatCard
          label="Rejected Lots"
          value={qcRejectedCount}
          badge={`${returns.length} returns held`}
          trend={qcRejectedCount > 0 || returns.length > 0 ? 'warning' : 'neutral'}
          helper="Locked from issue"
          icon="AlertTriangle"
        />
      </section>

      {/* Live Gate Queue & Recent Activity */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader
            title="New Arrivals from Entry Gate"
            subtitle="Requires Warehouse PO verification & inward receipt."
            action={
              canReceive && (
                <Button variant="secondary" size="sm" onClick={() => navigate('/warehouse/inward')}>
                  Open Inward →
                </Button>
              )
            }
          />
          <CardContent className="p-0">
            {pendingGateArrivals.length === 0 ? (
              <p className="px-6 py-8 text-center text-[13px] text-slate-600">
                All incoming gate deliveries have already been taken into Warehouse Inward.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {pendingGateArrivals.map((entry) => (
                  <li key={entry.gateEntryId} className="px-4 py-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[13.5px] font-bold text-slate-900">
                        {entry.materialDescription}
                      </span>
                      <StatusBadge tone="warning" dot>Pending Inward</StatusBadge>
                    </div>
                    <p className="mt-1 text-[13.5px] text-slate-600">
                      {entry.supplierName} • PO: <span className="font-mono font-semibold">{entry.poNumber}</span> • {entry.packageCount}
                    </p>
                    <p className="mt-0.5 text-[13px] text-slate-600">
                      Gate Ref: <span className="font-mono">{entry.gateEntryId}</span> • Vehicle {entry.vehicleNumber}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader
            title="Recent Warehouse Activity"
            subtitle="Live log persisted in browser localStorage."
          />
          <CardContent className="p-0">
            <ul className="divide-y divide-slate-100">
              {activities.slice(0, 6).map((act) => (
                <li key={act.id} className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge tone="neutral">{act.category}</StatusBadge>
                      <span className="text-[13px] font-bold text-slate-900">
                        {act.action}
                      </span>
                    </div>
                    <p className="mt-1 text-[13.5px] text-slate-600">{act.summary}</p>
                  </div>
                  <div className="shrink-0 text-[13px] text-slate-600 sm:text-right">
                    <div className="tabular-nums font-medium">{formatDateTime(act.timestamp)}</div>
                    <div>{act.actor}</div>
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        onConfirm={resetAllWarehouseDemoData}
        title="Reset Warehouse Demo Data?"
        message="This resets ONLY Warehouse inward, quarantine, QC handover, issue, and return records. All Entry Gate records will stay untouched."
        confirmLabel="Yes, Reset Warehouse"
      />
    </div>
  )
}
