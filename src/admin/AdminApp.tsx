import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { api, errorMessage as message } from '../api/client'
import { ProjectGrid } from '../components/ProjectGrid'
import { HOME_PATH } from '../router'
import type { Card, Session } from '../types/card'
import { CardModal } from './CardModal'
import { LoginForm } from './LoginForm'
import { useDragOrder } from './useDragOrder'
import { ACCEPT, useUploads } from './useUploads'
import './admin.css'

const NEW_TITLE = 'Новая работа'

export default function AdminApp() {
  const [session, setSession] = useState<Session | null>(null)
  const [cards, setCards] = useState<Card[]>([])
  const [openId, setOpenId] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const newFileRef = useRef<HTMLInputElement>(null)

  const onError = (e: unknown) => setError(message(e))

  const upsert = (card: Card) =>
    setCards((list) =>
      list.some((c) => c.id === card.id) ? list.map((c) => (c.id === card.id ? card : c)) : [...list, card],
    )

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

  if (!session) return <div className="admin admin--center">{error ?? 'Загрузка…'}</div>
  if (!user) return <LoginForm onLogin={setSession} />

  const open = cards.find((c) => c.id === openId) ?? null
  const index = open ? cards.indexOf(open) : -1

  /** Плейсхолдер: создаём карточку, грузим в неё лицевой файл и открываем её окно. */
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
    setOpenId(card.id)
  }

  const logout = async () => {
    await api.logout().catch(() => {})
    setSession({ user: null, csrfToken: null })
    setCards([])
    setOpenId(null)
  }

  const current = uploads.find((u) => u.progress < 1) ?? uploads[uploads.length - 1]
  const progress = current ? `Загрузка ${Math.round(current.progress * 100)}%` : null

  return (
    <div className="admin admin--grid">
      <header className="admin-header">
        <a href={HOME_PATH} className="admin-header__logo" title="Открыть сайт">
          Sophie Roman
        </a>
        <p className="admin-header__hint">
          Нажми на карточку, чтобы редактировать. Перетаскивай карточки, чтобы поменять порядок.
        </p>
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
            className="admin-card"
            {...itemProps(card.id)}
            onClick={() => setOpenId(card.id)}
            role="button"
            tabIndex={0}
            aria-label={`Редактировать «${card.title}»`}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setOpenId(card.id))}
          >
            {node}
          </div>
        )}
        footer={
          <button
            type="button"
            className="card-placeholder"
            disabled={busy}
            onClick={() => newFileRef.current?.click()}
          >
            <span className="card-placeholder__plus">+</span>
            Новая работа
            <span className="card-placeholder__hint">лицевое фото, GIF или видео</span>
          </button>
        }
      />
      <input ref={newFileRef} type="file" accept={ACCEPT} hidden onChange={createFromFile} />

      {open && (
        <CardModal
          key={open.id}
          card={open}
          isFirst={index === 0}
          isLast={index === cards.length - 1}
          onClose={() => setOpenId(null)}
          onSaved={upsert}
          onDeleted={(id) => {
            setCards((list) => list.filter((c) => c.id !== id))
            setOpenId(null)
          }}
          onMove={(delta) => move(open.id, delta)}
          onError={onError}
        />
      )}
    </div>
  )
}
