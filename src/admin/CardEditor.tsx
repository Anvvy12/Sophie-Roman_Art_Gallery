import { useState, type ChangeEvent, type FormEvent } from 'react'
import { api } from '../api/client'
import type { Card } from '../types/card'
import { Thumb } from './Thumb'
import { useDragOrder } from './useDragOrder'

const ACCEPT = 'image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime'

interface Props {
  /** null — создаём новую карточку. */
  card: Card | null
  onSaved: (card: Card) => void
  onDeleted?: (id: number) => void
  onError: (e: unknown) => void
}

interface Upload {
  name: string
  progress: number
}

export function CardEditor({ card, onSaved, onDeleted, onError }: Props) {
  const [title, setTitle] = useState(card?.title ?? '')
  const [location, setLocation] = useState(card?.location ?? '')
  const [description, setDescription] = useState(card?.description ?? '')
  const [saving, setSaving] = useState(false)
  const [uploads, setUploads] = useState<Upload[]>([])

  const dirty =
    !card || title !== card.title || location !== card.location || description !== card.description

  const save = async (e: FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const fields = { title, location, description }
      onSaved(card ? await api.updateCard(card.id, fields) : await api.createCard(fields))
    } catch (err) {
      onError(err)
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!card || !window.confirm(`Удалить «${card.title}» вместе со всеми файлами? Это нельзя отменить.`)) return
    try {
      await api.deleteCard(card.id)
      onDeleted?.(card.id)
    } catch (err) {
      onError(err)
    }
  }

  /** Загружаем файлы по одному, после каждого обновляем карточку. */
  const upload = async (files: FileList | null, role: 'main' | 'secondary') => {
    if (!card || !files?.length) return
    const queue = Array.from(files)
    setUploads(queue.map((f) => ({ name: f.name, progress: 0 })))
    for (const [i, file] of queue.entries()) {
      try {
        const updated = await api.uploadMedia(card.id, file, role, (progress) =>
          setUploads((list) => list.map((u, j) => (j === i ? { ...u, progress } : u))),
        )
        onSaved(updated)
      } catch (err) {
        onError(err)
      }
    }
    setUploads([])
  }

  const onFiles = (role: 'main' | 'secondary') => (e: ChangeEvent<HTMLInputElement>) => {
    upload(e.target.files, role)
    e.target.value = ''
  }

  const mediaAction = async (action: () => Promise<Card>) => {
    try {
      onSaved(await action())
    } catch (err) {
      onError(err)
    }
  }

  return (
    <div className="editor">
      <form className="panel" onSubmit={save}>
        <h2>{card ? 'Карточка' : 'Новая карточка'}</h2>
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
        <div className="editor__actions">
          <button type="submit" className="btn btn--primary" disabled={saving || !dirty || !title.trim()}>
            {saving ? 'Сохраняем…' : card ? 'Сохранить' : 'Создать и добавить фото'}
          </button>
          {card && (
            <button type="button" className="btn btn--danger" onClick={remove}>
              Удалить карточку
            </button>
          )}
        </div>
      </form>

      {card && <MediaSection card={card} onFiles={onFiles} onAction={mediaAction} uploads={uploads} />}
    </div>
  )
}

function MediaSection({
  card,
  onFiles,
  onAction,
  uploads,
}: {
  card: Card
  onFiles: (role: 'main' | 'secondary') => (e: ChangeEvent<HTMLInputElement>) => void
  onAction: (action: () => Promise<Card>) => void
  uploads: Upload[]
}) {
  const { ordered, itemProps } = useDragOrder(card.secondary, (ids) =>
    onAction(() => api.reorderMedia(card.id, ids)),
  )
  const busy = uploads.length > 0

  return (
    <section className="panel">
      <h2>Основное фото или видео</h2>
      <p className="admin__hint">Показывается на сайте по умолчанию. Видео играет само, без звука.</p>
      <div className="media-main">
        <Thumb media={card.main} className="thumb thumb--large" />
        <label className={`btn${busy ? ' is-disabled' : ''}`}>
          {card.main ? 'Заменить' : 'Загрузить'}
          <input type="file" accept={ACCEPT} hidden disabled={busy} onChange={onFiles('main')} />
        </label>
      </div>

      <h2>При наведении</h2>
      <p className="admin__hint">
        Эти файлы листаются по очереди, когда на карточку наводят курсор. Порядок — перетаскиванием.
      </p>
      <ul className="media-grid">
        {ordered.map((media) => (
          <li key={media.id} className="media-grid__item" {...itemProps(media.id)}>
            <Thumb media={media} />
            <div className="media-grid__actions">
              <button
                type="button"
                className="btn btn--small"
                onClick={() => onAction(() => api.makeMain(media.id))}
              >
                Сделать основным
              </button>
              <button
                type="button"
                className="btn btn--small btn--danger"
                aria-label="Удалить файл"
                onClick={() => window.confirm('Удалить файл?') && onAction(() => api.deleteMedia(media.id))}
              >
                ✕
              </button>
            </div>
          </li>
        ))}
        <li>
          <label className={`media-grid__add${busy ? ' is-disabled' : ''}`}>
            + Добавить файлы
            <span>фото, GIF, видео</span>
            <input type="file" accept={ACCEPT} multiple hidden disabled={busy} onChange={onFiles('secondary')} />
          </label>
        </li>
      </ul>

      {busy && (
        <ul className="uploads" aria-live="polite">
          {uploads.map((u, i) => (
            <li key={i}>
              <span>{u.name}</span>
              <progress value={u.progress} max={1} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
