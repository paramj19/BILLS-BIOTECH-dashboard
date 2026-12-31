import { useState } from 'react'
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronUp } from 'lucide-react'
import { Button } from '../../../components/common/Button'
import { Input } from '../../../components/common/Input'
import { Modal } from '../../../components/common/Modal'
import { Select } from '../../../components/common/Select'
import { Textarea } from '../../../components/common/Textarea'
import {
  CAUSE_CLASSIFICATIONS,
  DECISION_OUTCOMES,
  FAILURE_CAUSE_CATEGORIES,
  MAX_RETESTS,
} from '../utils/constants'
import { getSecondReviewStatus } from '../utils/qcRules'

function QcDecisionFormContent({ request, tests, onClose, onSubmit }) {
  const retestAttempt = Number(request.retestAttempt || 0)
  const retestLimitReached = retestAttempt >= MAX_RETESTS
  const reviewStatus = getSecondReviewStatus(request)
  const isReviewed = reviewStatus.isComplete

  const [decision, setDecision] = useState(
    retestLimitReached ? DECISION_OUTCOMES.REJECTED : DECISION_OUTCOMES.APPROVED
  )
  const [releasedQty, setReleasedQty] = useState(String(request.receivedQty ?? ''))
  const [retestDate, setRetestDate] = useState(request.retestDate || '')
  const [remarks, setRemarks] = useState('')
  const [rejectionReason, setRejectionReason] = useState('')
  const [showCause, setShowCause] = useState(false)
  const [causeCategory, setCauseCategory] = useState(FAILURE_CAUSE_CATEGORIES[0])
  const [causeClassification, setCauseClassification] = useState('Suspected')
  const [causeRemarks, setCauseRemarks] = useState('')
  const [error, setError] = useState('')

  const incompleteTests = tests.filter((t) => t.status !== 'Completed')
  const blockedByTests = tests.length === 0 || incompleteTests.length > 0
  const isApprovalBlockedByReview =
    decision === DECISION_OUTCOMES.APPROVED && !isReviewed

  const handleSubmit = (event) => {
    event.preventDefault()
    setError('')

    const causeTag =
      decision !== DECISION_OUTCOMES.APPROVED && (showCause || decision === DECISION_OUTCOMES.REJECTED)
        ? {
            category: causeCategory,
            classification: causeClassification,
            remarks: causeRemarks.trim(),
          }
        : null

    const res = onSubmit({
      qcRequestId: request.id,
      decision,
      releasedQty: decision === DECISION_OUTCOMES.APPROVED ? Number(releasedQty) : 0,
      retestDate: decision === DECISION_OUTCOMES.APPROVED ? retestDate : '',
      causeTag,
      remarks,
      rejectionReason,
    })
    if (!res.ok) {
      setError(res.error)
      return
    }
    onClose()
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Record QC Decision — ${request.arNumber || request.id}`}
      subtitle={`${request.materialName}${request.batchNumber ? ` • Batch ${request.batchNumber}` : ''}`}
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="qc-decision-form" disabled={blockedByTests}>
            Save QC Decision & Sync Warehouse
          </Button>
        </>
      }
    >
      <form id="qc-decision-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-[12.5px] text-blue-950">
          <strong>Separation Notice:</strong> QC approval updates Warehouse stock eligibility only — it is separate from final <strong>QA batch release</strong>.
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 font-semibold">
            <span>Eligible Qty: {request.receivedQty} {request.unit}</span>
            <span>Retest: {retestAttempt} / {MAX_RETESTS}</span>
          </div>
        </div>

        {isReviewed ? (
          <div className="flex items-center gap-2.5 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-[12.5px] text-emerald-950">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-700" />
            <span>
              <strong>2nd Review Complete:</strong> Signed by {reviewStatus.reviewer}
            </span>
          </div>
        ) : (
          isApprovalBlockedByReview && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-400 bg-amber-50 px-4 py-3.5 text-[13px] text-amber-950">
              <AlertTriangle className="mt-0.5 h-5.5 w-5.5 shrink-0 text-amber-700" />
              <span>
                {reviewStatus.hasInconsistency ? (
                  <>
                    <strong>2nd-Person Review Inconsistent:</strong> {reviewStatus.issues[0]}
                  </>
                ) : (
                  <>
                    <strong>2nd-Person Review Required:</strong> QC Approved is blocked until an independent reviewer signs off on this request.
                  </>
                )}
              </span>
            </div>
          )
        )}

        {blockedByTests && (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-400 bg-amber-50 px-4 py-3.5 text-[13px] text-amber-950">
            <AlertTriangle className="mt-0.5 h-5.5 w-5.5 shrink-0 text-amber-700" />
            <span>
              {tests.length === 0
                ? 'Cannot decide: record at least one completed test first.'
                : `Cannot decide: ${incompleteTests.length} test record(s) are not yet Completed.`}
            </span>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-[13px] font-medium text-rose-800">
            {error}
          </div>
        )}

        <Select
          id="qcd-outcome"
          label="QC Decision Outcome"
          required
          value={decision}
          onChange={(e) => {
            setDecision(e.target.value)
            setError('')
          }}
          options={
            retestLimitReached
              ? Object.values(DECISION_OUTCOMES).filter((v) => v !== DECISION_OUTCOMES.FURTHER_TESTING)
              : Object.values(DECISION_OUTCOMES)
          }
        />

        {decision === DECISION_OUTCOMES.APPROVED && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              id="qcd-released-qty"
              label={`Released Quantity (${request.unit})`}
              type="number"
              min="0"
              max={request.receivedQty}
              step="any"
              required
              value={releasedQty}
              onChange={(e) => {
                setReleasedQty(e.target.value)
                setError('')
              }}
              helper={`Max eligible: ${request.receivedQty} ${request.unit}`}
            />
            <Input
              id="qcd-retest-date"
              label="Retest Date (Optional)"
              type="date"
              value={retestDate}
              onChange={(e) => setRetestDate(e.target.value)}
              helper="Leave blank if Not Specified."
            />
          </div>
        )}

        {decision === DECISION_OUTCOMES.REJECTED ? (
          <Textarea
            id="qcd-reject"
            label="Mandatory Rejection Reason"
            required
            rows={3}
            value={rejectionReason}
            onChange={(e) => {
              setRejectionReason(e.target.value)
              setError('')
            }}
            placeholder="State why this batch is rejected by QC..."
          />
        ) : (
          <Textarea
            id="qcd-remarks"
            label={
              decision === DECISION_OUTCOMES.ON_HOLD ||
              decision === DECISION_OUTCOMES.FURTHER_TESTING
                ? 'Mandatory Remarks'
                : 'Remarks (Optional)'
            }
            required={
              decision === DECISION_OUTCOMES.ON_HOLD ||
              decision === DECISION_OUTCOMES.FURTHER_TESTING
            }
            rows={2}
            value={remarks}
            onChange={(e) => {
              setRemarks(e.target.value)
              setError('')
            }}
            placeholder={
              decision === DECISION_OUTCOMES.FURTHER_TESTING
                ? 'Describe follow-up testing required (creates a linked retest request)...'
                : 'Enter decision remarks...'
            }
          />
        )}

        {decision !== DECISION_OUTCOMES.APPROVED && (
          <div className="rounded-xl border border-slate-200 bg-slate-50">
            <button
              type="button"
              onClick={() => setShowCause((p) => !p)}
              className="flex w-full cursor-pointer items-center justify-between px-4 py-3 text-left text-[13px] font-semibold text-slate-800"
            >
              <span>
                Failure Root-Cause Tag {decision === DECISION_OUTCOMES.REJECTED ? '(Included)' : '(Optional)'}
              </span>
              {showCause || decision === DECISION_OUTCOMES.REJECTED ? (
                <ChevronUp className="h-5 w-5" />
              ) : (
                <ChevronDown className="h-5 w-5" />
              )}
            </button>

            {(showCause || decision === DECISION_OUTCOMES.REJECTED) && (
              <div className="space-y-3 border-t border-slate-200 p-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Select
                    id="qcd-cause-cat"
                    label="Cause Category (Demo)"
                    value={causeCategory}
                    onChange={(e) => setCauseCategory(e.target.value)}
                    options={FAILURE_CAUSE_CATEGORIES}
                  />
                  <Select
                    id="qcd-cause-cls"
                    label="Classification"
                    value={causeClassification}
                    onChange={(e) => setCauseClassification(e.target.value)}
                    options={CAUSE_CLASSIFICATIONS}
                    helper="Defaults to Suspected — not auto-confirmed."
                  />
                </div>
                <Textarea
                  id="qcd-cause-rem"
                  label="Supporting Observation / Investigation Notes"
                  rows={2}
                  value={causeRemarks}
                  onChange={(e) => setCauseRemarks(e.target.value)}
                  placeholder="Evidence or next investigation step..."
                />
              </div>
            )}
          </div>
        )}
      </form>
    </Modal>
  )
}

export function QcDecisionModal({ open, onClose, request, tests, onSubmit }) {
  if (!open || !request) return null
  return (
    <QcDecisionFormContent
      key={request.id}
      request={request}
      tests={tests}
      onClose={onClose}
      onSubmit={onSubmit}
    />
  )
}
