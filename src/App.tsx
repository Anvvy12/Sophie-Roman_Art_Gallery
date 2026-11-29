import { lazy, Suspense } from 'react'
import { PublicSite } from './PublicSite'
import { usePath } from './router'

// Админка грузится отдельным файлом — посетителям сайта её код не нужен.
const AdminApp = lazy(() => import('./admin/AdminApp'))

export default function App() {
  const path = usePath()
  const isAdmin = path === '/admin' || path.startsWith('/admin/')
  if (!isAdmin) return <PublicSite />
  return (
    <Suspense fallback={null}>
      <AdminApp />
    </Suspense>
  )
}
