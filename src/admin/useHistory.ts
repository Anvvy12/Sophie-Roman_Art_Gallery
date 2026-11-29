import { useCallback, useRef, useState } from 'react'

export interface HistoryAction {
  /** Что сделали — показывается в подсказке у стрелок. */
  label: string
  undo: () => Promise<void>
  redo: () => Promise<void>
}

const LIMIT = 50

/**
 * История действий для стрелок ↶ ↷ в хедере.
 * Хранит только то, что сервер умеет откатить: порядок, тексты, смену лицевой.
 */
export function useHistory(onError: (e: unknown) => void) {
  const [past, setPast] = useState<HistoryAction[]>([])
  const [future, setFuture] = useState<HistoryAction[]>([])
  const [running, setRunning] = useState(false)
  const runningRef = useRef(false)

  const record = useCallback((action: HistoryAction) => {
    setPast((list) => [...list.slice(-(LIMIT - 1)), action])
    setFuture([])
  }, [])

  const step = async (from: HistoryAction[], kind: 'undo' | 'redo') => {
    const action = from[from.length - 1]
    if (!action || runningRef.current) return
    runningRef.current = true
    setRunning(true)
    const [setFrom, setTo] = kind === 'undo' ? [setPast, setFuture] : [setFuture, setPast]
    setFrom((list) => list.slice(0, -1))
    try {
      await action[kind]()
      setTo((list) => [...list, action])
    } catch (e) {
      // Например, карточку уже удалили — это действие больше не повторить, просто выбрасываем его.
      onError(e)
    } finally {
      runningRef.current = false
      setRunning(false)
    }
  }

  return {
    record,
    undo: () => step(past, 'undo'),
    redo: () => step(future, 'redo'),
    canUndo: past.length > 0 && !running,
    canRedo: future.length > 0 && !running,
    undoLabel: past[past.length - 1]?.label,
    redoLabel: future[future.length - 1]?.label,
  }
}
