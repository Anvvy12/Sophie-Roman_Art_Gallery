import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { api, ApiError, errorMessage } from '../api/client'
import type { Card } from '../types/card'
import { Thumb } from './Thumb'
import { useConfirm } from './useConfirm'
import { useDragOrder } from './useDragOrder'
import { ACCEPT, useUploads } from './useUploads'

/** Действия, которые попадают в историю (стрелки ↶ ↷ в хедере). */
export interface CardActions {
  updateText: (card: Card, fields: Pick<Card, 'title' | 'location' | 'description'>) => Promise<void>
  reorderMedia: (card: Card, ids: number[]) => Promise<void>
  makeMain: (card: Card, mediaId: number) => Promise<void>
}

interface Props {
  card: Card
  actions: CardActions
  isFirst: boolean
  isLast: boolean
  onClose: () => void
  onSaved: (card: Card) => void
  onDeleted: (id: number) => void
  onMove: (delta: -1 | 1) => void
  onError: (e: unknown) => void
}

/** Всё управление карточкой: тексты, лицевой файл, файлы для ховера, порядок, удаление. */
export function CardModal({ card, actions, isFirst, isLast, onClose, onSaved, onDeleted, onMove, onError }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const [title, setTitle] = useState(card.title)
  const [location, setLocation] = useState(card.location)
  const [description, setDescription] = useState(card.description)
  const [saving, setSaving] = useState(false)
  // Ошибки показываем прямо в окне: хедер с общим сообщением закрыт затемнением модалки.
  const [failure, setFailure] = useState<string | null>(null)
  const failureRef = useRef<HTMLParagraphElement>(null)
  // Окно может быть прокручено к кнопке Save — подкручиваем к сообщению, чтобы его точно увидели.
  useEffect(() => {
    if (failure) failureRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [failure])
  const fail = (e: unknown) => {
    if (e instanceof ApiError && e.status === 401) return onError(e) // сессия истекла — админка покажет вход
    setFailure(errorMessage(e))
  }
  const { items, busy, upload } = useUploads(onSaved, fail)
  const [confirm, confirmElement] = useConfirm()

  // Если тексты карточки поменялись снаружи (отмена в хедере) — подтягиваем их в поля.
  const textKey = JSON.stringify([card.title, card.location, card.description])
  const [syncedKey, setSyncedKey] = useState(textKey)
  if (syncedKey !== textKey) {
    setSyncedKey(textKey)
    setTitle(card.title)
    setLocation(card.location)
    setDescription(card.description)
  }

  /** true — получилось; при ошибке показывает её в окне. */
  const run = async (action: () => Promise<unknown>): Promise<boolean> => {
    setFailure(null)
    try {
      const result = await action()
      if (result && typeof result === 'object' && 'id' in result) onSaved(result as Card)
      return true
    } catch (e) {
      fail(e)
      return false
    }
  }

  const { ordered, itemProps } = useDragOrder(card.secondary, (ids) => run(() => actions.reorderMedia(card, ids)))

  useEffect(() => {
    ref.current?.showModal()
  }, [])

  const dirty = title !== card.title || location !== card.location || description !== card.description

  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (!dirty || !title.trim()) return
    setSaving(true)
    await run(() => actions.updateText(card, { title, location, description }))
    setSaving(false)
  }

  const close = async () => {
    if (dirty && !(await confirm('You have unsaved text changes. Close without saving?', { okLabel: 'Close' })))
      return
    ref.current?.close()
  }

  const remove = async () => {
    const ok = await confirm(`Delete “${card.title}” and all its files? This can’t be undone.`, {
      okLabel: 'Delete',
      danger: true,
    })
    if (!ok) return
    if (await run(() => api.deleteCard(card.id))) onDeleted(card.id)
  }

  const pick = (role: 'main' | 'secondary') => (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    e.target.value = ''
    upload(card.id, role === 'main' ? files.slice(0, 1) : files, role)
  }

  return (
    <dialog
      ref={ref}
      className="modal"
      onClose={onClose}
      onCancel={(e) => {
        // Esc: та же проверка несохранённых текстов, что и у крестика.
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        // Клик не должен доходить до сетки; клик по затемнённому фону закрывает окно.
        e.stopPropagation()
        if (e.target === ref.current) close()
      }}
      aria-labelledby="card-modal-title"
    >
      <div className="modal__body">
        <header className="modal__head">
          <h2 id="card-modal-title">{card.title}</h2>
          <button type="button" className="btn btn--icon" onClick={close} aria-label="Close">
            ✕
          </button>
        </header>

        {failure && (
          <p ref={failureRef} className="form-error modal__error" role="alert">
            {failure}
            <button type="button" className="btn btn--link" onClick={() => setFailure(null)}>
              Dismiss
            </button>
          </p>
        )}

        <div className="card-form">
          <div className="card-form__main">
            <Thumb media={card.main} className="thumb thumb--main" />
            <label className={`btn btn--wide${busy ? ' is-disabled' : ''}`}>
              {card.main ? 'Replace main file' : 'Upload main file'}
              <input type="file" accept={ACCEPT} hidden disabled={busy} onChange={pick('main')} />
            </label>
            <p className="admin__hint">Shown on the site by default. Videos play on their own, muted.</p>
          </div>

          <form className="card-form__fields" onSubmit={save}>
            <label className="field">
              <span>Title *</span>
              <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} required />
            </label>
            <label className="field">
              <span>Location</span>
              <input
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                maxLength={200}
                placeholder="Kyiv, Ukraine"
              />
            </label>
            <label className="field">
              <span>Description</span>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={2000}
                rows={3}
                placeholder="Personal art exhibition, TAM art space"
              />
            </label>
            <button
              type="submit"
              className="btn btn--primary"
              disabled={saving || !dirty || !title.trim()}
              // Не забираем фокус у поля: на телефоне иначе прячется клавиатура, окно «прыгает»
              // и нажатие может прийтись мимо кнопки.
              onMouseDown={(e) => e.preventDefault()}
            >
              {saving ? 'Saving…' : dirty ? 'Save' : 'Saved'}
            </button>
          </form>
        </div>

        <section className="card-form__hover">
          <h3>On hover</h3>
          <p className="admin__hint">These play one after another when a visitor hovers the card (on phones — while it’s on screen). Drag to reorder; on a touch screen, press and hold first.</p>
          <ul className="media-grid">
            {ordered.map((media, i) => (
              <li key={media.id} className="media-grid__item" {...itemProps(media.id)}>
                <span className="media-grid__index">{i + 1}</span>
                <Thumb media={media} />
                <div className="media-grid__actions">
                  <button type="button" className="btn btn--small" onClick={() => run(() => actions.makeMain(card, media.id))}>
                    Make main
                  </button>
                  <button
                    type="button"
                    className="btn btn--small btn--danger"
                    aria-label="Delete file"
                    onClick={async () =>
                      (await confirm('Delete this file? This can’t be undone.', { okLabel: 'Delete', danger: true })) &&
                      run(() => api.deleteMedia(media.id))
                    }
                  >
                    ✕
                  </button>
                </div>
              </li>
            ))}
            <li>
              <label className={`media-grid__add${busy ? ' is-disabled' : ''}`}>
                + Add files
                <span>photos, GIFs, videos</span>
                <input type="file" accept={ACCEPT} multiple hidden disabled={busy} onChange={pick('secondary')} />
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
        </section>

        <footer className="modal__foot">
          <span className="modal__move">
            <button type="button" className="btn" onClick={() => onMove(-1)} disabled={isFirst}>
              ← Earlier
            </button>
            <button type="button" className="btn" onClick={() => onMove(1)} disabled={isLast}>
              Later →
            </button>
          </span>
          <button type="button" className="btn btn--danger" onClick={remove}>
            Delete card
          </button>
        </footer>
      </div>
      {confirmElement}
    </dialog>
  )
}
