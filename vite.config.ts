import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

/**
 * Content-Security-Policy сайта. На хостинге её ставит public/.htaccess —
 * держи строки одинаковыми. Локально проверяется на собранном сайте:
 * npm run build && npm run preview (dev-сервер Vite с CSP несовместим — он вставляет inline-скрипты).
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self' https://www.google.com/recaptcha/ https://www.gstatic.com/recaptcha/",
  'frame-src https://www.google.com/recaptcha/ https://recaptcha.google.com/recaptcha/',
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  'font-src https://fonts.gstatic.com',
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join('; ')

// Локально PHP API крутится на 8000 (npm run api), браузер видит его как /api —
// тот же origin, что и на хостинге, поэтому cookie сессии работают одинаково.
const apiProxy = {
  '/api': {
    target: 'http://127.0.0.1:8000',
    rewrite: (path: string) => path.replace(/^\/api/, ''),
  },
}

/** Сборка для GitHub Pages (демо без сервера): сайт живёт по адресу /Sophie-Roman_Art_Gallery/. */
const DEMO_BASE = '/Sophie-Roman_Art_Gallery/'

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  // На Namecheap сайт лежит в корне домена (public_html), API — в public_html/api.
  base: mode === 'demo' ? DEMO_BASE : '/',
  build: mode === 'demo' ? { outDir: 'dist-demo' } : undefined,
  server: {
    port: 3000,
    proxy: apiProxy,
  },
  preview: {
    port: 4173,
    proxy: apiProxy,
    headers: {
      'Content-Security-Policy': CSP,
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'SAMEORIGIN',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
    },
  },
}))
