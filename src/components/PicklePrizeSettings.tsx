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
import { Button, Card, TextInput } from './ui'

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
    {title ? <h3 className="ds-card-title text-[#F8FAFC]">{title}</h3> : null}
    <p id={`${fieldId}-help`} className="mt-2 text-sm text-[#B6C2D4]">{t('pickle.amountHelp')}</p>
    <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
      {fields.map(({ key, value, setValue }) => {
        const id = `${fieldId}-${key}`
        const invalid = !locked && !isPicklePrize(value)
        return (
          <div key={key} className="min-w-0">
            <label htmlFor={id} className="block text-sm font-semibold text-[#F8FAFC]">{t(`pickle.${key}`)}</label>
            <TextInput id={id} type="number" inputMode="numeric" min="0" max="1000000000000" step="1000"
              required disabled={locked || mutation.isPending} value={value}
              invalid={invalid}
              aria-describedby={`${fieldId}-help${invalid ? ` ${id}-error` : ''}`}
              onChange={event => { setValue(event.target.value); mutation.reset() }}
              className="mt-1.5 min-w-0" />
            {invalid && <p id={`${id}-error`} className="mt-1 text-sm font-medium text-[#FCA5A5]">{t('pickle.invalidPrizeAmount')}</p>}
          </div>
        )
      })}
    </div>
    {!locked ? <Button type="submit" variant="primary" size="lg" disabled={mutation.isPending || !valid} className="mt-4">{mutation.isPending ? t('leagueSettings.saving') : t('common.save')}</Button> : null}
    {mutation.isSuccess ? <p role="status" className="mt-2 text-sm font-semibold text-[#34D399]">{t('pickle.saved')}</p> : null}
    {mutation.error ? <p role="alert" className="mt-2 text-sm font-medium text-[#FCA5A5]">{mutation.error.message}</p> : null}
  </form>
}

