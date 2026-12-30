import { EmptyState } from './EmptyState'

export function DataTable({
  columns,
  data = [],
  keyExtractor = (row) => row.id,
  emptyTitle = 'No matching records',
  emptyDescription = 'Try changing your search or filter, or add a new entry.',
  emptyAction,
  className = '',
}) {
  if (data.length === 0) {
    return (
      <EmptyState
        title={emptyTitle}
        description={emptyDescription}
        action={emptyAction}
      />
    )
  }

  return (
    <div className={`overflow-x-auto ${className}`}>
      <table className="w-full border-collapse text-left text-[17px]">
        <thead>
          <tr className="border-b-2 border-slate-300 bg-slate-100 text-[16px] font-bold tracking-wide text-slate-800 uppercase">
            {columns.map((col) => (
              <th
                key={col.key}
                className={`px-5 py-4 whitespace-nowrap ${
                  col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left'
                } ${col.headerClassName ?? ''}`}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {data.map((row, rowIndex) => (
            <tr
              key={keyExtractor(row, rowIndex)}
              className="transition-colors hover:bg-blue-50/40"
            >
              {columns.map((col) => (
                <td
                  key={col.key}
                  className={`px-5 py-5 align-middle text-slate-900 ${
                    col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left'
                  } ${col.cellClassName ?? ''}`}
                >
                  {col.render ? col.render(row) : row[col.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
