import { useEffect, useRef } from 'react'

export interface ConfirmRequest {
  text: string
  okLabel: string
  danger: boolean
  resolve: (ok: boolean) => void
}

export function ConfirmDialog({ request, onDone }: { request: ConfirmRequest; onDone: (ok: boolean) => void }) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    ref.current?.showModal()
  }, [])

  return (
    <dialog
      ref={ref}
      className="modal modal--confirm"
      onCancel={(e) => {
        e.preventDefault()
        onDone(false)
      }}
      onClick={(e) => {
        e.stopPropagation()
        if (e.target === ref.current) onDone(false)
      }}
    >
      <div className="modal__body">
        <p className="confirm__text">{request.text}</p>
        <div className="confirm__actions">
          <button type="button" className="btn" onClick={() => onDone(false)}>
            Отмена
          </button>
          <button
            type="button"
            className={`btn ${request.danger ? 'btn--danger-solid' : 'btn--primary'}`}
            onClick={() => onDone(true)}
            autoFocus
          >
            {request.okLabel}
          </button>
        </div>
      </div>
    </dialog>
  )
}
