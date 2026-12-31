import { useState } from 'react'
import { ChevronDown, ChevronUp, Paperclip } from 'lucide-react'
import { Button } from '../../../components/common/Button'
import { Input } from '../../../components/common/Input'
import { Modal } from '../../../components/common/Modal'
import { Select } from '../../../components/common/Select'
import { Textarea } from '../../../components/common/Textarea'
import {
  CAUSE_CLASSIFICATIONS,
  DEMO_CHEMISTRY_TEMPLATES,
  DEMO_MICRO_TEMPLATES,
  FAILURE_CAUSE_CATEGORIES,
  QC_TRACKS,
  TEST_STATUS,
} from '../utils/constants'

function TestRecordFormContent({ samples, defaultSampleId, initialTest, onClose, onSave }) {
  const [form, setForm] = useState(() =>
    initialTest
      ? {
          sampleId: initialTest.sampleId,
          track: initialTest.track || 'Chemistry',
          testName: initialTest.testName,
          observation: initialTest.observation || '',
          result: initialTest.result || '',
          unit: initialTest.unit || '',
          remarks: initialTest.remarks || '',
          attachmentName: initialTest.attachmentName || '',
          status: initialTest.status,
        }
      : {
          sampleId: defaultSampleId || samples[0]?.id || '',
          track: 'Chemistry',
          testName: DEMO_CHEMISTRY_TEMPLATES[0],
          observation: '',
          result: '',
          unit: '',
          remarks: '',
          attachmentName: '',
          status: TEST_STATUS.IN_PROGRESS,
        }
  )
  const [showCause, setShowCause] = useState(() => Boolean(initialTest?.causeTag))
  const [causeCategory, setCauseCategory] = useState(
    () => initialTest?.causeTag?.category || FAILURE_CAUSE_CATEGORIES[0]
  )
  const [causeClassification, setCauseClassification] = useState(
    () => initialTest?.causeTag?.classification || 'Suspected'
  )
  const [causeRemarks, setCauseRemarks] = useState(
    () => initialTest?.causeTag?.remarks || ''
  )
  const [editReason, setEditReason] = useState('')
  const [error, setError] = useState('')
  const templates = form.track === 'Micro' ? DEMO_MICRO_TEMPLATES : DEMO_CHEMISTRY_TEMPLATES

  const handleSave = (nextStatus) => {
    setError('')
    if (!form.sampleId) {
      setError('Select a collected sample first.')
      return
    }
    if (!form.testName.trim()) {
      setError('Enter a test name.')
      return
    }
    if (nextStatus === TEST_STATUS.COMPLETED && (!form.observation.trim() || !form.result.trim())) {
      setError('Observation and Result are required to mark a test Completed.')
      return
    }
    const causeTag = showCause
      ? {
          category: causeCategory,
          classification: causeClassification,
          remarks: causeRemarks.trim(),
        }
      : null
    const res = onSave({
      ...form,
      causeTag,
      status: nextStatus,
      ...(initialTest ? { editReason: editReason.trim() } : {}),
    })
    if (res && res.ok === false) {
      setError(res.error || 'Could not save test record.')
      return
    }
    onClose()
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={initialTest ? `Edit Test — ${initialTest.id}` : 'Add Demo Test Record'}
      subtitle="DEMO DATA ONLY — Do not enter official specifications or validated lab limits here."
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="secondary" onClick={() => handleSave(TEST_STATUS.IN_PROGRESS)}>
            Save Draft
          </Button>
          <Button variant="secondary" onClick={() => handleSave(TEST_STATUS.REQUIRES_REVIEW)}>
            Mark Review
          </Button>
          <Button variant="primary" onClick={() => handleSave(TEST_STATUS.COMPLETED)}>
            Complete Test
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-[13px] font-medium text-rose-800">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Select
            id="tst-sample"
            label="Sample Reference"
            required
            disabled={Boolean(initialTest)}
            value={form.sampleId}
            onChange={(e) => setForm((p) => ({ ...p, sampleId: e.target.value }))}
            options={samples.map((s) => ({
              value: s.id,
              label: `${s.arNumber || s.qcRequestId} — ${s.materialName}`,
            }))}
          />
          <Select
            id="tst-track"
            label="QC Sub-Track"
            value={form.track}
            onChange={(e) => {
              const nextTrack = e.target.value
              const nextTemplates = nextTrack === 'Micro' ? DEMO_MICRO_TEMPLATES : DEMO_CHEMISTRY_TEMPLATES
              setForm((p) => ({ ...p, track: nextTrack, testName: nextTemplates[0] }))
            }}
            options={QC_TRACKS}
          />
          <Select
            id="tst-template"
            label="Demo Test Template"
            value={templates.includes(form.testName) ? form.testName : templates[0]}
            onChange={(e) => setForm((p) => ({ ...p, testName: e.target.value }))}
            options={templates}
          />
        </div>

        <Input
          id="tst-name"
          label="Test Name"
          required
          value={form.testName}
          onChange={(e) => setForm((p) => ({ ...p, testName: e.target.value }))}
        />

        <Textarea
          id="tst-obs"
          label="Observation (Demo)"
          rows={3}
          value={form.observation}
          onChange={(e) => {
            setForm((p) => ({ ...p, observation: e.target.value }))
            setError('')
          }}
          placeholder="Record demo observation notes..."
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            id="tst-result"
            label="Result (Demo)"
            value={form.result}
            onChange={(e) => {
              setForm((p) => ({ ...p, result: e.target.value }))
              setError('')
            }}
            placeholder="e.g., Demo Conformant / Placeholder"
          />
          <Input
            id="tst-unit"
            label="Unit (Optional)"
            value={form.unit}
            onChange={(e) => setForm((p) => ({ ...p, unit: e.target.value }))}
            placeholder="e.g., % (demo)"
          />
        </div>

        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-slate-800">
            <Paperclip className="h-5 w-5 text-slate-500" />
            Attachment Placeholder (Future Integration)
          </div>
          <Input
            id="tst-att"
            value={form.attachmentName}
            onChange={(e) => setForm((p) => ({ ...p, attachmentName: e.target.value }))}
            placeholder="Optional demo filename reference (e.g., demo-sheet.pdf)"
            className="mt-2"
          />
        </div>

        <Textarea
          id="tst-remarks"
          label="Remarks (Optional)"
          rows={2}
          value={form.remarks}
          onChange={(e) => setForm((p) => ({ ...p, remarks: e.target.value }))}
          placeholder="Additional analyst notes..."
        />

        {initialTest && (
          <Input
            id="tst-edit-reason"
            label="Reason for Edit (Optional — logged in edit history)"
            value={editReason}
            onChange={(e) => setEditReason(e.target.value)}
            placeholder="e.g., Corrected typo before second-person review"
          />
        )}

        <div className="rounded-xl border border-slate-200 bg-slate-50">
          <button
            type="button"
            onClick={() => setShowCause((p) => !p)}
            className="flex w-full cursor-pointer items-center justify-between px-4 py-3 text-left text-[13px] font-semibold text-slate-800"
          >
            <span>Failure Investigation Tag (Optional)</span>
            {showCause ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
          </button>
          {showCause && (
            <div className="space-y-3 border-t border-slate-200 p-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Select
                  id="tst-cause-cat"
                  label="Cause Category (Demo)"
                  value={causeCategory}
                  onChange={(e) => setCauseCategory(e.target.value)}
                  options={FAILURE_CAUSE_CATEGORIES}
                />
                <Select
                  id="tst-cause-cls"
                  label="Classification"
                  value={causeClassification}
                  onChange={(e) => setCauseClassification(e.target.value)}
                  options={CAUSE_CLASSIFICATIONS}
                  helper="Suspected unless confirmed via investigation."
                />
              </div>
              <Textarea
                id="tst-cause-rem"
                label="Supporting Observation"
                rows={2}
                value={causeRemarks}
                onChange={(e) => setCauseRemarks(e.target.value)}
                placeholder="Describe variance or evidence..."
              />
            </div>
          )}
        </div>
      </div>
    </Modal>
  )
}

export function TestRecordModal({ open, onClose, samples, defaultSampleId, initialTest, onSave }) {
  if (!open) return null
  return (
    <TestRecordFormContent
      key={initialTest?.id ?? defaultSampleId ?? 'new-test'}
      samples={samples}
      defaultSampleId={defaultSampleId}
      initialTest={initialTest}
      onClose={onClose}
      onSave={onSave}
    />
  )
}
