import { useState } from 'react'
import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react'
import { Button } from '../../../components/common/Button'
import { Modal } from '../../../components/common/Modal'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { Textarea } from '../../../components/common/Textarea'
import { COA_QA_STATUS, COA_QA_STATUS_TONE } from '../utils/constants'
import { formatDateOrUnspecified, formatDateTime } from '../utils/formatters'

function CoaReviewContent({ record, canReview, onClose, onDecide }) {
  const [remarks, setRemarks] = useState('')
  const [error, setError] = useState('')

  const tests = record.tests ?? []
  const qcApproved = record.qcDecision === 'QC Approved'
  const incompleteTests = tests.length === 0 || tests.some((t) => t.status !== 'Completed')
  const canAuthorise = qcApproved && !incompleteTests && Boolean(record.qcSecondReviewer)

  const handleAction = (decisionStatus) => {
    setError('')
    const res = onDecide({
      qcDecisionId: record.qcDecisionId,
      decisionStatus,
      remarks,
    })
    if (!res?.ok) {
      setError(res?.error || 'Could not record QA COA decision.')
      return
    }
    onClose()
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`COA Review — ${record.arNumber || record.qcDecisionId}`}
      subtitle={`${record.materialName}${record.batchNumber ? ` • Batch ${record.batchNumber}` : ''}`}
      size="xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          {canReview && (
            <>
              <Button variant="danger-outline" onClick={() => handleAction(COA_QA_STATUS.REJECTED)}>
                <XCircle className="h-5 w-5" />
                Reject COA
              </Button>
              <Button
                variant="success"
                disabled={!canAuthorise}
                onClick={() => handleAction(COA_QA_STATUS.AUTHORISED)}
              >
                <CheckCircle2 className="h-5 w-5" />
                Authorise COA
              </Button>
            </>
          )}
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-[15px]">
          <div className="flex flex-wrap items-center gap-3">
            <span>
              <span className="text-slate-600">A.R. No.: </span>
              <strong className="font-mono text-blue-800">{record.arNumber || '—'}</strong>
            </span>
            <span>
              <span className="text-slate-600">Code: </span>
              <strong className="font-mono">{record.materialCode || '—'}</strong>
            </span>
            {record.batchNumber && (
              <span>
                <span className="text-slate-600">Batch: </span>
                <strong className="font-mono">{record.batchNumber}</strong>
              </span>
            )}
          </div>
          <StatusBadge tone={COA_QA_STATUS_TONE[record.qaStatus] ?? 'warning'} dot>
            {record.qaStatus}
          </StatusBadge>
        </div>

        {/* Read-only QC Summary */}
        <div className="grid grid-cols-1 gap-3 rounded-xl border border-blue-200 bg-blue-50/60 p-4 text-[15px] sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <div className="text-[13px] font-bold text-blue-900 uppercase">QC Decision (Read-Only)</div>
            <div className="font-bold text-slate-950">{record.qcDecision}</div>
          </div>
          <div>
            <div className="text-[13px] font-bold text-blue-900 uppercase">QC Analyst / Decision</div>
            <div className="font-semibold text-slate-900">{record.qcDecidedBy || '—'}</div>
          </div>
          <div>
            <div className="text-[13px] font-bold text-blue-900 uppercase">2nd-Person Reviewer</div>
            <div className="font-semibold text-slate-900">{record.qcSecondReviewer || 'Not recorded'}</div>
          </div>
          <div>
            <div className="text-[13px] font-bold text-blue-900 uppercase">Released Qty / Retest</div>
            <div className="font-semibold text-slate-900">
              {qcApproved ? `${record.releasedQty} ${record.releasedUnit}` : '0 (Not Released)'} •{' '}
              {formatDateOrUnspecified(record.retestDate)}
            </div>
          </div>
        </div>

        {!canAuthorise && (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-400 bg-amber-50 px-4 py-3 text-[15px] text-amber-950">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            <span>
              <strong>Authorisation Blocked:</strong>{' '}
              {!qcApproved
                ? `QC decision is "${record.qcDecision}" — cannot be authorised by QA.`
                : incompleteTests
                ? 'Incomplete QC testing blocks COA authorisation.'
                : 'Independent QC second-person review must be completed first.'}
            </span>
          </div>
        )}

        {/* Read-only QC Test Table */}
        <div className="overflow-x-auto rounded-xl border border-slate-300">
          <table className="w-full min-w-[540px] border-collapse text-left text-[15px]">
            <thead className="bg-slate-100 text-[13.5px] font-bold uppercase text-slate-700">
              <tr>
                <th className="border-b border-slate-300 px-3.5 py-2.5">Test Name (Read-Only)</th>
                <th className="border-b border-slate-300 px-3.5 py-2.5">Track</th>
                <th className="border-b border-slate-300 px-3.5 py-2.5">Observation (Demo)</th>
                <th className="border-b border-slate-300 px-3.5 py-2.5">Result</th>
                <th className="border-b border-slate-300 px-3.5 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              {tests.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-slate-600">
                    No QC test records attached.
                  </td>
                </tr>
              ) : (
                tests.map((t) => (
                  <tr key={t.id}>
                    <td className="px-3.5 py-2.5 font-semibold text-slate-900">{t.testName}</td>
                    <td className="px-3.5 py-2.5">{t.track}</td>
                    <td className="px-3.5 py-2.5 text-slate-700">{t.observation || '—'}</td>
                    <td className="px-3.5 py-2.5 font-semibold">
                      {t.result || '—'} {t.unit || ''}
                    </td>
                    <td className="px-3.5 py-2.5">
                      <StatusBadge tone={t.status === 'Completed' ? 'success' : 'warning'}>
                        {t.status}
                      </StatusBadge>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-[15.5px] font-medium text-rose-800">
            {error}
          </div>
        )}

        {canReview && (
          <Textarea
            id="qa-coa-remarks"
            label="QA Review Remarks (Mandatory for Rejection)"
            rows={2}
            value={remarks}
            onChange={(e) => {
              setRemarks(e.target.value)
              setError('')
            }}
            placeholder="Record review verification note or mandatory reason for rejection..."
          />
        )}

        {record.qaReview?.history?.length > 0 && (
          <div className="rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-[14.5px] text-slate-800">
            <div className="mb-1.5 text-[13px] font-bold tracking-wide text-slate-600 uppercase">
              QA Review History
            </div>
            <ul className="space-y-1">
              {record.qaReview.history.map((h, i) => (
                <li key={`${h.at}-${i}`}>
                  <strong>{h.status}</strong> by {h.reviewer} • {formatDateTime(h.at)}
                  {h.remarks ? ` — ${h.remarks}` : ''}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Modal>
  )
}

export function CoaReviewModal({ open, onClose, record, canReview, onDecide }) {
  if (!open || !record) return null
  return (
    <CoaReviewContent
      key={record.qcDecisionId}
      record={record}
      canReview={canReview}
      onClose={onClose}
      onDecide={onDecide}
    />
  )
}
