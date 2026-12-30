import { Button } from '../../../components/common/Button'
import { Modal } from '../../../components/common/Modal'
import { StatusBadge } from '../../../components/common/StatusBadge'

const STATUS_TONE = {
  Active: 'success',
  'Partially Used': 'info',
  Closed: 'neutral',
  Quarantined: 'warning',
  Rejected: 'danger',
  'On Hold': 'warning',
}

export function ContainerBalancesModal({ open, onClose, lot }) {
  if (!open || !lot) return null
  const containers = lot.containers ?? []

  return (
    <Modal
      open
      onClose={onClose}
      title={`Individual Drums / Bags — ${lot.arNumber || 'Pending A.R.'}`}
      subtitle={`${lot.materialName}${lot.batchNumber ? ` • Batch ${lot.batchNumber}` : ''}`}
      size="lg"
      footer={
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-300 bg-slate-50 p-4 text-[15.5px] sm:grid-cols-4">
          <div>
            <div className="text-[13.5px] font-bold text-slate-600 uppercase">Total Containers</div>
            <div className="font-bold text-slate-950">{containers.length}</div>
          </div>
          <div>
            <div className="text-[13.5px] font-bold text-slate-600 uppercase">Open / Active</div>
            <div className="font-bold text-emerald-800">{lot.openContainerCount ?? 0}</div>
          </div>
          <div>
            <div className="text-[13.5px] font-bold text-slate-600 uppercase">Closed (Empty)</div>
            <div className="font-bold text-slate-700">{lot.closedContainerCount ?? 0}</div>
          </div>
          <div>
            <div className="text-[13.5px] font-bold text-slate-600 uppercase">Balance Total</div>
            <div className="font-bold text-blue-800">
              {lot.isApproved ? lot.availableQty : 0} {lot.unit}
            </div>
          </div>
        </div>

        <div className="max-h-[420px] overflow-auto rounded-xl border border-slate-300">
          <table className="w-full min-w-[640px] border-collapse text-left text-[15px]">
            <thead className="sticky top-0 bg-slate-100 text-[14px] font-bold uppercase text-slate-700">
              <tr>
                <th className="border-b border-slate-300 px-3.5 py-2.5">Container ID</th>
                <th className="border-b border-slate-300 px-3.5 py-2.5">#</th>
                <th className="border-b border-slate-300 px-3.5 py-2.5">Original</th>
                <th className="border-b border-slate-300 px-3.5 py-2.5">Remaining</th>
                <th className="border-b border-slate-300 px-3.5 py-2.5">Status</th>
                <th className="border-b border-slate-300 px-3.5 py-2.5">Location / Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              {containers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-600">
                    No individual container records linked to this lot.
                  </td>
                </tr>
              ) : (
                containers.map((c) => (
                  <tr key={c.id} className={c.status === 'Closed' ? 'bg-slate-50/70 opacity-75' : ''}>
                    <td className="px-3.5 py-2.5 font-mono text-[14.5px] font-bold text-slate-900">{c.id}</td>
                    <td className="px-3.5 py-2.5 font-mono text-[14.5px]">
                      {c.containerNo} of {c.totalContainers}
                    </td>
                    <td className="px-3.5 py-2.5 tabular-nums">
                      {c.originalQty} {c.unit}
                    </td>
                    <td className="px-3.5 py-2.5 tabular-nums font-bold text-slate-950">
                      {c.remainingQty} {c.unit}
                    </td>
                    <td className="px-3.5 py-2.5">
                      <StatusBadge tone={STATUS_TONE[c.status] ?? 'neutral'}>
                        {c.status}
                      </StatusBadge>
                    </td>
                    <td className="px-3.5 py-2.5 text-[14px] text-slate-700">
                      <div>{c.storageLocation}</div>
                      {c.remarks && <div className="text-slate-500">{c.remarks}</div>}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </Modal>
  )
}
