import { useState } from 'react'
import { ConfirmDialog, type ConfirmRequest } from './ConfirmDialog'

interface Options {
  okLabel?: string
  danger?: boolean
}

/**
 * Своё окно подтверждения вместо window.confirm: выглядит как админка и работает
 * в любом браузере (встроенные превью часто молча отвечают «Отмена» на confirm()).
 *   const [confirm, confirmElement] = useConfirm()
 *   if (await confirm('Удалить?', { danger: true })) ...
 */
export function useConfirm() {
  const [request, setRequest] = useState<ConfirmRequest | null>(null)

  const confirm = (text: string, { okLabel = 'Да', danger = false }: Options = {}) =>
    new Promise<boolean>((resolve) => setRequest({ text, okLabel, danger, resolve }))

  const element = request && (
    <ConfirmDialog
      key={request.text}
      request={request}
      onDone={(ok) => {
        request.resolve(ok)
        setRequest(null)
      }}
    />
  )

  return [confirm, element] as const
}
