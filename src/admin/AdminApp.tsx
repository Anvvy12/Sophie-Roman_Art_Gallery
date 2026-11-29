import { useEffect, useState } from 'react'
import { api, errorMessage as message } from '../api/client'
import type { Card, Session } from '../types/card'
import { CardEditor } from './CardEditor'
import { CardList } from './CardList'
import { LoginForm } from './LoginForm'
import './admin.css'

type Selection = number | 'new' | null

export default function AdminApp() {
  const [session, setSession] = useState<Session | null>(null)
  const [cards, setCards] = useState<Card[]>([])
  const [selected, setSelected] = useState<Selection>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api.me().then(setSession, (e) => setError(message(e)))
  }, [])

  const user = session?.user
  useEffect(() => {
    if (user) api.cards().then(setCards, (e) => setError(message(e)))
  }, [user])

  if (!session) {
    return <div className="admin admin--center">{error ?? 'Загрузка…'}</div>
  }
  if (!user) {
    return <LoginForm onLogin={setSession} />
  }

  const upsert = (card: Card) => {
    setCards((list) => {
      const exists = list.some((c) => c.id === card.id)
      // Новая карточка на сервере встаёт первой — так же и в списке.
      return exists ? list.map((c) => (c.id === card.id ? card : c)) : [card, ...list]
    })
    setSelected(card.id)
  }

  const reorder = async (ids: number[]) => {
    const previous = cards
    setCards(ids.map((id) => cards.find((c) => c.id === id)!))
    try {
      setCards(await api.reorderCards(ids))
    } catch (e) {
      setCards(previous)
      setError(message(e))
    }
  }

  const logout = async () => {
    await api.logout().catch(() => {})
    setSession({ user: null, csrfToken: null })
    setCards([])
    setSelected(null)
  }

  const current = typeof selected === 'number' ? (cards.find((c) => c.id === selected) ?? null) : null

  return (
    <div className="admin">
      <header className="admin__bar">
        <strong>Sophie Roman · админка</strong>
        <a href="#" className="admin__link">
          Открыть сайт
        </a>
        <span className="admin__user">{user.username}</span>
        <button type="button" className="btn" onClick={logout}>
          Выйти
        </button>
      </header>

      {error && (
        <p className="admin__error" role="alert">
          {error}{' '}
          <button type="button" className="btn btn--link" onClick={() => setError(null)}>
            Закрыть
          </button>
        </p>
      )}

      <div className="admin__layout">
        <aside className="admin__sidebar">
          <button type="button" className="btn btn--primary btn--wide" onClick={() => setSelected('new')}>
            + Новая карточка
          </button>
          <CardList cards={cards} selectedId={current?.id ?? null} onSelect={setSelected} onReorder={reorder} />
        </aside>

        <main className="admin__main">
          {selected === 'new' && (
            <CardEditor key="new" card={null} onSaved={upsert} onError={(e) => setError(message(e))} />
          )}
          {current && (
            <CardEditor
              key={current.id}
              card={current}
              onSaved={upsert}
              onDeleted={(id) => {
                setCards((list) => list.filter((c) => c.id !== id))
                setSelected(null)
              }}
              onError={(e) => setError(message(e))}
            />
          )}
          {selected === null && (
            <p className="admin__hint">
              Выбери карточку слева или создай новую. Порядок карточек на сайте меняется перетаскиванием списка.
            </p>
          )}
        </main>
      </div>
    </div>
  )
}
