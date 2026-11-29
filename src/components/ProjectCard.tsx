import { useEffect, useRef, useState } from 'react'
import { useInView } from '../hooks/useInView'
import type { Card } from '../types/card'
import { aspectRatioOf } from '../utils/aspect'
import { MediaView } from './MediaView'

/** Сколько показывается каждый кадр ховер-галереи, мс. Видео — дольше. */
const IMAGE_DURATION = 800
const VIDEO_DURATION = 3000

const canHover = () => window.matchMedia('(hover: hover)').matches
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export function ProjectCard({ card }: { card: Card }) {
  const ref = useRef<HTMLElement>(null)
  const inView = useInView(ref)
  const [hovered, setHovered] = useState(false)
  const [step, setStep] = useState(0)

  const { main, secondary } = card
  const mainIsVideo = main?.type === 'video'

  // На телефонах ховера нет: листаем, пока карточка на экране (если основное — не видео).
  const active = canHover() ? hovered : inView && !mainIsVideo
  const cycling = active && secondary.length > 0 && !reducedMotion()

  // Кадр ховер-галереи: 0..secondary.length-1. Первый показывается сразу при наведении.
  const index = cycling ? step % secondary.length : -1
  const current = index >= 0 ? secondary[index] : null

  useEffect(() => {
    if (!cycling) return
    const duration = current?.type === 'video' ? VIDEO_DURATION : IMAGE_DURATION
    const id = window.setTimeout(() => setStep((s) => s + 1), duration)
    return () => window.clearTimeout(id)
  }, [cycling, step, current?.type])

  // Сбрасываем галерею, когда курсор ушёл.
  useEffect(() => {
    if (!cycling) return
    return () => setStep(0)
  }, [cycling])

  // Файлы галереи монтируем по мере листания: текущий и следующий.
  const mounted = cycling ? Math.min(step + 2, secondary.length) : 0
  const showMain = !cycling

  return (
    <article
      ref={ref}
      className="card"
      style={{ aspectRatio: aspectRatioOf(card) }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {main && (
        <MediaView media={main} visible={showMain} playing={mainIsVideo && inView && showMain} alt={card.title} />
      )}
      {secondary.slice(0, mounted).map((media, i) => (
        <MediaView key={media.id} media={media} visible={i === index} playing={i === index} />
      ))}
      <div className="card__caption">
        <h2 className="card__title">{card.title}</h2>
        {card.location && <p className="card__location">{card.location}</p>}
        {card.description && <p className="card__subtitle">{card.description}</p>}
      </div>
    </article>
  )
}
