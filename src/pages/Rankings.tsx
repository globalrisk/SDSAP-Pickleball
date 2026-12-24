import { useTournamentRealtime } from '../hooks/useTournamentRealtime'
import { useSeason } from '../context/SeasonContext'
import { LiveBoard } from '../components/Ranked'
import { usesRanked } from '../lib/ranked'
import { useTranslation } from 'react-i18next'
import { ErrorState, SetupBanner } from '../components/Layout'
import { PlayerRankingsTable } from '../components/PlayerRankingsTable'
import { usePlayerRankings } from '../hooks/usePlayerRankings'
import { useRankingHonors } from '../hooks/useRankingHonors'
import { useSearchParams } from 'react-router-dom'
import { PicklePointsRankings } from '../components/PicklePointsRankings'
import { useLeague } from '../context/LeagueContext'
import { Card, EmptyPanel, LoadingPanel, NoticeBanner, SegmentedControl } from '../components/ui'

function RatingRankings() {
  const { activeSeason } = useSeason()
  useTournamentRealtime(activeSeason?.id)
  const { t, i18n } = useTranslation()
  const { league } = useLeague()
  const { data: rankings, isError, error, isLoading } = usePlayerRankings()
  const honors = useRankingHonors(rankings)

  if (rankings?.[0]?.ranked) return <LiveBoard rows={rankings} honors={honors} />
  if (isError) return <ErrorState message={(error as Error).message} />
  if (usesRanked(league.id)) {
    return isLoading
      ? <LoadingPanel label={t('common.loading')} />
      : <EmptyPanel title={i18n.language.startsWith('vi') ? 'Mùa xếp hạng chưa bắt đầu.' : 'Ranked Season 1 has not started yet.'} />
  }

  return (
    <div className="space-y-4">
      <NoticeBanner tone="info">{t('rankings.methodNote')}</NoticeBanner>
      {isLoading ? (
        <LoadingPanel label={t('common.loading')} />
      ) : (
        <PlayerRankingsTable rows={rankings ?? []} honors={honors} />
      )}
    </div>
  )
}

export function RankingsPage() {
  const { t } = useTranslation()
  const { league } = useLeague()
  const isRanked = usesRanked(league.id)
  const [params, setParams] = useSearchParams()
  const selected = params.get('tab') === 'pickle' ? 'pickle' : 'rating'
  function selectTab(tab: 'rating' | 'pickle') {
    setParams((prev) => {
      const next = new URLSearchParams(prev)
      if (tab === 'rating') next.delete('tab')
      else next.set('tab', tab)
      return next
    }, { replace: true })
  }
  const subtitle = selected === 'pickle'
    ? t('pickle.leagueLeaderboard', { name: league.name })
    : isRanked
      ? league.name
      : t('rankings.subtitle')

  return (
    <div className="space-y-6">
      <SetupBanner />
      <Card as="section" tone="default" className="space-y-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <h1 tabIndex={-1} className="ds-page-title break-words">
              {t('rankings.title')}
            </h1>
            <p className="mt-1.5 text-sm text-[#B6C2D4]">{subtitle}</p>
          </div>
          <SegmentedControl<'rating' | 'pickle'>
            mode="tabs"
            ariaLabel={t('rankings.title')}
            value={selected}
            onValueChange={selectTab}
            fullWidth={false}
            className="w-full sm:w-auto sm:min-w-72"
            options={[
              {
                value: 'rating',
                label: isRanked ? t('rankings.rankedTab') : t('pickle.ratingTab'),
                id: 'rankings-tab-rating',
                controls: 'rankings-panel-rating',
              },
              {
                value: 'pickle',
                label: t('pickle.pointsTab'),
                id: 'rankings-tab-pickle',
                controls: 'rankings-panel-pickle',
              },
            ]}
          />
        </div>

        <div id="rankings-panel-rating" role="tabpanel" aria-labelledby="rankings-tab-rating" tabIndex={0} hidden={selected !== 'rating'}>
          {selected === 'rating' ? <RatingRankings /> : null}
        </div>
        <div id="rankings-panel-pickle" role="tabpanel" aria-labelledby="rankings-tab-pickle" tabIndex={0} hidden={selected !== 'pickle'}>
          {selected === 'pickle' ? <PicklePointsRankings /> : null}
        </div>
      </Card>
    </div>
  )
}
