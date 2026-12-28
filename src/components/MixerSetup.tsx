import { MixerPlayers } from './MixerPlayers'
import { FixtureProgress } from './FixtureProgress'
import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { isValidMixerSettings, mixerDistribution, mixerLimits, mixerMetrics, type MixerPlan, type MixerSettings } from '../lib/mixer'
import { generateMixer, saveMixer, type MixerPreview } from '../lib/mixerApi'
import type { PoolPlayer, Season } from '../types'
import { Button } from './ui'

const field =
  'mt-1 block min-h-11 w-full rounded-xl border border-[#64748B] bg-[#0B1422] px-3 text-base text-[#F8FAFC] outline-none focus-visible:border-[#34D399] focus-visible:ring-2 focus-visible:ring-[#34D399]/35 sm:text-sm'
const percent = (value: number) => (value * 100).toFixed(1) + '%'

function Schedule({ plan, pool, preview }: { plan: MixerPlan; pool: PoolPlayer[]; preview?: MixerPreview }) {
  const { t } = useTranslation()
  const names = new Map(pool.map(p => [p.id, p.name]))
  const pair = (ids: string[]) => ids.map(id => names.get(id) ?? '—').join(' + ')
  const metrics = preview?.metrics ?? (() => {
    try { return mixerMetrics(plan, pool) } catch { return undefined }
  })()
  return <div className="space-y-3 text-sm">
    <h3 className="ds-section-title text-[#F8FAFC]">{t(preview ? 'mixer.preview' : 'mixer.original')}</h3>
    {metrics && <>
      <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {Object.entries({
          uniquePartners: metrics.partners.size, uniqueOpponents: metrics.opponents.size,
          longestRun: metrics.longestRun, longestRest: metrics.longestRest, doubleRests: metrics.doubleRests,
          avgTeammates: metrics.avgTeammates.toFixed(1), avgOpponents: metrics.avgOpponents.toFixed(1),
          average: percent(metrics.average), worst: percent(metrics.maxMatchProbability),
          totalGames: plan.games.length, rounds: metrics.rounds,
          utilization: percent(metrics.utilization), unused: metrics.unused,
        }).map(([key, value]) =>
          <div key={key} className="min-w-0 rounded-xl border border-[#2B3D58] bg-[#0B1422] p-3 [overflow-wrap:anywhere]">
            <dt className="text-xs font-medium text-[#B6C2D4]">{t('mixer.' + key)}</dt>
            <dd className="mt-1 text-lg font-bold tabular-nums text-[#F8FAFC]">{value}</dd>
          </div>)}
      </dl>
      <details className="rounded-xl border border-[#2B3D58] bg-[#0B1422] px-3.5 py-1">
        <summary className="min-h-11 cursor-pointer content-center font-semibold text-[#34D399]">{t('mixer.players')}</summary>
        <MixerPlayers players={metrics.players} names={names} />
      </details>
    </>}
    <ol className="divide-y divide-[#2B3D58]/70 rounded-xl border border-[#2B3D58] bg-[#0B1422] px-3.5">
      {plan.games.map((game, index) => <li className="py-3" key={index}>
        <div className="text-xs font-semibold text-[#34D399]">{t('mixer.round', { round: game.round, game: index + 1 })}
          {metrics && ' · ' + percent(metrics.favorites[index]!)}</div>
        <div className="mt-1 grid grid-cols-[1fr_auto_1fr] gap-2 text-[#F8FAFC] [overflow-wrap:anywhere]">
          <span>{pair(game.homePoolPlayerIds)}</span><span className="text-[#B6C2D4]">vs</span>
          <span className="text-right">{pair(game.awayPoolPlayerIds)}</span>
        </div>
      </li>)}
    </ol>
  </div>
}

interface Props {
  season: Season
  rosterIds: string[]
  pool: PoolPlayer[]
  editable: boolean
  refresh: () => Promise<unknown>
}

