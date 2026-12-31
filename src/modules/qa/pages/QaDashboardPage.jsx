import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Clock, FileCheck2, RotateCcw, ShieldCheck } from 'lucide-react'
import { Button } from '../../../components/common/Button'
import { Card, CardContent, CardHeader } from '../../../components/common/Card'
import { ConfirmDialog } from '../../../components/common/ConfirmDialog'
import { PageHeader } from '../../../components/common/PageHeader'
import { StatCard } from '../../../components/common/StatCard'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { usePermission } from '../../../core/permissions/usePermission'
import { useQa } from '../hooks/useQa'
import { QA_PERMISSIONS } from '../permissions'
import { COA_QA_STATUS, RELEASE_STATUS } from '../utils/constants'
import { formatDateTime } from '../utils/formatters'
import { evaluateReleaseEligibility } from '../utils/qaRules'

export function QaDashboardPage() {
  const navigate = useNavigate()
  const { can } = usePermission()
  const { coaQueue, releaseQueue, dispatches, activities, refreshSources, resetAllQaDemoData } = useQa()
  const [confirmReset, setConfirmReset] = useState(false)

  useEffect(() => {
    refreshSources()
  }, [refreshSources])

  const canReset = can(QA_PERMISSIONS.RESET_DEMO)
  const pendingCoas = coaQueue.filter((c) => c.qaStatus === COA_QA_STATUS.PENDING)
  const authorisedCoas = coaQueue.filter((c) => c.qaStatus === COA_QA_STATUS.AUTHORISED)
  const readyForRelease = releaseQueue.filter(
    (r) =>
      r.releaseStatus === RELEASE_STATUS.PENDING &&
      evaluateReleaseEligibility({ qcRecord: r, coaReview: r.qaReview }).eligible
  )
  const pendingDispatches = dispatches.filter((d) => d.qaStatus === 'Pending')

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Quality Assurance"
        badges={<StatusBadge tone="info" dot>Active Module</StatusBadge>}
        title="QA Dashboard"
        subtitle="Independent COA review, quality release decisions, and Entry Gate dispatch clearance."
        actions={
          canReset && (
            <Button variant="secondary" size="sm" onClick={() => setConfirmReset(true)}>
              <RotateCcw className="h-4.5 w-4.5" />
              Reset QA Demo
            </Button>
          )
        }
      />

      {/* Quick Actions */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <button
          type="button"
          onClick={() => navigate('/qa/pending')}
          className="flex min-h-[68px] cursor-pointer items-center gap-3 rounded-xl border-2 border-blue-700 bg-blue-700 px-4 py-2.5 text-left text-white shadow-sm transition-colors hover:bg-blue-800"
        >
          <Clock className="h-7 w-7 shrink-0" />
          <div>
            <div className="text-[14.5px] font-bold">Pending Reviews</div>
            <div className="text-[12.5px] text-blue-100">
              {pendingCoas.length + pendingDispatches.length} items waiting
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigate('/qa/coa-review')}
          className="flex min-h-[68px] cursor-pointer items-center gap-3 rounded-xl border-2 border-slate-300 bg-white px-4 py-2.5 text-left text-slate-950 transition-colors hover:border-blue-600 hover:bg-blue-50/40"
        >
          <FileCheck2 className="h-7 w-7 shrink-0 text-blue-700" />
          <div>
            <div className="text-[14.5px] font-bold">COA Review</div>
            <div className="text-[12.5px] text-slate-600">{coaQueue.length} total COAs</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigate('/qa/release')}
          className="flex min-h-[68px] cursor-pointer items-center gap-3 rounded-xl border-2 border-slate-300 bg-white px-4 py-2.5 text-left text-slate-950 transition-colors hover:border-blue-600 hover:bg-blue-50/40"
        >
          <ShieldCheck className="h-7 w-7 shrink-0 text-emerald-700" />
          <div>
            <div className="text-[14.5px] font-bold">Quality Release</div>
            <div className="text-[12.5px] text-slate-600">{readyForRelease.length} ready now</div>
          </div>
        </button>
      </section>

      {/* 4 Headline KPIs */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Pending COA Reviews"
          value={pendingCoas.length}
          trend={pendingCoas.length > 0 ? 'warning' : 'up'}
          helper={`${coaQueue.length} total from QC`}
          icon="Clock"
        />
        <StatCard
          label="Ready for Release"
          value={readyForRelease.length}
          trend={readyForRelease.length > 0 ? 'info' : 'neutral'}
          helper="QC passed & COA authorised"
          icon="ShieldCheck"
        />
        <StatCard
          label="Dispatch Approvals"
          value={pendingDispatches.length}
          trend={pendingDispatches.length > 0 ? 'warning' : 'up'}
          helper="Entry Gate finished goods"
          icon="Truck"
        />
        <StatCard
          label="Authorised COAs"
          value={authorisedCoas.length}
          trend="up"
          helper="Synced live to QC COA"
          icon="CheckCircle2"
        />
      </section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader
            title="Action Needed"
            subtitle="Open COA reviews and finished-goods dispatch holds."
            action={
              <Button variant="secondary" size="sm" onClick={() => navigate('/qa/pending')}>
                Open Queue →
              </Button>
            }
          />
          <CardContent className="p-0">
            {pendingCoas.length === 0 && pendingDispatches.length === 0 ? (
              <p className="px-4 py-7 text-center text-[13.5px] text-slate-600">
                No pending QA reviews right now.
              </p>
            ) : (
              <ul className="divide-y divide-slate-200">
                {pendingDispatches.map((d) => (
                  <li key={d.materialId} className="px-4 py-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[13.5px] font-bold text-slate-950">{d.dispatchRef}</span>
                      <StatusBadge tone="warning" dot>Dispatch Hold</StatusBadge>
                    </div>
                    <p className="mt-1 text-[12.5px] text-slate-700">
                      {d.customerName} • {d.vehicleNumber}
                    </p>
                  </li>
                ))}
                {pendingCoas.slice(0, 5).map((c) => (
                  <li key={c.qcDecisionId} className="px-4 py-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[13.5px] font-bold text-slate-950">{c.materialName}</span>
                      <StatusBadge tone={c.qcDecision === 'QC Approved' ? 'info' : 'danger'}>
                        {c.qcDecision}
                      </StatusBadge>
                    </div>
                    <p className="mt-1 text-[12.5px] text-slate-700">
                      A.R. <span className="font-mono font-semibold">{c.arNumber || '—'}</span>
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader title="Recent QA Activity" subtitle="Stored independently under bbms:qa:state_v1." />
          <CardContent className="p-0">
            {activities.length === 0 ? (
              <p className="px-4 py-7 text-center text-[13.5px] text-slate-600">
                No QA decisions recorded yet.
              </p>
            ) : (
              <ul className="divide-y divide-slate-200">
                {activities.slice(0, 6).map((act) => (
                  <li key={act.id} className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge tone="neutral">{act.category}</StatusBadge>
                        <span className="text-[13.5px] font-bold text-slate-950">{act.action}</span>
                      </div>
                      <p className="mt-1 text-[12.5px] text-slate-700">{act.summary}</p>
                    </div>
                    <div className="shrink-0 text-[12px] text-slate-600 sm:text-right">
                      <div className="tabular-nums font-medium">{formatDateTime(act.timestamp)}</div>
                      <div>{act.actor}</div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        onConfirm={resetAllQaDemoData}
        title="Reset QA Demo Data?"
        message="This resets ONLY QA review and release records. Entry Gate, Warehouse, and QC records remain untouched."
        confirmLabel="Yes, Reset QA"
      />
    </div>
  )
}
