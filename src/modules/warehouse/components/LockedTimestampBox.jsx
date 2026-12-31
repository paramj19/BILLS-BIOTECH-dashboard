import { useEffect, useState } from 'react'
import { Clock, Lock } from 'lucide-react'
import { formatDateTime } from '../utils/formatters'

export function LockedTimestampBox({ label, recordedAt = null, helper }) {
  const [nowIso, setNowIso] = useState(() => new Date().toISOString())

  useEffect(() => {
    if (recordedAt) return undefined
    const timer = window.setInterval(() => setNowIso(new Date().toISOString()), 1000)
    return () => window.clearInterval(timer)
  }, [recordedAt])

  const display = recordedAt
    ? formatDateTime(recordedAt)
    : new Date(nowIso).toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })

  return (
    <div>
      <div className="mb-1.5 flex items-center gap-2 text-[13px] font-semibold text-slate-800">
        <span>{label}</span>
        <span className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-100 px-2 py-0.5 text-[13.5px] font-semibold text-slate-600 uppercase">
          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
          Locked
        </span>
      </div>
      <div className="flex min-h-[40px] items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-100 px-4 py-2.5 text-[13.5px] text-slate-800">
        <div className="flex min-w-0 items-center gap-2">
          <Clock className="h-5 w-5 shrink-0 text-blue-700" aria-hidden="true" />
          <span className="tabular-nums font-semibold truncate">{display}</span>
        </div>
        {!recordedAt && (
          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[13px] font-semibold text-emerald-800">
            Live
          </span>
        )}
      </div>
      {helper && <p className="mt-1.5 text-[13.5px] text-slate-600">{helper}</p>}
    </div>
  )
}
