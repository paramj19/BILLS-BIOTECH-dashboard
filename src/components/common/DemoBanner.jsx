import { Info } from 'lucide-react'

export function DemoBanner({ message }) {
  return (
    <div
      role="note"
      className="no-print flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-blue-300 bg-blue-50 px-4.5 py-3.5 text-[16px] text-blue-950"
    >
      <div className="flex min-w-0 items-center gap-3">
        <Info className="h-5.5 w-5.5 shrink-0 text-blue-700" aria-hidden="true" />
        <p className="leading-snug">
          <span className="font-bold">Demo Mode:</span>{' '}
          {message ?? 'Saved locally in your browser using demonstration data.'}
        </p>
      </div>
      <span className="rounded-md border border-blue-300 bg-white px-3 py-1 text-[14px] font-bold tracking-wide text-blue-800 uppercase">
        Demo Data
      </span>
    </div>
  )
}
