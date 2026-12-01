import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { api, ApiError, errorMessage } from '../api/client'
import type { Card } from '../types/card'
import { PartialSaveError, previewOf, saveDraft, useCardDraft, type SaveProgress } from './cardDraft'
import { Thumb } from './Thumb'
import { useConfirm } from './useConfirm'
import { useDragOrder } from './useDragOrder'
import { ACCEPT } from './useUploads'

/** Действия, которые попадают в историю (стрелки ↶ ↷ в хедере). */
export interface CardActions {
  updateText: (card: Card, fields: Pick<Card, 'title' | 'location' | 'description'>) => Promise<void>
  /** Файлы карточки сохранены: обновить сетку и, если это перестановка, записать в историю. */
  recordMedia: (before: Card, after: Card) => void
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

/**
 * Всё управление карточкой: тексты, лицевой файл, файлы для ховера, порядок, удаление.
 * Тексты и файлы правятся в черновике и уходят на сервер одной кнопкой «Save changes».
 */
export function CardModal({ card, actions, isFirst, isLast, onClose, onSaved, onDeleted, onMove, onError }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const [title, setTitle] = useState(card.title)
  const [location, setLocation] = useState(card.location)
  const [description, setDescription] = useState(card.description)
  const [saving, setSaving] = useState(false)
  const [progress, setProgress] = useState<SaveProgress | null>(null)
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
  const [confirm, confirmElement] = useConfirm()
  const media = useCardDraft(card)

  // Если тексты карточки поменялись снаружи (отмена в хедере) — подтягиваем их в поля.
  const textKey = JSON.stringify([card.title, card.location, card.description])
  const [syncedKey, setSyncedKey] = useState(textKey)
  if (syncedKey !== textKey) {
    setSyncedKey(textKey)
    setTitle(card.title)
    setLocation(card.location)
    setDescription(card.description)
  }
  // Файлы карточки поменялись (сохранили или отменили в хедере) — черновик начинаем заново.
  const mediaKey = [card.main?.id, ...card.secondary.map((m) => m.id)].join()
  const [syncedMedia, setSyncedMedia] = useState(mediaKey)
  if (syncedMedia !== mediaKey) {
    setSyncedMedia(mediaKey)
    media.reset(card)
  }

  const hoverItems = media.draft.secondary.map((item) => ({ id: item.key, item }))
  const { ordered, itemProps } = useDragOrder(hoverItems, media.reorder)

  useEffect(() => {
    ref.current?.showModal()
  }, [])

  const textDirty = title !== card.title || location !== card.location || description !== card.description
  const dirty = textDirty || media.dirty

  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (!dirty || !title.trim() || saving) return
    setSaving(true)
    setFailure(null)
    try {
      if (textDirty) await actions.updateText(card, { title, location, description })
      if (media.dirty) actions.recordMedia(card, await saveDraft(card, media.draft, setProgress))
    } catch (err) {
      if (err instanceof PartialSaveError) {
        // Часть файлов уже на сервере — показываем карточку такой, какая она сейчас.
        if (err.card !== card) onSaved(err.card)
        fail(err.cause)
      } else fail(err)
    } finally {
      setSaving(false)
    }
  }

  const close = async () => {
    if (saving) return
    if (dirty && !(await confirm('You have unsaved changes. Close without saving?', { okLabel: 'Close' }))) return
    ref.current?.close()
  }

  const remove = async () => {
    const ok = await confirm(`Delete “${card.title}” and all its files? This can’t be undone.`, {
      okLabel: 'Delete',
      danger: true,
    })
    if (!ok) return
    try {
      await api.deleteCard(card.id)
      onDeleted(card.id)
    } catch (e) {
      fail(e)
    }
  }

  const pick = (role: 'main' | 'secondary') => (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    e.target.value = ''
    if (!files.length) return
    if (role === 'main') media.replaceMain(files[0])
    else media.add(files)
  }

  const main = media.draft.main

  return (
    <dialog
      ref={ref}
      className="modal"
      onClose={onClose}
      onCancel={(e) => {
        // Esc: та же проверка несохранённых изменений, что и у крестика.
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
            <div className="thumb-wrap">
              <Thumb media={main && previewOf(main)} className="thumb thumb--main" />
              {main?.kind === 'new' && <span className="thumb__new">Not saved</span>}
            </div>
            <label className={`btn btn--wide${saving ? ' is-disabled' : ''}`}>
              {main ? 'Replace main file' : 'Upload main file'}
              <input type="file" accept={ACCEPT} hidden disabled={saving} onChange={pick('main')} />
            </label>
            <p className="admin__hint">
              Shown on the site by default. Videos play on their own, muted. The old main file moves to “On hover” —
              remove it there if you don’t need it.
            </p>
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
              {saving ? 'Saving…' : dirty ? 'Save changes' : 'Saved'}
            </button>
            {progress && (
              <p className="uploads" aria-live="polite">
                <span>Uploading {progress.name}</span>
                <progress value={progress.progress} max={1} />
              </p>
            )}
            {dirty && !saving && <p className="admin__hint">Text and file changes are saved together.</p>}
          </form>
        </div>

        <section className="card-form__hover">
          <h3>On hover</h3>
          <p className="admin__hint">These play one after another when a visitor hovers the card (on phones — while it’s on screen). Drag to reorder; on a touch screen, press and hold first.</p>
          <ul className="media-grid">
            {ordered.map(({ id, item }, i) => (
              <li key={id} className="media-grid__item" {...itemProps(id)}>
                <span className="media-grid__index">{i + 1}</span>
                <Thumb media={previewOf(item)} />
                {item.kind === 'new' && <span className="thumb__new">Not saved</span>}
                <div className="media-grid__actions">
                  <button type="button" className="btn btn--small" disabled={saving} onClick={() => media.makeMain(id)}>
                    Make main
                  </button>
                  <button
                    type="button"
                    className="btn btn--small btn--danger"
                    aria-label="Remove file"
                    disabled={saving}
                    onClick={() => media.remove(id)}
                  >
                    ✕
                  </button>
                </div>
              </li>
            ))}
            <li>
              <label className={`media-grid__add${saving ? ' is-disabled' : ''}`}>
                + Add files
                <span>photos, GIFs, videos</span>
                <input type="file" accept={ACCEPT} multiple hidden disabled={saving} onChange={pick('secondary')} />
              </label>
            </li>
          </ul>
          {media.dirty && (
            <p className="admin__hint">
              File changes are applied when you press “Save changes”. Removed files are deleted then.
            </p>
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
