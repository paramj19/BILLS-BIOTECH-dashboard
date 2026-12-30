import { Button } from '../../../components/common/Button'
import { Modal } from '../../../components/common/Modal'
import { StatusBadge } from '../../../components/common/StatusBadge'

export function QcDetailModal({
  open,
  onClose,
  title,
  subtitle,
  badge,
  badgeTone = 'neutral',
  fields = [],
  extraContent,
  footerActions,
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      size="lg"
      footer={
        <>
          {footerActions}
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {badge && (
          <div className="flex items-center justify-between rounded-xl border border-slate-300 bg-slate-50 px-5 py-3.5">
            <span className="text-[16.5px] font-semibold text-slate-800">Current Status</span>
            <StatusBadge tone={badgeTone} dot>
              {badge}
            </StatusBadge>
          </div>
        )}

        <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
          {fields.map((field) => (
            <div key={field.label} className={field.fullWidth ? 'sm:col-span-2' : ''}>
              <dt className="text-[14.5px] font-bold tracking-wide text-slate-600 uppercase">
                {field.label}
              </dt>
              <dd className="mt-1 text-[17.5px] font-medium text-slate-950">
                {field.value || '—'}
              </dd>
            </div>
          ))}
        </dl>

        {extraContent}
      </div>
    </Modal>
  )
}
