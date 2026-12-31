export function Textarea({
  label,
  id,
  error,
  helper,
  required = false,
  rows = 3,
  className = '',
  ...props
}) {
  return (
    <div className={className}>
      {label && (
        <label
          htmlFor={id}
          className="mb-1 block text-[13.5px] font-semibold text-slate-900"
        >
          {label}
          {required && <span className="ml-0.5 text-rose-700">*</span>}
        </label>
      )}
      <textarea
        id={id}
        rows={rows}
        required={required}
        className={`min-h-[84px] w-full rounded-lg border bg-white px-3 py-2 text-[14px] text-slate-950 placeholder:text-slate-500 transition-colors focus:ring-2 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-600 ${
          error
            ? 'border-rose-500 focus:border-rose-600 focus:ring-rose-500/20'
            : 'border-slate-300 focus:border-blue-700 focus:ring-blue-600/20'
        }`}
        {...props}
      />
      {error && <p className="mt-1 text-[12.5px] font-medium text-rose-700">{error}</p>}
      {!error && helper && <p className="mt-1 text-[12.5px] text-slate-600">{helper}</p>}
    </div>
  )
}
