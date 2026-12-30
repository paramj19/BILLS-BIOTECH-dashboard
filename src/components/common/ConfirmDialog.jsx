import { AlertTriangle } from 'lucide-react'
import { Button } from './Button'
import { Modal } from './Modal'

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title = 'Confirm Action',
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {cancelLabel}
          </Button>
          <Button
            variant={variant}
            onClick={() => {
              onConfirm?.()
              onClose?.()
            }}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex items-start gap-3.5">
        <div
          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border ${
            variant === 'danger'
              ? 'border-rose-300 bg-rose-50 text-rose-700'
              : 'border-blue-300 bg-blue-50 text-blue-700'
          }`}
        >
          <AlertTriangle className="h-6 w-6" aria-hidden="true" />
        </div>
        <p className="text-[17.5px] leading-relaxed text-slate-800">{message}</p>
      </div>
    </Modal>
  )
}
