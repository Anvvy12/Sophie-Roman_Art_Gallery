import { useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../api/client'
import type { Card, Media, MediaType } from '../types/card'

/**
 * Черновик медиа карточки: все изменения фото и видео копятся локально
 * и уходят на сервер только по кнопке «Save changes».
 *
 * key — у существующих файлов это их id, у новых (ещё не загруженных) — отрицательное число.
 */
export type DraftItem =
  | { key: number; kind: 'existing'; media: Media }
  | { key: number; kind: 'new'; file: File; preview: Media }

export interface Draft {
  main: DraftItem | null
  secondary: DraftItem[]
}

const fromCard = (card: Card): Draft => ({
  main: card.main ? { key: card.main.id, kind: 'existing', media: card.main } : null,
  secondary: card.secondary.map((m) => ({ key: m.id, kind: 'existing', media: m })),
})

const signature = (d: Draft) => [d.main?.key ?? 'none', ...d.secondary.map((i) => i.key)].join(',')

/** Медиа для превью: у новых файлов — blob-ссылка из браузера. */
export const previewOf = (item: DraftItem): Media => (item.kind === 'existing' ? item.media : item.preview)

const typeOf = (file: File): MediaType =>
  file.type === 'image/gif' ? 'gif' : file.type.startsWith('video/') ? 'video' : 'image'

let nextKey = -1

export function useCardDraft(card: Card) {
  const [draft, setDraft] = useState<Draft>(() => fromCard(card))
  const urls = useRef<string[]>([])

  // Освобождаем blob-ссылки превью, когда окно закрывают.
  useEffect(() => {
    const list = urls.current
    return () => list.forEach((u) => URL.revokeObjectURL(u))
  }, [])

  const newItem = (file: File): DraftItem => {
    const url = URL.createObjectURL(file)
    urls.current.push(url)
    const key = nextKey--
    return { key, kind: 'new', file, preview: { id: key, type: typeOf(file), path: url, width: null, height: null } }
  }

  const dirty = useMemo(() => signature(draft) !== signature(fromCard(card)), [draft, card])

  return {
    draft,
    dirty,
    /** Сбросить черновик к состоянию карточки (после сохранения). */
    reset: (next: Card) => setDraft(fromCard(next)),
    /** Новая лицевая; прежняя уходит первой в галерею (как и на сервере) — её можно удалить. */
    replaceMain: (file: File) =>
      setDraft((d) => ({ main: newItem(file), secondary: d.main ? [d.main, ...d.secondary] : d.secondary })),
    makeMain: (key: number) =>
      setDraft((d) => {
        const item = d.secondary.find((i) => i.key === key)
        if (!item) return d
        const rest = d.secondary.filter((i) => i.key !== key)
        return { main: item, secondary: d.main ? [d.main, ...rest] : rest }
      }),
    remove: (key: number) => setDraft((d) => ({ ...d, secondary: d.secondary.filter((i) => i.key !== key) })),
    add: (files: File[]) => setDraft((d) => ({ ...d, secondary: [...d.secondary, ...files.map(newItem)] })),
    reorder: (keys: number[]) =>
      setDraft((d) => ({ ...d, secondary: keys.map((k) => d.secondary.find((i) => i.key === k)!).filter(Boolean) })),
  }
}

export interface SaveProgress {
  name: string
  progress: number
}

/** Ошибка посреди сохранения: часть изменений уже на сервере — отдаём актуальную карточку. */
export class PartialSaveError extends Error {
  card: Card
  cause: unknown
  constructor(card: Card, cause: unknown) {
    super('Some changes were not saved')
    this.card = card
    this.cause = cause
  }
}

/**
 * Применяет черновик на сервере по шагам:
 * лицевая → удаления → загрузка новых файлов галереи → итоговый порядок.
 */
export async function saveDraft(
  card: Card,
  draft: Draft,
  onProgress: (p: SaveProgress | null) => void,
): Promise<Card> {
  let current = card
  try {
    const uploaded = new Map<number, number>() // ключ черновика → id файла на сервере
    const upload = async (item: Extract<DraftItem, { kind: 'new' }>, role: 'main' | 'secondary') => {
      const before = new Set([current.main?.id, ...current.secondary.map((m) => m.id)])
      onProgress({ name: item.file.name, progress: 0 })
      current = await api.uploadMedia(card.id, item.file, role, (progress) =>
        onProgress({ name: item.file.name, progress }),
      )
      const added = [current.main, ...current.secondary].find((m) => m && !before.has(m.id))
      if (added) uploaded.set(item.key, added.id)
    }

    // 1. Лицевая.
    if (draft.main?.kind === 'new') {
      await upload(draft.main, 'main')
    } else if (draft.main?.kind === 'existing' && draft.main.media.id !== current.main?.id) {
      current = await api.makeMain(draft.main.media.id)
    }

    // 2. Удаления: файлы, которые были у карточки, но в черновике их нет.
    const kept = new Set(
      [draft.main, ...draft.secondary].filter((i) => i?.kind === 'existing').map((i) => i!.key),
    )
    const original = [card.main, ...card.secondary].filter((m): m is Media => Boolean(m))
    for (const media of original) {
      if (!kept.has(media.id)) current = await api.deleteMedia(media.id)
    }

    // 3. Новые файлы галереи.
    for (const item of draft.secondary) {
      if (item.kind === 'new') await upload(item, 'secondary')
    }

    // 4. Порядок галереи — как в черновике.
    const wanted = draft.secondary
      .map((i) => (i.kind === 'existing' ? i.key : uploaded.get(i.key)))
      .filter((id): id is number => id !== undefined)
    const onServer = current.secondary.map((m) => m.id)
    const order = [...wanted.filter((id) => onServer.includes(id)), ...onServer.filter((id) => !wanted.includes(id))]
    if (order.join() !== onServer.join()) current = await api.reorderMedia(card.id, order)

    return current
  } catch (e) {
    throw new PartialSaveError(current, e)
  } finally {
    onProgress(null)
  }
}
