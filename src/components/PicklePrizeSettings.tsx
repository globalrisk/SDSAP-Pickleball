import { useId, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useLeague } from '../context/LeagueContext'
import { useSeason } from '../context/SeasonContext'
import { fetchPickleSettings, savePickleSettings } from '../lib/picklePointsApi'
import { formatPicklePoints, isPicklePrize, podiumTotal } from '../lib/picklePoints'
import type { PicklePreview, PickleSeasonSettings } from '../lib/picklePoints'
import { usePicklePreview } from '../hooks/usePicklePoints'
import { ErrorState } from './Layout'

function PrizeForm({ scope, id, amounts, title, locked, mixer }: {
  scope: 'league' | 'season'; id: string; amounts: Omit<PickleSeasonSettings, "configured">; mixer?: boolean; title: string; locked: boolean
}) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const fieldId = useId()
  const [matchPrize, setMatchPrize] = useState(amounts.matchPrize)
  const [championPrize, setChampionPrize] = useState(amounts.championPrize)
  const [firstPrize, setFirst] = useState(amounts.firstPrize ?? '0')
  const [secondPrize, setSecond] = useState(amounts.secondPrize ?? '0')
  const [thirdPrize, setThird] = useState(amounts.thirdPrize ?? '0')
  const mutation = useMutation({ mutationFn: () => savePickleSettings(scope, id,
    mixer ? { firstPrize, secondPrize, thirdPrize } : { matchPrize, championPrize }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['pickle-settings'] }),
        queryClient.invalidateQueries({ queryKey: ['pickle-preview'] }),
      ])
    },
  })
  const fields = mixer ? [
    { key: 'firstPrize', value: firstPrize, setValue: setFirst },
    { key: 'secondPrize', value: secondPrize, setValue: setSecond },
    { key: 'thirdPrize', value: thirdPrize, setValue: setThird },
  ] as const : [
    { key: 'matchPrize', value: matchPrize, setValue: setMatchPrize },
    { key: 'championPrize', value: championPrize, setValue: setChampionPrize },
  ] as const
  const valid = fields.every(field => isPicklePrize(field.value))
  return <form onSubmit={event => { event.preventDefault(); if (valid && !locked && !mutation.isPending) mutation.mutate() }}>
    {title ? <h3 className="font-bold text-white">{title}</h3> : null}
    <p id={`${fieldId}-help`} className="mt-2 text-sm text-slate-400">{t('pickle.amountHelp')}</p>
    <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
      {fields.map(({ key, value, setValue }) => {
        const id = `${fieldId}-${key}`
        const invalid = !locked && !isPicklePrize(value)
        return (
          <div key={key} className="min-w-0">
            <label htmlFor={id} className="block text-sm font-semibold text-slate-200">{t(`pickle.${key}`)}</label>
            <input id={id} type="number" inputMode="numeric" min="0" max="1000000000000" step="1000"
              required disabled={locked || mutation.isPending} value={value}
              aria-invalid={invalid ? true : undefined}
              aria-describedby={`${fieldId}-help${invalid ? ` ${id}-error` : ''}`}
              onChange={event => { setValue(event.target.value); mutation.reset() }}
              className="mt-1 min-h-11 w-full min-w-0 rounded-lg border border-slate-700 bg-[#070a12] px-3 text-white aria-invalid:border-rose-500" />
            {invalid && <p id={`${id}-error`} className="mt-1 text-sm text-rose-400">{t('pickle.invalidPrizeAmount')}</p>}
          </div>
        )
      })}
    </div>
    {!locked ? <button type="submit" disabled={mutation.isPending || !valid} className="mt-3 min-h-11 rounded-lg bg-emerald-600 px-4 text-sm font-bold text-white hover:bg-emerald-500 disabled:opacity-50">{mutation.isPending ? t('leagueSettings.saving') : t('common.save')}</button> : null}
    {mutation.isSuccess ? <p role="status" className="mt-2 text-sm text-emerald-300">{t('pickle.saved')}</p> : null}
    {mutation.error ? <p role="alert" className="mt-2 text-sm text-rose-400">{mutation.error.message}</p> : null}
  </form>
}

