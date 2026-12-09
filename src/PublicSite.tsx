import { useEffect, useState } from 'react'
import { api } from './api/client'
import { ConsentBanner } from './components/ConsentBanner'
import { Header } from './components/Header'
import { ProjectGrid } from './components/ProjectGrid'
import type { Card } from './types/card'

/** Ключ кеша в localStorage; при смене формата данных увеличь версию. */
const CACHE_KEY = 'sophie-roman:cards:v1'

function readCache(): Card[] | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    const data = raw ? JSON.parse(raw) : null
    return Array.isArray(data) ? data : null
  } catch {
    return null // приватный режим, повреждённые данные — просто грузим с сервера
  }
}

function writeCache(cards: Card[]) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(cards))
  } catch {
    /* нет места или запрещено — не страшно */
  }
}

/**
 * Работы показываются сразу из кеша прошлого визита, а свежий список подтягивается фоном.
 * Сам запрос тоже дешёвый: сервер отдаёт ETag, и если ничего не менялось, браузер получает 304.
 */
export function PublicSite() {
  const [cards, setCards] = useState<Card[] | null>(readCache)
  const [error, setError] = useState(false)

  useEffect(() => {
    api.cards().then(
      (fresh) => {
        setCards(fresh)
        writeCache(fresh)
      },
      // Есть кеш — молча показываем его; нет — сообщаем об ошибке.
      () => setError(true),
    )
  }, [])

  return (
    <>
      <Header />
      {/* Заголовок страницы для поисковиков и экранных дикторов; визуально его роль играет логотип. */}
      <h1 className="sr-only">Sophie Roman — artist: stained glass, installations, painting and drawings</h1>
      {error && !cards && <p className="status">Couldn’t load the works. Please refresh the page in a moment.</p>}
      {cards && <ProjectGrid cards={cards} />}
      <ConsentBanner />
    </>
  )
}
