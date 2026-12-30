import { Loader2 } from 'lucide-react'

export function PageLoader({ label = 'Loading module...' }) {
  return (
    <div className="flex min-h-[280px] w-full flex-col items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white p-8 text-slate-700">
      <Loader2 className="h-7 w-7 animate-spin text-blue-700" aria-hidden="true" />
      <p className="text-[16px] font-medium">{label}</p>
    </div>
  )
}
