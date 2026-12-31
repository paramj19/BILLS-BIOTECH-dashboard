import { useMemo, useState } from 'react'
import { Lock, Pencil, Plus, Search } from 'lucide-react'
import { Button } from '../../../components/common/Button'
import { Card } from '../../../components/common/Card'
import { DataTable } from '../../../components/common/DataTable'
import { PageHeader } from '../../../components/common/PageHeader'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { usePermission } from '../../../core/permissions/usePermission'
import { QcDetailModal } from '../components/QcDetailModal'
import { LabItemModal } from '../components/LabItemModal'
import { TestRecordModal } from '../components/TestRecordModal'
import { useQc } from '../hooks/useQc'
import { QC_PERMISSIONS } from '../permissions'
import {
  LAB_ITEM_STATUS_TONE,
  LAB_INSTRUMENTS,
  SAMPLING_STATUS,
  TEST_STATUS,
  TEST_STATUS_TONE,
} from '../utils/constants'
import { formatDateTime } from '../utils/formatters'

export function TestingResultsPage() {
  const { can } = usePermission()
  const canEditTests = can(QC_PERMISSIONS.TESTING)
  const {
    samples,
    testRecords,
    instrumentLogs,
    labItems,
    getTestLockState,
    createTestRecord,
    updateTestRecord,
    addLabItem,
    updateLabItem,
    acquireInstrument,
    releaseInstrument,
  } = useQc()

  const [activeTab, setActiveTab] = useState('tests')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [modalOpen, setModalOpen] = useState(false)
  const [editingTest, setEditingTest] = useState(null)
  const [detailTarget, setDetailTarget] = useState(null)
  const [instrumentSampleRef, setInstrumentSampleRef] = useState('')
  const [labModalOpen, setLabModalOpen] = useState(false)
  const [editingLabItem, setEditingLabItem] = useState(null)

  const eligibleSamples = samples.filter(
    (s) =>
      (s.status === SAMPLING_STATUS.COLLECTED || s.status === SAMPLING_STATUS.COMPLETED) &&
      !getTestLockState(s.qcRequestId).locked
  )

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return testRecords.filter((t) => {
      if (statusFilter !== 'All' && t.status !== statusFilter) return false
      if (!q) return true
      return [t.id, t.arNumber, t.sampleId, t.qcRequestId, t.materialName, t.batchNumber, t.testName, t.analyst]
        .filter(Boolean)
        .some((v) => v.toLowerCase().includes(q))
    })
  }, [testRecords, search, statusFilter])

  const columns = [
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
      key: 'test',
      header: 'Test Name & Track',
      render: (row) => (
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[14px] font-bold text-slate-950">{row.testName}</span>
            <StatusBadge tone={row.track === 'Micro' ? 'indigo' : 'info'}>
              {row.track || 'Chemistry'}
            </StatusBadge>
            {row.causeTag && (
              <StatusBadge tone="warning">
                {row.causeTag.classification}: {row.causeTag.category}
              </StatusBadge>
            )}
          </div>
          <div className="text-[13px] text-slate-700">
            {row.materialName}{row.batchNumber ? ` • Batch ${row.batchNumber}` : ''}
          </div>
        </div>
      ),
    },
    {
      key: 'result',
      header: 'Result (Demo)',
      render: (row) => (
        <div>
          <div className="text-[13.5px] font-bold text-slate-950">
            {row.result || 'Draft'}
            {row.unit ? ` ${row.unit}` : ''}
          </div>
          <div className="text-[12.5px] text-slate-600">{row.analyst}</div>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <StatusBadge tone={TEST_STATUS_TONE[row.status] ?? 'neutral'} dot>
          {row.status}
        </StatusBadge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (row) => {
        const lock = getTestLockState(row.qcRequestId)
        return (
          <div className="flex flex-wrap items-center justify-end gap-2">
            {canEditTests && !lock.locked && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setEditingTest(row)
                  setModalOpen(true)
                }}
              >
                <Pencil className="h-4.5 w-4.5" />
                Edit
              </Button>
            )}
            {lock.locked && (
              <span title={lock.reason}>
                <StatusBadge tone="neutral">
                  <Lock className="mr-1 inline h-3.5 w-3.5" />
                  Locked
                </StatusBadge>
              </span>
            )}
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
        title="Testing & Results"
        subtitle={
          canEditTests
            ? 'Record demonstration tests per collected sample (save incomplete entries as drafts). Not validated lab limits.'
            : 'Read-only view of raw QC observations and test results (QA cannot edit QC data).'
        }
        actions={
          canEditTests && (
            <Button
              size="lg"
              disabled={eligibleSamples.length === 0}
              onClick={() => {
                setEditingTest(null)
                setModalOpen(true)
              }}
            >
              <Plus className="h-5 w-5" />
              Add Test Record
            </Button>
          )
        }
      />

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('tests')}
          className={`min-h-[36px] cursor-pointer rounded-xl border px-5 py-2 text-[13.5px] font-semibold transition-colors ${
            activeTab === 'tests'
              ? 'border-blue-700 bg-blue-700 text-white'
              : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
          }`}
        >
          Test Records ({testRecords.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('instruments')}
          className={`min-h-[36px] cursor-pointer rounded-xl border px-5 py-2 text-[13.5px] font-semibold transition-colors ${
            activeTab === 'instruments'
              ? 'border-blue-700 bg-blue-700 text-white'
              : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
          }`}
        >
          Instrument Acquire Log ({instrumentLogs.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('lab-items')}
          className={`min-h-[36px] cursor-pointer rounded-xl border px-5 py-2 text-[13.5px] font-semibold transition-colors ${
            activeTab === 'lab-items'
              ? 'border-blue-700 bg-blue-700 text-white'
              : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
          }`}
        >
          Reagents & Glassware ({labItems.length})
        </button>
      </div>

      {activeTab === 'lab-items' ? (
        <Card className="overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-[16px] font-bold text-slate-950">
                Reagents, Standards & Glassware (Demo)
              </h2>
              <p className="text-[12.5px] text-slate-600">
                Track reference IDs, batch/lot, status, dates, and remarks. No official calibration limits invented.
              </p>
            </div>
            {canEditTests && (
              <Button
                size="md"
                onClick={() => {
                  setEditingLabItem(null)
                  setLabModalOpen(true)
                }}
              >
                <Plus className="h-5 w-5" />
                Add Lab Item
              </Button>
            )}
          </div>
          <DataTable
            columns={[
              {
                key: 'item',
                header: 'Item & Type',
                render: (r) => (
                  <div>
                    <div className="text-[13.5px] font-bold text-slate-950">{r.itemName}</div>
                    <div className="text-[12.5px] text-slate-600">{r.itemType}</div>
                  </div>
                ),
              },
              {
                key: 'ref',
                header: 'Ref ID / Batch',
                render: (r) => (
                  <div>
                    <div className="font-mono text-[13px] font-semibold text-blue-800">{r.referenceNo}</div>
                    <div className="font-mono text-[12px] text-slate-600">{r.batchLotNo || '—'}</div>
                  </div>
                ),
              },
              {
                key: 'dates',
                header: 'Received / Expiry',
                render: (r) => (
                  <div className="text-[12.5px] text-slate-800">
                    <div>Rcv: {r.receivedDate || '—'}</div>
                    <div>Exp/Due: {r.expiryOrDueDate || 'Not Specified'}</div>
                  </div>
                ),
              },
              {
                key: 'analyst',
                header: 'Responsible',
                render: (r) => <span className="text-[13px]">{r.analyst}</span>,
              },
              {
                key: 'status',
                header: 'Status',
                render: (r) => (
                  <StatusBadge tone={LAB_ITEM_STATUS_TONE[r.status] ?? 'neutral'} dot>
                    {r.status}
                  </StatusBadge>
                ),
              },
              {
                key: 'actions',
                header: 'Action',
                align: 'right',
                render: (r) =>
                  canEditTests ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setEditingLabItem(r)
                        setLabModalOpen(true)
                      }}
                    >
                      <Pencil className="h-4.5 w-4.5" />
                      Edit
                    </Button>
                  ) : null,
              },
            ]}
            data={labItems}
            emptyTitle="No lab items recorded"
            emptyDescription="Add reagents, reference standards, glassware, or media above."
          />
        </Card>
      ) : activeTab === 'instruments' ? (
        <div className="space-y-4">
          <Card className="p-4">
            <h2 className="text-[17px] font-bold text-slate-950">
              Lab Instrument Usage Log (Demo)
            </h2>
            <p className="mt-1 text-[13.5px] text-slate-700">
              Acquiring an instrument locks it to your analyst name until released.
            </p>
            {canEditTests && (
              <div className="mt-4 max-w-md">
                <input
                  type="text"
                  value={instrumentSampleRef}
                  onChange={(e) => setInstrumentSampleRef(e.target.value)}
                  placeholder="Optional sample ref (e.g., DEMO-SMP-2026-101)"
                  className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-[14px] text-slate-950"
                />
              </div>
            )}
            <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {LAB_INSTRUMENTS.map((ins) => {
                const activeLog = instrumentLogs.find(
                  (l) => l.instrumentId === ins.id && !l.releasedAt
                )
                return (
                  <div
                    key={ins.id}
                    className={`flex flex-col justify-between rounded-xl border p-4 ${
                      activeLog ? 'border-amber-400 bg-amber-50/70' : 'border-slate-300 bg-white'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[13.5px] font-bold text-slate-950">
                          {ins.id}
                        </span>
                        <StatusBadge tone={activeLog ? 'warning' : 'success'} dot>
                          {activeLog ? 'In Use' : 'Available'}
                        </StatusBadge>
                      </div>
                      <div className="mt-1.5 text-[14px] font-semibold text-slate-900">
                        {ins.name}
                      </div>
                      <div className="mt-1 text-[12.5px] text-slate-700">
                        Track: {ins.track}
                      </div>
                      {activeLog && (
                        <div className="mt-2 text-[12.5px] font-medium text-amber-950">
                          Locked by <strong>{activeLog.analyst}</strong> since{' '}
                          {formatDateTime(activeLog.acquiredAt)}
                        </div>
                      )}
                    </div>
                    {canEditTests && (
                      <div className="mt-4">
                        {activeLog ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => releaseInstrument(ins.id)}
                          >
                            Release (De-acquire)
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            onClick={() => acquireInstrument(ins.id, instrumentSampleRef)}
                          >
                            Acquire Instrument
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </Card>

          <Card className="overflow-hidden">
            <DataTable
              columns={[
                { key: 'instrumentId', header: 'Instrument', render: (r) => <span className="font-mono font-bold">{r.instrumentId}</span> },
                { key: 'analyst', header: 'Analyst' },
                { key: 'sampleRef', header: 'Sample Ref', render: (r) => <span className="font-mono">{r.sampleRef}</span> },
                { key: 'acquiredAt', header: 'Acquired', render: (r) => formatDateTime(r.acquiredAt) },
                { key: 'releasedAt', header: 'Released', render: (r) => formatDateTime(r.releasedAt) },
                { key: 'durationMins', header: 'Duration', render: (r) => (r.durationMins ? `${r.durationMins} min` : 'Active') },
              ]}
              data={instrumentLogs}
              emptyTitle="No instrument logs yet"
              emptyDescription="Acquire an instrument above to start a logged session."
            />
          </Card>
        </div>
      ) : (
      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search test ref, sample, test name, batch..."
              className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-4 pl-9 text-[14px] text-slate-950 focus:border-blue-700 focus:outline-none"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-[14px] text-slate-900 focus:border-blue-700 focus:outline-none"
            aria-label="Filter test status"
          >
            <option value="All">All Statuses</option>
            {Object.values(TEST_STATUS).map((st) => (
              <option key={st} value={st}>{st}</option>
            ))}
          </select>
        </div>

        <DataTable columns={columns} data={filtered} />
      </Card>
      )}

      <TestRecordModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false)
          setEditingTest(null)
        }}
        samples={eligibleSamples.length > 0 ? eligibleSamples : samples}
        initialTest={editingTest}
        onSave={(payload) => {
          if (editingTest) {
            return updateTestRecord(editingTest.id, payload)
          }
          return createTestRecord(payload)
        }}
      />

      <LabItemModal
        open={labModalOpen}
        onClose={() => {
          setLabModalOpen(false)
          setEditingLabItem(null)
        }}
        initialItem={editingLabItem}
        onSave={(payload) => {
          if (editingLabItem) {
            updateLabItem(editingLabItem.id, payload)
            return { ok: true }
          }
          return addLabItem(payload)
        }}
      />

      <QcDetailModal
        open={Boolean(detailTarget)}
        onClose={() => setDetailTarget(null)}
        title={detailTarget?.id}
        subtitle={`Demo Test Record • ${detailTarget?.testName ?? ''}`}
        badge={detailTarget?.status}
        badgeTone={TEST_STATUS_TONE[detailTarget?.status] ?? 'neutral'}
        fields={
          detailTarget
            ? [
                { label: 'Sample Reference', value: detailTarget.sampleId },
                { label: 'QC Request Ref', value: detailTarget.qcRequestId },
                { label: 'Material', value: detailTarget.materialName },
                { label: 'A.R. Number', value: detailTarget.arNumber || '—' },
                { label: 'Batch Number', value: detailTarget.batchNumber || 'Pending Production' },
                { label: 'Analyst', value: detailTarget.analyst },
                { label: 'Test Date', value: formatDateTime(detailTarget.testDate) },
                { label: 'Result (Demo)', value: `${detailTarget.result || '—'} ${detailTarget.unit || ''}`.trim() },
                { label: 'Attachment (Placeholder)', value: detailTarget.attachmentName || 'None' },
                { label: 'Observation (Demo)', value: detailTarget.observation || '—', fullWidth: true },
                { label: 'Remarks', value: detailTarget.remarks || '—', fullWidth: true },
              ]
            : []
        }
        extraContent={
          <div className="space-y-3">
            {detailTarget?.causeHistory?.length > 0 && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-[12.5px] text-amber-950">
                <div className="text-[12px] font-bold tracking-wide text-amber-800 uppercase">
                  Failure Cause Tag History
                </div>
                <ul className="mt-2 space-y-1.5">
                  {detailTarget.causeHistory.map((h, i) => (
                    <li key={`${h.taggedAt}-${i}`}>
                      <strong>{h.category}</strong> ({h.classification}) • {h.taggedBy} • {formatDateTime(h.taggedAt)}
                      {h.remarks ? ` — ${h.remarks}` : ''}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {detailTarget?.editHistory?.length > 0 && (
              <div className="rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-[12.5px] text-slate-900">
                <div className="text-[12px] font-bold tracking-wide text-slate-700 uppercase">
                  Field-Level Edit History
                </div>
                <ul className="mt-2 space-y-2">
                  {detailTarget.editHistory.map((entry, idx) => (
                    <li key={`${entry.editedAt}-${idx}`} className="border-t border-slate-200 pt-2 first:border-t-0 first:pt-0">
                      <div className="font-semibold">
                        {entry.editedBy} • {formatDateTime(entry.editedAt)}
                        {entry.reason ? ` — ${entry.reason}` : ''}
                      </div>
                      <ul className="mt-1 list-disc pl-5 text-[12px] text-slate-700">
                        {(entry.changes ?? []).map((c, ci) => (
                          <li key={`${c.field}-${ci}`}>
                            <span className="font-mono font-semibold">{c.field}</span>:{' '}
                            <span>{c.before === null || c.before === '' ? '—' : String(c.before)}</span>
                            {' → '}
                            <span className="font-semibold">{c.after === null || c.after === '' ? '—' : String(c.after)}</span>
                          </li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        }
      />
    </div>
  )
}
