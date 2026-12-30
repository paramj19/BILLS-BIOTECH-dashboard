export function Card({ children, className = '' }) {
  return (
    <section
      className={`rounded-2xl border border-slate-300/85 bg-white shadow-xs ${className}`}
    >
      {children}
    </section>
  )
}

export function CardHeader({ title, subtitle, action, className = '' }) {
  return (
    <div
      className={`flex flex-col gap-3 border-b border-slate-200 px-6 py-5 sm:flex-row sm:items-center sm:justify-between ${className}`}
    >
      <div className="min-w-0">
        <h2 className="text-[22px] font-bold text-slate-950 sm:text-[24px]">{title}</h2>
        {subtitle && (
          <p className="mt-1 text-[16px] text-slate-700">{subtitle}</p>
        )}
      </div>
      {action && <div className="flex flex-wrap items-center gap-2.5 shrink-0">{action}</div>}
    </div>
  )
}

export function CardContent({ children, className = '' }) {
  return <div className={`p-6 ${className}`}>{children}</div>
}
