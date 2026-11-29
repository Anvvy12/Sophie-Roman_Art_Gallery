import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // На Namecheap сайт лежит в корне домена (public_html), API — в public_html/api.
  base: '/',
  server: {
    port: 3000,
    proxy: {
      // Локально PHP API крутится на 8000 (npm run api), браузер видит его как /api —
      // тот же origin, что и на хостинге, поэтому cookie сессии работают одинаково.
      '/api': {
        target: 'http://127.0.0.1:8000',
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
})
