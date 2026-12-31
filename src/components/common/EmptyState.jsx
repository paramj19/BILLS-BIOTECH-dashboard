import { Inbox } from 'lucide-react'

export function EmptyState({ title = 'No records found', description, action }) {
  return (
    <div className="flex flex-col items-center justify-center px-5 py-10 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-300 bg-slate-100 text-slate-600">
        <Inbox className="h-5.5 w-5.5" aria-hidden="true" />
      </div>
      <h3 className="mt-3 text-[16px] font-bold text-slate-900">{title}</h3>
      {description && (
        <p className="mt-1 max-w-lg text-[13.5px] text-slate-600">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}
