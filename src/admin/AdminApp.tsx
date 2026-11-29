import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { api, errorMessage as message } from '../api/client'
import { ProjectGrid } from '../components/ProjectGrid'
import { HOME_PATH } from '../router'
import type { Card, Session } from '../types/card'
import { CardModal, type CardActions } from './CardModal'
import { LoginForm } from './LoginForm'
import { useDragOrder } from './useDragOrder'
import { useHistory } from './useHistory'
import { ACCEPT, useUploads } from './useUploads'
import './admin.css'

const NEW_TITLE = 'Новая работа'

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
  const newFileRef = useRef<HTMLInputElement>(null)
  // Актуальные карточки для отмены действий, записанных раньше.
  const cardsRef = useRef<Card[]>([])
  useEffect(() => {
    cardsRef.current = cards
  }, [cards])

  const onError = (e: unknown) => setError(message(e))

  const upsert = (card: Card) =>
    setCards((list) =>
      list.some((c) => c.id === card.id) ? list.map((c) => (c.id === card.id ? card : c)) : [...list, card],
    )

  const { items: uploads, busy, upload } = useUploads(upsert, onError)
  const history = useHistory(onError)

  useEffect(() => {
    api.me().then(setSession, onError)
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
      history.record({ label: 'порядок карточек', undo: () => applyOrder(before), redo: () => applyOrder(ids) })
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
        label: `текст «${fields.title}»`,
        undo: async () => upsert(await api.updateCard(card.id, before)),
        redo: async () => upsert(await api.updateCard(card.id, fields)),
      })
    },
    async reorderMedia(card, ids) {
      const before = card.secondary.map((m) => m.id)
      const apply = async (order: number[]) => {
        const fresh = cardsRef.current.find((c) => c.id === card.id)
        const current = fresh ? fresh.secondary.map((m) => m.id) : order
        upsert(await api.reorderMedia(card.id, normalize(order, current)))
      }
      upsert(await api.reorderMedia(card.id, ids))
      history.record({ label: `порядок фото «${card.title}»`, undo: () => apply(before), redo: () => apply(ids) })
    },
    async makeMain(card, mediaId) {
      const beforeMain = card.main?.id
      const beforeSecondary = card.secondary.map((m) => m.id)
      const after = await api.makeMain(mediaId)
      upsert(after)
      if (beforeMain === undefined) return // лицевой не было — откатывать нечего
      const afterSecondary = after.secondary.map((m) => m.id)
      const swap = async (main: number, secondary: number[]) => {
        await api.makeMain(main)
        upsert(await api.reorderMedia(card.id, secondary))
      }
      history.record({
        label: `лицевая «${card.title}»`,
        undo: () => swap(beforeMain, beforeSecondary),
        redo: () => swap(mediaId, afterSecondary),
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
        <span className="admin-header__history">
          <button
            type="button"
            className="btn btn--icon"
            onClick={history.undo}
            disabled={!history.canUndo}
            title={history.undoLabel ? `Отменить: ${history.undoLabel} (Ctrl+Z)` : 'Нечего отменять'}
            aria-label="Отменить"
          >
            ↶
          </button>
          <button
            type="button"
            className="btn btn--icon"
            onClick={history.redo}
            disabled={!history.canRedo}
            title={history.redoLabel ? `Повторить: ${history.redoLabel} (Ctrl+Shift+Z)` : 'Нечего повторять'}
            aria-label="Повторить"
          >
            ↷
          </button>
        </span>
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
      </div>
      <input ref={newFileRef} type="file" accept={ACCEPT} hidden onChange={createFromFile} />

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
