import { useState } from 'react'
import { AlertTriangle, CheckCircle2, FileCheck2, Printer } from 'lucide-react'
import { Button } from '../../../components/common/Button'
import { Card, CardHeader } from '../../../components/common/Card'
import { ContainerLabelModal } from '../../../components/common/ContainerLabelModal'
import { DataTable } from '../../../components/common/DataTable'
import { PageHeader } from '../../../components/common/PageHeader'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { usePermission } from '../../../core/permissions/usePermission'
import { CoaPrintModal } from '../components/CoaPrintModal'
import { QcDecisionModal } from '../components/QcDecisionModal'
import { QcDetailModal } from '../components/QcDetailModal'
import { QcSecondReviewModal } from '../components/QcSecondReviewModal'
import { useQc } from '../hooks/useQc'
import { QC_PERMISSIONS } from '../permissions'
import {
  DECISION_OUTCOMES,
  DECISION_TONE,
  MAX_RETESTS,
  REQUEST_STATUS,
  REQUEST_STATUS_TONE,
  TEST_STATUS,
} from '../utils/constants'
import { formatDateTime } from '../utils/formatters'
import { evaluateQcApprovalIntegrity, getDueStatus, getSecondReviewStatus } from '../utils/qcRules'

export function QcDecisionsPage() {
  const { can } = usePermission()
  const canDecide = can(QC_PERMISSIONS.DECIDE)
  const {
    testingRequests,
    testRecords,
    decisions,
    markRequestReviewed,
    recordQcDecision,
  } = useQc()

  const [decisionTarget, setDecisionTarget] = useState(null)
  const [reviewTarget, setReviewTarget] = useState(null)
  const [detailTarget, setDetailTarget] = useState(null)
  const [coaTarget, setCoaTarget] = useState(null)
  const [labelTarget, setLabelTarget] = useState(null)

  const openRequests = testingRequests.filter(
    (r) =>
      r.status !== REQUEST_STATUS.APPROVED &&
      r.status !== REQUEST_STATUS.REJECTED &&
      r.status !== REQUEST_STATUS.REQUEST_REJECTED &&
      r.status !== REQUEST_STATUS.FURTHER_TESTING
  )

  const queueColumns = [
    {
      key: 'id',
      header: 'A.R. Number',
      render: (row) => (
        <div className="font-mono text-[13.5px] font-bold text-blue-800">
          {row.arNumber || 'Pending'}
        </div>
      ),
    },
    {
      key: 'material',
      header: 'Material',
      render: (row) => (
        <div>
          <div className="text-[14px] font-bold text-slate-950">{row.materialName}</div>
          {row.batchNumber && (
            <div className="font-mono text-[12.5px] text-slate-700">Batch {row.batchNumber}</div>
          )}
        </div>
      ),
    },
    {
      key: 'tests',
      header: 'Tests / Review',
      render: (row) => {
        const tests = testRecords.filter((t) => t.qcRequestId === row.id)
        const completed = tests.filter((t) => t.status === TEST_STATUS.COMPLETED).length
        const ready = tests.length > 0 && completed === tests.length
        const reviewStatus = getSecondReviewStatus(row)
        return (
          <div className="space-y-1">
            <StatusBadge tone={ready ? 'success' : 'warning'}>
              {completed} / {tests.length} Done
            </StatusBadge>
            <div className="text-[12px] text-slate-600">
              Retest: {row.retestAttempt ?? 0}/{MAX_RETESTS} •{' '}
              {reviewStatus.isComplete
                ? 'Reviewed'
                : reviewStatus.hasInconsistency
                ? 'Review inconsistent'
                : 'Review pending'}
            </div>
          </div>
        )
      },
    },
    {
      key: 'status',
      header: 'Status / Due',
      render: (row) => {
        const due = getDueStatus(row.dueDate, row.status)
        return (
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusBadge tone={REQUEST_STATUS_TONE[row.status] ?? 'neutral'} dot>
              {row.status}
            </StatusBadge>
            <StatusBadge tone={due.tone}>{due.label}</StatusBadge>
          </div>
        )
      },
    },
    {
      key: 'action',
      header: 'Action',
      align: 'right',
      render: (row) => {
        const tests = testRecords.filter((t) => t.qcRequestId === row.id)
        const ready =
          tests.length > 0 && tests.every((t) => t.status === TEST_STATUS.COMPLETED)
        const reviewStatus = getSecondReviewStatus(row)
        if (!canDecide) return <StatusBadge tone="neutral">Read-Only</StatusBadge>
        return (
          <div className="flex flex-wrap items-center justify-end gap-2">
            {ready && !reviewStatus.isComplete && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setReviewTarget(row)}
              >
                <CheckCircle2 className="h-4.5 w-4.5 text-emerald-700" />
                2nd Review
              </Button>
            )}
            <Button
              size="sm"
              variant={ready && reviewStatus.isComplete ? 'primary' : 'secondary'}
              onClick={() => setDecisionTarget(row)}
            >
              <FileCheck2 className="h-4.5 w-4.5" />
              Record Decision
            </Button>
          </div>
        )
      },
    },
  ]

  const historyColumns = [
    {
      key: 'id',
      header: 'A.R. Number',
      render: (row) => (
        <div className="font-mono text-[13.5px] font-bold text-blue-800">
          {row.arNumber || '—'}
        </div>
      ),
    },
    {
      key: 'material',
      header: 'Material',
      render: (row) => (
        <div>
          <div className="text-[14px] font-bold text-slate-950">{row.materialName}</div>
          {row.batchNumber && (
            <div className="font-mono text-[12.5px] text-slate-700">Batch {row.batchNumber}</div>
          )}
        </div>
      ),
    },
    {
      key: 'decision',
      header: 'Outcome & Qty',
      render: (row) => {
        const req = testingRequests.find((r) => r.id === row.qcRequestId)
        const reqTests = testRecords.filter((t) => t.qcRequestId === row.qcRequestId)
        const integrity = evaluateQcApprovalIntegrity({
          request: req,
          decision: row,
          tests: reqTests,
        })
        return (
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <StatusBadge tone={DECISION_TONE[row.decision] ?? 'neutral'} dot>
                {row.decision}
              </StatusBadge>
              {integrity.hasWarning && (
                <StatusBadge tone="warning">Integrity Warning</StatusBadge>
              )}
            </div>
            {row.decision === DECISION_OUTCOMES.APPROVED && (
              <div className="text-[12px] font-medium text-emerald-900">
                Released: {row.releasedQty ?? 0} {row.releasedUnit || ''}
              </div>
            )}
          </div>
        )
      },
    },
    {
      key: 'by',
      header: 'Decision By & Date',
      render: (row) => (
        <div className="text-[13px] text-slate-800">
          <div className="font-semibold">{row.decidedBy}</div>
          <div className="tabular-nums text-[12.5px] text-slate-600">
            {formatDateTime(row.decisionDate)}
          </div>
        </div>
      ),
    },
    {
      key: 'action',
      header: 'View / Print',
      align: 'right',
      render: (row) => {
        const req = testingRequests.find((r) => r.id === row.qcRequestId)
        return (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                setLabelTarget({
                  id: row.id,
                  materialName: row.materialName,
                  materialCode: row.materialCode,
                  batchNumber: row.batchNumber,
                  grnNumber: req?.grnNumber || '',
                  arNumber: row.arNumber || req?.arNumber || '',
                  containerCount: req?.containerCount || 1,
                  receivedQty: req?.receivedQty ?? row.releasedQty,
                  releasedQty: row.decision === DECISION_OUTCOMES.APPROVED ? row.releasedQty : undefined,
                  releasedUnit: row.releasedUnit || req?.unit || '',
                  unit: req?.unit || row.releasedUnit || '',
                  mfgDate: req?.mfgDate || '',
                  expiryDate: req?.expiryDate || '',
                  retestDate: row.retestDate || '',
                  qcStatus: row.decision,
                  storageLocation:
                    row.decision === DECISION_OUTCOMES.APPROVED
                      ? 'Approved RM Store'
                      : row.decision === DECISION_OUTCOMES.REJECTED
                      ? 'Rejected Hold Cage'
                      : 'Quarantine Zone',
                })
              }
            >
              <Printer className="h-4.5 w-4.5 text-emerald-700" />
              Labels
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setCoaTarget(row)}>
              <Printer className="h-4.5 w-4.5 text-blue-700" />
              Demo COA
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setDetailTarget(row)}>
              Details
            </Button>
          </div>
        )
      },
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Quality Control (QC)"
        title="QC Decisions"
        subtitle="Record final QC testing outcomes. Decisions automatically sync to Warehouse Quarantine & Inventory."
      />

      <div className="flex items-start gap-3 rounded-xl border border-amber-400 bg-amber-50 px-4 py-2.5 text-[13.5px] text-amber-950">
        <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-amber-700" />
        <span>
          <strong>Rules Enforced:</strong> Decisions require all test records to be <strong>Completed</strong>. <strong>QC Approved</strong> updates Warehouse stock eligibility only — it is separate from final <strong>QA batch release</strong>. Rejected, On Hold, and Further Testing Required lots stay unavailable for issue.
        </span>
      </div>

      <Card className="overflow-hidden">
        <CardHeader
          title={`Requests Pending Decision (${openRequests.length})`}
          subtitle="Select a request with completed tests to record a QC outcome."
        />
        <DataTable columns={queueColumns} data={openRequests} />
      </Card>

      <Card className="overflow-hidden">
        <CardHeader
          title={`Decision History (${decisions.length})`}
          subtitle="Complete immutable audit log of recorded QC outcomes."
        />
        <DataTable columns={historyColumns} data={decisions} />
      </Card>

      <QcSecondReviewModal
        open={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        request={reviewTarget}
        tests={
          reviewTarget
            ? testRecords.filter((t) => t.qcRequestId === reviewTarget.id)
            : []
        }
        onConfirm={markRequestReviewed}
      />

      <QcDecisionModal
        open={Boolean(decisionTarget)}
        onClose={() => setDecisionTarget(null)}
        request={decisionTarget}
        tests={
          decisionTarget
            ? testRecords.filter((t) => t.qcRequestId === decisionTarget.id)
            : []
        }
        onSubmit={recordQcDecision}
      />

      <QcDetailModal
        open={Boolean(detailTarget)}
        onClose={() => setDetailTarget(null)}
        title={detailTarget?.id}
        subtitle={`QC Decision Record • ${detailTarget?.materialName ?? ''}`}
        badge={detailTarget?.decision}
        badgeTone={DECISION_TONE[detailTarget?.decision] ?? 'neutral'}
        fields={
          detailTarget
            ? [
                { label: 'Related QC Request', value: detailTarget.qcRequestId },
                { label: 'A.R. Number (Demo)', value: detailTarget.arNumber || '—' },
                { label: 'Warehouse Handover', value: detailTarget.warehouseHandoverId },
                { label: 'Sample Reference', value: detailTarget.sampleId },
                { label: 'Batch Number', value: detailTarget.batchNumber || 'Pending Production' },
                {
                  label: 'Released Quantity',
                  value:
                    detailTarget.decision === DECISION_OUTCOMES.APPROVED
                      ? `${detailTarget.releasedQty ?? 0} ${detailTarget.releasedUnit || ''}`
                      : '0 (Not Released)',
                },
                {
                  label: 'Retest Date',
                  value: detailTarget.retestDate || 'Not Specified',
                },
                { label: 'Decision Maker', value: detailTarget.decidedBy },
                { label: 'Decision Date & Time', value: formatDateTime(detailTarget.decisionDate) },
                { label: 'Remarks', value: detailTarget.remarks || '—', fullWidth: true },
              ]
            : []
        }
        extraContent={
          <div className="space-y-3">
            {detailTarget?.rejectionReason && (
              <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-[13.5px] text-rose-950">
                <div className="text-[12px] font-bold tracking-wide text-rose-800 uppercase">
                  Rejection Reason
                </div>
                <p className="mt-1">{detailTarget.rejectionReason}</p>
              </div>
            )}
            {detailTarget?.causeTag && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-[13px] text-amber-950">
                <div className="text-[12px] font-bold tracking-wide text-amber-800 uppercase">
                  Failure Root-Cause Tag ({detailTarget.causeTag.classification})
                </div>
                <p className="mt-1 font-semibold">{detailTarget.causeTag.category}</p>
                {detailTarget.causeTag.remarks && (
                  <p className="mt-1">{detailTarget.causeTag.remarks}</p>
                )}
              </div>
            )}
            {(() => {
              const req = testingRequests.find((r) => r.id === detailTarget?.qcRequestId)
              const reqTests = testRecords.filter((t) => t.qcRequestId === detailTarget?.qcRequestId)
              const integrity = evaluateQcApprovalIntegrity({
                request: req,
                decision: detailTarget,
                tests: reqTests,
              })
              const reviewStatus = integrity.reviewStatus
              return (
                <>
                  {integrity.hasWarning && (
                    <div className="rounded-xl border border-amber-400 bg-amber-50 px-4 py-2.5 text-[12.5px] text-amber-950">
                      <div className="text-[12px] font-bold tracking-wide text-amber-900 uppercase">
                        Integrity Warning (Non-Destructive Notice)
                      </div>
                      <ul className="mt-1.5 list-disc space-y-1 pl-5">
                        {integrity.warnings.map((w, i) => (
                          <li key={i}>{w}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <div
                    className={`rounded-xl border px-4 py-2.5 text-[12.5px] ${
                      reviewStatus.isComplete
                        ? 'border-slate-300 bg-slate-50 text-slate-900'
                        : 'border-rose-300 bg-rose-50 text-rose-950'
                    }`}
                  >
                    <div
                      className={`text-[12px] font-bold tracking-wide uppercase ${
                        reviewStatus.isComplete ? 'text-slate-700' : 'text-rose-800'
                      }`}
                    >
                      Second-Person Review History
                    </div>
                    {reviewStatus.hasAnyReview ? (
                      <>
                        {reviewStatus.hasInconsistency && (
                          <p className="mt-1.5 text-[12.5px] font-semibold text-rose-900">
                            Inconsistency detected: {reviewStatus.issues.join(' ')}
                          </p>
                        )}
                        {reviewStatus.reviewHistory.length > 0 ? (
                          <ul className="mt-2 space-y-1.5">
                            {reviewStatus.reviewHistory.map((h, i) => (
                              <li key={`${h.reviewedAt || 'missing'}-${i}`}>
                                <strong>{h.reviewedBy || 'Unknown reviewer'}</strong> •{' '}
                                {h.reviewedAt ? formatDateTime(h.reviewedAt) : 'Missing timestamp'}
                                {h.reviewRemark ? ` — ${h.reviewRemark}` : ''}
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="mt-1.5 text-[12.5px]">
                            Top-level reviewer: <strong>{reviewStatus.reviewer || 'Not recorded'}</strong>{' '}
                            (no review history entries stored).
                          </p>
                        )}
                      </>
                    ) : (
                      <p className="mt-1.5 font-semibold">
                        No second-person review recorded for this request.
                      </p>
                    )}
                  </div>
                </>
              )
            })()}
          </div>
        }
      />

      <CoaPrintModal
        open={Boolean(coaTarget)}
        onClose={() => setCoaTarget(null)}
        decision={coaTarget}
        request={testingRequests.find((r) => r.id === coaTarget?.qcRequestId)}
        tests={testRecords.filter((t) => t.qcRequestId === coaTarget?.qcRequestId)}
      />

      <ContainerLabelModal
        open={Boolean(labelTarget)}
        onClose={() => setLabelTarget(null)}
        record={labelTarget}
        sourceModule="QC Decisions"
      />
    </div>
  )
}
