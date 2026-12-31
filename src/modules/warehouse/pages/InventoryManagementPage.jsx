import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PackageMinus, Printer, Search } from 'lucide-react'
import { Button } from '../../../components/common/Button'
import { Card } from '../../../components/common/Card'
import { DataTable } from '../../../components/common/DataTable'
import { PageHeader } from '../../../components/common/PageHeader'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { ContainerBalancesModal } from '../components/ContainerBalancesModal'
import { ContainerLabelModal } from '../components/ContainerLabelModal'
import { useWarehouse } from '../hooks/useWarehouse'
import { usePermission } from '../../../core/permissions/usePermission'
import { WAREHOUSE_PERMISSIONS } from '../permissions'
import { ISSUE_STATUS, QUARANTINE_STATUS_TONE } from '../utils/constants'
import { sortLotsByFifo } from '../utils/containerUtils'
import { formatDateOnly, formatDateTime } from '../utils/formatters'

const TABS = [
  { id: 'approved', label: 'QC-Approved (Available)' },
  { id: 'quarantined', label: 'Quarantined / Testing' },
  { id: 'rejected', label: 'QC Rejected' },
  { id: 'issued', label: 'Issued Stock' },
  { id: 'returned', label: 'Returned (Hold)' },
]

export function InventoryManagementPage() {
  const navigate = useNavigate()
  const { inventoryItems, issues, returns, refreshFromStorage } = useWarehouse()

  useEffect(() => {
    refreshFromStorage()
  }, [refreshFromStorage])
  const { can } = usePermission()
  const canIssue = can(WAREHOUSE_PERMISSIONS.ISSUE)
  const [activeTab, setActiveTab] = useState('approved')
  const [search, setSearch] = useState('')
  const [labelTarget, setLabelTarget] = useState(null)
  const [containerTarget, setContainerTarget] = useState(null)

  const approvedItems = inventoryItems.filter((i) => i.isApproved)
  const quarantinedItems = inventoryItems.filter((i) => i.isQuarantined)
  const rejectedItems = inventoryItems.filter((i) => i.isRejected)
  const issuedRecords = issues.filter((i) => i.status === ISSUE_STATUS.ISSUED)

  const filteredStock = useMemo(() => {
    const q = search.trim().toLowerCase()
    const base =
      activeTab === 'approved'
        ? approvedItems
        : activeTab === 'quarantined'
        ? quarantinedItems
        : activeTab === 'rejected'
        ? rejectedItems
        : []
    const matched = !q
      ? base
      : base.filter((i) =>
          [
            i.materialName,
            i.materialCode,
            i.batchNumber,
            i.grnNumber,
            i.arNumber,
            i.supplierName,
            i.qcStatus,
            i.storageLocation,
          ]
            .filter(Boolean)
            .some((v) => v.toLowerCase().includes(q))
        )
    // FIFO ordering always applies to Approved Available Stock (even without search query)
    return activeTab === 'approved' ? sortLotsByFifo(matched) : matched
  }, [activeTab, approvedItems, quarantinedItems, rejectedItems, search])

  const filteredIssued = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return issuedRecords
    return issuedRecords.filter((i) =>
      [i.id, i.materialName, i.materialCode, i.batchNumber, i.department, i.requestedBy]
        .filter(Boolean)
        .some((v) => v.toLowerCase().includes(q))
    )
  }, [issuedRecords, search])

  const filteredReturns = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return returns
    return returns.filter((r) =>
      [r.id, r.issueId, r.materialName, r.materialCode, r.batchNumber, r.reason]
        .filter(Boolean)
        .some((v) => v.toLowerCase().includes(q))
    )
  }, [returns, search])

  const stockColumns = [
    {
      key: 'material',
      header: 'Material & Code',
      render: (row) => (
        <div>
          <div className="text-[13px] font-bold text-slate-900">{row.materialName}</div>
          <div className="font-mono text-[13px] text-slate-600">{row.materialCode}</div>
        </div>
      ),
    },
    {
      key: 'batch',
      header: 'A.R. Number / Expiry',
      render: (row) => (
        <div>
          <div className="font-mono text-[13.5px] font-bold text-blue-800">
            {row.arNumber || 'Pending Confirmation'}
          </div>
          <div className="text-[12.5px] text-slate-600">
            {row.batchNumber ? `Batch: ${row.batchNumber} • ` : ''}
            {row.expiryDate ? `Exp: ${formatDateOnly(row.expiryDate)}` : row.supplierName}
          </div>
        </div>
      ),
    },
    {
      key: 'qty',
      header: activeTab === 'approved' ? 'Available / Received' : 'Quantity (Locked)',
      render: (row) => (
        <div>
          {activeTab === 'approved' ? (
            <>
              <div className="tabular-nums text-[13.5px] font-bold text-emerald-800">
                {row.availableQty} {row.unit}
              </div>
              <div className="tabular-nums text-[13px] text-slate-600">
                of {row.receivedQty} {row.unit} ({row.issuedQty} issued)
              </div>
            </>
          ) : (
            <div className="tabular-nums text-[13px] font-bold text-slate-700">
              {row.receivedQty} {row.unit}
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'location',
      header: 'Storage Location',
      render: (row) => <span className="text-[13.5px] text-slate-700">{row.storageLocation}</span>,
    },
    {
      key: 'status',
      header: 'QC Status',
      render: (row) => (
        <StatusBadge tone={QUARANTINE_STATUS_TONE[row.qcStatus] ?? 'neutral'} dot>
          {row.qcStatus}
        </StatusBadge>
      ),
    },
    {
      key: 'labels',
      header: 'Drums / Labels',
      align: 'right',
      render: (row) => (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={() => setContainerTarget(row)}>
            Containers ({row.openContainerCount ?? 0}/{row.totalContainerCount ?? 0})
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setLabelTarget(row)}>
            <Printer className="h-4.5 w-4.5 text-blue-700" />
            Labels
          </Button>
        </div>
      ),
    },
  ]

  const issuedColumns = [
    {
      key: 'id',
      header: 'Issue Ref',
      render: (row) => <span className="font-mono text-[12.5px] font-bold text-blue-800">{row.id}</span>,
    },
    {
      key: 'material',
      header: 'Material & Batch',
      render: (row) => (
        <div>
          <div className="text-[13px] font-bold text-slate-900">{row.materialName}</div>
          <div className="font-mono text-[12.5px] text-blue-800">
            A.R.: {row.arNumber || '—'}{row.batchNumber ? ` • Batch ${row.batchNumber}` : ''}
          </div>
        </div>
      ),
    },
    {
      key: 'qty',
      header: 'Issued Qty',
      render: (row) => (
        <span className="tabular-nums text-[13px] font-bold text-slate-900">
          {row.issuedQty} {row.unit}
        </span>
      ),
    },
    {
      key: 'dept',
      header: 'Department & By',
      render: (row) => (
        <div>
          <div className="text-[12.5px] font-medium text-slate-900">{row.department}</div>
          <div className="text-[13px] text-slate-600">{row.requestedBy}</div>
        </div>
      ),
    },
    {
      key: 'date',
      header: 'Issue Date',
      render: (row) => <span className="tabular-nums text-[13.5px] text-slate-700">{formatDateTime(row.issueDate)}</span>,
    },
  ]

  const returnColumns = [
    {
      key: 'id',
      header: 'Return / Issue Ref',
      render: (row) => (
        <div>
          <div className="font-mono text-[12.5px] font-bold text-amber-800">{row.id}</div>
          <div className="font-mono text-[13px] text-slate-600">From {row.issueId}</div>
        </div>
      ),
    },
    {
      key: 'material',
      header: 'Material & Batch',
      render: (row) => (
        <div>
          <div className="text-[13px] font-bold text-slate-900">{row.materialName}</div>
          <div className="font-mono text-[12.5px] text-blue-800">
            A.R.: {row.arNumber || '—'}{row.batchNumber ? ` • Batch ${row.batchNumber}` : ''}
          </div>
        </div>
      ),
    },
    {
      key: 'qty',
      header: 'Returned Qty',
      render: (row) => (
        <span className="tabular-nums text-[13px] font-bold text-amber-900">
          {row.returnedQty} {row.unit}
        </span>
      ),
    },
    {
      key: 'reason',
      header: 'Reason',
      render: (row) => <span className="text-[13.5px] text-slate-700">{row.reason}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <StatusBadge tone="warning" dot>
          {row.status}
        </StatusBadge>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Warehouse"
        title="Inventory Management"
        subtitle="Stock balances are calculated automatically from inward, QC approval, issue, and return records."
        actions={
          canIssue && (
            <Button size="lg" onClick={() => navigate('/warehouse/issues')}>
              <PackageMinus className="h-5 w-5" />
              Issue Approved Stock
            </Button>
          )
        }
      />

      <Card className="overflow-hidden">
        <div className="space-y-3 border-b border-slate-100 p-4">
          <div className="flex flex-wrap gap-2">
            {TABS.map((tab) => {
              const count =
                tab.id === 'approved'
                  ? approvedItems.length
                  : tab.id === 'quarantined'
                  ? quarantinedItems.length
                  : tab.id === 'rejected'
                  ? rejectedItems.length
                  : tab.id === 'issued'
                  ? issuedRecords.length
                  : returns.length
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex cursor-pointer items-center gap-2 rounded-xl border px-4 py-2 text-[13.5px] font-semibold transition-colors ${
                    activeTab === tab.id
                      ? 'border-blue-700 bg-blue-700 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[12px] font-bold tabular-nums ${
                      activeTab === tab.id
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-100 text-slate-800'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              )
            })}
          </div>

          <div className="relative w-full max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search material, code, batch, A.R. no., or supplier..."
              className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-4 pl-9 text-[13.5px] text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 focus:outline-none"
            />
          </div>
        </div>

        {activeTab === 'issued' ? (
          <DataTable columns={issuedColumns} data={filteredIssued} />
        ) : activeTab === 'returned' ? (
          <DataTable columns={returnColumns} data={filteredReturns} />
        ) : (
          <DataTable columns={stockColumns} data={filteredStock} />
        )}
      </Card>

      <ContainerLabelModal
        open={Boolean(labelTarget)}
        onClose={() => setLabelTarget(null)}
        record={labelTarget}
        sourceModule="Warehouse"
      />

      <ContainerBalancesModal
        open={Boolean(containerTarget)}
        onClose={() => setContainerTarget(null)}
        lot={containerTarget}
      />
    </div>
  )
}
