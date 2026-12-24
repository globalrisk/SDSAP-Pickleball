import { useTranslation } from 'react-i18next'
import type { PicklePreview } from '../lib/picklePoints'
import type { Season, TeamWithPlayers } from '../types'
import type { SetupSection } from '../lib/setupWorkspace'
import type { summarizeSeasonResults } from '../lib/seasonResults'
import { SeasonResultsProgress } from './SeasonResultsProgress'
import { SetupSectionIcon } from './SetupWorkspace'
import { Button, ButtonLink, Card, StatusBadge } from './ui'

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
    <div className="mb-6 flex flex-wrap items-center gap-2 text-sm text-[#B6C2D4]">
      <span className="font-semibold text-[#F8FAFC]">{mixer ? 'Free Style' : t(isDuel ? 'leagueDuel.title' : 'leagueDuel.roundRobin')}</span><span aria-hidden="true">·</span>
      <StatusBadge tone={archived ? 'neutral' : 'success'}>{t(archived ? 'workspace.archived' : 'workspace.active')}</StatusBadge>
    </div>
    {isLoading ? <p role="status" className="mb-6 text-sm text-[#B6C2D4]">{t('common.loading')}</p> : <Card as="section" tone="accent" className="mb-6 sm:flex sm:items-center sm:justify-between sm:gap-5">
      <div className="min-w-0"><h2 className="ds-card-title text-[#F8FAFC]">{t(mixer && !archived && nextSection === 'teams' ? 'mixer.title' : archived ? 'workspace.archivedOverviewTitle' : nextSection ? `workspace.next.${nextSection}.title` : fixtureCount === 0 ? 'workspace.next.schedule.title' : 'workspace.next.play.title')}</h2>
        <p className="mt-1 text-sm text-[#B6C2D4]">{t(mixer && !archived && nextSection === 'teams' ? 'mixer.roster' : archived ? 'workspace.archivedOverviewHelp' : nextSection ? `workspace.next.${nextSection}.help` : fixtureCount === 0 ? 'workspace.next.schedule.help' : 'workspace.next.play.help')}</p></div>
      {archived ? <Button type="button" variant="primary" size="lg" onClick={() => onSectionChange('teams')} className="mt-4 w-full shrink-0 sm:mt-0 sm:w-auto">{t('workspace.viewSeason')}</Button>
        : nextSection ? <Button type="button" variant="primary" size="lg" onClick={() => onSectionChange(nextSection)} className="mt-4 w-full shrink-0 sm:mt-0 sm:w-auto">{t(mixer && nextSection === 'teams' ? 'mixer.title' : `workspace.next.${nextSection}.action`)}</Button>
          : <ButtonLink to={leaguePath(fixtureCount === 0 ? '/matches' : '/live')} variant="primary" size="lg" className="mt-4 w-full shrink-0 sm:mt-0 sm:w-auto">{t(fixtureCount === 0 ? 'workspace.next.schedule.action' : 'workspace.next.play.action')}</ButtonLink>}
    </Card>}
    <h2 className="ds-section-title mb-2 text-[#F8FAFC]">{t('workspace.seasonGroup')}</h2>
    <ul className="divide-y divide-[#2B3D58] rounded-2xl border border-[#2B3D58] bg-[#111C2E] px-4">{tasks.map(task => <li key={task.section} className="flex items-center gap-3 py-4">
      <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl border ${task.done ? 'border-[#34D399]/50 bg-[#0B2320] text-[#34D399]' : 'border-[#2B3D58] bg-[#19283D] text-[#B6C2D4]'}`}><SetupSectionIcon section={task.section} /></span>
      <div className="min-w-0 flex-1"><h3 className="font-semibold text-[#F8FAFC]">{t(mixer && task.section === 'teams' ? 'mixer.title' : `workspace.sections.${task.section}`)}</h3><p className="mt-0.5 text-xs text-[#B6C2D4]">{isLoading ? t('common.loading') : task.detail}</p></div>
      <Button type="button" variant="secondary" aria-label={t('workspace.openSection', { section: t(mixer && task.section === 'teams' ? 'mixer.title' : `workspace.sections.${task.section}`) })} onClick={() => onSectionChange(task.section)} className="shrink-0">{t(task.done || archived ? 'workspace.view' : 'workspace.review')} <span aria-hidden="true">›</span></Button>
    </li>)}</ul>
    <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#2B3D58] pt-4">
      <Button type="button" variant="secondary" onClick={onCreateSeason} disabled={!canCreateSeason}>{t('workspace.createSeason')}</Button>
      <Button type="button" variant="tertiary" onClick={() => onSectionChange('members')} trailingIcon={<span aria-hidden="true">›</span>}>{t('workspace.sections.members')}</Button>
    </div>
    {!canCreateSeason ? <p className="mt-2 text-xs text-[#B6C2D4]">{t('workspace.archiveBeforeCreate')}</p> : null}
  </>
}
