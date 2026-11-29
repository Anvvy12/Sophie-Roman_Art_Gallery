import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { api, errorMessage as message } from '../api/client'
import { ProjectGrid } from '../components/ProjectGrid'
import type { Card, Session } from '../types/card'
import { LoginForm } from './LoginForm'
import { MediaModal } from './MediaModal'
import { Toolbar } from './Toolbar'
import { useDragOrder } from './useDragOrder'
import { ACCEPT, useUploads } from './useUploads'
import './admin.css'

const NEW_TITLE = 'Новая работа'

export default function AdminApp() {
  const [session, setSession] = useState<Session | null>(null)
  const [cards, setCards] = useState<Card[]>([])
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [mediaOpen, setMediaOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const newFileRef = useRef<HTMLInputElement>(null)

  const onError = (e: unknown) => setError(message(e))

  const upsert = (card: Card) =>
    setCards((list) => (list.some((c) => c.id === card.id) ? list.map((c) => (c.id === card.id ? card : c)) : [...list, card]))

  const { items: uploads, busy, upload } = useUploads(upsert, onError)

  useEffect(() => {
    api.me().then(setSession, onError)
  }, [])

  const user = session?.user
  useEffect(() => {
    if (user) api.cards().then(setCards, onError)
  }, [user])

  const reorder = async (ids: number[]) => {
    const previous = cards
    setCards(ids.map((id) => cards.find((c) => c.id === id)!))
    try {
      setCards(await api.reorderCards(ids))
    } catch (e) {
      setCards(previous)
      onError(e)
    }
  }

  const { ordered, itemProps, move } = useDragOrder(cards, reorder, { live: false })

  // Esc снимает выделение (если не открыта модалка — её Esc закрывает сам браузер).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !mediaOpen && setSelectedId(null)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [mediaOpen])

  if (!session) return <div className="admin admin--center">{error ?? 'Загрузка…'}</div>
  if (!user) return <LoginForm onLogin={setSession} />

  const selected = cards.find((c) => c.id === selectedId) ?? null
  const index = selected ? cards.indexOf(selected) : -1

  /** Плейсхолдер: создаём карточку и сразу грузим в неё лицевой файл. */
  const createFromFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    let card: Card
    try {
      card = await api.createCard({ title: NEW_TITLE, location: '', description: '' })
    } catch (err) {
      return onError(err)
    }
    upsert(card)
    const ok = await upload(card.id, [file], 'main')
    if (!ok) {
      // Файл не принят — не оставляем пустую карточку.
      await api.deleteCard(card.id).catch(() => {})
      setCards((list) => list.filter((c) => c.id !== card.id))
      return
    }
    setSelectedId(card.id)
  }

  const logout = async () => {
    await api.logout().catch(() => {})
    setSession({ user: null, csrfToken: null })
    setCards([])
    setSelectedId(null)
  }

  const progress = uploads.length
    ? `Загрузка ${uploads.length > 1 ? `${uploads.findIndex((u) => u.progress < 1) + 1}/${uploads.length} · ` : ''}${Math.round(
        (uploads.find((u) => u.progress < 1)?.progress ?? 1) * 100,
      )}%`
    : null

  return (
    <div className="admin admin--grid" onClick={() => setSelectedId(null)}>
      <header className="admin-header" onClick={(e) => e.stopPropagation()}>
        <a href="#" className="admin-header__logo" title="Открыть сайт">
          Sophie Roman
        </a>

        {selected ? (
          <Toolbar
            key={selected.id}
            card={selected}
            isFirst={index === 0}
            isLast={index === cards.length - 1}
            busy={busy}
            onSaved={upsert}
            onDeleted={(id) => {
              setCards((list) => list.filter((c) => c.id !== id))
              setSelectedId(null)
            }}
            onMove={(delta) => move(selected.id, delta)}
            onOpenMedia={() => setMediaOpen(true)}
            onReplaceMain={(file) => upload(selected.id, [file], 'main')}
            onError={onError}
          />
        ) : (
          <p className="admin-header__hint">
            Нажми на карточку, чтобы редактировать. Перетаскивай карточки, чтобы поменять порядок.
          </p>
        )}

        <span className="admin-header__end">
          {progress && <span className="admin-header__status">{progress}</span>}
          <button type="button" className="btn" onClick={logout} title={`Вход: ${user.username}`}>
            Выйти
          </button>
        </span>

        {error && (
          <p className="admin__error" role="alert">
            {error}{' '}
            <button type="button" className="btn btn--link" onClick={() => setError(null)}>
              Закрыть
            </button>
          </p>
        )}
      </header>

      <ProjectGrid
        cards={ordered}
        renderCard={(card, node) => (
          <div
            className={`admin-card${card.id === selectedId ? ' is-selected' : ''}`}
            {...itemProps(card.id)}
            onClick={(e) => {
              e.stopPropagation()
              setSelectedId(card.id)
            }}
          >
            {node}
          </div>
        )}
        footer={
          <button
            type="button"
            className="card-placeholder"
            disabled={busy}
            onClick={(e) => {
              e.stopPropagation()
              newFileRef.current?.click()
            }}
          >
            <span className="card-placeholder__plus">+</span>
            Новая работа
            <span className="card-placeholder__hint">лицевое фото, GIF или видео</span>
          </button>
        }
      />
      <input ref={newFileRef} type="file" accept={ACCEPT} hidden onChange={createFromFile} />

      {mediaOpen && selected && (
        <MediaModal card={selected} onClose={() => setMediaOpen(false)} onSaved={upsert} onError={onError} />
      )}
    </div>
  )
}
