export const INSTAGRAM_URL = 'https://www.instagram.com/sofyromann/'

/** Адрес API. На хостинге и локально (через прокси Vite) — /api на том же домене. */
export const API_URL = (import.meta.env.VITE_API_URL as string | undefined) ?? '/api'

/** Ссылка на загруженный файл: в базе хранится путь относительно API (uploads/...). */
export const mediaUrl = (path: string) =>
  // В демо-сборке пути уже полные (файлы из сборки или blob: загруженных в браузере).
  /^(https?:|blob:|data:|\/)/.test(path) ? path : `${API_URL}/${path}`

// Демо-сборка (`vite build --mode demo`) проверяется прямо как import.meta.env.MODE === 'demo':
// так Vite подставляет строку и вырезает демо-код из обычной сборки.

/** Вход в демо-админку (только для демо-сборки — настоящий сервер их не знает). */
export const DEMO_LOGIN = { username: 'demo', password: 'demo1234', resetCode: '123456' }
