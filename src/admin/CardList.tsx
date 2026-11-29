import type { Card } from '../types/card'
import { Thumb } from './Thumb'
import { useDragOrder } from './useDragOrder'

interface Props {
  cards: Card[]
  selectedId: number | null
  onSelect: (id: number) => void
  onReorder: (ids: number[]) => void
}

export function CardList({ cards, selectedId, onSelect, onReorder }: Props) {
  const { ordered, itemProps, move } = useDragOrder(cards, onReorder)

  if (cards.length === 0) return <p className="admin__hint">Карточек пока нет.</p>

  return (
    <ol className="card-list" aria-label="Карточки в порядке показа на сайте">
      {ordered.map((card, i) => (
        <li
          key={card.id}
          className={`card-list__item${card.id === selectedId ? ' is-selected' : ''}`}
          {...itemProps(card.id)}
        >
          <span className="card-list__handle" aria-hidden="true" title="Перетащи, чтобы поменять порядок">
            ⋮⋮
          </span>
          <button type="button" className="card-list__select" onClick={() => onSelect(card.id)}>
            <Thumb media={card.main} className="thumb thumb--small" />
            <span className="card-list__text">
              <span className="card-list__title">{card.title}</span>
              {card.location && <span className="card-list__meta">{card.location}</span>}
            </span>
          </button>
          <span className="card-list__arrows">
            <button
              type="button"
              className="btn btn--icon"
              onClick={() => move(card.id, -1)}
              disabled={i === 0}
              aria-label={`Поднять «${card.title}»`}
            >
              ↑
            </button>
            <button
              type="button"
              className="btn btn--icon"
              onClick={() => move(card.id, 1)}
              disabled={i === ordered.length - 1}
              aria-label={`Опустить «${card.title}»`}
            >
              ↓
            </button>
          </span>
        </li>
      ))}
    </ol>
  )
}
