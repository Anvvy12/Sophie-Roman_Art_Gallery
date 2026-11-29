import { useEffect, useRef, useState, type DragEvent, type MouseEvent, type TouchEvent } from 'react'

/**
 * После перестановки карточки плавно переезжают; пока они едут, под курсором
 * оказываются другие элементы. Новые перестановки в это время не делаем,
 * иначе карточки разного размера начинают меняться местами туда-обратно.
 */
const SETTLE_MS = 300
/** Сколько держать палец, чтобы начать перетаскивание (короче — это обычная прокрутка). */
const LONG_PRESS_MS = 350
/** Сдвиг пальца до long-press, после которого считаем жест прокруткой. */
const MOVE_TOLERANCE = 10
/** Зона у края экрана, где при перетаскивании страница сама прокручивается. */
const EDGE = 80

/**
 * Перетаскивание элементов с живым превью: порядок меняется прямо во время
 * перетаскивания, а onCommit вызывается один раз, когда элемент отпустили.
 *  - мышь — HTML5 drag-and-drop;
 *  - тач — долгое нажатие, затем ведём пальцем (HTML5 DnD на телефонах не работает).
 * Элементы должны оставаться теми же DOM-узлами при перестановке (общий родитель).
 */
export function useDragOrder<T extends { id: number }>(items: T[], onCommit: (ids: number[]) => void) {
  const [dragId, setDragIdState] = useState<number | null>(null)
  const [preview, setPreviewState] = useState<number[] | null>(null)
  // Дублируем состояние в ref: события приходят чаще перерисовок, а глобальные
  // тач-обработчики не должны видеть устаревшие значения.
  const dragIdRef = useRef<number | null>(null)
  const previewRef = useRef<number[] | null>(null)
  const lastMove = useRef({ target: -1, at: 0 })
  const suppressClick = useRef(false)

  const original = items.map((i) => i.id)
  const ids = preview ?? original
  const ordered = ids.map((id) => items.find((i) => i.id === id)).filter((i): i is T => Boolean(i))

  const setDragId = (id: number | null) => {
    dragIdRef.current = id
    setDragIdState(id)
  }
  const setPreview = (next: number[] | null) => {
    previewRef.current = next
    setPreviewState(next)
  }

  const start = (id: number) => {
    setDragId(id)
    setPreview(original)
  }

  /** Поставить перетаскиваемый элемент на место target (с защитой от «дрожания»). */
  const moveOver = (target: number) => {
    const dragged = dragIdRef.current
    if (dragged === null || dragged === target) return
    const now = Date.now()
    const last = lastMove.current
    if (now - last.at < SETTLE_MS || (last.target === target && now - last.at < SETTLE_MS * 2)) return
    const list = [...(previewRef.current ?? original)]
    const to = list.indexOf(target)
    if (to === -1) return
    list.splice(list.indexOf(dragged), 1)
    list.splice(to, 0, dragged)
    setPreview(list)
    lastMove.current = { target, at: now }
  }

  const finish = (commit: boolean) => {
    const next = previewRef.current
    if (next === null) return // уже завершили (drop, а следом dragend)
    if (commit && next.join() !== original.join()) onCommit(next)
    setDragId(null)
    setPreview(null)
    lastMove.current = { target: -1, at: 0 }
  }

  // ---------- Тач: long-press + ведение пальцем ----------

  const touch = useRef<{ x: number; y: number; timer: number; active: boolean } | null>(null)
  // Свежие обработчики для глобальных слушателей (иначе там застрянут старые замыкания).
  const handlers = useRef({ moveOver, finish })
  useEffect(() => {
    handlers.current = { moveOver, finish }
  })

  useEffect(() => {
    let frame = 0
    let fingerY = 0

    // Автопрокрутка, пока палец держат у верхнего или нижнего края.
    const autoscroll = () => {
      if (!touch.current?.active) return
      const speed = fingerY < EDGE ? -(EDGE - fingerY) / 4 : fingerY > innerHeight - EDGE ? (fingerY - innerHeight + EDGE) / 4 : 0
      if (speed) window.scrollBy(0, speed)
      frame = requestAnimationFrame(autoscroll)
    }

    const onMove = (e: globalThis.TouchEvent) => {
      const state = touch.current
      if (!state) return
      const t = e.touches[0]
      if (!state.active) {
        if (Math.hypot(t.clientX - state.x, t.clientY - state.y) > MOVE_TOLERANCE) {
          clearTimeout(state.timer) // это прокрутка, а не перетаскивание
          touch.current = null
        }
        return
      }
      e.preventDefault() // во время перетаскивания страница не скроллится пальцем
      fingerY = t.clientY
      if (!frame) frame = requestAnimationFrame(autoscroll)
      const over = document.elementFromPoint(t.clientX, t.clientY)?.closest<HTMLElement>('[data-drag-id]')
      if (over) handlers.current.moveOver(Number(over.dataset.dragId))
    }

    const onEnd = (e: globalThis.TouchEvent) => {
      const state = touch.current
      if (!state) return
      clearTimeout(state.timer)
      touch.current = null
      cancelAnimationFrame(frame)
      frame = 0
      if (state.active) {
        handlers.current.finish(e.type === 'touchend')
        // После перетаскивания браузер пришлёт click — он не должен открывать карточку.
        suppressClick.current = true
        setTimeout(() => (suppressClick.current = false), 400)
      }
    }

    document.addEventListener('touchmove', onMove, { passive: false })
    document.addEventListener('touchend', onEnd)
    document.addEventListener('touchcancel', onEnd)
    return () => {
      document.removeEventListener('touchmove', onMove)
      document.removeEventListener('touchend', onEnd)
      document.removeEventListener('touchcancel', onEnd)
      cancelAnimationFrame(frame)
    }
  }, [])

  const itemProps = (id: number) => ({
    'data-drag-id': id,
    // HTML5 DnD — только для мыши; на тач-экранах он конфликтует с long-press.
    draggable: !isTouchDevice(),
    onDragStart: (e: DragEvent) => {
      e.dataTransfer.effectAllowed = 'move'
      e.dataTransfer.setData('text/plain', String(id)) // без данных Firefox не начинает drag
      start(id)
    },
    onDragOver: (e: DragEvent) => {
      if (dragIdRef.current === null) return
      e.preventDefault()
      e.dataTransfer.dropEffect = 'move'
      moveOver(id)
    },
    onDrop: (e: DragEvent) => {
      e.preventDefault()
      finish(true)
    },
    // Отпустили в зоне сетки — сохраняем то, что видно в превью.
    // Esc или отпускание за пределами окна дают dropEffect = none — возвращаем как было.
    onDragEnd: (e: DragEvent) => finish(e.dataTransfer.dropEffect !== 'none'),
    onTouchStart: (e: TouchEvent) => {
      if (e.touches.length !== 1) return
      const t = e.touches[0]
      const timer = window.setTimeout(() => {
        if (!touch.current) return
        touch.current.active = true
        start(id)
        navigator.vibrate?.(15)
      }, LONG_PRESS_MS)
      touch.current = { x: t.clientX, y: t.clientY, timer, active: false }
    },
    onClickCapture: (e: MouseEvent) => {
      if (suppressClick.current) {
        e.preventDefault()
        e.stopPropagation()
      }
    },
    // Долгое нажатие на телефоне иначе открывает системное меню картинки.
    onContextMenu: (e: MouseEvent) => {
      if (touch.current || dragIdRef.current !== null) e.preventDefault()
    },
    'data-dragging': dragId === id || undefined,
  })

  /** Сдвиг кнопками — запасной вариант (клавиатура, специальные возможности). */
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

const isTouchDevice = () => window.matchMedia('(pointer: coarse)').matches
