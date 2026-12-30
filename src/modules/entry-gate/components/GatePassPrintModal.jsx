import { Printer } from 'lucide-react'
import { APP_CONFIG } from '../../../core/settings/appConfig'
import { BrandLogo } from '../../../components/common/BrandLogo'
import { Button } from '../../../components/common/Button'
import { Modal } from '../../../components/common/Modal'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { GATE_PASS_STATUS_TONE } from '../utils/constants'
import { useNow } from '../hooks/useNow'
import { formatDateTime, formatDuration } from '../utils/formatters'

export function GatePassPrintModal({ open, onClose, pass }) {
  const nowMs = useNow()
  if (!pass) return null

  const handlePrint = () => {
    document.body.classList.add('printing-gate-pass')
    window.print()
    window.setTimeout(() => {
      document.body.classList.remove('printing-gate-pass')
    }, 300)
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Gate Pass — ${pass.passNumber}`}
      subtitle="Demo printable format."
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          <Button variant="primary" size="lg" onClick={handlePrint}>
            <Printer className="h-5 w-5" />
            Print Pass
          </Button>
        </>
      }
    >
      <div className="print-area rounded-xl border-2 border-slate-300 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <BrandLogo />
          <div className="text-right">
            <div className="text-[16px] font-bold tracking-wider text-blue-700 uppercase">
              Demo Gate Pass
            </div>
            <div className="mt-0.5 font-mono text-[18px] font-bold text-slate-900">
              {pass.passNumber}
            </div>
            <div className="mt-1">
              <StatusBadge tone={GATE_PASS_STATUS_TONE[pass.status] ?? 'neutral'}>
                {pass.status}
              </StatusBadge>
            </div>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 text-[15px]">
          <div>
            <div className="text-[16px] font-bold tracking-wider text-slate-400 uppercase">
              Pass Type
            </div>
            <div className="mt-0.5 font-bold text-slate-900">{pass.passType} Pass</div>
          </div>
          <div>
            <div className="text-[16px] font-bold tracking-wider text-slate-400 uppercase">
              Site
            </div>
            <div className="mt-0.5 font-semibold text-slate-800">{APP_CONFIG.siteCode}</div>
          </div>
          <div>
            <div className="text-[16px] font-bold tracking-wider text-slate-400 uppercase">
              Name
            </div>
            <div className="mt-0.5 font-bold text-slate-900">{pass.personName}</div>
          </div>
          <div>
            <div className="text-[16px] font-bold tracking-wider text-slate-400 uppercase">
              Company / Dept
            </div>
            <div className="mt-0.5 text-slate-800">{pass.organization}</div>
          </div>
          <div>
            <div className="text-[16px] font-bold tracking-wider text-slate-400 uppercase">
              Host / Authority
            </div>
            <div className="mt-0.5 text-slate-800">{pass.hostName}</div>
          </div>
          <div>
            <div className="text-[16px] font-bold tracking-wider text-slate-400 uppercase">
              Department
            </div>
            <div className="mt-0.5 text-slate-800">{pass.department}</div>
          </div>
          <div className="col-span-2">
            <div className="text-[16px] font-bold tracking-wider text-slate-400 uppercase">
              Purpose
            </div>
            <div className="mt-0.5 text-slate-800">{pass.purpose}</div>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-[15.5px] sm:grid-cols-4">
          <div>
            <div className="text-[16px] font-bold tracking-wider text-slate-400 uppercase">
              Issued
            </div>
            <div className="mt-0.5 tabular-nums font-semibold text-slate-800">
              {formatDateTime(pass.issuedAt)}
            </div>
          </div>
          <div>
            <div className="text-[16px] font-bold tracking-wider text-slate-400 uppercase">
              Entry
            </div>
            <div className="mt-0.5 tabular-nums font-semibold text-slate-800">
              {formatDateTime(pass.entryTime)}
            </div>
          </div>
          <div>
            <div className="text-[16px] font-bold tracking-wider text-slate-400 uppercase">
              Exit
            </div>
            <div className="mt-0.5 tabular-nums font-semibold text-slate-800">
              {formatDateTime(pass.exitTime)}
            </div>
          </div>
          <div>
            <div className="text-[16px] font-bold tracking-wider text-slate-400 uppercase">
              Duration of Stay
            </div>
            <div className="mt-0.5 tabular-nums font-bold text-blue-800">
              {formatDuration(pass.entryTime, pass.exitTime, nowMs)}
            </div>
          </div>
        </div>

        <div className="mt-9 grid grid-cols-3 gap-6 text-center text-[16px] font-medium text-slate-600">
          <div className="border-t border-slate-300 pt-2">Security Officer</div>
          <div className="border-t border-slate-300 pt-2">
            Host {pass.approvedBy ? `(${pass.approvedBy})` : ''}
          </div>
          <div className="border-t border-slate-300 pt-2">Bearer Signature</div>
        </div>
      </div>
    </Modal>
  )
}
