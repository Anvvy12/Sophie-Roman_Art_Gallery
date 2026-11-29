import { mediaUrl } from '../config'
import type { Media } from '../types/card'

const BADGE: Record<Media['type'], string | null> = { image: null, gif: 'GIF', video: 'Видео' }

/** Превью файла в админке. */
export function Thumb({ media, className = 'thumb' }: { media: Media | null; className?: string }) {
  if (!media) return <div className={`${className} thumb--empty`}>нет фото</div>
  const src = mediaUrl(media.path)
  const badge = BADGE[media.type]
  return (
    <div className={className}>
      {media.type === 'video' ? (
        <video src={src} muted playsInline preload="metadata" />
      ) : (
        <img src={src} alt="" loading="lazy" />
      )}
      {badge && <span className="thumb__badge">{badge}</span>}
    </div>
  )
}
