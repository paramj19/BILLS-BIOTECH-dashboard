import { useState } from 'react'
import { Plus, Search } from 'lucide-react'
import { StatusBadge } from './StatusBadge'

/**
 * Shared searchable Material Master selector.
 * Lets users search by Material Name or Material Code and pick an active record
 * without ever typing a Material Code manually.
 */
export function MaterialSelector({
  materials = [],
  selectedCode = '',
  onSelect,
  error = '',
  canAddNew = false,
  onAddNew,
}) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)

  const selected = materials.find(
    (m) => String(m.materialCode).toUpperCase() === String(selectedCode || '').toUpperCase()
  )

  const q = query.trim().toLowerCase()
  const filtered = materials.filter((m) => {
    if (m.isActive === false && m.materialCode !== selectedCode) return false
    if (!q) return true
    return (
      String(m.materialName || '').toLowerCase().includes(q) ||
      String(m.materialCode || '').toLowerCase().includes(q) ||
      String(m.category || '').toLowerCase().includes(q)
    )
  })

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor="mat-master-search" className="text-[17px] font-semibold text-slate-900">
          Select Material <span className="text-rose-600">*</span>
        </label>
        {canAddNew && onAddNew && (
          <button
            type="button"
            onClick={onAddNew}
            className="inline-flex cursor-pointer items-center gap-1 text-[15px] font-semibold text-blue-700 hover:text-blue-900"
          >
            <Plus className="h-4.5 w-4.5" />
            Register New Material
          </button>
        )}
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2 text-slate-500" />
        <input
          id="mat-master-search"
          type="search"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value)
            setOpen(true)
          }}
          placeholder={
            selected
              ? `${selected.materialName} (${selected.materialCode})`
              : 'Search by material name or code...'
          }
          className={`min-h-[54px] w-full rounded-xl border bg-white py-2.5 pr-4 pl-12 text-[17px] text-slate-950 placeholder:text-slate-500 focus:ring-2 focus:outline-none ${
            error
              ? 'border-rose-500 focus:border-rose-600 focus:ring-rose-500/20'
              : 'border-slate-300 focus:border-blue-700 focus:ring-blue-600/15'
          }`}
        />

        {open && (
          <div className="absolute z-20 mt-1.5 max-h-64 w-full overflow-y-auto rounded-xl border border-slate-300 bg-white shadow-lg">
            {filtered.length === 0 ? (
              <div className="space-y-2 p-4 text-[15.5px] text-slate-600">
                <p>No active materials match &ldquo;{query}&rdquo;.</p>
                {canAddNew && onAddNew && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false)
                      onAddNew(query)
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-[15px] font-semibold text-white hover:bg-blue-800"
                  >
                    <Plus className="h-4.5 w-4.5" />
                    Add to Material Master
                  </button>
                )}
              </div>
            ) : (
              <ul className="divide-y divide-slate-200">
                {filtered.map((mat) => {
                  const isSelected = mat.materialCode === selectedCode
                  return (
                    <li key={mat.id}>
                      <button
                        type="button"
                        onClick={() => {
                          onSelect(mat)
                          setQuery('')
                          setOpen(false)
                        }}
                        className={`flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left transition-colors ${
                          isSelected ? 'bg-blue-50 text-blue-950' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="truncate text-[16px] font-semibold text-slate-950">
                            {mat.materialName}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-[14px] text-slate-600">
                            <span className="font-mono font-semibold text-blue-800">
                              {mat.materialCode}
                            </span>
                            <span>• {mat.materialClass}</span>
                            <span>• {mat.unit}</span>
                          </div>
                        </div>
                        {mat.isProvisional && (
                          <StatusBadge tone="warning">Provisional</StatusBadge>
                        )}
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        )}
      </div>

      {selected && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-300 bg-emerald-50/70 px-4 py-2.5 text-[15px] text-emerald-950">
          <div>
            <strong>{selected.materialName}</strong> • Code:{' '}
            <span className="font-mono font-bold">{selected.materialCode}</span>
          </div>
          <div className="flex items-center gap-2">
            {selected.isProvisional && (
              <StatusBadge tone="warning">Provisional Code</StatusBadge>
            )}
            <StatusBadge tone="success">{selected.unit}</StatusBadge>
          </div>
        </div>
      )}

      {error && <p className="text-[14.5px] font-medium text-rose-700">{error}</p>}
    </div>
  )
}
