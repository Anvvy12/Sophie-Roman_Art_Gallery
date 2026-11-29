import type { Card } from '../types/card'

/** Пропорции карточки (ширина / высота) по основному медиа. */
export function aspectRatioOf(card: Card): number {
  const { width, height } = card.main ?? {}
  const natural = width && height ? width / height : 1
  // Слишком вытянутые обложки сжимаем, чтобы сетка оставалась ровной.
  return Math.min(Math.max(natural, 0.65), 1.6)
}
