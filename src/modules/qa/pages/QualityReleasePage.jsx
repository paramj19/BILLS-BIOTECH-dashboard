import { useEffect, useState } from 'react'
import { CheckCircle2, PauseCircle, RefreshCw, Truck, XCircle } from 'lucide-react'
import { Button } from '../../../components/common/Button'
import { Card, CardHeader } from '../../../components/common/Card'
import { DataTable } from '../../../components/common/DataTable'
import { Modal } from '../../../components/common/Modal'
import { PageHeader } from '../../../components/common/PageHeader'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { Textarea } from '../../../components/common/Textarea'
import { usePermission } from '../../../core/permissions/usePermission'
import { DispatchDecisionModal } from '../components/DispatchDecisionModal'
import { useQa } from '../hooks/useQa'
import { QA_PERMISSIONS } from '../permissions'
import { RELEASE_STATUS, RELEASE_STATUS_TONE } from '../utils/constants'
import { formatDateTime } from '../utils/formatters'
import { evaluateReleaseEligibility } from '../utils/qaRules'

function ReleaseDecisionForm({ item, onClose, onSave }) {
  const [remarks, setRemarks] = useState('')
  const [error, setError] = useState('')
  const eligibility = evaluateReleaseEligibility({ qcRecord: item, coaReview: item.qaReview })

  const handleAction = (status) => {
    setError('')
    const res = onSave({ qcDecisionId: item.qcDecisionId, status, remarks })
    if (!res?.ok) {
      setError(res?.error || 'Could not record release decision.')
      return
    }
    onClose()
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Quality Release — ${item.arNumber || item.qcDecisionId}`}
      subtitle={`${item.materialName} • ${item.releaseSourceType}`}
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant="secondary" onClick={() => handleAction(RELEASE_STATUS.HELD)}>
            <PauseCircle className="h-4.5 w-4.5" />
            Hold
          </Button>
          <Button variant="danger-outline" onClick={() => handleAction(RELEASE_STATUS.REJECTED)}>
            <XCircle className="h-4.5 w-4.5" />
            Reject
          </Button>
          <Button
            variant="success"
            disabled={!eligibility.eligible}
            onClick={() => handleAction(RELEASE_STATUS.RELEASED)}
          >
            <CheckCircle2 className="h-4.5 w-4.5" />
            Release
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {!eligibility.eligible && (
          <div className="rounded-xl border border-amber-400 bg-amber-50 px-4 py-3 text-[15px] text-amber-950">
            <div className="font-bold">Release Blocked:</div>
            <ul className="mt-1 list-disc pl-5">
              {eligibility.reasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </div>
        )}
        {error && (
          <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-[15px] font-medium text-rose-800">
            {error}
          </div>
        )}
        <Textarea
          id="qa-rel-remarks"
          label="Release Remarks (Mandatory for Hold / Reject)"
          rows={3}
          value={remarks}
          onChange={(e) => {
            setRemarks(e.target.value)
            setError('')
          }}
          placeholder="Enter QA release note or reason for hold/rejection..."
        />
        {item.releaseRecord?.history?.length > 0 && (
          <div className="rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-[14px] text-slate-800">
            <div className="mb-1 font-bold uppercase text-slate-600">Release History</div>
            <ul className="space-y-1">
              {item.releaseRecord.history.map((h, i) => (
                <li key={`${h.at}-${i}`}>
                  <strong>{h.status}</strong> by {h.reviewer} • {formatDateTime(h.at)} — {h.remarks}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Modal>
  )
}

export function QualityReleasePage() {
  const { can } = usePermission()
  const canRelease = can(QA_PERMISSIONS.RELEASE)
  const { releaseQueue, dispatches, refreshSources, recordQualityRelease, decideEntryGateDispatch } = useQa()

  const [target, setTarget] = useState(null)
  const [dispatchTarget, setDispatchTarget] = useState(null)

  useEffect(() => {
    refreshSources()
  }, [refreshSources])

  const columns = [
    {
      key: 'arNumber',
      header: 'A.R. Number / Source',
      render: (r) => (
        <div>
          <div className="font-mono text-[16px] font-bold text-blue-800">{r.arNumber || '—'}</div>
          <div className="text-[13.5px] text-slate-600">{r.releaseSourceType}</div>
        </div>
      ),
    },
    {
      key: 'material',
      header: 'Material & Code',
      render: (r) => (
        <div>
          <div className="text-[16.5px] font-bold text-slate-950">{r.materialName}</div>
          <div className="font-mono text-[14.5px] text-slate-600">
            {r.materialCode}{r.batchNumber ? ` • Batch ${r.batchNumber}` : ''}
          </div>
        </div>
      ),
    },
    {
      key: 'eligibility',
      header: 'Eligibility',
      render: (r) => {
        const el = evaluateReleaseEligibility({ qcRecord: r, coaReview: r.qaReview })
        if (r.releaseStatus === RELEASE_STATUS.RELEASED) {
          return <StatusBadge tone="success">Released</StatusBadge>
        }
        return el.eligible ? (
          <StatusBadge tone="info">Ready for Release</StatusBadge>
        ) : (
          <span className="text-[14px] font-medium text-rose-800">{el.reasons[0]}</span>
        )
      },
    },
    {
      key: 'status',
      header: 'QA Release Status',
      render: (r) => (
        <StatusBadge tone={RELEASE_STATUS_TONE[r.releaseStatus] ?? 'warning'} dot>
          {r.releaseStatus}
        </StatusBadge>
      ),
    },
    {
      key: 'action',
      header: 'Action',
      align: 'right',
      render: (r) =>
        canRelease ? (
          <Button variant="secondary" size="sm" onClick={() => setTarget(r)}>
            Manage Release
          </Button>
        ) : (
          <StatusBadge tone="neutral">Read-Only</StatusBadge>
        ),
    },
  ]

  const dispatchColumns = [
    {
      key: 'dispatchRef',
      header: 'Dispatch Ref',
      render: (r) => <span className="font-mono text-[16px] font-bold text-blue-800">{r.dispatchRef}</span>,
    },
    {
      key: 'customer',
      header: 'Customer & Product',
      render: (r) => (
        <div>
          <div className="text-[16px] font-bold text-slate-950">{r.customerName}</div>
          <div className="text-[14.5px] text-slate-600">{r.materialDescription}</div>
        </div>
      ),
    },
    {
      key: 'qaStatus',
      header: 'QA Dispatch Status',
      render: (r) => (
        <div>
          <StatusBadge tone={r.qaStatus === 'Approved' ? 'success' : r.qaStatus === 'Rejected' ? 'danger' : 'warning'} dot>
            {r.qaStatus}
          </StatusBadge>
          {r.qaVerifiedBy && (
            <div className="mt-1 text-[13.5px] text-slate-600">{r.qaVerifiedBy}</div>
          )}
        </div>
      ),
    },
    {
      key: 'action',
      header: 'Action',
      align: 'right',
      render: (r) =>
        canRelease && r.gateStatus !== 'Dispatched' ? (
          <Button variant="secondary" size="sm" onClick={() => setDispatchTarget(r)}>
            <Truck className="h-4.5 w-4.5" />
            {r.qaStatus === 'Approved' ? 'Update' : 'Decide Exit'}
          </Button>
        ) : null,
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Quality Assurance"
        title="Batch / Quality Release"
        subtitle="Controlled release requiring completed QC testing, QC Approval, 2nd-person review, and QA-authorised COA. Production batches will connect here later."
        actions={
          <Button variant="secondary" size="md" onClick={refreshSources}>
            <RefreshCw className="h-4.5 w-4.5" />
            Refresh
          </Button>
        }
      />

      <Card className="overflow-hidden">
        <CardHeader title={`Quality Release Queue (${releaseQueue.length})`} />
        <DataTable columns={columns} data={releaseQueue} keyExtractor={(r) => r.qcDecisionId} />
      </Card>

      <Card className="overflow-hidden">
        <CardHeader
          title={`Entry Gate Finished-Goods Dispatches (${dispatches.length})`}
          subtitle="Real QA dispatch authorisation synced directly to Entry Gate."
        />
        <DataTable columns={dispatchColumns} data={dispatches} keyExtractor={(r) => r.materialId} />
      </Card>

      {target && (
        <ReleaseDecisionForm
          key={target.qcDecisionId}
          item={target}
          onClose={() => setTarget(null)}
          onSave={recordQualityRelease}
        />
      )}

      <DispatchDecisionModal
        open={Boolean(dispatchTarget)}
        onClose={() => setDispatchTarget(null)}
        dispatch={dispatchTarget}
        onDecide={decideEntryGateDispatch}
      />
    </div>
  )
}
