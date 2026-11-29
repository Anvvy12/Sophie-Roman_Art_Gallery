/**
 * Демо-режим для показа без сервера (GitHub Pages): имитация API прямо в браузере.
 * Подключается только в сборке `vite build --mode demo` (см. main.tsx) —
 * в обычную сборку для хостинга этот файл и фото из него не попадают.
 *
 * Все изменения живут в памяти вкладки и сбрасываются при перезагрузке.
 */
import manifest from '../assets/projects/manifest.json'
import type { Card, Media, Session } from '../types/card'
import { DEMO_LOGIN } from '../config'
import { api, ApiError, readVideoSize } from './client'

const { username: DEMO_USERNAME, password: DEMO_PASSWORD, resetCode: DEMO_RESET_CODE } = DEMO_LOGIN

const files = import.meta.glob<string>('../assets/projects/*/*.{webp,mp4}', {
  eager: true,
  query: '?url',
  import: 'default',
})

interface ManifestEntry {
  images: string[]
  video: string | null
  width?: number
  height?: number
  videoWidth?: number
  videoHeight?: number
}

// Те же проекты и тексты, что заливает backend/bin/seed.php.
const PROJECTS: [slug: string, title: string, location: string, description: string][] = [
  ['the-5th-phase', 'The 5-th Phase', 'Zürich, Switzerland', 'Video installation, Architecture Festival Zürich 2026'],
  ['office-plankton', 'Office Plankton’s New Year', 'Kyiv, Ukraine', 'Personal art exhibition, TAM art space'],
  ['dont-worry-its-private-here', 'Don’t Worry. It’s Private Here', '', 'Monumental stained-glass work in collaboration with Sub Rosa'],
  ['sculptural-lighting', 'Sculptural lighting design', '', 'Glass, epoxy resin'],
  ['men', 'Men', '', 'Watercolors'],
  ['vyshnevyi-viter', 'Vyshnevyi Viter', '', 'Feature film, visual identity'],
  ['self', 'Self', 'Kyiv, Ukraine', 'Group exhibition, OctoTower Galerie'],
  ['women', 'Women', '', 'Ink drawings'],
  ['architecture', 'Architecture', 'Kyiv, Ukraine', 'Group exhibition × Harald Alff, Goethe-Institut in Ukraine'],
  ['my-life', 'My Life', 'Sumy, Ukraine', 'Personal art exhibition'],
  ['photo-scans', 'Photo scans', '', ''],
  ['adrum', 'ADRUM', 'Barcelona, Spain', 'Group exhibition'],
  ['mixed-media', 'Mixed media on paper', '', ''],
  ['drawings', 'Drawings', '', ''],
  ['sketches', 'Sketches', '', 'Drawings'],
]

let nextId = 1
const id = () => nextId++
const url = (slug: string, file: string) => files[`../assets/projects/${slug}/${file}`] ?? ''

function seed(): Card[] {
  const data = manifest as Record<string, ManifestEntry>
  return PROJECTS.filter(([slug]) => data[slug]).map(([slug, title, location, description]) => {
    const entry = data[slug]
    const images: Media[] = entry.images.map((file, i) => ({
      id: id(),
      type: 'image',
      path: url(slug, file),
      // Размер известен только у обложки — для остальных он и не нужен (пропорции карточки берутся у лицевой).
      width: i === 0 ? (entry.width ?? null) : null,
      height: i === 0 ? (entry.height ?? null) : null,
    }))
    const main: Media | null = entry.video
      ? { id: id(), type: 'video', path: url(slug, entry.video), width: entry.videoWidth ?? null, height: entry.videoHeight ?? null }
      : (images.shift() ?? null)
    return { id: id(), title, location, description, main, secondary: images }
  })
}

let cards: Card[] = seed()
let session: Session = { user: null, csrfToken: null }

const clone = <T,>(value: T): T => structuredClone(value)
const wait = (ms = 150) => new Promise((r) => setTimeout(r, ms))

function find(cardId: number): Card {
  const card = cards.find((c) => c.id === cardId)
  if (!card) throw new ApiError(404, 'Card not found')
  return card
}

function findMedia(mediaId: number): { card: Card; media: Media } {
  for (const card of cards) {
    if (card.main?.id === mediaId) return { card, media: card.main }
    const media = card.secondary.find((m) => m.id === mediaId)
    if (media) return { card, media }
  }
  throw new ApiError(404, 'File not found')
}

function requireUser() {
  if (!session.user) throw new ApiError(401, 'Please sign in')
}