export function PickleDistribution({ preview, compact = false }: { preview: PicklePreview; compact?: boolean }) {
  const { t } = useTranslation()
  if (preview.podium) return <section className="mt-4 space-y-2 text-sm text-slate-200">
    <h3 className="font-bold">{t(preview.awarded ? 'pickle.awarded' : preview.complete ? 'pickle.finalPreview' : 'pickle.provisional')}</h3>
    {!preview.configured && <p className="text-amber-300">{t('pickle.saveFirst')}</p>}
    {preview.podium.map(player => <div key={player.id} className="flex flex-wrap justify-between gap-2 border-t border-slate-700 py-2">
      <span className="min-w-0 break-words">#{player.rank} · {player.name}</span>
      <strong className="text-emerald-300">{formatPicklePoints(player.amount)}</strong>
    </div>)}
    <p className="font-bold">{t('pickle.podiumTotal')} {podiumTotal(preview.podium)}</p>
  </section>
  if (compact) return <div className="mt-6 border-t border-slate-800 pt-5">
    <h3 className="font-bold text-white">{t(preview.awarded ? 'pickle.awarded' : preview.complete ? 'pickle.finalPreview' : 'pickle.provisional')}</h3>
    {!preview.configured ? <p className="mt-2 text-sm text-amber-300">{t('pickle.saveFirst')}</p> : null}
    {!preview.valid ? <p role="alert" className="mt-2 text-sm text-rose-400">{t('pickle.invalidResults')}</p> : null}
    {!preview.complete ? <p className="mt-2 text-sm text-slate-400">{t('pickle.pendingBonus')}</p> : null}
    <table className="mt-3 w-full table-fixed text-left text-sm text-slate-200">
      <thead className="text-xs text-slate-400"><tr><th scope="col" className="w-2/5 py-2 font-medium">{t('workspace.squad')}</th><th scope="col" className="py-2 text-right font-medium">{t('workspace.wins')}</th><th scope="col" className="py-2 text-right font-medium">{t('pickle.each')}</th></tr></thead>
      <tbody>{preview.squads.map(squad => <tr key={squad.id} className="border-t border-slate-800"><th scope="row" className="[overflow-wrap:anywhere] py-3 pr-2 font-semibold text-white">{squad.name}<span className="mt-1 block text-xs font-normal text-slate-400">{t('workspace.rosterCount', { count: squad.memberCount })}</span></th><td className="py-3 text-right">{squad.wins}</td><td className="[overflow-wrap:anywhere] py-3 pl-2 text-right font-semibold text-emerald-300">{squad.share === null ? '—' : formatPicklePoints(squad.share)}</td></tr>)}</tbody>
    </table>
    <p className="mt-3 text-xs text-slate-400">{t('pickle.splitHelp')}</p>
    <details className="mt-4"><summary className="min-h-11 cursor-pointer text-sm font-semibold text-emerald-300">{t('workspace.fullDistribution')}</summary><PickleDistribution preview={preview} /></details>
  </div>
  return <div className="mt-4 space-y-3">
    <h3 className="font-bold text-white">{t(preview.awarded ? 'pickle.awarded' : preview.complete ? 'pickle.finalPreview' : 'pickle.provisional')}</h3>
    {!preview.configured ? <p className="text-sm text-amber-300">{t('pickle.saveFirst')}</p> : null}
    {!preview.valid ? <p role="alert" className="text-sm text-rose-400">{t('pickle.invalidResults')}</p> : null}
    {!preview.complete ? <p className="text-sm text-slate-400">{t('pickle.pendingBonus')}</p> : null}
    <div className="grid gap-3 sm:grid-cols-2">
      {preview.squads.map((squad) => <div key={squad.id} className="rounded-xl border border-slate-800 bg-[#070a12]/80 p-4 text-slate-200">
        <h4 className="font-bold text-white">{squad.name}</h4>
        <dl className="mt-2 space-y-1 text-sm">
          <div className="flex justify-between gap-3"><dt className="text-slate-400">{t('pickle.wins')}</dt><dd>{squad.wins}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-slate-400">{t('pickle.matchTotal')}</dt><dd>{formatPicklePoints(squad.matchTotal)}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-slate-400">{t('pickle.championPrize')}</dt><dd>{squad.championTotal === null ? t('pickle.pending') : formatPicklePoints(squad.championTotal)}</dd></div>
          <div className="flex justify-between gap-3 font-bold text-white"><dt>{t('pickle.squadTotal')}</dt><dd className="text-emerald-300">{formatPicklePoints(squad.total)}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-slate-400">{t('pickle.members')}</dt><dd>{squad.memberCount}</dd></div>
          <div className="flex justify-between gap-3 font-bold text-white"><dt>{t('pickle.each')}</dt><dd className="text-emerald-300">{squad.share === null ? '—' : formatPicklePoints(squad.share)}</dd></div>
        </dl>
        <ul className="mt-3 border-t border-slate-800 pt-2 text-xs text-slate-300">{squad.members.map((member) => <li key={member.id} className="flex justify-between gap-2 py-1"><span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{member.name}</span><span className="shrink-0 text-emerald-300">{squad.share === null ? '—' : formatPicklePoints(squad.share)}</span></li>)}</ul>
      </div>)}
    </div>
    <p className="text-xs text-slate-400">{t('pickle.splitHelp')}</p>
  </div>
}

