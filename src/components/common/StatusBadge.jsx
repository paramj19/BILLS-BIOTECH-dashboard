const TONE_CLASSES = {
  neutral: 'bg-slate-100 text-slate-900 border-slate-300',
  info: 'bg-blue-50 text-blue-900 border-blue-300',
  success: 'bg-emerald-50 text-emerald-900 border-emerald-300',
  warning: 'bg-amber-50 text-amber-950 border-amber-400',
  danger: 'bg-rose-50 text-rose-900 border-rose-300',
  indigo: 'bg-indigo-50 text-indigo-900 border-indigo-300',
}

export function StatusBadge({ children, tone = 'neutral', dot = false, className = '' }) {
  const toneClass = TONE_CLASSES[tone] ?? TONE_CLASSES.neutral

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[12px] font-semibold whitespace-nowrap ${toneClass} ${className}`}
    >
      {dot && (
        <span
          className="h-1.5 w-1.5 rounded-full bg-current"
          aria-hidden="true"
        />
      )}
      {children}
    </span>
  )
}
