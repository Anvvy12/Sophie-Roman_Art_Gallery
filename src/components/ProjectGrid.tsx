import { Fragment, useMemo, type ReactNode } from 'react'
import { useColumnCount } from '../hooks/useColumnCount'
import type { Card } from '../types/card'
import { aspectRatioOf } from '../utils/aspect'
import { ProjectCard } from './ProjectCard'

type Slot = { kind: 'card'; card: Card } | { kind: 'footer' }

/**
 * Pinterest-сетка: каждая следующая карточка уходит в самую короткую колонку,
 * поэтому порядок читается слева направо, а колонки остаются ровными по высоте.
 * footer (например, плейсхолдер новой карточки в админке) встаёт последним.
 */
function distribute(cards: Card[], columns: number, withFooter: boolean): Slot[][] {
  const result: Slot[][] = Array.from({ length: columns }, () => [])
  const heights = new Array<number>(columns).fill(0)
  const place = (slot: Slot, aspect: number) => {
    const shortest = heights.indexOf(Math.min(...heights))
    result[shortest].push(slot)
    heights[shortest] += 1 / aspect
  }
  for (const card of cards) place({ kind: 'card', card }, aspectRatioOf(card))
  if (withFooter) place({ kind: 'footer' }, 1)
  return result
}

interface Props {
  cards: Card[]
  /** Обёртка вокруг карточки — в админке добавляет выделение и drag-and-drop. */
  renderCard?: (card: Card, node: ReactNode) => ReactNode
  footer?: ReactNode
}

export function ProjectGrid({ cards, renderCard, footer }: Props) {
  const columns = useColumnCount()
  const layout = useMemo(() => distribute(cards, columns, Boolean(footer)), [cards, columns, footer])

  return (
    <main className="grid">
      {layout.map((column, i) => (
        <div className="grid__column" key={i}>
          {column.map((slot) => {
            if (slot.kind === 'footer') return <Fragment key="footer">{footer}</Fragment>
            const node = <ProjectCard card={slot.card} />
            return <Fragment key={slot.card.id}>{renderCard ? renderCard(slot.card, node) : node}</Fragment>
          })}
        </div>
      ))}
    </main>
  )
}
