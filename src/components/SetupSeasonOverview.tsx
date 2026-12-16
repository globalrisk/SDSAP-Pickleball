import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { PicklePreview } from '../lib/picklePoints'
import type { Season, TeamWithPlayers } from '../types'
import type { SetupSection } from '../lib/setupWorkspace'
import type { summarizeSeasonResults } from '../lib/seasonResults'
import { SeasonResultsProgress } from './SeasonResultsProgress'
import { SetupSectionIcon } from './SetupWorkspace'

export function SetupSeasonOverview({ season, rosterCount, teams, results, preview, isLoading, onSectionChange, leaguePath, canCreateSeason, onCreateSeason }: {
  season: Season
  rosterCount: number
  teams: TeamWithPlayers[]
  results: ReturnType<typeof summarizeSeasonResults>
  preview?: PicklePreview
  isLoading: boolean
  onSectionChange: (section: SetupSection) => void
  leaguePath: (path: string) => string
  canCreateSeason: boolean
  onCreateSeason: () => void
}) {
  const { t } = useTranslation()
  const mixer = season.format === 'mixer'
  const isDuel = season.format === 'team_duel'
  const archived = season.status === 'archived'
  const fixtureCount = results.total + results.cancelled
  const complete = fixtureCount > 0 && results.completed === results.total
  const nextSection = rosterCount === 0 ? 'roster' : teams.length < 2 || (isDuel && fixtureCount === 0) ? 'teams' : (isDuel || mixer) && !preview?.configured ? 'prizes' : complete ? 'finish' : null
  const tasks: { section: SetupSection; detail: React.ReactNode; done: boolean }[] = [
    { section: 'roster', detail: t((isDuel || mixer) && fixtureCount > 0 ? 'workspace.rosterFrozen' : 'workspace.rosterCount', { count: rosterCount }), done: rosterCount > 0 },
    { section: 'teams', detail: mixer ? t('mixer.total', { count: fixtureCount }) : fixtureCount > 0 ? t('workspace.teamsAndFixtures', { count: teams.length, fixtures: fixtureCount }) : t('workspace.teamsCount', { count: teams.length }), done: teams.length >= 2 && fixtureCount > 0 },
    ...(isDuel || mixer ? [{ section: 'prizes' as const, detail: t(preview?.awarded ? 'workspace.prizesAwarded' : preview?.configured ? 'workspace.prizesSaved' : 'workspace.prizesNeedSaving'), done: !!preview?.configured }] : []),
    { section: 'finish', detail: archived ? t('workspace.seasonFinal') : <SeasonResultsProgress results={results} />, done: archived },
  ]
  return <>
    <div className="mb-6 flex flex-wrap items-center gap-2 text-sm text-emerald-300">
      <span>{mixer ? 'Free Style' : t(isDuel ? 'leagueDuel.title' : 'leagueDuel.roundRobin')}</span><span aria-hidden="true">·</span>
      <span className={`rounded-md px-2 py-1 text-xs font-semibold ${archived ? 'border border-slate-700 bg-slate-800 text-slate-300' : 'border border-emerald-400/35 bg-emerald-950/50 text-emerald-200'}`}>{t(archived ? 'workspace.archived' : 'workspace.active')}</span>
    </div>
    {isLoading ? <p role="status" className="mb-6 text-sm text-slate-400">{t('common.loading')}</p> : <section className="mb-6 rounded-xl border border-slate-700/80 bg-[#0b111e] p-4 shadow-md sm:flex sm:items-center sm:justify-between sm:gap-5 sm:p-5">
      <div className="min-w-0"><h2 className="font-bold text-white">{t(mixer && !archived && nextSection === 'teams' ? 'mixer.title' : archived ? 'workspace.archivedOverviewTitle' : nextSection ? `workspace.next.${nextSection}.title` : fixtureCount === 0 ? 'workspace.next.schedule.title' : 'workspace.next.play.title')}</h2>
        <p className="mt-1 text-sm text-slate-400">{t(mixer && !archived && nextSection === 'teams' ? 'mixer.roster' : archived ? 'workspace.archivedOverviewHelp' : nextSection ? `workspace.next.${nextSection}.help` : fixtureCount === 0 ? 'workspace.next.schedule.help' : 'workspace.next.play.help')}</p></div>
      {archived ? <button type="button" onClick={() => onSectionChange('teams')} className="mt-4 inline-flex min-h-11 w-full shrink-0 items-center justify-center rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500 sm:mt-0 sm:w-auto">{t('workspace.viewSeason')}</button>
        : nextSection ? <button type="button" onClick={() => onSectionChange(nextSection)} className="mt-4 inline-flex min-h-11 w-full shrink-0 items-center justify-center rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500 sm:mt-0 sm:w-auto">{t(mixer && nextSection === 'teams' ? 'mixer.title' : `workspace.next.${nextSection}.action`)}</button>
          : <Link to={leaguePath(fixtureCount === 0 ? '/matches' : '/live')} className="mt-4 inline-flex min-h-11 w-full shrink-0 items-center justify-center rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500 sm:mt-0 sm:w-auto">{t(fixtureCount === 0 ? 'workspace.next.schedule.action' : 'workspace.next.play.action')}</Link>}
    </section>}
    <h2 className="mb-2 text-base font-bold text-white">{t('workspace.seasonGroup')}</h2>
    <ul className="divide-y divide-slate-800/80">{tasks.map(task => <li key={task.section} className="flex items-center gap-3 py-4">
      <span className={`flex size-9 shrink-0 items-center justify-center rounded-full ${task.done ? 'border border-emerald-400/35 bg-emerald-950/50 text-emerald-300' : 'border border-slate-700 bg-slate-800/80 text-slate-400'}`}><SetupSectionIcon section={task.section} /></span>
      <div className="min-w-0 flex-1"><h3 className="font-semibold text-slate-100">{t(mixer && task.section === 'teams' ? 'mixer.title' : `workspace.sections.${task.section}`)}</h3><p className="mt-0.5 text-xs text-slate-400">{isLoading ? t('common.loading') : task.detail}</p></div>
      <button type="button" aria-label={t('workspace.openSection', { section: t(mixer && task.section === 'teams' ? 'mixer.title' : `workspace.sections.${task.section}`) })} onClick={() => onSectionChange(task.section)} className="min-h-11 shrink-0 rounded-lg px-2 text-sm font-semibold text-emerald-300 hover:bg-slate-800 hover:text-emerald-200">{t(task.done || archived ? 'workspace.view' : 'workspace.review')} <span aria-hidden="true">›</span></button>
    </li>)}</ul>
    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
      <button type="button" onClick={onCreateSeason} disabled={!canCreateSeason} className="min-h-11 rounded-lg px-2 text-sm font-semibold text-emerald-300 hover:bg-slate-800 disabled:opacity-50">{t('workspace.createSeason')}</button>
      <button type="button" onClick={() => onSectionChange('members')} className="min-h-11 rounded-lg px-2 text-sm font-semibold text-emerald-300 hover:bg-slate-800">{t('workspace.sections.members')} ›</button>
    </div>
    {!canCreateSeason ? <p className="mt-1 text-xs text-slate-400">{t('workspace.archiveBeforeCreate')}</p> : null}
  </>
}
