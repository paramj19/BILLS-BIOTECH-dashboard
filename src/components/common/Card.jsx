export function Card({ children, className = '' }) {
  return (
    <section
      className={`rounded-xl border border-slate-300/85 bg-white shadow-xs ${className}`}
    >
      {children}
    </section>
  )
}

export function CardHeader({ title, subtitle, action, className = '' }) {
  return (
    <div
      className={`flex flex-col gap-2.5 border-b border-slate-200 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between ${className}`}
    >
      <div className="min-w-0">
        <h2 className="text-[16px] font-bold text-slate-950 sm:text-[17px]">{title}</h2>
        {subtitle && (
          <p className="mt-0.5 text-[13px] text-slate-600">{subtitle}</p>
        )}
      </div>
      {action && <div className="flex flex-wrap items-center gap-2 shrink-0">{action}</div>}
    </div>
  )
}

export function CardContent({ children, className = '' }) {
  return <div className={`p-4 ${className}`}>{children}</div>
}
