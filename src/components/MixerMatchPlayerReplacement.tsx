import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useMatches } from '../hooks/useMatches'
import { usePlayerPool } from '../hooks/usePlayerPool'
import { useConfirm } from '../lib/confirmation'
import { mixerBetCount, replaceMixerPlayer } from '../lib/mixerApi'
import { currentLineup } from '../lib/mixerPlayers'
import { mixerLimits, mixerMatchupKey, mixerMetrics } from '../lib/mixer'
import type { MatchWithTeams, Season } from '../types'
import { Button } from './ui'

const field =
  'mt-1 min-h-11 w-full rounded-xl border border-[#64748B] bg-[#0B1422] px-3 text-base text-[#F8FAFC] outline-none focus-visible:border-[#34D399] focus-visible:ring-2 focus-visible:ring-[#34D399]/35 sm:text-sm'

export function MixerMatchPlayerReplacement({ match, season }: { match: MatchWithTeams; season: Season }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  if (!season.mixer_plan || match.status !== 'scheduled' || match.live_status === 'playing' || match.result_recorded_at) return null
  return open ? <Replacement match={match} season={season} close={() => setOpen(false)} />
    : <Button variant="secondary" type="button" onClick={() => setOpen(true)}>{t('matchReplacement.action')}</Button>
}

