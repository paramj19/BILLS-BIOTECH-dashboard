import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  RefreshCw,
  Search,
  ShieldAlert,
} from 'lucide-react'
import { Button } from '../../../components/common/Button'
import { Card, CardHeader } from '../../../components/common/Card'
import { DataTable } from '../../../components/common/DataTable'
import { PageHeader } from '../../../components/common/PageHeader'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { usePermission } from '../../../core/permissions/usePermission'
import { WAREHOUSE_PERMISSIONS } from '../permissions'
import { DiscrepancyModal } from '../components/DiscrepancyModal'
import { InwardFormModal } from '../components/InwardFormModal'
import { WarehouseDetailModal } from '../components/WarehouseDetailModal'
import { useWarehouse } from '../hooks/useWarehouse'
import { INWARD_STATUS, INWARD_STATUS_TONE } from '../utils/constants'
import { formatDateTime } from '../utils/formatters'

export function MaterialInwardPage() {
  const { can } = usePermission()
  const canReceive = can(WAREHOUSE_PERMISSIONS.RECEIVE)
  const canQuarantine = can(WAREHOUSE_PERMISSIONS.MANAGE_QUARANTINE)
  const {
    pendingGateArrivals,
    inwardRecords,
    refreshGateArrivals,
    createInwardFromGate,
    updateInwardRecord,
    verifyInwardPo,
    recordInwardDiscrepancy,
    confirmInwardReceipt,
    moveInwardToQuarantine,
  } = useWarehouse()

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [selectedGateArrival, setSelectedGateArrival] = useState(null)
  const [editingInward, setEditingInward] = useState(null)
  const [discrepancyTarget, setDiscrepancyTarget] = useState(null)
  const [detailRecord, setDetailRecord] = useState(null)

  useEffect(() => {
    refreshGateArrivals()
  }, [refreshGateArrivals])

  const filteredInwards = useMemo(() => {
    const q = search.trim().toLowerCase()
    return inwardRecords.filter((rec) => {
      if (statusFilter !== 'All' && rec.status !== statusFilter) return false
      if (!q) return true
      return [
        rec.id,
        rec.gateEntryId,
        rec.poNumber,
        rec.grnNumber,
        rec.arNumber,
        rec.supplierName,
        rec.materialName,
        rec.materialCode,
        rec.batchNumber,
        rec.vehicleNumber,
      ]
        .filter(Boolean)
        .some((val) => val.toLowerCase().includes(q))
    })
  }, [inwardRecords, search, statusFilter])

  const gateColumns = [
    {
      key: 'ref',
      header: 'Gate Ref & PO',
      render: (row) => (
        <div>
          <div className="font-mono text-[12.5px] font-bold text-slate-900">{row.gateEntryId}</div>
          <div className="font-mono text-[13px] text-slate-600">{row.poNumber}</div>
        </div>
      ),
    },
    {
      key: 'material',
      header: 'Supplier & Material',
      render: (row) => (
        <div>
          <div className="text-[13.5px] font-bold text-slate-900">{row.materialDescription}</div>
          <div className="text-[13.5px] text-slate-600">{row.supplierName}</div>
        </div>
      ),
    },
    {
      key: 'vehicle',
      header: 'Vehicle & Driver',
      render: (row) => (
        <div>
          <div className="font-mono text-[12.5px] font-semibold text-slate-900">{row.vehicleNumber}</div>
          <div className="text-[13px] text-slate-600">{row.driverDetails}</div>
        </div>
      ),
    },
    {
      key: 'arrival',
      header: 'Count & Arrival',
      render: (row) => (
        <div>
          <div className="text-[12.5px] font-semibold text-slate-800">{row.packageCount}</div>
          <div className="tabular-nums text-[13px] text-slate-600">
            {formatDateTime(row.gateArrivalTime)}
          </div>
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Action',
      align: 'right',
      render: (row) =>
        canReceive ? (
          <Button size="sm" onClick={() => setSelectedGateArrival(row)}>
            <ClipboardCheck className="h-4.5 w-4.5" />
            Start Inward
          </Button>
        ) : (
          <StatusBadge tone="neutral">Read-Only</StatusBadge>
        ),
    },
  ]

  const inwardColumns = [
    {
      key: 'id',
      header: 'A.R. Number',
      render: (row) => (
        <div>
          <div className="font-mono text-[12.5px] font-bold text-blue-800">
            {row.arNumber || 'Pending Confirmation'}
          </div>
          {row.numberingConflict && (
            <div className="text-[11.5px] font-semibold text-rose-700">Numbering conflict — review</div>
          )}
        </div>
      ),
    },
    {
      key: 'material',
      header: 'Material & Supplier',
      render: (row) => (
        <div>
          <div className="text-[13px] font-bold text-slate-900">{row.materialName}</div>
          <div className="text-[13px] text-slate-600">
            {row.supplierName} • PO {row.poNumber}
          </div>
        </div>
      ),
    },
    {
      key: 'qty',
      header: 'Received Qty',
      render: (row) => (
        <div>
          <div className="tabular-nums text-[13px] font-bold text-slate-900">
            {row.receivedQty} {row.unit}
          </div>
          <div className="text-[13px] text-slate-600">{row.packagesReceived}</div>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <StatusBadge tone={INWARD_STATUS_TONE[row.status] ?? 'neutral'} dot>
          {row.status}
        </StatusBadge>
      ),
    },
    {
      key: 'actions',
      header: 'Next Step',
      align: 'right',
      render: (row) => (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {canReceive && row.status === INWARD_STATUS.PENDING_VERIFICATION && (
            <Button variant="primary" size="sm" onClick={() => verifyInwardPo(row.id)}>
              Verify PO
            </Button>
          )}
          {canReceive &&
            (row.status === INWARD_STATUS.VERIFIED ||
              row.status === INWARD_STATUS.DISCREPANCY) && (
              <Button variant="success" size="sm" onClick={() => confirmInwardReceipt(row.id)}>
                <CheckCircle2 className="h-4.5 w-4.5" />
                Confirm Receipt
              </Button>
            )}
          {canQuarantine && row.status === INWARD_STATUS.RECEIPT_CONFIRMED && (
            <Button variant="primary" size="sm" onClick={() => moveInwardToQuarantine(row.id)}>
              <ShieldAlert className="h-4.5 w-4.5" />
              Move to Quarantine
            </Button>
          )}
          {canReceive &&
            row.status !== INWARD_STATUS.IN_QUARANTINE &&
            row.status !== INWARD_STATUS.DISCREPANCY && (
              <Button
                variant="danger-outline"
                size="sm"
                onClick={() => setDiscrepancyTarget(row)}
              >
                <AlertTriangle className="h-4.5 w-4.5" />
                Discrepancy
              </Button>
            )}
          <Button variant="secondary" size="sm" onClick={() => setDetailRecord(row)}>
            Details
          </Button>
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Warehouse"
        title="Material Inward"
        subtitle="Verify incoming deliveries from Entry Gate against PO before confirming receipt and placing into Quarantine. Duplicate Gate Refs are blocked."
        actions={
          <Button variant="secondary" size="sm" onClick={refreshGateArrivals}>
            <RefreshCw className="h-4.5 w-4.5" />
            Refresh Gate Arrivals
          </Button>
        }
      />

      {/* Pending arrivals pulled live from Entry Gate */}
      <Card className="overflow-hidden border-amber-200">
        <CardHeader
          title={`Pending Gate Arrivals (${pendingGateArrivals.length})`}
          subtitle="Incoming material vehicles logged at Entry Gate awaiting Warehouse inward verification."
          className="bg-amber-50/50"
        />
        <DataTable
          columns={gateColumns}
          data={pendingGateArrivals}
          keyExtractor={(row) => row.gateEntryId}
          emptyTitle="No pending Entry Gate arrivals"
          emptyDescription="Register a new Incoming Material delivery in Entry Gate to see it appear here automatically."
        />
      </Card>

      {/* Warehouse Inward Records */}
      <Card className="overflow-hidden">
        <CardHeader
          title={`Warehouse Inward Register (${filteredInwards.length})`}
          subtitle="Track PO verification, discrepancies, receipt confirmation, and quarantine transfer."
        />
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search inward ref, PO, GRN, A.R., supplier, batch..."
              className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-4 pl-9 text-[13.5px] text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 focus:outline-none"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-[13.5px] text-slate-800 focus:border-blue-600 focus:outline-none"
            aria-label="Filter inward status"
          >
            <option value="All">All Statuses</option>
            {Object.values(INWARD_STATUS).map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        <DataTable columns={inwardColumns} data={filteredInwards} />
      </Card>

      <InwardFormModal
        open={Boolean(selectedGateArrival) || Boolean(editingInward)}
        onClose={() => {
          setSelectedGateArrival(null)
          setEditingInward(null)
        }}
        gateArrival={selectedGateArrival}
        initialInward={editingInward}
        onSave={(payload) => {
          if (editingInward) {
            updateInwardRecord(editingInward.id, payload)
          } else if (selectedGateArrival) {
            createInwardFromGate(selectedGateArrival, payload)
          }
        }}
      />

      <DiscrepancyModal
        open={Boolean(discrepancyTarget)}
        onClose={() => setDiscrepancyTarget(null)}
        title={`Record Discrepancy — ${discrepancyTarget?.id ?? ''}`}
        subtitle="Document damaged packages, short counts, or label mismatches."
        confirmLabel="Save Discrepancy"
        onConfirm={(notes) => recordInwardDiscrepancy(discrepancyTarget.id, notes)}
      />

      <WarehouseDetailModal
        open={Boolean(detailRecord)}
        onClose={() => setDetailRecord(null)}
        title={detailRecord?.id}
        subtitle={`Material Inward Record • Gate Ref ${detailRecord?.gateEntryId ?? ''}`}
        badge={detailRecord?.status}
        badgeTone={INWARD_STATUS_TONE[detailRecord?.status] ?? 'neutral'}
        footerActions={
          canReceive &&
          detailRecord &&
          detailRecord.status !== INWARD_STATUS.IN_QUARANTINE && (
            <Button
              variant="secondary"
              onClick={() => {
                setEditingInward(detailRecord)
                setDetailRecord(null)
              }}
            >
              Edit Details
            </Button>
          )
        }
        fields={
          detailRecord
            ? [
                { label: 'Material Name', value: detailRecord.materialName, fullWidth: true },
                { label: 'Material Code', value: detailRecord.materialCode },
                { label: 'A.R. Number (Auto)', value: detailRecord.arNumber || 'Pending Confirmation' },
                { label: 'Batch Number', value: detailRecord.batchNumber || 'Pending Production' },
                { label: 'Room Class', value: detailRecord.materialClass || 'Raw Material (RM)' },
                { label: 'Supplier', value: detailRecord.supplierName },
                { label: 'PO Number', value: detailRecord.poNumber },
                { label: 'Received Quantity', value: `${detailRecord.receivedQty} ${detailRecord.unit}` },
                { label: 'Packages Received', value: detailRecord.packagesReceived },
                { label: 'Mfg / Expiry Date', value: `${detailRecord.mfgDate || '—'} / ${detailRecord.expiryDate || '—'}` },
                { label: 'Invoice Verified', value: detailRecord.invoiceVerified ? 'Yes' : 'Not recorded' },
                { label: 'De-dusted', value: detailRecord.deDusted ? 'Yes' : 'Not recorded' },
                { label: 'Vehicle Number', value: detailRecord.vehicleNumber },
                { label: 'PO Verified', value: detailRecord.poVerified ? 'Yes' : 'Pending' },
                { label: 'Received By', value: detailRecord.receivedBy },
                { label: 'Receipt Time', value: formatDateTime(detailRecord.receivedAt) },
                { label: 'Gate Arrival Time', value: formatDateTime(detailRecord.gateArrivalTime) },
                { label: 'Quarantine Ref', value: detailRecord.quarantineId || 'Not yet moved' },
                { label: 'Storage Location', value: detailRecord.storageLocation, fullWidth: true },
                { label: 'Remarks', value: detailRecord.remarks || '—', fullWidth: true },
              ]
            : []
        }
        extraContent={
          detailRecord?.hasDiscrepancy && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-[12.5px] text-rose-900">
              <div className="text-[13px] font-bold tracking-wide text-rose-700 uppercase">
                Discrepancy Notes
              </div>
              <p className="mt-1">{detailRecord.discrepancyNotes}</p>
            </div>
          )
        }
      />
    </div>
  )
}