function sameSet(a: number[], b: number[]) {
  return a.length === b.length && [...a].sort().join() === [...b].sort().join()
}

/** Старая лицевая не удаляется, а уходит первой в ховер-галерею — как на сервере. */
function setMain(card: Card, media: Media) {
  card.secondary = card.secondary.filter((m) => m.id !== media.id)
  if (card.main) card.secondary.unshift(card.main)
  card.main = media
}

async function imageSize(file: File): Promise<{ width: number; height: number } | null> {
  const src = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = src
    await img.decode()
    return { width: img.naturalWidth, height: img.naturalHeight }
  } catch {
    return null
  } finally {
    URL.revokeObjectURL(src)
  }
}

const demoApi: Partial<typeof api> = {
  async cards() {
    await wait(100)
    return clone(cards)
  },

  async authConfig() {
    return { recaptchaSiteKey: null } // в демо без капчи
  },
  async me() {
    return clone(session)
  },
  async login(username, password) {
    await wait(300)
    if (username !== DEMO_USERNAME || password !== DEMO_PASSWORD) {
      throw new ApiError(401, `Wrong username or password (demo: ${DEMO_USERNAME} / ${DEMO_PASSWORD})`)
    }
    session = { user: { id: 1, username }, csrfToken: 'demo' }
    return clone(session)
  },
  async logout() {
    session = { user: null, csrfToken: null }
  },
  async forgotPassword() {
    await wait(300)
    return { message: `Demo mode: no email is sent — use code ${DEMO_RESET_CODE}.` }
  },
  async resetPassword(_login, code) {
    await wait(300)
    if (code !== DEMO_RESET_CODE) throw new ApiError(422, 'Wrong or expired code')
    return {} // в демо пароль не меняется
  },

  async createCard(fields) {
    requireUser()
    const card: Card = { id: id(), ...fields, main: null, secondary: [] }
    cards.push(card)
    return clone(card)
  },
  async updateCard(cardId, fields) {
    requireUser()
    const card = find(cardId)
    if (fields.title !== undefined && !fields.title.trim()) throw new ApiError(422, 'Field "title" can’t be empty')
    Object.assign(card, fields)
    return clone(card)
  },
  async deleteCard(cardId) {
    requireUser()
    find(cardId)
    cards = cards.filter((c) => c.id !== cardId)
    return {}
  },
  async reorderCards(ids) {
    requireUser()
    if (!sameSet(ids, cards.map((c) => c.id))) throw new ApiError(422, 'The order must list every card exactly once')
    cards = ids.map((cid) => find(cid))
    return clone(cards)
  },

  async reorderMedia(cardId, ids) {
    requireUser()
    const card = find(cardId)
    if (!sameSet(ids, card.secondary.map((m) => m.id))) throw new ApiError(422, 'The order must list every hover file')
    card.secondary = ids.map((mid) => card.secondary.find((m) => m.id === mid)!)
    return clone(card)
  },
  async makeMain(mediaId) {
    requireUser()
    const { card, media } = findMedia(mediaId)
    setMain(card, media)
    return clone(card)
  },
  async deleteMedia(mediaId) {
    requireUser()
    const { card } = findMedia(mediaId)
    if (card.main?.id === mediaId) card.main = null
    card.secondary = card.secondary.filter((m) => m.id !== mediaId)
    return clone(card)
  },

  async uploadMedia(cardId, file, role, onProgress) {
    requireUser()
    const card = find(cardId)
    const type = file.type === 'image/gif' ? 'gif' : file.type.startsWith('video/') ? 'video' : file.type.startsWith('image/') ? 'image' : null
    if (!type) throw new ApiError(415, 'Use JPG, PNG, WebP, GIF, MP4, WebM or MOV')
    // Имитация загрузки — чтобы был виден прогресс.
    for (let p = 0.2; p < 1; p += 0.2) {
      onProgress?.(p)
      await wait(120)
    }
    const size = type === 'video' ? await readVideoSize(file) : await imageSize(file)
    onProgress?.(1)
    const media: Media = {
      id: id(),
      type,
      path: URL.createObjectURL(file), // живёт до перезагрузки страницы
      width: size?.width ?? null,
      height: size?.height ?? null,
    }
    if (role === 'main') setMain(card, media)
    else card.secondary.push(media)
    return clone(card)
  },
}

/** Подменяет методы настоящего api на демо-версии. */
export function installDemoApi() {
  Object.assign(api, demoApi)
}
