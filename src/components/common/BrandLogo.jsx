export function BrandLogo({ compact = false, light = false }) {
  const titleColor = light ? 'text-white' : 'text-slate-950'
  const subtitleColor = light ? 'text-blue-100' : 'text-slate-700'

  return (
    <div className="flex items-center gap-3 select-none">
      <div
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl shadow-xs ${
          light
            ? 'bg-white/15 ring-1 ring-white/25'
            : 'bg-blue-700 ring-1 ring-blue-800/20'
        }`}
      >
        <svg
          viewBox="0 0 24 24"
          className="h-6 w-6 text-white"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M9 3h6" />
          <path d="M10 3v5.4L5.2 17a2.5 2.5 0 0 0 2.2 3.7h9.2a2.5 2.5 0 0 0 2.2-3.7L14 8.4V3" />
          <path d="M7.5 14.5h9" />
          <circle cx="12" cy="17.2" r="0.8" fill="currentColor" stroke="none" />
        </svg>
      </div>
      {!compact && (
        <div className="min-w-0 leading-tight">
          <div className={`truncate text-[18px] font-bold tracking-tight ${titleColor}`}>
            Bills Biotech
          </div>
          <div className={`truncate text-[14px] font-medium ${subtitleColor}`}>
            Management System
          </div>
        </div>
      )}
    </div>
  )
}
