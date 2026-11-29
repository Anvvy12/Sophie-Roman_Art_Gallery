import { useEffect, useState, type FormEvent } from 'react'
import { api, errorMessage as message } from '../api/client'
import { HOME_PATH } from '../router'
import { Link } from '../components/Link'
import type { Session } from '../types/card'
import { Recaptcha } from './Recaptcha'
import { SetupWizard } from './SetupWizard'

type Mode = 'login' | 'forgot' | 'reset'

/** Вход, «Забыли пароль?» (код на почту) и ввод нового пароля по коду. */
export function LoginForm({ onLogin }: { onLogin: (session: Session) => void }) {
  const [mode, setMode] = useState<Mode>('login')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [password2, setPassword2] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  // undefined — ещё не знаем, null — капча на сервере выключена.
  const [siteKey, setSiteKey] = useState<string | null | undefined>(undefined)
  const [loginHint, setLoginHint] = useState('')
  const [setup, setSetup] = useState<{ db: boolean; admin: boolean } | null>(null)
  const [captcha, setCaptcha] = useState('')
  const [captchaReset, setCaptchaReset] = useState(0)

  useEffect(() => {
    api.authConfig().then(
      (c) => {
        setSiteKey(c.recaptchaSiteKey)
        setLoginHint(c.loginHint)
        setSetup(c.setup ?? null)
      },
      () => setSiteKey(null),
    )
  }, [])

  const needsCaptcha = mode !== 'reset' && Boolean(siteKey)
  const captchaMissing = needsCaptcha && !captcha

  const go = (next: Mode) => {
    setMode(next)
    setError(null)
    if (next !== 'login') setNotice(null)
    setCaptcha('')
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (mode === 'reset' && password !== password2) {
      setError('Passwords don’t match')
      return
    }
    setBusy(true)
    setError(null)
    try {
      if (mode === 'login') {
        onLogin(await api.login(username, password, captcha))
        return
      }
      if (mode === 'forgot') {
        const res = await api.forgotPassword(username, captcha)
        go('reset')
        setNotice(res.message)
        setPassword('')
      } else {
        await api.resetPassword(username, code, password)
        setPassword('')
        setPassword2('')
        setCode('')
        go('login')
        setNotice('Password changed. Sign in with your new password.')
      }
    } catch (err) {
      setError(message(err))
      // Токен капчи одноразовый: после ответа сервера нужен новый.
      if (needsCaptcha) setCaptchaReset((n) => n + 1)
    } finally {
      setBusy(false)
    }
  }

  const titles: Record<Mode, string> = {
    login: 'Sign in',
    forgot: 'Reset password',
    reset: 'New password',
  }
  const submitLabels: Record<Mode, [string, string]> = {
    login: ['Sign in', 'Signing in…'],
    forgot: ['Email me a code', 'Sending…'],
    reset: ['Change password', 'Saving…'],
  }

  // Хостинг ещё не настроен — показываем мастер вместо формы входа.
  if (setup && (setup.db || setup.admin)) {
    return <SetupWizard needsDb={setup.db} onDone={() => setSetup(null)} />
  }

  return (
    <div className="admin admin--center">
      <form className="panel login" onSubmit={submit}>
        <h1>{titles[mode]}</h1>

        {/* Подсказка из config.php → demo.login_hint (например, демо-логин для заказчика). */}
        {loginHint && mode === 'login' && <p className="form-notice form-notice--hint">{loginHint}</p>}
        {notice && <p className="form-notice">{notice}</p>}
        {mode === 'forgot' && (
          <p className="admin__hint">Enter your username and we’ll email a 6-digit code to the admin address.</p>
        )}

        <label className="field">
          <span>Username</span>
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            readOnly={mode === 'reset'}
            required
          />
        </label>

        {mode === 'reset' && (
          <label className="field">
            <span>Code from the email</span>
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="123456"
              required
              autoFocus
            />
          </label>
        )}

        {mode !== 'forgot' && (
          <label className="field">
            <span>{mode === 'reset' ? 'New password (8+ characters)' : 'Password'}</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === 'reset' ? 'new-password' : 'current-password'}
              minLength={mode === 'reset' ? 8 : undefined}
              required
            />
          </label>
        )}

        {mode === 'reset' && (
          <label className="field">
            <span>Repeat new password</span>
            <input
              type="password"
              value={password2}
              onChange={(e) => setPassword2(e.target.value)}
              autoComplete="new-password"
              minLength={8}
              required
            />
          </label>
        )}

        {needsCaptcha && siteKey && (
          <Recaptcha key={mode} siteKey={siteKey} onChange={setCaptcha} resetSignal={captchaReset} onError={setError} />
        )}

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        <button
          type="submit"
          className="btn btn--primary btn--wide"
          disabled={busy || siteKey === undefined || captchaMissing}
          title={captchaMissing ? 'Tick “I’m not a robot” first' : undefined}
        >
          {submitLabels[mode][busy ? 1 : 0]}
        </button>

        <div className="login__links">
          {mode === 'login' ? (
            <button type="button" className="btn btn--link" onClick={() => go('forgot')}>
              Forgot password?
            </button>
          ) : (
            <button type="button" className="btn btn--link" onClick={() => go('login')}>
              ← Back to sign in
            </button>
          )}
          {mode === 'reset' && (
            <button type="button" className="btn btn--link" onClick={() => go('forgot')}>
              Send a new code
            </button>
          )}
          <Link href={HOME_PATH} className="admin__link">
            View site
          </Link>
        </div>
      </form>
    </div>
  )
}
