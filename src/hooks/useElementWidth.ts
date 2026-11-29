import { useLayoutEffect, useState, type RefObject } from 'react'

/** Ширина содержимого элемента (без padding), обновляется при ресайзе. */
export function useElementWidth(ref: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    // Сразу меряем сами: ResizeObserver в фоновой вкладке может сработать с задержкой.
    setWidth(el.clientWidth)
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(el)
    return () => observer.disconnect()
  }, [ref])

  return width
}