export function PicklePrizeSettings({ scope = 'both' }: { scope?: 'league' | 'season' | 'both' }) {
  const { t } = useTranslation()
  const { league } = useLeague()
  const { selectedSeason } = useSeason()
  const season = scope !== 'league' && (selectedSeason?.format === 'team_duel' || selectedSeason?.format === 'mixer') ? selectedSeason : undefined
  const settings = useQuery({ queryKey: ['pickle-settings', league.id, season?.id], queryFn: () => fetchPickleSettings(league.id, season?.id), enabled: scope !== 'season' || !!season })
  const preview = usePicklePreview(season?.id)
  if (scope === 'season' && !season) return <p className="rounded-xl border border-slate-700/80 bg-[#0b111e] p-5 text-sm text-slate-400">{t('pickle.selectDuel')}</p>
  if (settings.isLoading) return <p className="text-slate-400">{t('common.loading')}</p>
  if (settings.error) return <ErrorState message={settings.error.message} />
  if (!settings.data) return null
  const locked = league.status === 'archived'
  return <section className="mb-6 rounded-xl border border-slate-700/80 bg-[#0b111e] p-5 shadow-md">
    <h2 className="text-lg font-semibold text-white">{t(scope === 'league' ? 'pickle.defaults' : 'pickle.settingsTitle')}</h2>
    <p className="mt-1 text-sm text-slate-400">{t(season?.format === 'mixer' ? 'pickle.podiumHelp' : scope === 'league' ? 'workspace.defaultPrizesHelp' : scope === 'season' ? 'workspace.seasonPrizesHelp' : 'pickle.settingsHelp', { name: season?.name })}</p>
    <div className="mt-4 space-y-4">
      {scope !== 'season' ? <PrizeForm key={`league:${league.id}`} scope="league" id={league.id} amounts={settings.data.defaults} title={scope === 'league' ? '' : t('pickle.defaults')} locked={locked} /> : null}
      {scope !== 'league' ? season && settings.data.season ? <PrizeForm mixer={season.format === 'mixer'} key={`season:${season.id}:${season.format}`} scope="season" id={season.id} amounts={settings.data.season} title={t('pickle.seasonSettings', { name: season.name })} locked={locked || season.status === 'archived'} /> : <p className="text-sm text-slate-400">{t('pickle.selectDuel')}</p> : null}
      {season?.status === 'archived' ? <p className="text-sm text-amber-300">{t('pickle.locked')}</p> : null}
      {scope !== 'league' ? preview.isLoading ? <p className="text-slate-400">{t('common.loading')}</p> : preview.error ? <ErrorState message={preview.error.message} /> : preview.data ? <PickleDistribution preview={preview.data} compact={scope === 'season'} /> : null : null}
    </div>
  </section>
}