function Replacement({ match, season, close }: { match: MatchWithTeams; season: Season; close: () => void }) {
  const { t } = useTranslation()
  const confirm = useConfirm()
  const client = useQueryClient()
  const pool = usePlayerPool('balancing')
  const fixtures = useMatches(match.season_id)
  const plan = season.mixer_plan!
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const lineup = [...(match.home_pool_player_ids ?? []), ...(match.away_pool_player_ids ?? [])]
  const busy = new Set(fixtures.data?.filter(m => m.live_status === 'playing')
    .flatMap(m => [...(m.home_pool_player_ids ?? []), ...(m.away_pool_player_ids ?? [])]))
  const candidates = pool.data?.filter(p => plan.rosterIds.includes(p.id) && p.status === 'active' &&
    !lineup.includes(p.id) && !busy.has(p.id)) ?? []
  const name = (id: string) => pool.data?.find(p => p.id === id)?.name ?? '—'
  const replacement = useMutation({
    mutationFn: async () => {
      if (!fixtures.data || !pool.data || season.mixer_lineup_revision == null) throw new Error('MIXER_STALE')
      const matches = fixtures.data.filter(m => m.status !== 'cancelled')
      const index = matches.findIndex(m => m.id === match.id)
      if (index < 0) throw new Error('MIXER_STALE')
      // A live substitution can move a player between originally simultaneous games.
      // Count each match separately here. Live court occupancy is checked again in SQL.
      const games = matches.map((m, i) => {
        const swap = (id: string) => i === index && id === from ? to : id
        return { id: i + 1, round: i + 1, homePoolPlayerIds: m.home_pool_player_ids!.map(swap), awayPoolPlayerIds: m.away_pool_player_ids!.map(swap) }
      })
      const key = mixerMatchupKey(games[index]!)
      // Cancelled matches can be restored, so reserve their pairings too.
      if (fixtures.data.some(other => other.id !== match.id && mixerMatchupKey(currentLineup(other)) === key)) {
        throw new Error('MIXER_DUPLICATE')
      }
      const metrics = mixerMetrics({ ...plan, games }, pool.data)
      const counts = metrics.players.map(p => p.games)
      const warnings: string[] = []
      if (Math.min(...counts) < 1 || Math.max(...counts) > 12 || Math.max(...counts) - Math.min(...counts) > 1) {
        warnings.push(t('mixer.warning'))
      }
      if (matches.some(m => m.id !== match.id && m.round_number === match.round_number &&
        (m.home_pool_player_ids?.includes(to) || m.away_pool_player_ids?.includes(to)))) warnings.push(t('mixer.conflict'))
      const game = games[index]!
      const teammates = (game.homePoolPlayerIds.includes(to) ? game.homePoolPlayerIds : game.awayPoolPlayerIds)
        .filter(id => id !== to)
      const opponents = game.homePoolPlayerIds.includes(to) ? game.awayPoolPlayerIds : game.homePoolPlayerIds
      const meetings = (ids: string[], pairs: Map<string, number>) =>
        ids.length ? Math.max(...ids.map(id => pairs.get([id, to].sort().join(':')) ?? 0)) : 0
      const values = {
        maxPartnerMeetings: meetings(teammates, metrics.partners),
        maxOpponentMeetings: meetings(opponents, metrics.opponents),
        maxMatchProbability: metrics.favorites[index]!,
        maxRatingDifference: metrics.spreads[index]!,
      }
      for (const key of mixerLimits) {
        const cap = plan.settings[key]
        if (cap == null || values[key] <= cap + 2e-8) continue
        const scale = key === 'maxMatchProbability' ? 100 : 1
        warnings.push(t('mixer.limit', { label: t('mixer.' + key), value: +(values[key] * scale).toFixed(3), cap: cap * scale }))
      }
      const bets = await mixerBetCount(match.id)
      const accepted = await confirm(t('matchReplacement.confirm', { outgoing: name(from), incoming: name(to) }), {
        title: t('matchReplacement.action'), confirmLabel: t('matchReplacement.action'),
        details: <div className="space-y-2 text-sm">
          {metrics.players.filter(p => p.id === from || p.id === to).map(p =>
            <p key={p.id}>{t('mixer.counts', { name: name(p.id), games: p.games })}</p>)}
          {warnings.map(message => <p key={message} className="text-amber-300">{message}</p>)}
          <p>{t('mixer.void', { count: bets })}</p>
        </div>,
      })
      if (!accepted) return false
      await replaceMixerPlayer(match, from, to, bets, season.mixer_lineup_revision)
      return true
    },
    onSettled: async changed => {
      if (changed === false) return
      await Promise.all(['seasons', 'matches', 'bets', 'pickle-points', 'player-pool'].map(key =>
        client.invalidateQueries({ queryKey: [key] })))
      if (changed) close()
    },
  })
  return <fieldset className="space-y-3 rounded-2xl border border-[#2B3D58] bg-[#19283D] p-4 text-sm text-[#F8FAFC]" disabled={replacement.isPending}>
    <div>
      <label htmlFor={`mixer-sub-from-${match.id}`} className="block font-medium text-[#F8FAFC]">{t('matchReplacement.outgoing')}</label>
      <select id={`mixer-sub-from-${match.id}`} className={field} value={from} onChange={e => setFrom(e.target.value)}>
        <option value="">{t('matchReplacement.selectPlayer')}</option>
        {lineup.map(id => <option key={id} value={id}>{name(id)}</option>)}
      </select>
    </div>
    <div>
      <label htmlFor={`mixer-sub-to-${match.id}`} className="block font-medium text-[#F8FAFC]">{t('matchReplacement.incoming')}</label>
      <select id={`mixer-sub-to-${match.id}`} className={field} value={to} onChange={e => setTo(e.target.value)}>
        <option value="">{t('matchReplacement.selectPlayer')}</option>
        {candidates.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
    </div>
    {(replacement.isError || pool.isError || fixtures.isError) && (
      <p role="alert" className="text-amber-300">
        {t(
          replacement.error?.message?.includes('MIXER_DUPLICATE') ? 'mixer.duplicate'
          : replacement.error && /BET_LINEUP/i.test(String((replacement.error as Error).message))
            ? 'mixer.replaceSettledBet'
            : replacement.error && /MIXER_STALE/i.test(String((replacement.error as Error).message))
              ? 'mixer.replaceStale'
              : 'mixer.replaceError',
        )}
      </p>
    )}
    <div className="flex flex-wrap gap-2">
      <Button type="button" variant="primary" disabled={!lineup.includes(from) || !candidates.some(p => p.id === to) || !fixtures.data}
        onClick={() => replacement.mutate()}>{t('matchReplacement.action')}</Button>
      <Button type="button" variant="secondary" onClick={close}>{t('common.cancel')}</Button>
    </div>
  </fieldset>
}
