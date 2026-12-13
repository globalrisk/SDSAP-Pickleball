import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/AuthContext'
import type { User } from '@supabase/supabase-js'
import { Link } from 'react-router-dom'
import { useLeague } from '../context/LeagueContext'

export function AdminLoginForm({ onSuccess }: { onSuccess: (user: User) => void }) {
  const { t } = useTranslation()
  const { signIn } = useAuth()
  const { leaguePath } = useLeague()
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setError(null)
    setIsSubmitting(true)
    try {
      const user = await signIn(identifier, password)
      onSuccess(user)
    } catch (signInError) {
      const message = (signInError as Error).message
      setError(message === 'Invalid username or password.' ? t('auth.invalidCredentials') : message)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <section className="mx-auto max-w-md rounded-2xl border border-slate-700/80 bg-[#0b111e] p-6 shadow-xl">
      <p className="text-xs font-bold uppercase tracking-wider text-emerald-300">{t('auth.eyebrow')}</p>
      <h1 className="mt-1 text-2xl font-black text-white">{t('auth.title')}</h1>
      <form onSubmit={submit} className="mt-6 space-y-4">
        <label className="block text-sm font-semibold text-slate-200">
          {t('auth.identifier')}
          <input
            type="text"
            autoComplete="username"
            required
            value={identifier}
            onChange={(event) => setIdentifier(event.target.value)}
            className="mt-1 min-h-11 w-full rounded-xl border border-slate-700 bg-[#070a12] px-3 py-2 text-base text-white placeholder:text-slate-500"
          />
        </label>
        <p className="text-xs text-slate-400">{t('auth.identifierHelp')}</p>
        <label className="block text-sm font-semibold text-slate-200">
          {t('auth.password')}
          <input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="mt-1 min-h-11 w-full rounded-xl border border-slate-700 bg-[#070a12] px-3 py-2 text-base text-white placeholder:text-slate-500"
          />
        </label>
        {error ? <p className="rounded-xl border border-rose-500/40 bg-rose-950/45 px-3 py-2 text-sm text-rose-200" role="alert">{error}</p> : null}
        <button
          type="submit"
          disabled={isSubmitting}
          className="min-h-11 w-full rounded-xl bg-emerald-600 px-5 py-2 font-bold text-white hover:bg-emerald-500 disabled:opacity-60"
        >
          {isSubmitting ? t('auth.signingIn') : t('auth.signIn')}
        </button>
      </form>
      <p className="mt-5 text-center text-sm text-slate-300">
        {t('auth.noAccount')}{' '}
        <Link to={leaguePath('/signup')} className="font-bold text-emerald-300 underline underline-offset-4 hover:text-emerald-200">{t('auth.signUp')}</Link>
      </p>
    </section>
  )
}