export function MixerSetup({ season, rosterIds, pool, editable, refresh }: Props) {
  const { t } = useTranslation()
  const size = rosterIds.length
  const [settings, setSettings] = useState<MixerSettings>(season.mixer_plan?.settings ?? {
    matchCount: size, courtCount: Math.min(season.live_court_count || 1, Math.floor(size / 4)),
    maxPartnerMeetings: null, maxOpponentMeetings: null, maxMatchProbability: 0.6, maxRatingDifference: null,
  })
  const generate = useMutation({ mutationFn: () => generateMixer(season, rosterIds, settings) })
  const save = useMutation({
    mutationFn: (preview: MixerPreview) => saveMixer(season.id, preview),
    onSuccess: async () => { await refresh() },
    onError: async () => { await refresh() },
  })
  if (!editable) return season.mixer_plan ? <Schedule plan={season.mixer_plan} pool={pool} /> : null
  if (size < 5 || size > 16) return <p role="status" className="text-sm text-[#B6C2D4]">{t('mixer.roster')}</p>

  const { base, extra, min, max, equal } = mixerDistribution(size, settings.matchCount)
  const result = generate.data
  const preview = result?.plan ? result : undefined
  const busy = generate.isPending || save.isPending
  const error = generate.error ?? save.error
  const invalid = !isValidMixerSettings(size, settings)
  const games = base + Number(extra > 0)
  const impossible = !invalid && (
    (settings.maxPartnerMeetings ?? Infinity) * (size - 1) < games ||
    (settings.maxOpponentMeetings ?? Infinity) * (size - 1) < 2 * games
  )
  const errorKey = !error ? null
    : /MIXER_DUPLICATE/.test(error.message) ? 'mixer.duplicate'
    : /Ratings changed/i.test(error.message) ? 'mixer.staleRatings'
      : /already generated/i.test(error.message) ? 'mixer.staleSaved'
        : /roster/i.test(error.message) ? 'mixer.staleRoster'
          : /STALE|REVISION|HASH/i.test(error.message) ? 'mixer.stale'
            : 'mixer.error'

  function change(update: Partial<MixerSettings>) {
    generate.reset()
    save.reset()
    setSettings(current => ({ ...current, ...update }))
  }

  return <section className="space-y-4 rounded-2xl border border-[#2B3D58] bg-[#111C2E] p-5 text-[#F8FAFC] shadow-md">
    <h2 className="ds-section-title text-[#F8FAFC]">{t('mixer.title')}</h2>
    <p className="text-sm text-[#B6C2D4]">{t('mixer.unique')}</p>
    <form onSubmit={event => {
      event.preventDefault()
      save.reset()
      generate.mutate()
    }}>
      <fieldset disabled={busy} className="min-w-0 space-y-4 text-sm">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="mixer-matches" className="block font-medium text-[#F8FAFC]">{t('mixer.matches', { min, max })}</label>
            <input id="mixer-matches" className={field} type="number" required min={min} max={max} value={settings.matchCount || ''}
              onChange={e => change({ matchCount: Number(e.target.value) })} />
          </div>
          <div>
            <label htmlFor="mixer-courts" className="block font-medium text-[#F8FAFC]">{t('mixer.courts')}</label>
            <select id="mixer-courts" className={field} value={settings.courtCount} onChange={e => change({ courtCount: Number(e.target.value) })}>
              {Array.from({ length: Math.floor(size / 4) }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
            </select>
          </div>
        </div>
        <div>
          <p className="text-[#B6C2D4]">{t('mixer.equal')}</p>
          <div className="mt-2 flex flex-wrap gap-2">{equal.map(count => {
            const selected = count === settings.matchCount
            return <button type="button" key={count} aria-pressed={selected}
              className={`ds-interactive min-h-11 min-w-11 cursor-pointer rounded-xl border px-3 font-semibold tabular-nums ${
                selected
                  ? 'border-ds-accent bg-ds-accent text-ds-accent-ink shadow-sm'
                  : 'border-[#64748B] bg-ds-secondary text-ds-text hover:bg-ds-secondary-hover'
              }`}
              onClick={() => change({ matchCount: count })}>{count}</button>
          })}</div>
        </div>
        {!invalid && <p aria-live="polite" className="font-medium text-[#34D399]">
          {t('mixer.distribution', { players: size - extra, games: base })}
          {extra > 0 && ' · ' + t('mixer.distribution', { players: extra, games: base + 1 })}
        </p>}
        <p className="text-[#B6C2D4]">{t('mixer.activeCap', {
          cap: settings.maxMatchProbability == null ? t('mixer.auto') : percent(settings.maxMatchProbability),
        })}</p>
        <details className="rounded-xl border border-[#2B3D58] bg-[#0B1422] px-3.5 py-2">
          <summary className="min-h-11 cursor-pointer content-center font-semibold text-[#34D399]">{t('mixer.advanced')}</summary>
          <div className="grid gap-3 pb-2 pt-2 sm:grid-cols-2">{mixerLimits.map(key => {
            const probability = key === 'maxMatchProbability'
            const value = settings[key]
            const help = probability ? t('mixer.capHelp') : key === 'maxPartnerMeetings' ? t('mixer.partnerHelp')
              : key === 'maxOpponentMeetings' ? t('mixer.opponentHelp') : null
            return <div key={key}>
              <label htmlFor={`mixer-limit-${key}`} className="block font-medium text-[#F8FAFC]">{t('mixer.' + key)}</label>
              <input id={`mixer-limit-${key}`} type="number" className={field} placeholder={t('mixer.auto')}
                aria-describedby={help ? `help-${key}` : undefined}
                min={probability ? 50 : key === 'maxRatingDifference' ? 0 : 1}
                max={probability ? 100 : undefined} step={key.endsWith('Meetings') ? 1 : 'any'}
                value={value == null ? '' : probability ? Number((value * 100).toFixed(6)) : value}
                onChange={e => change({ [key]: e.target.value === '' ? null : Number(e.target.value) / (probability ? 100 : 1) })} />
              {help && <p id={`help-${key}`} className="mt-1 text-xs text-[#B6C2D4]">{help}</p>}
            </div>
          })}</div>
        </details>
        {impossible && <p role="alert" className="text-amber-300">{t('mixer.impossible')}</p>}
        <Button type="submit" variant={preview ? 'secondary' : 'primary'} disabled={invalid}>
          {t(generate.isPending ? 'mixer.searching' : result || error ? 'mixer.retry' : 'mixer.generate')}
        </Button>
      </fieldset>
    </form>
    {(generate.isPending || (preview && save.isIdle)) && <FixtureProgress key={generate.submittedAt}
      label={t('mixer.searching')} complete={!!preview} />}
    {errorKey && <p role="alert" className="text-amber-300">{t(errorKey)}</p>}
    {result && result.status !== 'OPTIMAL' && <p role="status" className="text-amber-300">{t('mixer.' + result.status)}</p>}
    {result?.suggestions && <div className="space-y-2 text-sm">
      <p>{t('mixer.suggestHelp')}</p>
      <button type="button" className="min-h-11 w-full rounded-xl border border-[#64748B] p-3 text-left font-semibold text-[#34D399]"
        onClick={() => change(result.suggestions!)}>
        {t('mixer.apply')}
        {mixerLimits.map(key => {
          const value = result.suggestions?.[key]
          if (value === undefined) return null
          return <span className="block" key={key}>{t('mixer.' + key)} → {value == null ? t('mixer.auto') : key === 'maxMatchProbability' ? percent(value) : value}</span>
        })}
      </button>
    </div>}
    {preview && <>
      <Schedule plan={preview.plan} pool={pool} preview={preview} />
      {save.isPending && <FixtureProgress saving label={t('fixtureProgress.saving')} />}
      <Button type="button" variant="primary" disabled={busy || save.isError || save.isSuccess} onClick={() => save.mutate(preview)}>
        {t(save.isPending ? 'common.loading' : 'mixer.save')}
      </Button>
    </>}
  </section>
}
