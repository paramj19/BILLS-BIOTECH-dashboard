export function nowIso() {
  return new Date().toISOString()
}

export function formatDateTime(isoString) {
  if (!isoString) return '—'
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function formatDateOnly(isoString) {
  if (!isoString) return '—'
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

export function generateWarehouseId(prefix, existingItems = [], key = 'id') {
  const year = new Date().getFullYear()
  const basePrefix = `DEMO-${prefix}-${year}-`
  const maxNum = existingItems.reduce((max, item) => {
    const val = String(item?.[key] ?? '')
    if (!val.startsWith(basePrefix)) return max
    const parsed = Number.parseInt(val.slice(basePrefix.length), 10)
    return Number.isFinite(parsed) && parsed > max ? parsed : max
  }, 100)
  return `${basePrefix}${String(maxNum + 1).padStart(3, '0')}`
}

function escapeCsvCell(value) {
  const str = value === null || value === undefined ? '' : String(value)
  if (/[",\n\r]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`
  }
  return str
}

export function exportToCsv(filename, columns, rows) {
  const header = columns.map((c) => escapeCsvCell(c.header)).join(',')
  const body = rows.map((row) =>
    columns
      .map((c) => {
        const val = typeof c.accessor === 'function' ? c.accessor(row) : row[c.key]
        return escapeCsvCell(val)
      })
      .join(',')
  )
  const blob = new Blob([`\uFEFF${[header, ...body].join('\r\n')}`], {
    type: 'text/csv;charset=utf-8;',
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.setAttribute('download', filename.endsWith('.csv') ? filename : `${filename}.csv`)
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
