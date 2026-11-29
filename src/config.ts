export const INSTAGRAM_URL = 'https://www.instagram.com/sofyromann/'

/** Адрес API. На хостинге и локально (через прокси Vite) — /api на том же домене. */
export const API_URL = (import.meta.env.VITE_API_URL as string | undefined) ?? '/api'

/** Ссылка на загруженный файл: в базе хранится путь относительно API (uploads/...). */
export const mediaUrl = (path: string) => `${API_URL}/${path}`
