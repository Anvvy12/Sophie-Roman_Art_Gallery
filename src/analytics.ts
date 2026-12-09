import { GA_MEASUREMENT_ID } from './config'

/**
 * Google Analytics 4 — только на боевом домене, только на публичной части сайта
 * и только после согласия посетителя (кнопка Accept в ConsentBanner).
 * До согласия скрипт Google не загружается и cookie не ставятся.
 */

const PROD_HOSTS = ['roman-sophie-artist.art', 'www.roman-sophie-artist.art']
const CONSENT_KEY = 'sophie-roman:analytics-consent'

export type Consent = 'granted' | 'denied'

declare global {
  interface Window {
    dataLayer?: unknown[]
    gtag?: (...args: unknown[]) => void
  }
}

/** Аналитика вообще возможна здесь: есть ID и это боевой сайт (не демо, не локально). */
export const analyticsAvailable = () => Boolean(GA_MEASUREMENT_ID) && PROD_HOSTS.includes(window.location.hostname)

export function readConsent(): Consent | null {
  try {
    const v = localStorage.getItem(CONSENT_KEY)
    return v === 'granted' || v === 'denied' ? v : null
  } catch {
    return null
  }
}

export function saveConsent(value: Consent) {
  try {
    localStorage.setItem(CONSENT_KEY, value)
  } catch {
    /* приватный режим — спросим ещё раз в следующий визит */
  }
  if (value === 'granted') startAnalytics()
}

let started = false

/** Подключает gtag.js и отправляет просмотр страницы. Повторный вызов ничего не делает. */
export function startAnalytics() {
  if (started || !analyticsAvailable() || readConsent() !== 'granted') return
  started = true

  window.dataLayer = window.dataLayer || []
  // gtag обязан класть в dataLayer именно объект arguments — так требует Google.
  window.gtag = function gtag() {
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer!.push(arguments)
  }
  window.gtag('consent', 'default', {
    analytics_storage: 'granted',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
  })
  window.gtag('js', new Date())
  window.gtag('config', GA_MEASUREMENT_ID, { anonymize_ip: true })

  const script = document.createElement('script')
  script.async = true
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_MEASUREMENT_ID)}`
  document.head.appendChild(script)
}
