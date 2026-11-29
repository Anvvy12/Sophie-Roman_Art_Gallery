export type MediaType = 'image' | 'gif' | 'video'

export interface Media {
  id: number
  type: MediaType
  /** Путь относительно API, превращается в ссылку через mediaUrl(). */
  path: string
  width: number | null
  height: number | null
}

export interface Card {
  id: number
  title: string
  /** Где проходил проект — вторая строка подписи. */
  location: string
  description: string
  /** Показывается по умолчанию; видео играет само, когда карточка на экране. */
  main: Media | null
  /** Показываются по очереди при ховере. */
  secondary: Media[]
}

export interface Session {
  user: { id: number; username: string } | null
  csrfToken: string | null
}
