import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react'
import { useNotifications } from '../../core/notifications/useNotifications'

const STYLE_MAP = {
  success: {
    container: 'border-emerald-300 bg-emerald-50 text-emerald-950',
    icon: CheckCircle2,
    iconColor: 'text-emerald-700',
  },
  warning: {
    container: 'border-amber-400 bg-amber-50 text-amber-950',
    icon: AlertTriangle,
    iconColor: 'text-amber-700',
  },
  danger: {
    container: 'border-rose-300 bg-rose-50 text-rose-950',
    icon: AlertTriangle,
    iconColor: 'text-rose-700',
  },
  info: {
    container: 'border-blue-300 bg-white text-slate-950',
    icon: Info,
    iconColor: 'text-blue-700',
  },
}

export function ToastContainer() {
  const { toasts, dismissToast } = useNotifications()
  if (toasts.length === 0) return null

  return (
    <div
      className="no-print fixed right-4 bottom-4 z-[60] flex w-full max-w-md flex-col gap-2.5"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const style = STYLE_MAP[toast.severity] ?? STYLE_MAP.info
        const Icon = style.icon
        return (
          <div
            key={toast.id}
            className={`flex items-start gap-3 rounded-xl border-2 p-4 shadow-xl ${style.container}`}
          >
            <Icon className={`mt-0.5 h-5.5 w-5.5 shrink-0 ${style.iconColor}`} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <div className="text-[16px] font-bold">{toast.title}</div>
              {toast.message && (
                <div className="mt-1 text-[15px] leading-snug text-slate-800">
                  {toast.message}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="shrink-0 cursor-pointer rounded-lg p-1 text-slate-600 hover:bg-slate-200 hover:text-slate-950"
              aria-label="Dismiss notification"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        )
      })}
    </div>
  )
}
