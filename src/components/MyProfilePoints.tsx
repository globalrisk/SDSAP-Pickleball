import { useTranslation } from 'react-i18next'
import { useLeague } from '../context/LeagueContext'
import { useBetData } from '../hooks/useBets'
import { totalPrizes } from '../lib/myProfile'
import { formatPicklePoints, formatSignedPicklePoints } from '../lib/picklePoints'
import { ErrorState, LoadingState } from './Layout'
import { ProfileStatCard } from './ProfileStatCard'
import { Button, ButtonLink, Card } from './ui'

export function MyProfilePoints() {
  const { t, i18n } = useTranslation()
  const { league, leaguePath } = useLeague()
  const { wallet, history } = useBetData({ includeBets: false })
  return <div className="space-y-6">
    <p className="text-sm text-[#B6C2D4]">{t('me.pointsScope', { league: league.name })}</p>
    {wallet.isLoading ? <LoadingState /> : wallet.error ? <div className="space-y-2"><ErrorState message={t('me.walletError')} /><Button type="button" variant="secondary" onClick={() => void wallet.refetch()}>{t('me.retry')}</Button></div> : wallet.data ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{(['balance', 'available', 'reserved', 'owed'] as const).map(key => <ProfileStatCard key={key} label={t(`bets.${key}`)} value={formatPicklePoints(wallet.data[key])} />)}</div> : null}
    <div className="flex flex-wrap gap-3">{(['mine', 'history'] as const).map(tab => <ButtonLink key={tab} to={leaguePath(`/bets?tab=${tab}`)} variant="secondary" trailingIcon={<span aria-hidden="true">→</span>}>{t(tab === 'mine' ? 'me.myBets' : 'me.pointHistory')}</ButtonLink>)}</div>
    {history.isLoading ? <LoadingState /> : history.error ? <div className="space-y-2"><ErrorState message={t('me.historyError')} /><Button type="button" variant="secondary" onClick={() => void history.refetch()}>{t('me.retry')}</Button></div> : history.data ? <>
      <div className="max-w-sm"><ProfileStatCard label={t('me.prizesEarned')} value={formatPicklePoints(totalPrizes(history.data))} /></div>
      <Card as="section"><h2 className="ds-section-title text-[#F8FAFC]">{t('me.recentTransactions')}</h2>
        {!history.data.length ? <p className="mt-3 text-sm text-[#B6C2D4]">{t('me.noTransactions')}</p> : <ul className="mt-3 divide-y divide-[#2B3D58]">{[...history.data].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id)).slice(0, 5).map(item => { const isPayout = item.kind === 'payout' || item.kind === 'payout_reversal'; return <li key={item.id} className="flex flex-wrap justify-between gap-3 py-3 text-sm"><div><p className="font-semibold text-[#F8FAFC]">{t(`bets.kinds.${item.kind}`)}{item.seasonName ? ` · ${item.seasonName}` : ''}</p><p className="mt-1 text-xs text-[#B6C2D4]">{new Date(item.createdAt).toLocaleString(i18n.language)}{isPayout && item.reason ? ` · ${item.reason}` : ''}</p></div><strong className="text-[#34D399] tabular-nums">{formatSignedPicklePoints(item.amount, isPayout ? 6 : 2)}</strong></li> })}</ul>}
      </Card>
    </> : null}
  </div>
}
