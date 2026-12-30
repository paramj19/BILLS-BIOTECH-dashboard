export function nowIso() {
  return new Date().toISOString()
}

export function todayDateInput() {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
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

export function formatTimeOnly(isoString) {
  if (!isoString) return '—'
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function formatDuration(startIso, endIso = null, nowMs = Date.now()) {
  if (!startIso) return '—'
  const startMs = new Date(startIso).getTime()
  const endMs = endIso ? new Date(endIso).getTime() : nowMs
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) return '—'

  const diffMs = Math.max(0, endMs - startMs)
  const totalMinutes = Math.floor(diffMs / 60000)

  if (totalMinutes < 1) {
    return endIso ? '< 1 min' : '< 1 min (live)'
  }

  const days = Math.floor(totalMinutes / (60 * 24))
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60)
  const minutes = totalMinutes % 60

  const parts = []
  if (days > 0) parts.push(`${days}d`)
  if (hours > 0) parts.push(`${hours}h`)
  if (minutes > 0 || parts.length === 0) parts.push(`${minutes}m`)

  return endIso ? parts.join(' ') : `${parts.join(' ')} (live)`
}

export function isSameLocalDay(isoString, compareDate = new Date()) {
  if (!isoString) return false
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return false
  return (
    date.getFullYear() === compareDate.getFullYear() &&
    date.getMonth() === compareDate.getMonth() &&
    date.getDate() === compareDate.getDate()
  )
}

export function generateDemoId(prefix, existingItems = []) {
  const year = new Date().getFullYear()
  const basePrefix = `DEMO-${prefix}-${year}-`
  const maxNumber = existingItems.reduce((max, item) => {
    const id = String(item?.id ?? item?.passNumber ?? '')
    if (!id.startsWith(basePrefix)) return max
    const parsed = Number.parseInt(id.slice(basePrefix.length), 10)
    return Number.isFinite(parsed) && parsed > max ? parsed : max
  }, 100)
  return `${basePrefix}${String(maxNumber + 1).padStart(3, '0')}`
}

function escapeCsvCell(value) {
  const str = value === null || value === undefined ? '' : String(value)
  if (/[",\n\r]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`
  }
  return str
}

export function exportToCsv(filename, columns, rows) {
  const headerLine = columns.map((col) => escapeCsvCell(col.header)).join(',')
  const bodyLines = rows.map((row) =>
    columns
      .map((col) => {
        const raw = typeof col.accessor === 'function' ? col.accessor(row) : row[col.key]
        return escapeCsvCell(raw)
      })
      .join(',')
  )
  const csvContent = [headerLine, ...bodyLines].join('\r\n')
  const blob = new Blob([`\uFEFF${csvContent}`], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.setAttribute('download', filename.endsWith('.csv') ? filename : `${filename}.csv`)
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
