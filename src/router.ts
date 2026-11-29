import { useSyncExternalStore } from 'react'

/**
 * Минимальный роутинг на History API — маршрутов всего два (/ и /admin),
 * библиотека не нужна. На хостинге прямые ссылки отдаёт public/.htaccess.
 */
const subscribe = (cb: () => void) => {
  window.addEventListener('popstate', cb)
  return () => window.removeEventListener('popstate', cb)
}

const base = import.meta.env.BASE_URL.replace(/\/$/, '')

/** Путь без base: '/', '/admin', ... */
export function usePath(): string {
  return useSyncExternalStore(
    subscribe,
    () => window.location.pathname.slice(base.length) || '/',
    () => '/',
  )
}

export const ADMIN_PATH = `${base}/admin`
export const HOME_PATH = `${base}/`

/** Переход без перезагрузки страницы (сессия и состояние админки сохраняются). */
export function navigate(to: string) {
  history.pushState(null, '', to)
  window.dispatchEvent(new PopStateEvent('popstate'))
  window.scrollTo(0, 0)
}
