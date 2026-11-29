import { useState, type FormEvent } from 'react'
import { api, errorMessage } from '../api/client'

interface Props {
  needsDb: boolean
  onDone: () => void
}

/**
 * Первая настройка на хостинге: пароль базы → первый администратор.
 * Показывается вместо формы входа, пока сервер говорит, что настройка не закончена.
 */
export function SetupWizard({ needsDb, onDone }: Props) {
  const [step, setStep] = useState<'db' | 'admin' | 'done'>(needsDb ? 'db' : 'admin')
  const [dbPassword, setDbPassword] = useState('')
  const [username, setUsername] = useState('demo')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [password2, setPassword2] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const run = async (action: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const saveDb = (e: FormEvent) => {
    e.preventDefault()
    run(async () => {
      await api.setupDb(dbPassword)
      setDbPassword('')
      setStep('admin')
    })
  }

  const createAdmin = (e: FormEvent) => {
    e.preventDefault()
    if (password !== password2) return setError('Passwords don’t match')
    run(async () => {
      await api.setupAdmin({ username, password, email })
      setPassword('')
      setPassword2('')
      setStep('done')
    })
  }

  return (
    <div className="admin admin--center">
      <div className="panel login">
        <h1>Finish setup</h1>
        <ol className="setup-steps">
          <li className={step === 'db' ? 'is-current' : 'is-done'}>Database</li>
          <li className={step === 'admin' ? 'is-current' : step === 'done' ? 'is-done' : ''}>Admin account</li>
        </ol>

        {step === 'db' && (
          <form onSubmit={saveDb} className="setup-form">
            <p className="admin__hint">
              Enter the password of the MySQL user from cPanel → Manage My Databases. It’s checked against the database
              and saved on the server — you won’t need to edit config.php.
            </p>
            <label className="field">
              <span>Database password</span>
              <input
                type="password"
                value={dbPassword}
                onChange={(e) => setDbPassword(e.target.value)}
                autoComplete="off"
                required
                autoFocus
              />
            </label>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <button type="submit" className="btn btn--primary btn--wide" disabled={busy || !dbPassword}>
              {busy ? 'Checking…' : 'Connect database'}
            </button>
          </form>
        )}

        {step === 'admin' && (
          <form onSubmit={createAdmin} className="setup-form">
            <p className="admin__hint">Create the account you’ll use to sign in to the admin.</p>
            <label className="field">
              <span>Username</span>
              <input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required />
            </label>
            <label className="field">
              <span>Email for password reset (optional)</span>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            </label>
            <label className="field">
              <span>Password (8+ characters)</span>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                minLength={8}
                required
              />
            </label>
            <label className="field">
              <span>Repeat password</span>
              <input
                type="password"
                value={password2}
                onChange={(e) => setPassword2(e.target.value)}
                autoComplete="new-password"
                minLength={8}
                required
              />
            </label>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <button type="submit" className="btn btn--primary btn--wide" disabled={busy}>
              {busy ? 'Creating…' : 'Create admin'}
            </button>
          </form>
        )}

        {step === 'done' && (
          <>
            <p className="form-notice">Setup complete. Sign in with the account you just created.</p>
            <button type="button" className="btn btn--primary btn--wide" onClick={onDone}>
              Go to sign in
            </button>
          </>
        )}
      </div>
    </div>
  )
}
