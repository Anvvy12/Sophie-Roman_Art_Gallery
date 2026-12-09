import { useEffect, useState } from 'react'
import { analyticsAvailable, readConsent, saveConsent, startAnalytics, type Consent } from '../analytics'

/** Плашка внизу: разрешить ли Google Analytics. Показывается один раз, пока посетитель не выберет. */
export function ConsentBanner() {
  const [answered, setAnswered] = useState(() => !analyticsAvailable() || readConsent() !== null)

  // Согласие дано в прошлый визит — подключаем аналитику сразу.
  useEffect(() => startAnalytics(), [])

  if (answered) return null

  const choose = (value: Consent) => {
    saveConsent(value)
    setAnswered(true)
  }

  return (
    <div className="consent" role="region" aria-label="Cookie consent">
      <p>This site uses Google Analytics cookies to count visits. Is that OK?</p>
      <div className="consent__actions">
        <button type="button" className="consent__btn" onClick={() => choose('denied')}>
          Decline
        </button>
        <button type="button" className="consent__btn consent__btn--primary" onClick={() => choose('granted')}>
          Accept
        </button>
      </div>
    </div>
  )
}