export function PickleDistribution({ preview, compact = false }: { preview: PicklePreview; compact?: boolean }) {
  const { t } = useTranslation()
  if (preview.podium) return <section className="mt-4 space-y-2 text-sm text-[#F8FAFC]">
    <h3 className="font-bold">{t(preview.awarded ? 'pickle.awarded' : preview.complete ? 'pickle.finalPreview' : 'pickle.provisional')}</h3>
    {!preview.configured && <p className="text-amber-200">{t('pickle.saveFirst')}</p>}
    {preview.podium.map(player => <div key={player.id} className="flex flex-wrap justify-between gap-2 border-t border-[#2B3D58] py-2">
      <span className="min-w-0 break-words">#{player.rank} · {player.name}</span>
      <strong className="text-[#34D399] tabular-nums">{formatPicklePoints(player.amount)}</strong>
    </div>)}
    <p className="font-bold">{t('pickle.podiumTotal')} {podiumTotal(preview.podium)}</p>
  </section>
  if (compact) return <div className="mt-6 border-t border-[#2B3D58] pt-5">
    <h3 className="ds-card-title text-[#F8FAFC]">{t(preview.awarded ? 'pickle.awarded' : preview.complete ? 'pickle.finalPreview' : 'pickle.provisional')}</h3>
    {!preview.configured ? <p className="mt-2 text-sm text-amber-200">{t('pickle.saveFirst')}</p> : null}
    {!preview.valid ? <p role="alert" className="mt-2 text-sm font-medium text-[#FCA5A5]">{t('pickle.invalidResults')}</p> : null}
    {!preview.complete ? <p className="mt-2 text-sm text-[#B6C2D4]">{t('pickle.pendingBonus')}</p> : null}
    <table className="mt-3 w-full table-fixed text-left text-sm text-[#F8FAFC]">
      <thead className="border-b border-[#64748B]/40 text-xs uppercase tracking-wider text-[#B6C2D4]"><tr><th scope="col" className="w-2/5 py-2.5 font-semibold">{t('workspace.squad')}</th><th scope="col" className="py-2.5 text-right font-semibold">{t('workspace.wins')}</th><th scope="col" className="py-2.5 text-right font-semibold">{t('pickle.each')}</th></tr></thead>
      <tbody>{preview.squads.map(squad => <tr key={squad.id} className="border-t border-[#2B3D58]"><th scope="row" className="[overflow-wrap:anywhere] py-3 pr-2 font-semibold text-[#F8FAFC]">{squad.name}<span className="mt-1 block text-xs font-normal text-[#B6C2D4]">{t('workspace.rosterCount', { count: squad.memberCount })}</span></th><td className="py-3 text-right tabular-nums">{squad.wins}</td><td className="[overflow-wrap:anywhere] py-3 pl-2 text-right font-bold text-[#34D399] tabular-nums">{squad.share === null ? '—' : formatPicklePoints(squad.share)}</td></tr>)}</tbody>
    </table>
    <p className="mt-3 text-xs text-[#B6C2D4]">{t('pickle.splitHelp')}</p>
    <details className="mt-4"><summary className="min-h-11 cursor-pointer content-center text-sm font-semibold text-[#34D399]">{t('workspace.fullDistribution')}</summary><PickleDistribution preview={preview} /></details>
  </div>
  return <div className="mt-4 space-y-3">
    <h3 className="ds-card-title text-[#F8FAFC]">{t(preview.awarded ? 'pickle.awarded' : preview.complete ? 'pickle.finalPreview' : 'pickle.provisional')}</h3>
    {!preview.configured ? <p className="text-sm text-amber-200">{t('pickle.saveFirst')}</p> : null}
    {!preview.valid ? <p role="alert" className="text-sm font-medium text-[#FCA5A5]">{t('pickle.invalidResults')}</p> : null}
    {!preview.complete ? <p className="text-sm text-[#B6C2D4]">{t('pickle.pendingBonus')}</p> : null}
    <div className="grid gap-3 sm:grid-cols-2">
      {preview.squads.map((squad) => <div key={squad.id} className="rounded-xl border border-[#2B3D58] bg-[#0B1422] p-4 text-[#F8FAFC]">
        <h4 className="font-bold text-[#F8FAFC]">{squad.name}</h4>
        <dl className="mt-2 space-y-1 text-sm">
          <div className="flex justify-between gap-3"><dt className="text-[#B6C2D4]">{t('pickle.wins')}</dt><dd className="tabular-nums">{squad.wins}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-[#B6C2D4]">{t('pickle.matchTotal')}</dt><dd className="tabular-nums">{formatPicklePoints(squad.matchTotal)}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-[#B6C2D4]">{t('pickle.championPrize')}</dt><dd className="tabular-nums">{squad.championTotal === null ? t('pickle.pending') : formatPicklePoints(squad.championTotal)}</dd></div>
          <div className="flex justify-between gap-3 font-bold text-[#F8FAFC]"><dt>{t('pickle.squadTotal')}</dt><dd className="text-[#34D399] tabular-nums">{formatPicklePoints(squad.total)}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-[#B6C2D4]">{t('pickle.members')}</dt><dd className="tabular-nums">{squad.memberCount}</dd></div>
          <div className="flex justify-between gap-3 font-bold text-[#F8FAFC]"><dt>{t('pickle.each')}</dt><dd className="text-[#34D399] tabular-nums">{squad.share === null ? '—' : formatPicklePoints(squad.share)}</dd></div>
        </dl>
        <ul className="mt-3 border-t border-[#2B3D58] pt-2 text-xs text-[#F8FAFC]">{squad.members.map((member) => <li key={member.id} className="flex justify-between gap-2 py-1"><span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{member.name}</span><span className="shrink-0 font-semibold text-[#34D399] tabular-nums">{squad.share === null ? '—' : formatPicklePoints(squad.share)}</span></li>)}</ul>
      </div>)}
    </div>
    <p className="text-xs text-[#B6C2D4]">{t('pickle.splitHelp')}</p>
  </div>
}

export function PicklePrizeSettings({ scope = 'both' }: { scope?: 'league' | 'season' | 'both' }) {
  const { t } = useTranslation()
  const { league } = useLeague()
  const { selectedSeason } = useSeason()
  const season = scope !== 'league' && (selectedSeason?.format === 'team_duel' || selectedSeason?.format === 'mixer') ? selectedSeason : undefined
  const settings = useQuery({ queryKey: ['pickle-settings', league.id, season?.id], queryFn: () => fetchPickleSettings(league.id, season?.id), enabled: scope !== 'season' || !!season })
  const preview = usePicklePreview(season?.id)
  if (scope === 'season' && !season) return <Card><p className="text-sm text-[#B6C2D4]">{t('pickle.selectDuel')}</p></Card>
  if (settings.isLoading) return <p className="text-sm text-[#B6C2D4]">{t('common.loading')}</p>
  if (settings.error) return <ErrorState message={settings.error.message} />
  if (!settings.data) return null
  const locked = league.status === 'archived'
  return <Card as="section" className="mb-6">
    <h2 className="ds-section-title text-[#F8FAFC]">{t(scope === 'league' ? 'pickle.defaults' : 'pickle.settingsTitle')}</h2>
    <p className="mt-1 text-sm text-[#B6C2D4]">{t(season?.format === 'mixer' ? 'pickle.podiumHelp' : scope === 'league' ? 'workspace.defaultPrizesHelp' : scope === 'season' ? 'workspace.seasonPrizesHelp' : 'pickle.settingsHelp', { name: season?.name })}</p>
    <div className="mt-4 space-y-4">
      {scope !== 'season' ? <PrizeForm key={`league:${league.id}`} scope="league" id={league.id} amounts={settings.data.defaults} title={scope === 'league' ? '' : t('pickle.defaults')} locked={locked} /> : null}
      {scope !== 'league' ? season && settings.data.season ? <PrizeForm mixer={season.format === 'mixer'} key={`season:${season.id}:${season.format}`} scope="season" id={season.id} amounts={settings.data.season} title={t('pickle.seasonSettings', { name: season.name })} locked={locked || season.status === 'archived'} /> : <p className="text-sm text-[#B6C2D4]">{t('pickle.selectDuel')}</p> : null}
      {season?.status === 'archived' ? <p className="text-sm font-medium text-amber-200">{t('pickle.locked')}</p> : null}
      {scope !== 'league' ? preview.isLoading ? <p className="text-sm text-[#B6C2D4]">{t('common.loading')}</p> : preview.error ? <ErrorState message={preview.error.message} /> : preview.data ? <PickleDistribution preview={preview.data} compact={scope === 'season'} /> : null : null}
    </div>
  </Card>
}
