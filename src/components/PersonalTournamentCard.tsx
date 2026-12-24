import { useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLeague } from '../context/LeagueContext'
import { useSeason } from '../context/SeasonContext'
import { useBetData } from '../hooks/useBets'
import { useMatchPlayerMeta } from '../hooks/useMatchPlayerMeta'
import type { MatchWithTeams } from '../types'
import { useMatches } from '../hooks/useMatches'
import { usePlayerPool } from '../hooks/usePlayerPool'
import { usePersonalPlayer } from '../hooks/usePersonalPlayer'
import { matchBettingStatus } from '../lib/matchBetting'
import { buildPersonalTournament } from '../lib/personalTournament'
import { seasonMatchPlayers } from '../lib/playerMatches'
import { buildTournamentView } from '../lib/tournamentMode'
import { HomeFixtureCard } from './HomeFixtureCard'
import { PersonalTournamentDetails } from './PersonalTournamentDetails'
import { PlayerPicker } from './PlayerPicker'
import {
  Button,
  ButtonLink,
  Card,
  EmptyPanel,
  ErrorPanel,
  IconButton,
  LoadingPanel,
  NoticeBanner,
  SectionHeader,
  StatusBadge,
} from './ui'

export function PersonalTournamentCard({ overview }: { overview?: (id?: string) => React.ReactNode } = {}) {
  const { t, i18n } = useTranslation()
  const { leaguePath } = useLeague()
  const { selectedSeason: season, isLoading: seasonLoading, isSelectedSeasonActive } = useSeason()
  const pool = usePlayerPool()
  const fixtures = useMatches()
  const selectId = useId()
  const [options, setOptions] = useState(false)
  const meta = useMatchPlayerMeta()
  const betData = useBetData({ includeHistory: false })
  const players = useMemo(
    () => seasonMatchPlayers(fixtures.data ?? [], season?.id, pool.data ?? [], i18n.language),
    [fixtures.data, season?.id, pool.data, i18n.language],
  )
  const preference = usePersonalPlayer(players, betData.account.data?.playerId)
  const { player } = preference
  const matchList = fixtures.data ?? []
  const summary = player && season ? buildPersonalTournament(player.id, season.id, matchList, []) : null
  const tournament = buildTournamentView(matchList)
  const playing = isSelectedSeasonActive ? (summary ? summary.playingMatch : tournament.playing[0]) : null
  const upNext = isSelectedSeasonActive ? (summary ? summary.upNextMatch : tournament.upNext) : null
  const scheduled = summary ? summary.remainingMatches : tournament.matches.filter(match => match.status === 'scheduled')
  const displayOrder = [...scheduled].sort((a, b) => {
    const priority = (id: string) => id === playing?.id ? 0 : id === upNext?.id ? 1 : 2
    return priority(a.id) - priority(b.id) || a.round_number - b.round_number
      || (a.mixer_sequence_number ?? a.duel_sequence_number ?? 0) - (b.mixer_sequence_number ?? b.duel_sequence_number ?? 0)
      || a.id.localeCompare(b.id)
  })
  const guestMatch = displayOrder[0] ?? tournament.recentResult
  const upcoming = !isSelectedSeasonActive ? [] : player ? displayOrder.slice(0, 3) : guestMatch ? [guestMatch] : []
  const names = new Map(players.map(item => [item.id, item.name]))
  const playerDetails = new Map(pool.data?.map(item => [item.id, item]))
  const loading = seasonLoading || fixtures.isLoading
  const firstOpen = upcoming.find(match => matchBettingStatus(match) === 'open')

  function renderMatch(match: MatchWithTeams, featured = false) {
    return (
      <HomeFixtureCard
        key={match.id}
        match={match}
        names={names}
        players={playerDetails}
        playerId={player?.id}
        playing={match.id === playing?.id}
        queued={match.id === upNext?.id}
        featured={featured}
        showLogin={match.id === firstOpen?.id}
        meta={meta}
        betData={betData}
        pool={pool}
        footerAction={
          <ButtonLink
            variant={featured ? 'primary' : 'secondary'}
            size={featured ? 'lg' : 'md'}
            fullWidth
            showArrow
            to={leaguePath(`/matches?scope=${player ? 'mine' : 'all'}&status=all&match=${encodeURIComponent(match.id)}`)}
          >
            {t('ux.view')}
          </ButtonLink>
        }
      />
    )
  }

  return (
    <>
      <section className="min-w-0 space-y-6" aria-labelledby={`${selectId}-title`}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 flex-1">
            <h2 id={`${selectId}-title`} className="ds-page-title wrap-anywhere">
              {player ? t('ux.hello', { name: player.name }) : t('matches.title')}
            </h2>
            {player && !loading && !fixtures.isError && scheduled.length > 0 ? (
              <p className="mt-1 text-sm text-[#B6C2D4]">{t('home.remaining', { count: scheduled.length })}</p>
            ) : null}
          </div>
          <div className="flex min-w-0 items-center gap-2 sm:max-w-[58%]">
            <label htmlFor={selectId} className="sr-only">{t('personal.selectName')}</label>
            <PlayerPicker
              id={selectId}
              players={preference.choices}
              personal={player?.id}
              value={player?.id ?? ''}
              disabled={loading || !preference.choices.length}
              onValueChange={value => { setOptions(false); preference.selectPlayer(value) }}
            />
            {player ? (
              <IconButton
                variant="secondary"
                aria-label={t('home.options')}
                aria-expanded={options}
                onClick={() => setOptions(!options)}
              >
                <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
                  <circle cx="4" cy="10" r="1.8" />
                  <circle cx="10" cy="10" r="1.8" />
                  <circle cx="16" cy="10" r="1.8" />
                </svg>
              </IconButton>
            ) : null}
          </div>
        </div>

        {player && options ? (
          <Card tone="elevated" className="flex flex-wrap items-center justify-between gap-3 py-3">
            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-medium text-[#F8FAFC]">
              <input
                type="checkbox"
                checked={preference.remember}
                onChange={event => preference.setRemember(event.target.checked)}
                className="size-4.5 accent-[#34D399]"
              />
              {t('personal.remember')}
            </label>
            <ButtonLink to={leaguePath(`/players/${player.id}`)} variant="secondary" size="md" showArrow>
              {t('personal.viewProfile')}
            </ButtonLink>
          </Card>
        ) : null}

        {!player && !preference.playerId && preference.choices.length > 0 ? (
          <NoticeBanner tone="info">{t('home.choose')}</NoticeBanner>
        ) : null}
        {preference.playerId && season && fixtures.isSuccess && !player ? (
          <NoticeBanner tone="warning">{t('personal.playerUnavailable')}</NoticeBanner>
        ) : null}
        {preference.playerId && preference.remember && !preference.storageAvailable ? (
          <NoticeBanner tone="warning">{t('personal.storageUnavailable')}</NoticeBanner>
        ) : null}

        {loading ? (
          <LoadingPanel label={t('common.loading')} />
        ) : fixtures.isError && !fixtures.data ? (
          <ErrorPanel
            title={t('error.title')}
            message={t('personal.matchesError')}
            action={
              <Button variant="secondary" size="md" onClick={() => void fixtures.refetch()}>
                {t('personal.retry')}
              </Button>
            }
          />
        ) : (
          <div className="space-y-6">
            {player && summary?.hasFixtures && (!isSelectedSeasonActive || !summary.remaining) ? (
              <Card tone={isSelectedSeasonActive ? 'accent' : 'default'} className="space-y-2">
                <StatusBadge tone={isSelectedSeasonActive ? 'success' : 'warning'}>
                  {t(isSelectedSeasonActive ? 'status.completed' : 'season.archived')}
                </StatusBadge>
                <h3 className="ds-section-title">{t(isSelectedSeasonActive ? 'ux.finished' : 'ux.history')}</h3>
              </Card>
            ) : null}

            {!upcoming.length && !summary?.hasFixtures ? (
              <EmptyPanel
                title={t(player ? 'personal.noFixtures' : 'live.noMatchesTitle')}
                action={
                  <ButtonLink to={leaguePath('/matches?scope=all')} variant="secondary" size="md" showArrow>
                    {t('home.allMatches')}
                  </ButtonLink>
                }
              />
            ) : null}

            {upcoming[0] ? (
              <div className="space-y-2.5">
                {player && !playing ? (
                  <p className="text-sm font-semibold text-[#34D399]">
                    {t(upNext ? 'ux.prepare' : 'personal.flexibleOrder')}
                  </p>
                ) : null}
                {renderMatch(upcoming[0], true)}
              </div>
            ) : null}

            {summary ? (
              <Card tone="default" padded={false} className="overflow-hidden">
                <dl className="grid grid-cols-3 divide-x divide-[#2B3D58] text-center">
                  {(['played', 'wins', 'remaining'] as const).map(metric => (
                    <div key={metric} className="px-2 py-4">
                      <dt className="text-xs font-semibold tracking-wide text-[#B6C2D4] uppercase">
                        {t('ux.' + metric)}
                      </dt>
                      <dd className="ds-score mt-1.5 text-[#F8FAFC]">{summary[metric]}</dd>
                    </div>
                  ))}
                </dl>
              </Card>
            ) : null}

            {player && upcoming.length === 1 ? (
              <div className="flex justify-end">
                <ButtonLink variant="secondary" size="md" showArrow to={leaguePath('/matches?scope=mine&status=all')}>
                  {t('ux.mine')}
                </ButtonLink>
              </div>
            ) : null}

            {player && upcoming.length > 1 ? (
              <div className="space-y-3">
                <SectionHeader
                  headingAs="h3"
                  title={t('ux.upcoming')}
                  className="mb-0"
                  action={
                    <ButtonLink variant="tertiary" size="md" showArrow to={leaguePath('/matches?scope=mine&status=upcoming')}>
                      {t('ux.more')}
                    </ButtonLink>
                  }
                />
                <div className="space-y-3">{upcoming.slice(1).map(match => renderMatch(match, false))}</div>
              </div>
            ) : null}

            {player && season && summary?.results.length ? (
              <div className="space-y-3">
                <SectionHeader
                  headingAs="h3"
                  title={t('ux.results')}
                  className="mb-0"
                  action={
                    <ButtonLink
                      variant="tertiary"
                      size="md"
                      showArrow
                      to={leaguePath('/matches?scope=mine&status=results')}
                      aria-label={t('ux.results')}
                    >
                      {t('ux.more')}
                    </ButtonLink>
                  }
                />
                <PersonalTournamentDetails key={`${season.id}:${player.id}`} player={player} season={season} matches={matchList} />
                <div className="space-y-3">
                  {summary.results.filter(m => m.status === 'completed' || m.status === 'forfeit').slice(0, 3).map(match => renderMatch(match, false))}
                </div>
              </div>
            ) : null}

            {(!player || !summary?.hasFixtures) && upcoming.length > 0 ? (
              <div>
                <ButtonLink to={leaguePath('/matches?scope=all')} variant="secondary" size="md" showArrow>
                  {t('home.allMatches')}
                </ButtonLink>
              </div>
            ) : null}
          </div>
        )}
      </section>
      {overview?.(player?.id)}
    </>
  )
}
