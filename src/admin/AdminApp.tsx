import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { api, ApiError, errorMessage as message } from '../api/client'
import { ProjectGrid } from '../components/ProjectGrid'
import { HOME_PATH } from '../router'
import { Link } from '../components/Link'
import type { Card, Session } from '../types/card'
import { CardModal, type CardActions } from './CardModal'
import { HelpModal } from './HelpModal'
import { LoginForm } from './LoginForm'
import { useDragOrder } from './useDragOrder'
import { useHistory } from './useHistory'
import { ACCEPT, useUploads } from './useUploads'
import './admin.css'

const NEW_TITLE = 'New work'

/** Старый порядок, подогнанный под текущий набор id (карточки могли добавить или удалить). */
function normalize(order: number[], current: number[]): number[] {
  const kept = order.filter((id) => current.includes(id))
  return [...kept, ...current.filter((id) => !kept.includes(id))]
}

export default function AdminApp() {
  const [session, setSession] = useState<Session | null>(null)
  const [cards, setCards] = useState<Card[]>([])
  const [openId, setOpenId] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [helpOpen, setHelpOpen] = useState(false)
  const [isDemo, setIsDemo] = useState(false)
  const newFileRef = useRef<HTMLInputElement>(null)
  // Актуальные карточки для отмены действий, записанных раньше.
  const cardsRef = useRef<Card[]>([])
  useEffect(() => {
    cardsRef.current = cards
  }, [cards])

  // Админка не для поисковиков (на хостинге это же говорит заголовок X-Robots-Tag) и со своим заголовком вкладки.
  useEffect(() => {
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex, nofollow'
    document.head.appendChild(meta)
    const title = document.title
    document.title = 'Admin — Sophie Roman'
    return () => {
      meta.remove()
      document.title = title
    }
  }, [])

  const onError = (e: unknown) => {
    // Сессия истекла или пароль сменили на другом устройстве — показываем вход, а не ошибку.
    if (e instanceof ApiError && e.status === 401) {
      setSession({ user: null, csrfToken: null })
      return
    }
    setError(message(e))
  }

  const upsert = (card: Card) =>
    setCards((list) =>
      list.some((c) => c.id === card.id) ? list.map((c) => (c.id === card.id ? card : c)) : [...list, card],
    )

  const { items: uploads, busy, upload } = useUploads(upsert, onError)
  const history = useHistory(onError)

  useEffect(() => {
    api.me().then(setSession, onError)
    api.authConfig().then((c) => setIsDemo(c.demo), () => {})
  }, [])

  const user = session?.user
  useEffect(() => {
    if (user) api.cards().then(setCards, onError)
  }, [user])

  // ---------- Действия, которые можно отменить ----------

  const applyOrder = async (ids: number[]) => {
    const current = cardsRef.current.map((c) => c.id)
    setCards(await api.reorderCards(normalize(ids, current)))
  }

  const reorder = async (ids: number[]) => {
    const previous = cardsRef.current
    const before = previous.map((c) => c.id)
    setCards(ids.map((id) => previous.find((c) => c.id === id)!))
    try {
      setCards(await api.reorderCards(ids))
      history.record({ label: 'card order', undo: () => applyOrder(before), redo: () => applyOrder(ids) })
    } catch (e) {
      setCards(previous)
      onError(e)
    }
  }

  const actions: CardActions = {
    async updateText(card, fields) {
      const before = { title: card.title, location: card.location, description: card.description }
      upsert(await api.updateCard(card.id, fields))
      history.record({
        label: `text of “${fields.title}”`,
        undo: async () => upsert(await api.updateCard(card.id, before)),
        redo: async () => upsert(await api.updateCard(card.id, fields)),
      })
    },
    recordMedia(before, after) {
      upsert(after)
      // Отменить можно только перестановки: удалённые файлы не вернуть, а загрузку отменять странно.
      const files = (c: Card) => [c.main?.id, ...c.secondary.map((m) => m.id)].sort().join()
      if (!before.main || !after.main || files(before) !== files(after)) return
      const apply = async (main: number, order: number[]) => {
        let fresh = cardsRef.current.find((c) => c.id === after.id) ?? after
        if (fresh.main?.id !== main) fresh = await api.makeMain(main)
        upsert(await api.reorderMedia(after.id, normalize(order, fresh.secondary.map((m) => m.id))))
      }
      const beforeMain = before.main.id
      const afterMain = after.main.id
      const beforeOrder = before.secondary.map((m) => m.id)
      const afterOrder = after.secondary.map((m) => m.id)
      history.record({
        label: `files of “${after.title}”`,
        undo: () => apply(beforeMain, beforeOrder),
        redo: () => apply(afterMain, afterOrder),
      })
    },
  }

  const { ordered, itemProps, move } = useDragOrder(cards, reorder)

  // Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y — кроме случаев, когда курсор в поле ввода (там своя отмена).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return
      if (e.target instanceof Element && e.target.closest('input, textarea')) return
      const key = e.key.toLowerCase()
      if (key === 'z' && !e.shiftKey) {
        e.preventDefault()
        history.undo()
      } else if ((key === 'z' && e.shiftKey) || key === 'y') {
        e.preventDefault()
        history.redo()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (!session) return <div className="admin admin--center">{error ?? 'Loading…'}</div>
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
  const progress = current ? `Uploading ${Math.round(current.progress * 100)}%` : null

  return (
    <div className="admin admin--grid">
      <header className="admin-header">
        <Link href={HOME_PATH} className="admin-header__logo" title="Open the site">
          Sophie Roman
        </Link>
        {isDemo && (
          <span className="demo-badge" title="Demo copy: data is reset to the original works every night">
            Demo
          </span>
        )}
        <span className="admin-header__history">
          <button
            type="button"
            className="btn btn--icon"
            onClick={history.undo}
            disabled={!history.canUndo}
            title={history.undoLabel ? `Undo: ${history.undoLabel} (Ctrl+Z)` : 'Nothing to undo'}
            aria-label="Undo"
          >
            ↶
          </button>
          <button
            type="button"
            className="btn btn--icon"
            onClick={history.redo}
            disabled={!history.canRedo}
            title={history.redoLabel ? `Redo: ${history.redoLabel} (Ctrl+Shift+Z)` : 'Nothing to redo'}
            aria-label="Redo"
          >
            ↷
          </button>
        </span>
        <p className="admin-header__hint">
          Click a card to edit it. Drag cards to change their order.
        </p>
        <span className="admin-header__end">
          {progress && <span className="admin-header__status">{progress}</span>}
          <button
            type="button"
            className="btn btn--icon btn--help"
            onClick={() => setHelpOpen(true)}
            title="Help: what you can do here"
            aria-label="Help"
          >
            ?
          </button>
          <button
            type="button"
            className="btn btn--signout"
            onClick={logout}
            title={`Signed in as ${user.username}`}
            aria-label="Sign out"
          >
            <svg className="btn__icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5M15 8l4 4-4 4M19 12H9" />
            </svg>
            <span className="btn__label">Sign out</span>
          </button>
        </span>
        {error && (
          <p className="admin__error" role="alert">
            {error}{' '}
            <button type="button" className="btn btn--link" onClick={() => setError(null)}>
              Dismiss
            </button>
          </p>
        )}
      </header>

      {/* Вся зона сетки принимает drop — можно отпустить карточку и в промежутке между другими. */}
      <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => e.preventDefault()}>
        <ProjectGrid
          cards={ordered}
          animated
          renderCard={(card, node) => (
            <div
              className="admin-card"
              {...itemProps(card.id)}
              onClick={() => setOpenId(card.id)}
              role="button"
              tabIndex={0}
              aria-label={`Edit “${card.title}”`}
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
              New work
              <span className="card-placeholder__hint">main photo, GIF or video</span>
            </button>
          }
        />
      </div>
      <input ref={newFileRef} type="file" accept={ACCEPT} hidden onChange={createFromFile} />

      {helpOpen && <HelpModal onClose={() => setHelpOpen(false)} />}

      {open && (
        <CardModal
          key={open.id}
          card={open}
          isFirst={index === 0}
          isLast={index === cards.length - 1}
          actions={actions}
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
