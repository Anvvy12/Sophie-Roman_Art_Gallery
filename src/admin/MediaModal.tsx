import { useEffect, useRef, type ChangeEvent } from 'react'
import { api } from '../api/client'
import type { Card } from '../types/card'
import { Thumb } from './Thumb'
import { useDragOrder } from './useDragOrder'
import { ACCEPT, useUploads } from './useUploads'

interface Props {
  card: Card
  onClose: () => void
  onSaved: (card: Card) => void
  onError: (e: unknown) => void
}

/** Модалка: файлы, которые листаются при наведении на карточку, и их порядок. */
export function MediaModal({ card, onClose, onSaved, onError }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const { items, busy, upload } = useUploads(onSaved, onError)

  const run = async (action: () => Promise<Card>) => {
    try {
      onSaved(await action())
    } catch (e) {
      onError(e)
    }
  }

  const { ordered, itemProps } = useDragOrder(card.secondary, (ids) => run(() => api.reorderMedia(card.id, ids)))

  useEffect(() => {
    ref.current?.showModal()
  }, [])

  const add = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    e.target.value = ''
    upload(card.id, files, 'secondary')
  }

  return (
    <dialog
      ref={ref}
      className="modal"
      onClose={onClose}
      onClick={(e) => {
        // Клик не должен доходить до сетки (там он снимает выделение карточки).
        e.stopPropagation()
        if (e.target === ref.current) ref.current.close() // клик по затемнённому фону
      }}
      aria-labelledby="media-modal-title"
    >
      <div className="modal__body">
        <header className="modal__head">
          <div>
            <h2 id="media-modal-title">При наведении</h2>
            <p className="admin__hint">
              «{card.title}» — эти файлы листаются по очереди, когда на карточку наводят курсор. Порядок меняется
              перетаскиванием.
            </p>
          </div>
          <button type="button" className="btn btn--icon" onClick={() => ref.current?.close()} aria-label="Закрыть">
            ✕
          </button>
        </header>

        <ul className="media-grid">
          {ordered.map((media, i) => (
            <li key={media.id} className="media-grid__item" {...itemProps(media.id)}>
              <span className="media-grid__index">{i + 1}</span>
              <Thumb media={media} />
              <div className="media-grid__actions">
                <button type="button" className="btn btn--small" onClick={() => run(() => api.makeMain(media.id))}>
                  Сделать лицевой
                </button>
                <button
                  type="button"
                  className="btn btn--small btn--danger"
                  aria-label="Удалить файл"
                  onClick={() => window.confirm('Удалить файл?') && run(() => api.deleteMedia(media.id))}
                >
                  ✕
                </button>
              </div>
            </li>
          ))}
          <li>
            <label className={`media-grid__add${busy ? ' is-disabled' : ''}`}>
              + Добавить
              <span>фото, GIF, видео</span>
              <input type="file" accept={ACCEPT} multiple hidden disabled={busy} onChange={add} />
            </label>
          </li>
        </ul>

        {busy && (
          <ul className="uploads" aria-live="polite">
            {items.map((u, i) => (
              <li key={i}>
                <span>{u.name}</span>
                <progress value={u.progress} max={1} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </dialog>
  )
}
