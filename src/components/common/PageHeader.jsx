export function PageHeader({ eyebrow, title, subtitle, badges, actions }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {(eyebrow || badges) && (
          <div className="mb-1 flex flex-wrap items-center gap-2">
            {eyebrow && (
              <span className="text-[12px] font-bold tracking-wide text-blue-700 uppercase">
                {eyebrow}
              </span>
            )}
            {badges}
          </div>
        )}
        <h1 className="text-[22px] font-bold tracking-tight text-slate-950 sm:text-[24px]">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-1 max-w-3xl text-[14px] leading-snug text-slate-600">
            {subtitle}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>
      )}
    </div>
  )
}
