import { useState } from 'react'
import { AlertTriangle, CheckCircle2 } from 'lucide-react'
import { Button } from '../../../components/common/Button'
import { Modal } from '../../../components/common/Modal'
import { Select } from '../../../components/common/Select'
import { Textarea } from '../../../components/common/Textarea'
import { useAuth } from '../../../core/auth/useAuth'
import { DEMO_QC_REVIEWERS } from '../utils/constants'
import { getOriginalAnalysts } from '../utils/qcRules'

function SecondReviewFormContent({ request, tests, onClose, onConfirm }) {
  const { user } = useAuth()
  const currentUserName = user?.name || 'QC Analyst'
  const analysts = getOriginalAnalysts(tests)

  const reviewerOptions = Array.from(
    new Set([currentUserName, ...DEMO_QC_REVIEWERS])
  ).map((name) => ({
    value: name,
    label: analysts.some((a) => a.toLowerCase() === name.toLowerCase())
      ? `${name} — Original Analyst (Blocked)`
      : name,
  }))

  const [reviewerName, setReviewerName] = useState(currentUserName)
  const [reviewRemark, setReviewRemark] = useState('')
  const [error, setError] = useState('')

  const isSelfReview = analysts.some(
    (a) => a.toLowerCase() === reviewerName.trim().toLowerCase()
  )

  const handleSubmit = (event) => {
    event.preventDefault()
    setError('')
    const res = onConfirm(request.id, { reviewerName, reviewRemark })
    if (!res?.ok) {
      setError(res?.error || 'Second-person review could not be saved.')
      return
    }
    onClose()
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Second-Person Review — ${request.arNumber || request.id}`}
      subtitle={`${request.materialName}${request.batchNumber ? ` • Batch ${request.batchNumber}` : ''}`}
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="qc-second-review-form" variant="success">
            <CheckCircle2 className="h-5 w-5" />
            Sign 2nd-Person Review
          </Button>
        </>
      }
    >
      <form id="qc-second-review-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-[15.5px] text-slate-800">
          <div>
            <span className="font-semibold text-slate-950">Original Analyst(s): </span>
            {analysts.length > 0 ? analysts.join(', ') : 'None recorded'}
          </div>
          <p className="mt-1 text-[14.5px] text-slate-600">
            The reviewer must be different from the original analyst before QC Approved can be recorded. (Demo identity switcher for prototype testing.)
          </p>
        </div>

        {isSelfReview && (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-400 bg-amber-50 px-4 py-3 text-[15.5px] text-amber-950">
            <AlertTriangle className="mt-0.5 h-5.5 w-5.5 shrink-0 text-amber-700" />
            <span>
              <strong>Self-review blocked:</strong> {reviewerName} recorded test results on this request. Select an independent reviewer.
            </span>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-[15.5px] font-medium text-rose-800">
            {error}
          </div>
        )}

        <Select
          id="qcr-reviewer"
          label="Second-Person Reviewer (Demo)"
          required
          value={reviewerName}
          onChange={(e) => {
            setReviewerName(e.target.value)
            setError('')
          }}
          options={reviewerOptions}
        />

        <Textarea
          id="qcr-remark"
          label="Review Remarks"
          required
          rows={3}
          value={reviewRemark}
          onChange={(e) => {
            setReviewRemark(e.target.value)
            setError('')
          }}
          placeholder="Confirm observations, calculations, and attachments were checked..."
        />
      </form>
    </Modal>
  )
}

export function QcSecondReviewModal({ open, onClose, request, tests, onConfirm }) {
  if (!open || !request) return null
  return (
    <SecondReviewFormContent
      key={request.id}
      request={request}
      tests={tests}
      onClose={onClose}
      onConfirm={onConfirm}
    />
  )
}
