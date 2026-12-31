import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ClipboardList,
  FileCheck2,
  FlaskConical,
  RotateCcw,
  TestTube2,
} from 'lucide-react'
import { Button } from '../../../components/common/Button'
import { Card, CardContent, CardHeader } from '../../../components/common/Card'
import { ConfirmDialog } from '../../../components/common/ConfirmDialog'
import { PageHeader } from '../../../components/common/PageHeader'
import { StatCard } from '../../../components/common/StatCard'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { usePermission } from '../../../core/permissions/usePermission'
import { useQc } from '../hooks/useQc'
import { QC_PERMISSIONS } from '../permissions'
import {
  DECISION_OUTCOMES,
  REQUEST_STATUS,
  REQUEST_STATUS_TONE,
  SAMPLING_STATUS,
  TEST_STATUS,
} from '../utils/constants'
import { formatDateTime } from '../utils/formatters'
import { getDueStatus } from '../utils/qcRules'

export function QcDashboardPage() {
  const navigate = useNavigate()
  const { can } = usePermission()
  const {
    incomingWarehouseRequests,
    testingRequests,
    samples,
    testRecords,
    decisions,
    activities,
    refreshWarehouseHandovers,
    resetAllQcDemoData,
  } = useQc()

  const [confirmReset, setConfirmReset] = useState(false)

  useEffect(() => {
    refreshWarehouseHandovers()
  }, [refreshWarehouseHandovers])

  const canReset = can(QC_PERMISSIONS.RESET_DEMO)
  const canRequests = can(QC_PERMISSIONS.MANAGE_REQUESTS)
  const canSampling = can(QC_PERMISSIONS.SAMPLING)
  const canTesting = can(QC_PERMISSIONS.TESTING)
  const canDecide = can(QC_PERMISSIONS.DECIDE)

  const totalRequests = testingRequests.length + incomingWarehouseRequests.length
  const pendingRequests =
    incomingWarehouseRequests.length +
    testingRequests.filter((r) => r.status === REQUEST_STATUS.PENDING).length
  const samplingPending =
    testingRequests.filter((r) => r.status === REQUEST_STATUS.ACCEPTED).length +
    samples.filter(
      (s) => s.status === SAMPLING_STATUS.PENDING || s.status === SAMPLING_STATUS.SCHEDULED
    ).length
  const samplesCollected = samples.filter(
    (s) => s.status === SAMPLING_STATUS.COLLECTED || s.status === SAMPLING_STATUS.COMPLETED
  ).length
  const testsInProgress = testRecords.filter(
    (t) =>
      t.status === TEST_STATUS.NOT_STARTED ||
      t.status === TEST_STATUS.IN_PROGRESS ||
      t.status === TEST_STATUS.REQUIRES_REVIEW
  ).length
  const completedTests = testRecords.filter((t) => t.status === TEST_STATUS.COMPLETED).length
  const approvedLots = decisions.filter((d) => d.decision === DECISION_OUTCOMES.APPROVED).length
  const rejectedLots = decisions.filter((d) => d.decision === DECISION_OUTCOMES.REJECTED).length

  const pendingWork = testingRequests.filter(
    (r) =>
      r.status !== REQUEST_STATUS.APPROVED &&
      r.status !== REQUEST_STATUS.REJECTED &&
      r.status !== REQUEST_STATUS.REQUEST_REJECTED
  )

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Quality Control Laboratory"
        badges={<StatusBadge tone="info" dot>Active Module</StatusBadge>}
        title="QC Dashboard"
        subtitle="Manage testing requests from Warehouse, sampling, analytical demo test records, and QC decisions."
        actions={
          canReset && (
            <Button variant="secondary" size="sm" onClick={() => setConfirmReset(true)}>
              <RotateCcw className="h-5 w-5" />
              Reset QC Demo
            </Button>
          )
        }
      />

      {/* Quick Actions */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <button
          type="button"
          onClick={() => navigate('/qc/requests')}
          className="flex min-h-[68px] cursor-pointer items-center gap-4 rounded-xl border-2 border-blue-700 bg-blue-700 px-4 py-2.5 text-left text-white shadow-sm transition-colors hover:bg-blue-800"
        >
          <ClipboardList className="h-7 w-7 shrink-0" />
          <div>
            <div className="text-[14.5px] font-bold">Testing Requests</div>
            <div className="text-[12.5px] text-blue-100">
              {incomingWarehouseRequests.length} incoming from Warehouse
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigate('/qc/sampling')}
          className="flex min-h-[68px] cursor-pointer items-center gap-4 rounded-xl border-2 border-slate-300 bg-white px-4 py-2.5 text-left text-slate-950 shadow-xs transition-colors hover:border-blue-600 hover:bg-blue-50/40"
        >
          <TestTube2 className="h-7 w-7 shrink-0 text-blue-700" />
          <div>
            <div className="text-[14.5px] font-bold">Sampling</div>
            <div className="text-[12.5px] text-slate-700">{canSampling ? 'Schedule & collect' : 'View samples'}</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigate('/qc/testing')}
          className="flex min-h-[68px] cursor-pointer items-center gap-4 rounded-xl border-2 border-slate-300 bg-white px-4 py-2.5 text-left text-slate-950 shadow-xs transition-colors hover:border-blue-600 hover:bg-blue-50/40"
        >
          <FlaskConical className="h-7 w-7 shrink-0 text-indigo-700" />
          <div>
            <div className="text-[14.5px] font-bold">Testing & Results</div>
            <div className="text-[12.5px] text-slate-700">{canTesting ? 'Record lab results' : 'Read-only review'}</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigate('/qc/decisions')}
          className="flex min-h-[68px] cursor-pointer items-center gap-4 rounded-xl border-2 border-slate-300 bg-white px-4 py-2.5 text-left text-slate-950 shadow-xs transition-colors hover:border-blue-600 hover:bg-blue-50/40"
        >
          <FileCheck2 className="h-7 w-7 shrink-0 text-emerald-700" />
          <div>
            <div className="text-[14.5px] font-bold">QC Decisions</div>
            <div className="text-[12.5px] text-slate-700">{canDecide ? 'Sync to Warehouse' : 'Review outcomes'}</div>
          </div>
        </button>
      </section>

      {/* 4 Headline KPIs */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Pending Requests"
          value={pendingRequests}
          badge={`${totalRequests} total`}
          trend={pendingRequests > 0 ? 'warning' : 'up'}
          helper={`${incomingWarehouseRequests.length} new from Warehouse`}
          icon="Clock"
        />
        <StatCard
          label="Sampling Pending"
          value={samplingPending}
          trend={samplingPending > 0 ? 'info' : 'neutral'}
          helper={`${samplesCollected} collected`}
          icon="TestTube2"
        />
        <StatCard
          label="Tests In Progress"
          value={testsInProgress}
          trend="info"
          helper={`${completedTests} completed`}
          icon="FlaskConical"
        />
        <StatCard
          label="QC Approved"
          value={approvedLots}
          badge={`${rejectedLots} rejected`}
          trend={rejectedLots > 0 ? 'warning' : 'up'}
          helper="Synced to Warehouse"
          icon="PackageCheck"
        />
      </section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader
            title={`Pending Work Queue (${pendingWork.length + incomingWarehouseRequests.length})`}
            subtitle="Open Warehouse handovers and active QC requests."
            action={
              canRequests && (
                <Button variant="secondary" size="sm" onClick={() => navigate('/qc/requests')}>
                  Manage Queue →
                </Button>
              )
            }
          />
          <CardContent className="p-0">
            {pendingWork.length === 0 && incomingWarehouseRequests.length === 0 ? (
              <p className="px-4 py-7 text-center text-[14px] text-slate-600">
                No pending QC work right now.
              </p>
            ) : (
              <ul className="divide-y divide-slate-200">
                {incomingWarehouseRequests.map((wh) => (
                  <li key={wh.warehouseHandoverId} className="px-4 py-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[14px] font-bold text-slate-950">{wh.materialName}</span>
                      <StatusBadge tone="warning" dot>New from Warehouse</StatusBadge>
                    </div>
                    <p className="mt-1 text-[13px] text-slate-700">
                      A.R. <span className="font-mono font-semibold">{wh.arNumber || 'Pending'}</span>{wh.batchNumber ? ` • Batch ${wh.batchNumber}` : ''}
                    </p>
                  </li>
                ))}
                {pendingWork.map((r) => {
                  const due = getDueStatus(r.dueDate, r.status)
                  return (
                    <li key={r.id} className="px-4 py-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[14px] font-bold text-slate-950">{r.materialName}</span>
                        <div className="flex flex-wrap gap-1.5">
                          <StatusBadge tone={REQUEST_STATUS_TONE[r.status] ?? 'neutral'} dot>
                            {r.status}
                          </StatusBadge>
                          {due.label !== 'Completed' && (
                            <StatusBadge tone={due.tone}>{due.label}</StatusBadge>
                          )}
                        </div>
                      </div>
                      <p className="mt-1 text-[13px] text-slate-700">
                        A.R. <span className="font-mono font-semibold">{r.arNumber || 'Pending'}</span>{r.batchNumber ? ` • Batch ${r.batchNumber}` : ''}
                      </p>
                    </li>
                  )
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader
            title="Recent QC Activity"
            subtitle="Stored separately under bbms:qc:state_v1."
          />
          <CardContent className="p-0">
            <ul className="divide-y divide-slate-200">
              {activities.slice(0, 6).map((act) => (
                <li key={act.id} className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge tone="neutral">{act.category}</StatusBadge>
                      <span className="text-[13.5px] font-bold text-slate-950">{act.action}</span>
                    </div>
                    <p className="mt-1 text-[13px] text-slate-700">{act.summary}</p>
                  </div>
                  <div className="shrink-0 text-[12.5px] text-slate-600 sm:text-right">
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
        onConfirm={resetAllQcDemoData}
        title="Reset QC Demo Data?"
        message="This resets ONLY QC requests, samples, test records, and decisions. Warehouse and Entry Gate data remain untouched."
        confirmLabel="Yes, Reset QC"
      />
    </div>
  )
}
