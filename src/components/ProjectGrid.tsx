import { useMemo } from 'react'
import { useColumnCount } from '../hooks/useColumnCount'
import type { Card } from '../types/card'
import { aspectRatioOf } from '../utils/aspect'
import { ProjectCard } from './ProjectCard'

/**
 * Pinterest-сетка: каждая следующая карточка уходит в самую короткую колонку,
 * поэтому порядок читается слева направо, а колонки остаются ровными по высоте.
 */
function distribute(cards: Card[], columns: number): Card[][] {
  const result: Card[][] = Array.from({ length: columns }, () => [])
  const heights = new Array<number>(columns).fill(0)
  for (const card of cards) {
    const shortest = heights.indexOf(Math.min(...heights))
    result[shortest].push(card)
    heights[shortest] += 1 / aspectRatioOf(card)
  }
  return result
}

export function ProjectGrid({ cards }: { cards: Card[] }) {
  const columns = useColumnCount()
  const layout = useMemo(() => distribute(cards, columns), [cards, columns])

  return (
    <main className="grid">
      {layout.map((column, i) => (
        <div className="grid__column" key={i}>
          {column.map((card) => (
            <ProjectCard key={card.id} card={card} />
          ))}
        </div>
      ))}
    </main>
  )
}
