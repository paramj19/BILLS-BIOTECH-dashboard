import { useMemo, useState } from 'react'
import { Download, Printer } from 'lucide-react'
import { Button } from '../../../components/common/Button'
import { Card, CardHeader } from '../../../components/common/Card'
import { DataTable } from '../../../components/common/DataTable'
import { PageHeader } from '../../../components/common/PageHeader'
import { StatusBadge } from '../../../components/common/StatusBadge'
import { useEntryGate } from '../hooks/useEntryGate'
import { useNow } from '../hooks/useNow'
import {
  GATE_PASS_STATUS_TONE,
  MATERIAL_DIRECTIONS,
  MATERIAL_STATUS_TONE,
  QA_STATUS_TONE,
  VEHICLE_STATUS_TONE,
  VISITOR_STATUS_TONE,
} from '../utils/constants'
import { exportToCsv, formatDateTime, formatDuration } from '../utils/formatters'

const REPORT_DEFS = [
  { id: 'visitors', label: 'Visitors' },
  { id: 'vehicles', label: 'Vehicles' },
  { id: 'incoming', label: 'Incoming Material' },
  { id: 'outgoing', label: 'Outgoing Dispatch' },
  { id: 'employees', label: 'Staff Movement' },
]

export function GateReportsPage() {
  const { visitors, vehicles, materials, gatePasses } = useEntryGate()
  const [activeReport, setActiveReport] = useState('visitors')
  const nowMs = useNow()

  const reportConfig = useMemo(() => {
    switch (activeReport) {
      case 'visitors':
        return {
          title: 'Daily Visitor Register (Demo Format)',
          filename: 'demo-daily-visitor-register.csv',
          rows: visitors,
          columns: [
            { key: 'name', header: 'Name', render: (r) => <span className="font-semibold text-slate-900">{r.name}</span> },
            { key: 'company', header: 'Company' },
            { key: 'hostName', header: 'Host' },
            { key: 'entryTime', header: 'Entry', render: (r) => formatDateTime(r.entryTime) },
            { key: 'exitTime', header: 'Exit', render: (r) => formatDateTime(r.exitTime) },
            {
              key: 'duration',
              header: 'Duration of Stay',
              render: (r) => (
                <span className="tabular-nums font-semibold text-blue-800">
                  {formatDuration(r.entryTime, r.exitTime, nowMs)}
                </span>
              ),
            },
            { key: 'status', header: 'Status', render: (r) => <StatusBadge tone={VISITOR_STATUS_TONE[r.status]}>{r.status}</StatusBadge> },
          ],
          csvColumns: [
            { header: 'Visitor ID', key: 'id' },
            { header: 'Name', key: 'name' },
            { header: 'Mobile', key: 'mobile' },
            { header: 'Company', key: 'company' },
            { header: 'Department', key: 'department' },
            { header: 'Host', key: 'hostName' },
            { header: 'Pass Number', key: 'passNumber' },
            { header: 'Entry Time', accessor: (r) => formatDateTime(r.entryTime) },
            { header: 'Exit Time', accessor: (r) => formatDateTime(r.exitTime) },
            { header: 'Duration of Stay', accessor: (r) => formatDuration(r.entryTime, r.exitTime, nowMs) },
            { header: 'Status', key: 'status' },
          ],
        }
      case 'vehicles':
        return {
          title: 'Vehicle Movement Register (Demo Format)',
          filename: 'demo-vehicle-movement-register.csv',
          rows: vehicles,
          columns: [
            { key: 'registrationNumber', header: 'Vehicle No.', render: (r) => <span className="font-mono font-bold">{r.registrationNumber}</span> },
            { key: 'direction', header: 'In/Out' },
            { key: 'driverName', header: 'Driver' },
            { key: 'company', header: 'Company' },
            { key: 'arrivalTime', header: 'Arrival', render: (r) => formatDateTime(r.arrivalTime) },
            { key: 'departureTime', header: 'Departure', render: (r) => formatDateTime(r.departureTime) },
            {
              key: 'duration',
              header: 'Duration of Stay',
              render: (r) => (
                <span className="tabular-nums font-semibold text-blue-800">
                  {formatDuration(r.arrivalTime, r.departureTime, nowMs)}
                </span>
              ),
            },
            { key: 'status', header: 'Status', render: (r) => <StatusBadge tone={VEHICLE_STATUS_TONE[r.status]}>{r.status}</StatusBadge> },
          ],
          csvColumns: [
            { header: 'Vehicle ID', key: 'id' },
            { header: 'Registration Number', key: 'registrationNumber' },
            { header: 'Direction', key: 'direction' },
            { header: 'Vehicle Type', key: 'vehicleType' },
            { header: 'Driver Name', key: 'driverName' },
            { header: 'Driver Mobile', key: 'driverMobile' },
            { header: 'Company', key: 'company' },
            { header: 'Arrival', accessor: (r) => formatDateTime(r.arrivalTime) },
            { header: 'Departure', accessor: (r) => formatDateTime(r.departureTime) },
            { header: 'Duration of Stay', accessor: (r) => formatDuration(r.arrivalTime, r.departureTime, nowMs) },
            { header: 'Status', key: 'status' },
          ],
        }
      case 'incoming': {
        const rows = materials.filter((m) => m.direction === MATERIAL_DIRECTIONS.INCOMING)
        return {
          title: 'Incoming Material Register (Demo Format)',
          filename: 'demo-incoming-material-register.csv',
          rows,
          columns: [
            { key: 'poNumber', header: 'PO No.', render: (r) => <span className="font-mono font-semibold">{r.poNumber}</span> },
            { key: 'supplierName', header: 'Supplier' },
            { key: 'packageCount', header: 'Count' },
            { key: 'vehicleNumber', header: 'Vehicle', render: (r) => <span className="font-mono">{r.vehicleNumber}</span> },
            { key: 'arrivalTime', header: 'Arrival', render: (r) => formatDateTime(r.arrivalTime) },
            { key: 'status', header: 'Status', render: (r) => <StatusBadge tone={MATERIAL_STATUS_TONE[r.status]}>{r.status}</StatusBadge> },
          ],
          csvColumns: [
            { header: 'Record ID', key: 'id' },
            { header: 'PO Number', key: 'poNumber' },
            { header: 'Supplier', key: 'supplierName' },
            { header: 'Material Description', key: 'materialDescription' },
            { header: 'Packages / Drums', key: 'packageCount' },
            { header: 'Vehicle Number', key: 'vehicleNumber' },
            { header: 'Driver', key: 'driverDetails' },
            { header: 'Arrival Time', accessor: (r) => formatDateTime(r.arrivalTime) },
            { header: 'Status', key: 'status' },
          ],
        }
      }
      case 'outgoing': {
        const rows = materials.filter((m) => m.direction === MATERIAL_DIRECTIONS.OUTGOING)
        return {
          title: 'Outgoing Dispatch Register (Demo Format)',
          filename: 'demo-outgoing-dispatch-register.csv',
          rows,
          columns: [
            { key: 'dispatchRef', header: 'Dispatch Ref', render: (r) => <span className="font-mono font-semibold">{r.dispatchRef}</span> },
            { key: 'customerName', header: 'Customer' },
            { key: 'batchNumber', header: 'Batch', render: (r) => <span className="font-mono">{r.batchNumber}</span> },
            { key: 'vehicleNumber', header: 'Vehicle', render: (r) => <span className="font-mono">{r.vehicleNumber}</span> },
            { key: 'qaStatus', header: 'QA Check', render: (r) => <StatusBadge tone={QA_STATUS_TONE[r.qaStatus]}>{r.qaStatus}</StatusBadge> },
            { key: 'status', header: 'Status', render: (r) => <StatusBadge tone={MATERIAL_STATUS_TONE[r.status]}>{r.status}</StatusBadge> },
          ],
          csvColumns: [
            { header: 'Record ID', key: 'id' },
            { header: 'Dispatch Reference', key: 'dispatchRef' },
            { header: 'Customer', key: 'customerName' },
            { header: 'Product', key: 'materialDescription' },
            { header: 'Batch Number', key: 'batchNumber' },
            { header: 'Quantity', key: 'quantityDetails' },
            { header: 'Vehicle Number', key: 'vehicleNumber' },
            { header: 'QA Verification', key: 'qaStatus' },
            { header: 'Departure Time', accessor: (r) => formatDateTime(r.departureTime) },
            { header: 'Status', key: 'status' },
          ],
        }
      }
      case 'employees':
      default: {
        const rows = gatePasses.filter((p) => p.passType === 'Employee')
        return {
          title: 'Employee Temporary Movement Register (Demo Format)',
          filename: 'demo-employee-movement-register.csv',
          rows,
          columns: [
            { key: 'passNumber', header: 'Pass No.', render: (r) => <span className="font-mono font-semibold">{r.passNumber}</span> },
            { key: 'personName', header: 'Employee' },
            { key: 'department', header: 'Department' },
            { key: 'purpose', header: 'Purpose' },
            { key: 'exitTime', header: 'Exit', render: (r) => formatDateTime(r.exitTime) },
            { key: 'status', header: 'Status', render: (r) => <StatusBadge tone={GATE_PASS_STATUS_TONE[r.status]}>{r.status}</StatusBadge> },
          ],
          csvColumns: [
            { header: 'Pass Number', key: 'passNumber' },
            { header: 'Employee', key: 'personName' },
            { header: 'Department', key: 'department' },
            { header: 'Approving Authority', key: 'hostName' },
            { header: 'Purpose', key: 'purpose' },
            { header: 'Issued At', accessor: (r) => formatDateTime(r.issuedAt) },
            { header: 'Exit Time', accessor: (r) => formatDateTime(r.exitTime) },
            { header: 'Return Time', accessor: (r) => formatDateTime(r.entryTime) },
            { header: 'Status', key: 'status' },
          ],
        }
      }
    }
  }, [activeReport, visitors, vehicles, materials, gatePasses, nowMs])

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Entry Gate"
        title="Reports"
        subtitle="Pick a report below to view, print, or download as CSV."
        actions={
          <>
            <Button variant="secondary" size="md" onClick={() => window.print()}>
              <Printer className="h-4.5 w-4.5" />
              Print
            </Button>
            <Button
              size="md"
              onClick={() =>
                exportToCsv(
                  reportConfig.filename,
                  reportConfig.csvColumns,
                  reportConfig.rows
                )
              }
              disabled={reportConfig.rows.length === 0}
            >
              <Download className="h-4.5 w-4.5" />
              Download CSV
            </Button>
          </>
        }
      />

      <div className="no-print flex flex-wrap gap-2">
        {REPORT_DEFS.map((def) => (
          <button
            key={def.id}
            type="button"
            onClick={() => setActiveReport(def.id)}
            className={`cursor-pointer rounded-xl border px-4 py-2.5 text-[13.5px] font-semibold transition-colors ${
              activeReport === def.id
                ? 'border-blue-700 bg-blue-700 text-white shadow-2xs'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {def.label}
          </button>
        ))}
      </div>

      <Card className="overflow-hidden">
        <CardHeader
          title={reportConfig.title}
          subtitle={`${reportConfig.rows.length} record${reportConfig.rows.length === 1 ? '' : 's'}`}
        />
        <DataTable columns={reportConfig.columns} data={reportConfig.rows} />
      </Card>
    </div>
  )
}
