export const INSTAGRAM_URL = 'https://www.instagram.com/sofyromann/'

/** Адрес API. На хостинге и локально (через прокси Vite) — /api на том же домене. */
export const API_URL = (import.meta.env.VITE_API_URL as string | undefined) ?? '/api'

/** Ссылка на загруженный файл: в базе хранится путь относительно API (uploads/...). */
/** Ссылка на файл; blob: — превью ещё не загруженного файла в админке. */
export const mediaUrl = (path: string) => (path.startsWith('blob:') ? path : `${API_URL}/${path}`)

/** Логотип-подпись «Roman» (public/logo.png, чёрный на прозрачном). */
export const LOGO_URL = `${import.meta.env.BASE_URL}logo.png`
