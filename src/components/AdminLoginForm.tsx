import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/AuthContext'
import type { User } from '@supabase/supabase-js'
import { Link } from 'react-router-dom'
import { useLeague } from '../context/LeagueContext'
import { Button, Card, FormField, NoticeBanner, TextInput } from './ui'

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
    <Card as="section" tone="default" className="mx-auto max-w-md p-5 sm:p-6">
      <p className="text-xs font-bold uppercase tracking-wider text-[#34D399]">{t('auth.eyebrow')}</p>
      <h1 className="ds-page-title mt-1">{t('auth.title')}</h1>
      <form onSubmit={submit} className="mt-6 space-y-4">
        <FormField label={t('auth.identifier')} helpText={t('auth.identifierHelp')} required>
          {({ inputId, describedBy }) => (
            <TextInput
              id={inputId}
              aria-describedby={describedBy}
              type="text"
              autoComplete="username"
              required
              value={identifier}
              onChange={(event) => setIdentifier(event.target.value)}
            />
          )}
        </FormField>
        <FormField label={t('auth.password')} required>
          {({ inputId }) => (
            <TextInput
              id={inputId}
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          )}
        </FormField>
        {error ? <NoticeBanner tone="danger" role="alert">{error}</NoticeBanner> : null}
        <Button type="submit" variant="primary" size="lg" fullWidth loading={isSubmitting} loadingLabel={t('auth.signingIn')}>
          {t('auth.signIn')}
        </Button>
      </form>
      <p className="mt-5 text-center text-sm text-[#B6C2D4]">
        {t('auth.noAccount')}{' '}
        <Link to={leaguePath('/signup')} className="font-bold text-[#34D399] underline underline-offset-4 hover:text-[#6EE7B7]">
          {t('auth.signUp')}
        </Link>
      </p>
    </Card>
  )
}
