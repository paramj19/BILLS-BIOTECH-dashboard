import { Printer } from 'lucide-react'
import { APP_CONFIG } from '../../../core/settings/appConfig'
import { BrandLogo } from '../../../components/common/BrandLogo'
import { Button } from '../../../components/common/Button'
import { Modal } from '../../../components/common/Modal'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { getQaCoaStatusForDecision } from '../../qa/services/qaReader'
import { DECISION_OUTCOMES, DECISION_TONE } from '../utils/constants'
import { formatDateTime } from '../utils/formatters'
import { evaluateQcApprovalIntegrity } from '../utils/qcRules'

function formatDateOrUnspecified(dateVal) {
  if (!dateVal) return 'Not Specified'
  const d = new Date(dateVal)
  if (Number.isNaN(d.getTime())) return 'Not Specified'
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

export function CoaPrintModal({ open, onClose, decision, request, tests = [] }) {
  if (!open || !decision) return null

  const handlePrint = () => {
    document.body.classList.add('printing-gate-pass')
    window.print()
    window.setTimeout(() => document.body.classList.remove('printing-gate-pass'), 300)
  }

  const isApproved = decision.decision === DECISION_OUTCOMES.APPROVED
  const qaCoa = getQaCoaStatusForDecision(decision.id)
  const integrity = evaluateQcApprovalIntegrity({ request, decision, tests })
  const reviewStatus = integrity.reviewStatus
  const releasedQtyLabel = isApproved
    ? `${decision.releasedQty ?? request?.receivedQty ?? 0} ${decision.releasedUnit || request?.unit || ''}`.trim()
    : '0 (Not Released)'

  return (
    <Modal
      open
      onClose={onClose}
      title={`Certificate of Analysis (Demo) — ${decision.id}`}
      subtitle="Placeholder COA layout. Official Bills Biotech COA format will be added later."
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          <Button onClick={handlePrint}>
            <Printer className="h-5 w-5" />
            Print Demo COA
          </Button>
        </>
      }
    >
      <div className="print-area rounded-xl border-2 border-slate-300 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-300 pb-4">
          <BrandLogo />
          <div className="text-right">
            <div className="text-[14px] font-bold tracking-wider text-blue-700 uppercase">
              Demonstration COA
            </div>
            <div className="font-mono text-[18px] font-bold text-slate-950">{decision.id}</div>
            <div className="mt-1">
              <StatusBadge tone={DECISION_TONE[decision.decision] ?? 'neutral'}>
                {decision.decision}
              </StatusBadge>
            </div>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 text-[15.5px] sm:grid-cols-3">
          <div><span className="text-slate-600">Site: </span><strong>{APP_CONFIG.siteCode}</strong></div>
          <div><span className="text-slate-600">A.R. No. (Demo): </span><strong className="font-mono">{decision.arNumber || request?.arNumber || '—'}</strong></div>
          {decision.batchNumber && (
            <div><span className="text-slate-600">Batch No.: </span><strong className="font-mono">{decision.batchNumber}</strong></div>
          )}
          <div className="col-span-2"><span className="text-slate-600">Material: </span><strong>{decision.materialName}</strong></div>
          <div><span className="text-slate-600">Code: </span><strong className="font-mono">{decision.materialCode}</strong></div>
          <div><span className="text-slate-600">QC Request: </span><strong className="font-mono">{decision.qcRequestId}</strong></div>
          <div><span className="text-slate-600">Sample: </span><strong className="font-mono">{decision.sampleId}</strong></div>
          <div><span className="text-slate-600">Retest Attempt: </span><strong>{request?.retestAttempt ?? 0} / 2</strong></div>
          <div><span className="text-slate-600">Released Qty: </span><strong className="text-emerald-900">{releasedQtyLabel}</strong></div>
          <div className="col-span-2 sm:col-span-2"><span className="text-slate-600">Retest Date: </span><strong>{formatDateOrUnspecified(decision.retestDate)}</strong></div>
        </div>

        <table className="mt-5 w-full border-collapse border border-slate-300 text-left text-[15px]">
          <thead>
            <tr className="bg-slate-100 text-[14px] font-bold uppercase text-slate-800">
              <th className="border border-slate-300 px-3 py-2">Test Name</th>
              <th className="border border-slate-300 px-3 py-2">Track</th>
              <th className="border border-slate-300 px-3 py-2">Observation (Demo)</th>
              <th className="border border-slate-300 px-3 py-2">Result (Demo)</th>
            </tr>
          </thead>
          <tbody>
            {tests.length === 0 ? (
              <tr>
                <td colSpan={4} className="border border-slate-300 px-3 py-3 text-center text-slate-600">
                  No test records attached.
                </td>
              </tr>
            ) : (
              tests.map((t) => (
                <tr key={t.id}>
                  <td className="border border-slate-300 px-3 py-2 font-semibold">{t.testName}</td>
                  <td className="border border-slate-300 px-3 py-2">{t.track || 'Chemistry'}</td>
                  <td className="border border-slate-300 px-3 py-2">{t.observation || '—'}</td>
                  <td className="border border-slate-300 px-3 py-2 font-semibold">
                    {t.result || '—'} {t.unit || ''}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        <div className="mt-5 grid grid-cols-1 gap-3 rounded-lg border border-slate-300 bg-slate-50 p-3.5 text-[15px] sm:grid-cols-2">
          <div>
            <span className="text-slate-600">Decision By: </span>
            <strong>{decision.decidedBy}</strong>
          </div>
          <div>
            <span className="text-slate-600">Decision Date: </span>
            <strong>{formatDateTime(decision.decisionDate)}</strong>
          </div>
          <div>
            <span className="text-slate-600">2nd-Person Reviewer: </span>
            {reviewStatus.isComplete ? (
              <strong>{reviewStatus.reviewer}</strong>
            ) : reviewStatus.hasInconsistency ? (
              <strong className="text-amber-800">
                {reviewStatus.reviewer || 'Inconsistent record'} (Inconsistent)
              </strong>
            ) : (
              <strong className="text-rose-800">Not recorded — Missing review</strong>
            )}
          </div>
          <div>
            <span className="text-slate-600">QA Authorisation: </span>
            {qaCoa?.status === 'Authorised' ? (
              <strong className="text-emerald-800">Authorised by {qaCoa.reviewer}</strong>
            ) : qaCoa?.status === 'Rejected' ? (
              <strong className="text-rose-800">Rejected by {qaCoa.reviewer}</strong>
            ) : (
              <strong className="text-amber-800">Pending QA Authorisation</strong>
            )}
          </div>
          <div className="sm:col-span-2">
            <span className="text-slate-600">Notes: </span>
            <span>{decision.rejectionReason || decision.remarks || '—'}</span>
          </div>
          {decision.causeTag && (
            <div className="sm:col-span-2">
              <span className="text-slate-600">Failure Cause Tag: </span>
              <strong>{decision.causeTag.category}</strong> ({decision.causeTag.classification})
              {decision.causeTag.remarks ? ` — ${decision.causeTag.remarks}` : ''}
            </div>
          )}
        </div>

        {integrity.hasWarning && (
          <div className="mt-4 rounded-lg border border-amber-400 bg-amber-50 px-4 py-3 text-[14.5px] text-amber-950">
            <div className="font-bold uppercase tracking-wide text-amber-900">
              Integrity Warning (Non-Destructive Notice)
            </div>
            <ul className="mt-1 list-disc space-y-0.5 pl-5">
              {integrity.warnings.map((w, idx) => (
                <li key={idx}>{w}</li>
              ))}
            </ul>
          </div>
        )}

        <p className="mt-5 text-center text-[13.5px] font-medium text-slate-600">
          DEMO FORMAT ONLY — Not an official validated COA. Final batch release requires QA approval.
        </p>
      </div>
    </Modal>
  )
}
