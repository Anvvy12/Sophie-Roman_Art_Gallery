import { useState } from 'react'
import { api } from '../api/client'
import type { Card } from '../types/card'

export interface UploadItem {
  name: string
  progress: number
}

/** Очередь загрузок с прогрессом: файлы уходят по одному, после каждого — свежая карточка. */
export function useUploads(onSaved: (card: Card) => void, onError: (e: unknown) => void) {
  const [items, setItems] = useState<UploadItem[]>([])

  const upload = async (cardId: number, files: File[], role: 'main' | 'secondary') => {
    if (!files.length) return false
    setItems(files.map((f) => ({ name: f.name, progress: 0 })))
    let ok = true
    for (const [i, file] of files.entries()) {
      try {
        onSaved(
          await api.uploadMedia(cardId, file, role, (progress) =>
            setItems((list) => list.map((u, j) => (j === i ? { ...u, progress } : u))),
          ),
        )
      } catch (e) {
        ok = false
        onError(e)
      }
    }
    setItems([])
    return ok
  }

  return { items, busy: items.length > 0, upload }
}

export const ACCEPT = 'image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime'
