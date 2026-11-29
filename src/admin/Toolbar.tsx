import { useState, type ChangeEvent, type FormEvent } from 'react'
import { api } from '../api/client'
import type { Card } from '../types/card'
import { ACCEPT } from './useUploads'

interface Props {
  card: Card
  isFirst: boolean
  isLast: boolean
  busy: boolean
  onSaved: (card: Card) => void
  onDeleted: (id: number) => void
  onMove: (delta: -1 | 1) => void
  onOpenMedia: () => void
  onReplaceMain: (file: File) => void
  onError: (e: unknown) => void
}

/** Инструменты выбранной карточки в хедере админки. */
export function Toolbar(props: Props) {
  const { card, busy, onSaved, onError } = props
  const [title, setTitle] = useState(card.title)
  const [location, setLocation] = useState(card.location)
  const [description, setDescription] = useState(card.description)
  const [saving, setSaving] = useState(false)

  const dirty = title !== card.title || location !== card.location || description !== card.description

  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (!dirty || !title.trim()) return
    setSaving(true)
    try {
      onSaved(await api.updateCard(card.id, { title, location, description }))
    } catch (err) {
      onError(err)
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!window.confirm(`Удалить «${card.title}» вместе со всеми файлами? Это нельзя отменить.`)) return
    try {
      await api.deleteCard(card.id)
      props.onDeleted(card.id)
    } catch (err) {
      onError(err)
    }
  }

  const replace = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (file) props.onReplaceMain(file)
  }

  return (
    <form className="toolbar" onSubmit={save}>
      <input
        className="toolbar__input toolbar__input--title"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Название"
        aria-label="Название"
        maxLength={200}
        required
      />
      <input
        className="toolbar__input"
        value={location}
        onChange={(e) => setLocation(e.target.value)}
        placeholder="Локация"
        aria-label="Локация"
        maxLength={200}
      />
      <input
        className="toolbar__input toolbar__input--wide"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        placeholder="Описание"
        aria-label="Описание"
        maxLength={2000}
      />
      {dirty && (
        <button type="submit" className="btn btn--primary" disabled={saving || !title.trim()}>
          {saving ? 'Сохраняем…' : 'Сохранить'}
        </button>
      )}

      <span className="toolbar__group">
        <button
          type="button"
          className="btn btn--icon btn--plus"
          onClick={props.onOpenMedia}
          title="Фото и видео при наведении"
          aria-label="Фото и видео при наведении"
        >
          +{card.secondary.length > 0 && <span className="btn__count">{card.secondary.length}</span>}
        </button>
        <label className={`btn${busy ? ' is-disabled' : ''}`} title="Заменить лицевую картинку или видео">
          Лицевая
          <input type="file" accept={ACCEPT} hidden disabled={busy} onChange={replace} />
        </label>
        <button
          type="button"
          className="btn btn--icon"
          onClick={() => props.onMove(-1)}
          disabled={props.isFirst}
          aria-label="Сдвинуть раньше"
          title="Сдвинуть раньше"
        >
          ←
        </button>
        <button
          type="button"
          className="btn btn--icon"
          onClick={() => props.onMove(1)}
          disabled={props.isLast}
          aria-label="Сдвинуть позже"
          title="Сдвинуть позже"
        >
          →
        </button>
        <button type="button" className="btn btn--danger" onClick={remove}>
          Удалить
        </button>
      </span>
    </form>
  )
}

