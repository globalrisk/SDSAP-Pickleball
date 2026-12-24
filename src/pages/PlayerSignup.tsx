import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/AuthContext'
import { useLeague } from '../context/LeagueContext'
import { Button, ButtonLink, Card, FormField, LoadingPanel, NoticeBanner, TextInput } from '../components/ui'

export function PlayerSignupPage() {
  const { t } = useTranslation()
  const { signUp, user, isLoading } = useAuth()
  const { leaguePath } = useLeague()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [emailSent, setEmailSent] = useState(false)
  const [errorKey, setErrorKey] = useState<string | null>(null)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (isSubmitting) return
    setErrorKey(null)
    if (password !== confirmation) {
      setErrorKey('auth.passwordMismatch')
      return
    }
    setIsSubmitting(true)
    try {
      const signedIn = await signUp(email, password, new URL(leaguePath('/login'), window.location.origin).href)
      setPassword('')
      setConfirmation('')
      if (signedIn) navigate(leaguePath('/bets'), { replace: true })
      else setEmailSent(true)
    } catch (signupError) {
      const code = (signupError as { code?: string }).code
      const key = code === 'signup_disabled' ? 'auth.signupDisabled'
        : code === 'email_provider_disabled' ? 'auth.emailProviderDisabled'
        : code === 'email_address_not_authorized' ? 'auth.emailDeliveryUnavailable'
        : code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit' ? 'auth.signupRateLimited'
        : code === 'weak_password' ? 'auth.weakPassword'
        : code === 'user_already_exists' || code === 'email_exists' ? 'auth.accountExists'
        : 'auth.signupFailed'
      setErrorKey(key)
    } finally {
      setIsSubmitting(false)
    }
  }

  if (isLoading) return <LoadingPanel label={t('common.loading')} />

  return (
    <Card as="section" tone="default" className="mx-auto max-w-md p-5 sm:p-6">
      <p className="text-xs font-bold uppercase tracking-wider text-[#34D399]">{t('auth.eyebrow')}</p>
      <h1 className="ds-page-title mt-1">{t(user ? 'auth.signedInTitle' : emailSent ? 'auth.checkEmail' : 'auth.signupTitle')}</h1>
      {user ? (
        <div className="mt-5">
          <ButtonLink to={leaguePath('/bets')} variant="primary" size="lg" fullWidth showArrow>
            {t('bets.title')}
          </ButtonLink>
        </div>
      ) : emailSent ? (
        <NoticeBanner tone="success" className="mt-4">{t('auth.confirmEmailHelp')}</NoticeBanner>
      ) : (
        <>
          <p className="mt-2.5 text-sm text-[#B6C2D4]">{t('auth.signupHelp')}</p>
          <form onSubmit={submit} className="mt-6 space-y-4">
            <FormField label={t('auth.email')} required>
              {({ inputId }) => (
                <TextInput id={inputId} type="email" autoComplete="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} />
              )}
            </FormField>
            <FormField label={t('auth.password')} helpText={t('auth.passwordHelp')} required>
              {({ inputId, describedBy }) => (
                <TextInput id={inputId} aria-describedby={describedBy} type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} />
              )}
            </FormField>
            <FormField label={t('auth.confirmPassword')} required>
              {({ inputId }) => (
                <TextInput id={inputId} type="password" autoComplete="new-password" required minLength={8} value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />
              )}
            </FormField>
            {errorKey ? (
              <NoticeBanner tone="danger" role="alert">
                {t(errorKey.startsWith('auth.') ? errorKey : 'auth.signupFailed')}
              </NoticeBanner>
            ) : null}
            <Button type="submit" variant="primary" size="lg" fullWidth loading={isSubmitting} loadingLabel={t('auth.signingUp')}>
              {t('auth.signUp')}
            </Button>
          </form>
        </>
      )}
      {!user ? (
        <p className="mt-5 text-center text-sm text-[#B6C2D4]">
          {t('auth.haveAccount')}{' '}
          <Link to={leaguePath('/login')} className="font-bold text-[#34D399] underline underline-offset-4 hover:text-[#6EE7B7]">
            {t('auth.signIn')}
          </Link>
        </p>
      ) : null}
    </Card>
  )
}
