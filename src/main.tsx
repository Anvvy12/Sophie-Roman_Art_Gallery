import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

async function start() {
  // Условие именно через import.meta.env.MODE: Vite подставляет строку, и в обычной
  // сборке эта ветка (с динамическим импортом демо и всех фото) вырезается целиком.
  if (import.meta.env.MODE === 'demo') {
    // Демо на GitHub Pages: прямые ссылки (например, /demo/admin) приходят через 404.html
    // как ?p=admin — возвращаем нормальный адрес.
    const params = new URLSearchParams(location.search)
    const path = params.get('p')
    if (path !== null) {
      params.delete('p')
      const rest = params.toString()
      history.replaceState(null, '', import.meta.env.BASE_URL + path + (rest ? `?${rest}` : '') + location.hash)
    }
    // Отдельный файл: в обычную сборку для хостинга демо-код и фото не попадают.
    const { installDemoApi } = await import('./api/demo')
    installDemoApi()
  }

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}

start()
