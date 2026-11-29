import { useEffect, useState } from 'react'
import { api } from './api/client'
import { Header } from './components/Header'
import { ProjectGrid } from './components/ProjectGrid'
import { ADMIN_PATH } from './router'
import { Link } from './components/Link'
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
      {error && <p className="status">Couldn’t load the works. Please refresh the page in a moment.</p>}
      {cards && <ProjectGrid cards={cards} />}
      {import.meta.env.MODE === 'demo' && (
        <Link className="demo-pill" href={ADMIN_PATH}>
          Demo · Open admin →
        </Link>
      )}
    </>
  )
}
