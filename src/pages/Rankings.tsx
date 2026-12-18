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

function RatingRankings() {
  const {activeSeason} = useSeason()
  useTournamentRealtime(activeSeason?.id)
  const { t,i18n } = useTranslation()
  const {league}=useLeague()
  const { data: rankings, isError, error, isLoading } = usePlayerRankings()
  const honors = useRankingHonors(rankings)

  if (rankings?.[0]?.ranked) return <LiveBoard rows={rankings} honors={honors} />
  if (isError) return <ErrorState message={(error as Error).message} />
  if (usesRanked(league.id)) return <p className="rounded-xl border border-slate-700/75 bg-slate-900/75 p-5 text-slate-200">{isLoading ? t('common.loading') : i18n.language.startsWith('vi') ? 'Mùa xếp hạng chưa bắt đầu.' : 'Ranked Season 1 has not started yet.'}</p>

  return (
    <div>
      <p className="mb-4 rounded-xl border border-sky-400/25 bg-sky-950/45 px-3.5 py-2.5 text-sm text-sky-100">
        {t('rankings.methodNote')}
      </p>

      {isLoading ? (
        <p className="text-sm text-slate-400">{t('common.loading')}</p>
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

  return <div>
    <SetupBanner />
    <section
      className="rounded-2xl border border-slate-700/80 bg-[#090e1a] p-4 text-slate-100 shadow-xl sm:p-5"
      style={{
        backgroundImage:
          'radial-gradient(ellipse at 16% 0%, rgba(16, 185, 129, 0.14), transparent 48%), radial-gradient(ellipse at 85% 4%, rgba(99, 102, 241, 0.10), transparent 46%), linear-gradient(180deg, #0d1424 0%, #080c16 100%)',
      }}
    >
      <div className="mb-4 flex flex-col gap-3 sm:mb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 tabIndex={-1} className="break-words text-xl font-extrabold tracking-tight text-white sm:text-2xl">
            {t('rankings.title')}
          </h1>
          <p className="mt-1 text-sm text-slate-300">{subtitle}</p>
        </div>
        <div
          role="tablist"
          aria-label={t('rankings.title')}
          className="flex gap-1.5 rounded-xl border border-slate-700/80 bg-slate-900/85 p-1 sm:min-w-72"
        >
          {(['rating', 'pickle'] as const).map((tab) => (
            <button
              key={tab}
              id={`rankings-tab-${tab}`}
              type="button"
              role="tab"
              aria-selected={selected === tab}
              aria-controls={`rankings-panel-${tab}`}
              tabIndex={selected === tab ? 0 : -1}
              onClick={() => selectTab(tab)}
              onKeyDown={(event) => {
                if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
                  event.preventDefault()
                  const next = event.key === 'Home' ? 'rating' : event.key === 'End' ? 'pickle' : tab === 'rating' ? 'pickle' : 'rating'
                  selectTab(next)
                  document.getElementById(`rankings-tab-${next}`)?.focus()
                }
              }}
              className={`min-h-10 flex-1 rounded-lg px-3 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                selected === tab
                  ? 'bg-emerald-600 text-white shadow-[0_2px_10px_rgba(16,185,129,0.28)]'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              {tab === 'pickle' ? t('pickle.pointsTab') : isRanked ? t('rankings.rankedTab') : t('pickle.ratingTab')}
            </button>
          ))}
        </div>
      </div>

      <div id="rankings-panel-rating" role="tabpanel" aria-labelledby="rankings-tab-rating" tabIndex={0} hidden={selected !== 'rating'}>
        {selected === 'rating' ? <RatingRankings /> : null}
      </div>
      <div id="rankings-panel-pickle" role="tabpanel" aria-labelledby="rankings-tab-pickle" tabIndex={0} hidden={selected !== 'pickle'}>
        {selected === 'pickle' ? <PicklePointsRankings /> : null}
      </div>
    </section>
  </div>
}
