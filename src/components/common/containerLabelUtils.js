/**
 * Pure numbering helper shared by Warehouse and QC printable container labels.
 */
export function buildContainerLabelNumbers(record, countOverride) {
  const count = Math.min(
    50,
    Math.max(1, Number.parseInt(countOverride ?? record?.containerCount, 10) || 1)
  )
  const ref = record?.arNumber || record?.batchNumber || 'DEMO'
  return Array.from({ length: count }, (_, idx) => {
    const containerNo = idx + 1
    return {
      containerNo,
      total: count,
      numbering: `${containerNo} of ${count}`,
      barcode: `${ref}-${containerNo}`,
    }
  })
}
