import { useEffect, useRef, useState } from 'react'
import { useInView } from '../hooks/useInView'
import type { Card, Media } from '../types/card'
import { aspectRatioOf } from '../utils/aspect'
import { MediaView } from './MediaView'

/** Сколько показывается каждый кадр галереи, мс. Видео — дольше, главное фото на телефоне — тоже. */
const IMAGE_DURATION = 800
const VIDEO_DURATION = 3000
const MAIN_DURATION = 2000

const canHover = () => window.matchMedia('(hover: hover)').matches
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export function ProjectCard({ card }: { card: Card }) {
  const ref = useRef<HTMLElement>(null)
  const inView = useInView(ref)
  const [hovered, setHovered] = useState(false)
  const [step, setStep] = useState(0)

  const { main, secondary } = card
  const mainIsVideo = main?.type === 'video'
  const touch = !canHover()

  // Компьютер: главное по умолчанию, при наведении листаются дополнительные.
  // Телефон (ховера нет): пока карточка на экране, по кругу «главное → дополнительные → главное».
  // Если главное — видео, на телефоне не листаем: видео играет само.
  const frames: Media[] = touch ? [...(main ? [main] : []), ...secondary] : secondary
  const active = touch ? inView && !mainIsVideo : hovered
  const cycling = active && secondary.length > 0 && !reducedMotion()

  const index = cycling ? step % frames.length : -1
  const current = index >= 0 ? frames[index] : null

  useEffect(() => {
    if (!cycling) return
    const duration =
      current === main ? MAIN_DURATION : current?.type === 'video' ? VIDEO_DURATION : IMAGE_DURATION
    const id = window.setTimeout(() => setStep((s) => s + 1), duration)
    return () => window.clearTimeout(id)
  }, [cycling, step, current, main])

  // Сбрасываем галерею, когда курсор ушёл / карточка ушла с экрана.
  useEffect(() => {
    if (!cycling) return
    return () => setStep(0)
  }, [cycling])

  // Файлы галереи монтируем по мере листания: текущий и следующий.
  const mounted = cycling ? Math.min(step + 2, secondary.length) : 0
  const showMain = !cycling || current === main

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
      {secondary.slice(0, mounted).map((media) => (
        <MediaView key={media.id} media={media} visible={current === media} playing={current === media} />
      ))}
      <div className="card__caption">
        <h2 className="card__title">{card.title}</h2>
        {card.location && <p className="card__location">{card.location}</p>}
        {card.description && <p className="card__subtitle">{card.description}</p>}
      </div>
    </article>
  )
}
