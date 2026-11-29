import { useState, type FormEvent } from 'react'
import { api, errorMessage as message } from '../api/client'
import { HOME_PATH } from '../router'
import type { Session } from '../types/card'

export function LoginForm({ onLogin }: { onLogin: (session: Session) => void }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      onLogin(await api.login(username, password))
    } catch (err) {
      setError(message(err))
      setBusy(false)
    }
  }

  return (
    <div className="admin admin--center">
      <form className="panel login" onSubmit={submit}>
        <h1>Вход в админку</h1>
        <label className="field">
          <span>Логин</span>
          <input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required />
        </label>
        <label className="field">
          <span>Пароль</span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />
        </label>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="btn btn--primary btn--wide" disabled={busy}>
          {busy ? 'Входим…' : 'Войти'}
        </button>
        <a href={HOME_PATH} className="admin__link">
          ← На сайт
        </a>
      </form>
    </div>
  )
}
