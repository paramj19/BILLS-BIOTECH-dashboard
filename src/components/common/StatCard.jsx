import { IconResolver } from './IconResolver'

const TREND_STYLES = {
  up: 'text-emerald-900 bg-emerald-50 border-emerald-300',
  warning: 'text-amber-950 bg-amber-50 border-amber-400',
  info: 'text-blue-900 bg-blue-50 border-blue-300',
  neutral: 'text-slate-800 bg-slate-100 border-slate-300',
}

export function StatCard({ label, value, badge, trend = 'neutral', icon, helper }) {
  const trendClass = TREND_STYLES[trend] ?? TREND_STYLES.neutral

  return (
    <div className="flex min-h-[104px] flex-col justify-between rounded-xl border border-slate-300/80 bg-white p-4 shadow-xs transition-colors hover:border-slate-400">
      <div className="flex items-start justify-between gap-2.5">
        <p className="text-[13px] font-semibold leading-snug text-slate-700">{label}</p>
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-blue-200 bg-blue-50 text-blue-700">
          <IconResolver name={icon} className="h-4.5 w-4.5" />
        </div>
      </div>

      <div className="mt-2.5 flex flex-wrap items-baseline justify-between gap-2">
        <span className="tabular-nums text-[28px] leading-none font-bold tracking-tight text-slate-950">
          {value}
        </span>
        {badge && (
          <span
            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[12px] font-semibold whitespace-nowrap ${trendClass}`}
          >
            {badge}
          </span>
        )}
      </div>

      {helper && <p className="mt-1.5 text-[12.5px] text-slate-600">{helper}</p>}
    </div>
  )
}
