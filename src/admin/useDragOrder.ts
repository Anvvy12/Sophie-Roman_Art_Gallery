import { useRef, useState, type DragEvent } from 'react'

/**
 * После перестановки карточки плавно переезжают; пока они едут, под курсором
 * оказываются другие элементы. Новые перестановки в это время не делаем,
 * иначе карточки разного размера начинают меняться местами туда-обратно.
 */
const SETTLE_MS = 300

/**
 * Перетаскивание элементов (HTML5 drag-and-drop) с живым превью:
 * порядок меняется прямо во время перетаскивания, а onCommit вызывается один раз,
 * когда элемент отпустили и порядок действительно изменился.
 * Элементы должны оставаться теми же DOM-узлами при перестановке (общий родитель).
 */
export function useDragOrder<T extends { id: number }>(items: T[], onCommit: (ids: number[]) => void) {
  const [dragId, setDragId] = useState<number | null>(null)
  const [preview, setPreviewState] = useState<number[] | null>(null)
  // Дублируем превью в ref: drop и dragend могут прийти до перерисовки.
  const previewRef = useRef<number[] | null>(null)
  const lastMove = useRef({ target: -1, at: 0 })

  const original = items.map((i) => i.id)
  const ids = preview ?? original
  const ordered = ids.map((id) => items.find((i) => i.id === id)).filter((i): i is T => Boolean(i))

  const setPreview = (next: number[] | null) => {
    previewRef.current = next
    setPreviewState(next)
  }

  const finish = (commit: boolean) => {
    const next = previewRef.current
    if (next === null) return // уже завершили (drop, а следом dragend)
    if (commit && next.join() !== original.join()) onCommit(next)
    setDragId(null)
    setPreview(null)
    lastMove.current = { target: -1, at: 0 }
  }

  const itemProps = (id: number) => ({
    draggable: true,
    onDragStart: (e: DragEvent) => {
      e.dataTransfer.effectAllowed = 'move'
      e.dataTransfer.setData('text/plain', String(id)) // без данных Firefox не начинает drag
      setDragId(id)
      setPreview(original)
    },
    onDragOver: (e: DragEvent) => {
      if (dragId === null) return
      e.preventDefault()
      e.dataTransfer.dropEffect = 'move'
      if (dragId === id) return
      const now = Date.now()
      const last = lastMove.current
      if (now - last.at < SETTLE_MS || (last.target === id && now - last.at < SETTLE_MS * 2)) return
      const list = [...(previewRef.current ?? original)]
      const to = list.indexOf(id)
      list.splice(list.indexOf(dragId), 1)
      list.splice(to, 0, dragId)
      setPreview(list)
      lastMove.current = { target: id, at: now }
    },
    onDrop: (e: DragEvent) => {
      e.preventDefault()
      finish(true)
    },
    // Отпустили в зоне сетки — сохраняем то, что видно в превью.
    // Esc или отпускание за пределами окна дают dropEffect = none — возвращаем как было.
    onDragEnd: (e: DragEvent) => finish(e.dataTransfer.dropEffect !== 'none'),
    'data-dragging': dragId === id || undefined,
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

  return { ordered, itemProps, move, dragging: dragId !== null }
}
