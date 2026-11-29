import { useMemo, useRef, type ReactNode } from 'react'
import { useColumnCount } from '../hooks/useColumnCount'
import { useElementWidth } from '../hooks/useElementWidth'
import type { Card } from '../types/card'
import { aspectRatioOf } from '../utils/aspect'
import { ProjectCard } from './ProjectCard'

/** Промежуток между карточками, px (совпадает с --gap в index.css). */
const GAP = 6

interface Placed {
  key: string
  card: Card | null // null — footer
  x: number
  y: number
}

/**
 * Pinterest-сетка: каждая следующая карточка уходит в самую короткую колонку,
 * поэтому порядок читается слева направо, а колонки остаются ровными по высоте.
 *
 * Позиции считаются по пропорциям карточек, и все карточки лежат в одном контейнере
 * (absolute + transform). Поэтому при смене порядка элементы не пересоздаются,
 * а плавно переезжают — это нужно для живого превью при перетаскивании в админке.
 */
function layout(cards: Card[], columns: number, colWidth: number, withFooter: boolean) {
  const heights = new Array<number>(columns).fill(0)
  const placed: Placed[] = []
  const place = (key: string, card: Card | null, aspect: number) => {
    const col = heights.indexOf(Math.min(...heights))
    placed.push({ key, card, x: col * (colWidth + GAP), y: heights[col] })
    heights[col] += colWidth / aspect + GAP
  }
  for (const card of cards) place(String(card.id), card, aspectRatioOf(card))
  if (withFooter) place('footer', null, 1)
  return { placed, height: Math.max(0, Math.max(...heights) - GAP) }
}

interface Props {
  cards: Card[]
  /** Обёртка вокруг карточки — в админке добавляет клик и drag-and-drop. */
  renderCard?: (card: Card, node: ReactNode) => ReactNode
  footer?: ReactNode
  /** Плавно анимировать перестановки (админка). */
  animated?: boolean
}

export function ProjectGrid({ cards, renderCard, footer, animated = false }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const width = useElementWidth(ref)
  const columns = useColumnCount()
  const colWidth = width > 0 ? (width - GAP * (columns - 1)) / columns : 0

  const { placed, height } = useMemo(
    () => layout(cards, columns, colWidth, Boolean(footer)),
    [cards, columns, colWidth, footer],
  )

  return (
    <main className="grid">
      <div ref={ref} className={`grid__canvas${animated ? ' grid__canvas--animated' : ''}`} style={{ height }}>
        {colWidth > 0 &&
          placed.map(({ key, card, x, y }) => (
            <div
              key={key}
              className="grid__item"
              style={{ width: colWidth, transform: `translate(${x}px, ${y}px)` }}
            >
              {card === null ? footer : renderCard ? renderCard(card, <ProjectCard card={card} />) : <ProjectCard card={card} />}
            </div>
          ))}
      </div>
    </main>
  )
}
