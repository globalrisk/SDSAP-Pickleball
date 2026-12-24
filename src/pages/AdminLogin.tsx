import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Navigate, useSearchParams } from 'react-router-dom'
import { profileReturnTo } from '../lib/myProfile'
import { AdminLoginForm } from '../components/AdminLoginForm'
import { Button, Card } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { useLeague } from '../context/LeagueContext'

export function AdminLoginPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { leaguePath } = useLeague()
  const { user, isAdmin } = useAuth()
  const [params] = useSearchParams()
  const returnTo = profileReturnTo(params.get('returnTo'), leaguePath())

  if (user && returnTo) return <Navigate to={returnTo} replace />

  if (user) {
    return (
      <Card as="section" tone="default" className="mx-auto max-w-md space-y-5 p-6 text-center">
        <h1 className="ds-section-title">{t('auth.signedInTitle')}</h1>
        <Button
          variant="primary"
          size="lg"
          fullWidth
          onClick={() => navigate(leaguePath(isAdmin ? '/setup' : '/bets'))}
        >
          {t(isAdmin ? 'auth.openAdmin' : 'bets.title')}
        </Button>
      </Card>
    )
  }

  return <AdminLoginForm onSuccess={(signedIn) => navigate(returnTo ?? leaguePath(signedIn.app_metadata?.role === 'admin' ? '/setup' : '/bets'), { replace: true })} />
}
