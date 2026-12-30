import { useEffect, useState } from 'react'
import { Clock, Lock } from 'lucide-react'
import { formatDateTime } from '../utils/formatters'

/**
 * Displays a read-only, non-editable timestamp locked to either:
 * - the live real-world clock (when creating a new record), or
 * - the original recorded timestamp (when editing an existing record).
 */
export function LiveClockField({
  label,
  recordedAt = null,
  helper = 'Auto-captured from live time. Cannot be edited.',
  className = '',
}) {
  const [liveNow, setLiveNow] = useState(() => new Date().toISOString())

  useEffect(() => {
    if (recordedAt) return undefined
    const timer = window.setInterval(() => {
      setLiveNow(new Date().toISOString())
    }, 1000)
    return () => window.clearInterval(timer)
  }, [recordedAt])

  const displayValue = recordedAt
    ? formatDateTime(recordedAt)
    : new Date(liveNow).toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })

  return (
    <div className={className}>
      {label && (
        <div className="mb-1.5 flex items-center gap-2 text-[15.5px] font-semibold text-slate-800">
          <span>{label}</span>
          <span className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-100 px-2 py-0.5 text-[16px] font-semibold text-slate-600 uppercase">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            Locked
          </span>
        </div>
      )}

      <div
        aria-readonly="true"
        className="flex min-h-[52px] items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-100/90 px-4 py-2.5 text-[16px] text-slate-800 select-none"
      >
        <div className="flex min-w-0 items-center gap-2">
          <Clock className="h-5 w-5 shrink-0 text-blue-700" aria-hidden="true" />
          <span className="tabular-nums font-semibold truncate">{displayValue}</span>
        </div>
        {!recordedAt && (
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[15.5px] font-semibold text-emerald-800 border border-emerald-200">
            <span className="h-2 w-2 rounded-full bg-emerald-600 animate-pulse" aria-hidden="true" />
            Live
          </span>
        )}
      </div>

      {helper && <p className="mt-1.5 text-[16px] text-slate-600">{helper}</p>}
    </div>
  )
}
