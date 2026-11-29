import { useEffect, useRef } from 'react'

interface Grecaptcha {
  render: (
    el: HTMLElement,
    opts: { sitekey: string; callback: (token: string) => void; 'expired-callback': () => void; hl?: string },
  ) => number
  reset: (id?: number) => void
}

declare global {
  interface Window {
    grecaptcha?: Grecaptcha
    onRecaptchaLoad?: () => void
  }
}

let loader: Promise<Grecaptcha> | null = null

/** Скрипт Google грузим один раз и только когда капча реально нужна (в админке). */
function loadRecaptcha(): Promise<Grecaptcha> {
  loader ??= new Promise((resolve, reject) => {
    window.onRecaptchaLoad = () => resolve(window.grecaptcha!)
    const script = document.createElement('script')
    script.src = 'https://www.google.com/recaptcha/api.js?onload=onRecaptchaLoad&render=explicit&hl=en'
    script.async = true
    script.onerror = () => {
      loader = null
      reject(new Error('reCAPTCHA failed to load'))
    }
    document.head.appendChild(script)
  })
  return loader
}

interface Props {
  siteKey: string
  onChange: (token: string) => void
  /** Меняй число, чтобы сбросить галочку (токен одноразовый — после неудачной отправки нужен новый). */
  resetSignal: number
  onError: (message: string) => void
}

/** Google reCAPTCHA v2 — галочка «Я не робот». */
export function Recaptcha({ siteKey, onChange, resetSignal, onError }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const widget = useRef<number | null>(null)
  const handlers = useRef({ onChange, onError })
  useEffect(() => {
    handlers.current = { onChange, onError }
  })

  useEffect(() => {
    let cancelled = false
    loadRecaptcha().then(
      (g) => {
        if (cancelled || !ref.current || widget.current !== null) return
        widget.current = g.render(ref.current, {
          sitekey: siteKey,
          hl: 'en',
          callback: (token) => handlers.current.onChange(token),
          'expired-callback': () => handlers.current.onChange(''),
        })
      },
      () => handlers.current.onError('Couldn’t load Google reCAPTCHA. Check your connection and reload the page.'),
    )
    return () => {
      cancelled = true
    }
  }, [siteKey])

  useEffect(() => {
    if (resetSignal > 0 && widget.current !== null) {
      window.grecaptcha?.reset(widget.current)
      handlers.current.onChange('')
    }
  }, [resetSignal])

  return <div ref={ref} className="recaptcha" />
}
