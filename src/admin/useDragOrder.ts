import { useState, type DragEvent } from 'react'

interface Options {
  /**
   * true — порядок меняется прямо во время перетаскивания (для простых списков).
   * false — порядок стоит на месте, подсвечивается место вставки, а применяется на drop.
   * В masonry-сетке нужен false: при живом превью карточка переезжает в другую колонку,
   * React пересоздаёт её DOM-узел, и dragend до него уже не доходит.
   */
  live?: boolean
}

/** Перетаскивание элементов (HTML5 drag-and-drop) с сохранением нового порядка через onCommit. */
export function useDragOrder<T extends { id: number }>(
  items: T[],
  onCommit: (ids: number[]) => void,
  { live = true }: Options = {},
) {
  const [dragId, setDragId] = useState<number | null>(null)
  const [overId, setOverId] = useState<number | null>(null)
  const [preview, setPreview] = useState<number[] | null>(null)

  const original = items.map((i) => i.id)
  const ids = preview ?? original
  const ordered = ids.map((id) => items.find((i) => i.id === id)).filter((i): i is T => Boolean(i))

  /** Порядок, если перетаскиваемый элемент поставить на место target. */
  const moved = (list: number[], dragged: number, target: number) => {
    const next = [...list]
    next.splice(next.indexOf(dragged), 1)
    next.splice(list.indexOf(target), 0, dragged)
    return next
  }

  const reset = () => {
    setDragId(null)
    setOverId(null)
    setPreview(null)
  }

  const commit = (next: number[]) => {
    if (next.join() !== original.join()) onCommit(next)
  }

  const itemProps = (id: number) => ({
    draggable: true,
    onDragStart: (e: DragEvent) => {
      e.dataTransfer.effectAllowed = 'move'
      e.dataTransfer.setData('text/plain', String(id)) // без данных Firefox не начинает drag
      setDragId(id)
    },
    onDragOver: (e: DragEvent) => {
      if (dragId === null) return
      e.preventDefault()
      e.dataTransfer.dropEffect = 'move'
      if (live) {
        if (dragId !== id) setPreview((current) => moved(current ?? original, dragId, id))
      } else if (overId !== id) {
        setOverId(id)
      }
    },
    onDragLeave: () => {
      if (!live && overId === id) setOverId(null)
    },
    onDrop: (e: DragEvent) => {
      e.preventDefault()
      if (dragId === null) return
      commit(live ? (preview ?? original) : dragId === id ? original : moved(original, dragId, id))
      reset()
    },
    onDragEnd: () => {
      // Отпустили мимо элементов: в live-режиме сохраняем то, что видно, иначе отменяем.
      if (live && preview) commit(preview)
      reset()
    },
    'data-dragging': dragId === id || undefined,
    'data-drop-target': (!live && dragId !== null && overId === id && dragId !== id) || undefined,
  })

  /** Сдвиг кнопками — для клавиатуры и телефонов, где drag-and-drop не работает. */
  const move = (id: number, delta: -1 | 1) => {
    const list = [...original]
    const from = list.indexOf(id)
    const to = from + delta
    if (to < 0 || to >= list.length) return
    list.splice(from, 1)
    list.splice(to, 0, id)
    onCommit(list)
  }

  return { ordered, itemProps, move }
}
