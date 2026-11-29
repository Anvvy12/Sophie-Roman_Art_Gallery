import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { api } from '../api/client'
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
  const { items, busy, upload } = useUploads(onSaved, onError)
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

  const run = async (action: () => Promise<unknown>) => {
    try {
      const result = await action()
      if (result && typeof result === 'object' && 'id' in result) onSaved(result as Card)
    } catch (e) {
      onError(e)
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
    if (dirty && !(await confirm('Есть несохранённые изменения в текстах. Закрыть без сохранения?', { okLabel: 'Закрыть' })))
      return
    ref.current?.close()
  }

  const remove = async () => {
    const ok = await confirm(`Удалить «${card.title}» вместе со всеми файлами? Это нельзя отменить.`, {
      okLabel: 'Удалить',
      danger: true,
    })
    if (!ok) return
    try {
      await api.deleteCard(card.id)
      onDeleted(card.id)
    } catch (e) {
      onError(e)
    }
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
          <button type="button" className="btn btn--icon" onClick={close} aria-label="Закрыть">
            ✕
          </button>
        </header>

        <div className="card-form">
          <div className="card-form__main">
            <Thumb media={card.main} className="thumb thumb--main" />
            <label className={`btn btn--wide${busy ? ' is-disabled' : ''}`}>
              {card.main ? 'Заменить лицевую' : 'Загрузить лицевую'}
              <input type="file" accept={ACCEPT} hidden disabled={busy} onChange={pick('main')} />
            </label>
            <p className="admin__hint">Показывается на сайте по умолчанию. Видео играет само, без звука.</p>
          </div>

          <form className="card-form__fields" onSubmit={save}>
            <label className="field">
              <span>Название *</span>
              <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} required />
            </label>
            <label className="field">
              <span>Локация</span>
              <input
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                maxLength={200}
                placeholder="Kyiv, Ukraine"
              />
            </label>
            <label className="field">
              <span>Описание</span>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={2000}
                rows={3}
                placeholder="Personal art exhibition, TAM art space"
              />
            </label>
            <button type="submit" className="btn btn--primary" disabled={saving || !dirty || !title.trim()}>
              {saving ? 'Сохраняем…' : dirty ? 'Сохранить' : 'Сохранено'}
            </button>
          </form>
        </div>

        <section className="card-form__hover">
          <h3>При наведении</h3>
          <p className="admin__hint">Листаются по очереди, когда на карточку наводят курсор. Порядок — перетаскиванием.</p>
          <ul className="media-grid">
            {ordered.map((media, i) => (
              <li key={media.id} className="media-grid__item" {...itemProps(media.id)}>
                <span className="media-grid__index">{i + 1}</span>
                <Thumb media={media} />
                <div className="media-grid__actions">
                  <button type="button" className="btn btn--small" onClick={() => run(() => actions.makeMain(card, media.id))}>
                    Сделать лицевой
                  </button>
                  <button
                    type="button"
                    className="btn btn--small btn--danger"
                    aria-label="Удалить файл"
                    onClick={async () =>
                      (await confirm('Удалить этот файл? Это нельзя отменить.', { okLabel: 'Удалить', danger: true })) &&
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
                + Добавить
                <span>фото, GIF, видео</span>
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
              ← Раньше
            </button>
            <button type="button" className="btn" onClick={() => onMove(1)} disabled={isLast}>
              Позже →
            </button>
          </span>
          <button type="button" className="btn btn--danger" onClick={remove}>
            Удалить карточку
          </button>
        </footer>
      </div>
      {confirmElement}
    </dialog>
  )
}
