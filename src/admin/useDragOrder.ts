import { useState, type DragEvent } from 'react'

/**
 * Перетаскивание элементов списка (HTML5 drag-and-drop).
 * Во время перетаскивания порядок меняется сразу (превью), а onCommit
 * вызывается один раз, когда элемент отпустили и порядок действительно изменился.
 */
export function useDragOrder<T extends { id: number }>(items: T[], onCommit: (ids: number[]) => void) {
  const [dragId, setDragId] = useState<number | null>(null)
  const [preview, setPreview] = useState<number[] | null>(null)

  const ids = preview ?? items.map((i) => i.id)
  const ordered = ids.map((id) => items.find((i) => i.id === id)).filter((i): i is T => Boolean(i))

  const itemProps = (id: number) => ({
    draggable: true,
    onDragStart: (e: DragEvent) => {
      e.dataTransfer.effectAllowed = 'move'
      setDragId(id)
      setPreview(items.map((i) => i.id))
    },
    onDragOver: (e: DragEvent) => {
      if (dragId === null) return
      e.preventDefault()
      if (dragId === id) return
      setPreview((current) => {
        const list = [...(current ?? ids)]
        const from = list.indexOf(dragId)
        const to = list.indexOf(id)
        list.splice(from, 1)
        list.splice(to, 0, dragId)
        return list
      })
    },
    onDrop: (e: DragEvent) => e.preventDefault(),
    onDragEnd: () => {
      const original = items.map((i) => i.id)
      if (preview && preview.join() !== original.join()) onCommit(preview)
      setDragId(null)
      setPreview(null)
    },
    'data-dragging': dragId === id || undefined,
  })

  /** Сдвиг кнопками ↑/↓ — для клавиатуры и телефонов, где drag-and-drop неудобен. */
  const move = (id: number, delta: -1 | 1) => {
    const list = items.map((i) => i.id)
    const from = list.indexOf(id)
    const to = from + delta
    if (to < 0 || to >= list.length) return
    list.splice(from, 1)
    list.splice(to, 0, id)
    onCommit(list)
  }

  return { ordered, itemProps, move }
}
