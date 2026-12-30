import { Inbox } from 'lucide-react'

export function EmptyState({ title = 'No records found', description, action }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-300 bg-slate-100 text-slate-600">
        <Inbox className="h-7 w-7" aria-hidden="true" />
      </div>
      <h3 className="mt-4 text-[20px] font-bold text-slate-900">{title}</h3>
      {description && (
        <p className="mt-1.5 max-w-lg text-[16.5px] text-slate-600">{description}</p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
