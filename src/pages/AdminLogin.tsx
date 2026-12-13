import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Navigate, useSearchParams } from 'react-router-dom'
import { profileReturnTo } from '../lib/myProfile'
import { AdminLoginForm } from '../components/AdminLoginForm'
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
      <section className="mx-auto max-w-md rounded-2xl border border-slate-700/80 bg-[#0b111e] p-6 text-center shadow-xl">
        <h1 className="text-xl font-bold text-white">{t('auth.signedInTitle')}</h1>
        <button
          type="button"
          onClick={() => navigate(leaguePath(isAdmin ? '/setup' : '/bets'))}
          className="mt-5 min-h-11 rounded-xl bg-emerald-600 px-5 py-2 font-bold text-white hover:bg-emerald-500"
        >
          {t(isAdmin ? 'auth.openAdmin' : 'bets.title')}
        </button>
      </section>
    )
  }

  return <AdminLoginForm onSuccess={(signedIn) => navigate(returnTo ?? leaguePath(signedIn.app_metadata?.role === 'admin' ? '/setup' : '/bets'), { replace: true })} />
}
