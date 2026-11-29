import { lazy, Suspense, useSyncExternalStore } from 'react'
import { PublicSite } from './PublicSite'

// Админка грузится отдельным файлом — посетителям сайта её код не нужен.
const AdminApp = lazy(() => import('./admin/AdminApp'))

/** Адрес админки — /#/admin: работает на любом хостинге без настройки сервера. */
const subscribe = (cb: () => void) => {
  window.addEventListener('hashchange', cb)
  return () => window.removeEventListener('hashchange', cb)
}
const isAdminRoute = () => window.location.hash.startsWith('#/admin')

export default function App() {
  const admin = useSyncExternalStore(subscribe, isAdminRoute, () => false)
  if (!admin) return <PublicSite />
  return (
    <Suspense fallback={null}>
      <AdminApp />
    </Suspense>
  )
}
