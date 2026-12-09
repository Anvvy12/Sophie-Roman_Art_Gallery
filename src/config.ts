export const INSTAGRAM_URL = 'https://www.instagram.com/sofyromann/'

/** Адрес API. На хостинге и локально (через прокси Vite) — /api на том же домене. */
export const API_URL = (import.meta.env.VITE_API_URL as string | undefined) ?? '/api'

/** Ссылка на загруженный файл (в базе путь относительно API: uploads/...); blob: — превью ещё не загруженного файла в админке. */
export const mediaUrl = (path: string) => (path.startsWith('blob:') ? path : `${API_URL}/${path}`)

/**
 * Google Analytics 4: «Идентификатор потока» вида G-XXXXXXXXXX
 * (analytics.google.com → Администратор → Потоки данных). Пусто — аналитика выключена.
 * Работает только на roman-sophie-artist.art, демо и локальная версия не считаются.
 */
export const GA_MEASUREMENT_ID = 'G-P18DLNB2PV'
