import { useEffect, useState } from 'react'
import { api } from './api/client'
import { Header } from './components/Header'
import { ProjectGrid } from './components/ProjectGrid'
import type { Card } from './types/card'

export function PublicSite() {
  const [cards, setCards] = useState<Card[] | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    api.cards().then(setCards, () => setError(true))
  }, [])

  return (
    <>
      <Header />
      {error && <p className="status">Не удалось загрузить работы. Обнови страницу чуть позже.</p>}
      {cards && <ProjectGrid cards={cards} />}
    </>
  )
}
