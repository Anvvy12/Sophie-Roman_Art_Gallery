import { API_URL } from '../config'
import type { Card, Session } from '../types/card'

export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/** Текст ошибки для показа пользователю. */
export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) return e.message
  return 'Something went wrong, please try again'
}

/** CSRF-токен из ответа login / me — нужен для всех изменяющих запросов. */
let csrfToken: string | null = null

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (csrfToken && method !== 'GET') headers['X-CSRF-Token'] = csrfToken

  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers,
    credentials: 'include',
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(res.status, data.error ?? `Error ${res.status}`)
  return data as T
}

function remember(session: Session): Session {
  csrfToken = session.csrfToken
  return session
}

export const api = {
  cards: () => request<Card[]>('GET', '/cards'),

  /** Настройки входа: ключ капчи, демо-режим и подсказка (из config.php на сервере). */
  authConfig: () =>
    request<{
      recaptchaSiteKey: string | null
      demo: boolean
      loginHint: string
      setup: { db: boolean; admin: boolean }
    }>('GET', '/auth/config'),
  /** Мастер первой настройки на хостинге. */
  setupDb: (password: string) => request<void>('POST', '/setup/db', { password }),
  setupAdmin: (fields: { username: string; password: string; email: string }) =>
    request<void>('POST', '/setup', fields),
  me: async () => remember(await request<Session>('GET', '/auth/me')),
  login: async (username: string, password: string, captcha: string) =>
    remember(await request<Session>('POST', '/auth/login', { username, password, captcha })),
  forgotPassword: (login: string, captcha: string) =>
    request<{ message: string }>('POST', '/auth/forgot', { login, captcha }),
  resetPassword: (login: string, code: string, password: string) =>
    request('POST', '/auth/reset', { login, code, password }),
  logout: async () => {
    await request('POST', '/auth/logout')
    csrfToken = null
  },

  createCard: (fields: Pick<Card, 'title' | 'location' | 'description'>) =>
    request<Card>('POST', '/cards', fields),
  updateCard: (id: number, fields: Partial<Pick<Card, 'title' | 'location' | 'description'>>) =>
    request<Card>('PATCH', `/cards/${id}`, fields),
  deleteCard: (id: number) => request('DELETE', `/cards/${id}`),
  reorderCards: (ids: number[]) => request<Card[]>('PUT', '/cards/order', { ids }),

  reorderMedia: (cardId: number, ids: number[]) =>
    request<Card>('PUT', `/cards/${cardId}/media/order`, { ids }),
  makeMain: (mediaId: number) => request<Card>('POST', `/media/${mediaId}/main`),
  deleteMedia: (mediaId: number) => request<Card>('DELETE', `/media/${mediaId}`),

  /** Загрузка файла с прогрессом (fetch не умеет отдавать прогресс отправки). */
  uploadMedia(
    cardId: number,
    file: File,
    role: 'main' | 'secondary',
    onProgress?: (fraction: number) => void,
  ): Promise<Card> {
    return new Promise((resolve, reject) => {
      readVideoSize(file).then((size) => {
        const form = new FormData()
        form.append('file', file)
        form.append('role', role)
        if (size) {
          form.append('width', String(size.width))
          form.append('height', String(size.height))
        }
        const xhr = new XMLHttpRequest()
        xhr.open('POST', `${API_URL}/cards/${cardId}/media`)
        xhr.withCredentials = true
        if (csrfToken) xhr.setRequestHeader('X-CSRF-Token', csrfToken)
        xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total)
        xhr.onload = () => {
          let data: { error?: string } = {}
          try {
            data = JSON.parse(xhr.responseText)
          } catch {
            /* не JSON — например, лимит размера на сервере */
          }
          if (xhr.status >= 200 && xhr.status < 300) resolve(data as Card)
          else reject(new ApiError(xhr.status, data.error ?? `Upload failed (${xhr.status})`))
        }
        xhr.onerror = () => reject(new ApiError(0, 'Network error — check your connection'))
        xhr.send(form)
      })
    })
  },
}

/** Размеры видео читаем в браузере — серверу на shared-хостинге нечем их узнать. */
function readVideoSize(file: File): Promise<{ width: number; height: number } | null> {
  if (!file.type.startsWith('video/')) return Promise.resolve(null)
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const video = document.createElement('video')
    video.preload = 'metadata'
    const done = (size: { width: number; height: number } | null) => {
      URL.revokeObjectURL(url)
      resolve(size)
    }
    video.onloadedmetadata = () => done({ width: video.videoWidth, height: video.videoHeight })
    video.onerror = () => done(null)
    video.src = url
  })
}
