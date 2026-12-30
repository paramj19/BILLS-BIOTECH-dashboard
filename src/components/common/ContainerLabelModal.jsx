import { useState } from 'react'
import { Printer } from 'lucide-react'
import { Button } from './Button'
import { Input } from './Input'
import { Modal } from './Modal'
import { Select } from './Select'
import { buildContainerLabelNumbers } from './containerLabelUtils'
import { useAuth } from '../../core/auth/useAuth'

const LABEL_STYLES = {
  Quarantine: {
    border: 'border-amber-500',
    headerBg: 'bg-amber-100 text-amber-950 border-amber-400',
    badge: 'QUARANTINE',
  },
  'Under Test': {
    border: 'border-blue-600',
    headerBg: 'bg-blue-100 text-blue-950 border-blue-400',
    badge: 'UNDER TEST',
  },
  Approved: {
    border: 'border-emerald-600',
    headerBg: 'bg-emerald-100 text-emerald-950 border-emerald-400',
    badge: 'APPROVED',
  },
  Rejected: {
    border: 'border-rose-600',
    headerBg: 'bg-rose-100 text-rose-950 border-rose-400',
    badge: 'REJECTED',
  },
}

function formatLabelDate(isoString) {
  if (!isoString) return 'Not Specified'
  const d = new Date(isoString)
  if (Number.isNaN(d.getTime())) return 'Not Specified'
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

function defaultLabelType(status) {
  if (status === 'QC Approved' || status === 'Approved') return 'Approved'
  if (status === 'QC Rejected' || status === 'Rejected') return 'Rejected'
  if (
    status === 'Awaiting QC Sampling' ||
    status === 'QC Testing' ||
    status === 'In Testing' ||
    status === 'Sampling Scheduled' ||
    status === 'Sample Collected' ||
    status === 'Sampling Completed' ||
    status === 'Under Test'
  ) {
    return 'Under Test'
  }
  return 'Quarantine'
}

function DemoBarcode({ code }) {
  const seed = String(code || 'DEMO-000')
  const bars = Array.from({ length: 28 }, (_, i) => {
    const ch = seed.charCodeAt(i % seed.length)
    return { id: i, width: (ch + i) % 3 === 0 ? 3 : 1.5, x: i * 5.2 }
  })
  return (
    <div className="flex flex-col items-center">
      <svg width="150" height="32" viewBox="0 0 150 32" aria-label={`Demo barcode ${code}`}>
        {bars.map((b) => (
          <rect key={b.id} x={b.x} y="0" width={b.width} height="28" fill="#0f172a" />
        ))}
      </svg>
      <span className="font-mono text-[12px] font-semibold text-slate-700">{code}</span>
    </div>
  )
}

function ContainerLabelContent({ record, sourceModule, onClose }) {
  const { user } = useAuth()
  const [labelType, setLabelType] = useState(() => defaultLabelType(record.qcStatus || record.status))
  const [totalContainers, setTotalContainers] = useState(() =>
    String(Math.max(1, Number(record.containerCount) || 1))
  )

  const labels = buildContainerLabelNumbers(record, totalContainers)
  const count = labels.length
  const style = LABEL_STYLES[labelType] ?? LABEL_STYLES.Quarantine

  const handlePrint = () => {
    document.body.classList.add('printing-gate-pass')
    window.print()
    window.setTimeout(() => document.body.classList.remove('printing-gate-pass'), 300)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Printable Container Labels (Demo)"
      subtitle={`${record.materialName}${record.arNumber ? ` • A.R. ${record.arNumber}` : ''}${record.batchNumber ? ` • Batch ${record.batchNumber}` : ''}${sourceModule ? ` • ${sourceModule}` : ''}`}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          <Button onClick={handlePrint}>
            <Printer className="h-5 w-5" />
            Print {count} Label{count === 1 ? '' : 's'}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="no-print grid grid-cols-1 gap-4 rounded-xl border border-slate-300 bg-slate-50 p-4 sm:grid-cols-2">
          <Select
            id="lbl-type"
            label="Label Design"
            value={labelType}
            onChange={(e) => setLabelType(e.target.value)}
            options={Object.keys(LABEL_STYLES)}
          />
          <Input
            id="lbl-count"
            label="Number of Containers / Bags (max 50)"
            type="number"
            min="1"
            max="50"
            value={totalContainers}
            onChange={(e) => setTotalContainers(e.target.value)}
          />
        </div>

        <div className="print-area grid grid-cols-1 gap-4 sm:grid-cols-2">
          {labels.map(({ containerNo, numbering, barcode }) => (
            <div
              key={containerNo}
              className={`break-inside-avoid rounded-xl border-2 bg-white p-4 ${style.border}`}
            >
              <div className={`flex items-center justify-between rounded-lg border px-3 py-2 ${style.headerBg}`}>
                <span className="text-[16px] font-extrabold tracking-wide">{style.badge}</span>
                <span className="font-mono text-[15px] font-bold">{numbering}</span>
              </div>

              <div className="mt-3 space-y-1.5 text-[14.5px] text-slate-900">
                <div className="text-[15.5px] font-bold">{record.materialName}</div>
                <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                  <div>
                    <span className="text-slate-600">A.R.: </span>
                    <span className="font-mono font-semibold">{record.arNumber || 'Pending'}</span>
                  </div>
                  <div>
                    <span className="text-slate-600">Code: </span>
                    <span className="font-mono font-semibold">{record.materialCode || '—'}</span>
                  </div>
                  {record.batchNumber && (
                    <div className="col-span-2">
                      <span className="text-slate-600">Batch: </span>
                      <span className="font-mono font-semibold">{record.batchNumber}</span>
                    </div>
                  )}
                  <div>
                    <span className="text-slate-600">Mfg: </span>
                    <span className="font-medium">{formatLabelDate(record.mfgDate)}</span>
                  </div>
                  <div>
                    <span className="text-slate-600">
                      {record.retestDate ? 'Retest: ' : 'Exp: '}
                    </span>
                    <span className="font-medium">
                      {record.retestDate
                        ? formatLabelDate(record.retestDate)
                        : formatLabelDate(record.expiryDate)}
                    </span>
                  </div>
                </div>
                <div className="pt-1 text-[14px] text-slate-700">
                  Qty:{' '}
                  <strong>
                    {record.releasedQty ?? record.receivedQty ?? '—'} {record.releasedUnit || record.unit || ''}
                  </strong>
                  {record.storageLocation ? ` • ${record.storageLocation}` : ''}
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-slate-200 pt-2.5">
                <DemoBarcode code={barcode} />
                <div className="text-right text-[13px] text-slate-700">
                  <div className="font-semibold">Sign: {user?.name || 'Staff'}</div>
                  <div>{formatLabelDate(new Date().toISOString())}</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </Modal>
  )
}

export function ContainerLabelModal({ open, onClose, record, sourceModule }) {
  if (!open || !record) return null
  return (
    <ContainerLabelContent
      key={`${record.id}-${record.arNumber || ''}-${record.qcStatus || record.status || ''}`}
      record={record}
      sourceModule={sourceModule}
      onClose={onClose}
    />
  )
}
