const VARIANT_CLASSES = {
  primary:
    'bg-blue-700 text-white border-blue-800 hover:bg-blue-800 focus:ring-blue-600/30 shadow-xs',
  secondary:
    'bg-white text-slate-900 border-slate-300 hover:bg-slate-100 hover:border-slate-400 focus:ring-slate-400/25 shadow-2xs',
  success:
    'bg-emerald-700 text-white border-emerald-800 hover:bg-emerald-800 focus:ring-emerald-600/30 shadow-xs',
  danger:
    'bg-rose-700 text-white border-rose-800 hover:bg-rose-800 focus:ring-rose-600/30 shadow-xs',
  'danger-outline':
    'bg-white text-rose-800 border-rose-300 hover:bg-rose-50 hover:border-rose-400 focus:ring-rose-500/25',
  ghost:
    'bg-transparent text-slate-800 border-transparent hover:bg-slate-200/70 hover:text-slate-950 focus:ring-slate-400/25',
}

const SIZE_CLASSES = {
  xs: 'px-2.5 py-1 text-[12.5px] gap-1 rounded-md min-h-[30px]',
  sm: 'px-3 py-1.5 text-[13px] gap-1.5 rounded-lg min-h-[34px]',
  md: 'px-4 py-2 text-[14px] gap-1.5 rounded-lg min-h-[40px]',
  lg: 'px-5 py-2.5 text-[14.5px] gap-2 rounded-lg min-h-[42px]',
}

export function Button({
  type = 'button',
  variant = 'primary',
  size = 'md',
  className = '',
  disabled = false,
  children,
  ...props
}) {
  const variantClass = VARIANT_CLASSES[variant] ?? VARIANT_CLASSES.primary
  const sizeClass = SIZE_CLASSES[size] ?? SIZE_CLASSES.md

  return (
    <button
      type={type}
      disabled={disabled}
      className={`inline-flex shrink-0 cursor-pointer items-center justify-center border font-semibold whitespace-nowrap transition-colors focus:ring-2 focus:outline-none disabled:cursor-not-allowed disabled:opacity-55 ${variantClass} ${sizeClass} ${className}`}
      {...props}
    >
      {children}
    </button>
  )
}
