import { useEffect, useRef } from 'react'
import { mediaUrl } from '../config'
import type { Media } from '../types/card'

interface Props {
  media: Media
  visible: boolean
  /** Для видео: играть сейчас или стоять на паузе. */
  playing?: boolean
  alt?: string
  className?: string
}

/** Фото, GIF или видео, наложенные друг на друга в карточке. */
export function MediaView({ media, visible, playing = false, alt = '', className = 'card__media' }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    const el = videoRef.current
    if (!el) return
    if (playing) el.play().catch(() => {})
    else el.pause()
  }, [playing])

  const style = { opacity: visible ? 1 : 0 }
  const src = mediaUrl(media.path)

  if (media.type === 'video') {
    return (
      <video
        ref={videoRef}
        className={className}
        style={style}
        src={src}
        muted
        loop
        playsInline
        preload="metadata"
      />
    )
  }
  return <img className={className} style={style} src={src} alt={alt} loading="lazy" decoding="async" />
}
