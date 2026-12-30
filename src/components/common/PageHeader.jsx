export function PageHeader({ eyebrow, title, subtitle, badges, actions }) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {(eyebrow || badges) && (
          <div className="mb-1.5 flex flex-wrap items-center gap-2.5">
            {eyebrow && (
              <span className="text-[15px] font-bold tracking-wide text-blue-700 uppercase">
                {eyebrow}
              </span>
            )}
            {badges}
          </div>
        )}
        <h1 className="text-[30px] font-bold tracking-tight text-slate-950 sm:text-[34px]">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-1.5 max-w-3xl text-[18px] leading-relaxed text-slate-700">
            {subtitle}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-3 shrink-0">{actions}</div>
      )}
    </div>
  )
}
