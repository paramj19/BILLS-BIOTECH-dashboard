import { useEffect, useState } from 'react'
import { FileCheck2, RefreshCw, Truck } from 'lucide-react'
import { Button } from '../../../components/common/Button'
import { Card, CardHeader } from '../../../components/common/Card'
import { DataTable } from '../../../components/common/DataTable'
import { PageHeader } from '../../../components/common/PageHeader'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { usePermission } from '../../../core/permissions/usePermission'
import { CoaReviewModal } from '../components/CoaReviewModal'
import { DispatchDecisionModal } from '../components/DispatchDecisionModal'
import { useQa } from '../hooks/useQa'
import { QA_PERMISSIONS } from '../permissions'
import { COA_QA_STATUS } from '../utils/constants'
import { formatDateTime } from '../utils/formatters'

export function PendingReviewsPage() {
  const { can } = usePermission()
  const canReview = can(QA_PERMISSIONS.REVIEW_COA)
  const canRelease = can(QA_PERMISSIONS.RELEASE)

  const {
    coaQueue,
    dispatches,
    refreshSources,
    recordCoaDecision,
    decideEntryGateDispatch,
  } = useQa()

  const [coaTarget, setCoaTarget] = useState(null)
  const [dispatchTarget, setDispatchTarget] = useState(null)

  useEffect(() => {
    refreshSources()
  }, [refreshSources])

  const pendingCoas = coaQueue.filter((c) => c.qaStatus === COA_QA_STATUS.PENDING)
  const pendingDispatches = dispatches.filter((d) => d.qaStatus === 'Pending')

  const coaColumns = [
    {
      key: 'arNumber',
      header: 'A.R. Number',
      render: (r) => <span className="font-mono text-[13.5px] font-bold text-blue-800">{r.arNumber || '—'}</span>,
    },
    {
      key: 'material',
      header: 'Material & Code',
      render: (r) => (
        <div>
          <div className="text-[13.5px] font-bold text-slate-950">{r.materialName}</div>
          <div className="font-mono text-[12.5px] text-slate-600">{r.materialCode}</div>
        </div>
      ),
    },
    {
      key: 'qc',
      header: 'QC Decision',
      render: (r) => (
        <StatusBadge tone={r.qcDecision === 'QC Approved' ? 'success' : 'danger'} dot>
          {r.qcDecision}
        </StatusBadge>
      ),
    },
    {
      key: 'date',
      header: 'Prepared',
      render: (r) => <span className="tabular-nums text-[12.5px] text-slate-700">{formatDateTime(r.qcDecisionDate)}</span>,
    },
    {
      key: 'action',
      header: 'Action',
      align: 'right',
      render: (r) => (
        <Button size="sm" onClick={() => setCoaTarget(r)}>
          <FileCheck2 className="h-4.5 w-4.5" />
          {canReview ? 'Review COA' : 'View'}
        </Button>
      ),
    },
  ]

  const dispatchColumns = [
    {
      key: 'ref',
      header: 'Dispatch Ref',
      render: (r) => <span className="font-mono text-[13.5px] font-bold text-blue-800">{r.dispatchRef}</span>,
    },
    {
      key: 'customer',
      header: 'Customer & Product',
      render: (r) => (
        <div>
          <div className="text-[13.5px] font-bold text-slate-950">{r.customerName}</div>
          <div className="text-[12.5px] text-slate-600">{r.materialDescription}</div>
        </div>
      ),
    },
    {
      key: 'vehicle',
      header: 'Vehicle & Qty',
      render: (r) => (
        <div className="text-[12.5px]">
          <div className="font-mono font-semibold">{r.vehicleNumber}</div>
          <div className="text-slate-600">{r.quantityDetails}</div>
        </div>
      ),
    },
    {
      key: 'action',
      header: 'Action',
      align: 'right',
      render: (r) =>
        canRelease ? (
          <Button size="sm" onClick={() => setDispatchTarget(r)}>
            <Truck className="h-4.5 w-4.5" />
            Decide Exit
          </Button>
        ) : (
          <StatusBadge tone="neutral">Read-Only</StatusBadge>
        ),
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Quality Assurance"
        title="Pending Reviews"
        subtitle="Everything waiting for QA action — QC-prepared COAs and Entry Gate finished-goods dispatches."
        actions={
          <Button variant="secondary" size="md" onClick={refreshSources}>
            <RefreshCw className="h-4.5 w-4.5" />
            Refresh Queues
          </Button>
        }
      />

      <Card className="overflow-hidden border-amber-300">
        <CardHeader
          title={`COAs Pending QA Authorisation (${pendingCoas.length})`}
          subtitle="QC results are strictly read-only. Authorise or reject with remarks."
          className="bg-amber-50/50"
        />
        <DataTable
          columns={coaColumns}
          data={pendingCoas}
          keyExtractor={(r) => r.qcDecisionId}
          emptyTitle="All QC COAs reviewed"
          emptyDescription="New COAs prepared in QC will appear here automatically."
        />
      </Card>

      <Card className="overflow-hidden">
        <CardHeader
          title={`Entry Gate Finished-Goods Dispatches (${pendingDispatches.length})`}
          subtitle="Dispatches remain locked at Entry Gate until QA approves exit."
        />
        <DataTable
          columns={dispatchColumns}
          data={pendingDispatches}
          keyExtractor={(r) => r.materialId}
          emptyTitle="No dispatches waiting for QA"
          emptyDescription="Outgoing finished-goods entries logged at Entry Gate will appear here."
        />
      </Card>

      <CoaReviewModal
        open={Boolean(coaTarget)}
        onClose={() => setCoaTarget(null)}
        record={coaTarget}
        canReview={canReview}
        onDecide={recordCoaDecision}
      />

      <DispatchDecisionModal
        open={Boolean(dispatchTarget)}
        onClose={() => setDispatchTarget(null)}
        dispatch={dispatchTarget}
        onDecide={decideEntryGateDispatch}
      />
    </div>
  )
}
