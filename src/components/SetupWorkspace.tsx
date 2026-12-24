import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { visibleSetupSections, seasonSetupSections, type SetupSection } from '../lib/setupWorkspace'
import type { Season } from '../types'

export function SetupSectionIcon({ section }: { section: SetupSection }) {
  const paths: Record<SetupSection, ReactNode> = {
    overview: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>,
    roster: <><circle cx="9" cy="7" r="3" /><path d="M3 21v-3a6 6 0 0 1 12 0v3M16 4a3 3 0 0 1 0 6M21 21v-3a6 6 0 0 0-4-5" /></>,
    teams: <><path d="m4 3 17 17M20 3 3 20M3 3h5M3 3v5M21 3h-5M21 3v5M3 16v5h5M16 21h5v-5" /></>,
    prizes: <><rect x="3" y="8" width="18" height="4" rx="1" /><path d="M5 12v9h14v-9M12 8v13M12 8H8a3 3 0 1 1 3-3l1 3Zm0 0h4a3 3 0 1 0-3-3l-1 3Z" /></>,
    finish: <><path d="M5 21V3M5 4h14l-3 5 3 5H5" /></>,
    members: <><rect x="4" y="3" width="16" height="18" rx="2" /><circle cx="12" cy="9" r="2" /><path d="M8 17a4 4 0 0 1 8 0" /></>,
    accounts: <><circle cx="9" cy="7" r="3" /><path d="M3 21v-3a6 6 0 0 1 12 0v3m1-8 2 2 4-4" /></>,
    settings: <><circle cx="12" cy="12" r="3" /><path d="M12 3v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.1 2.1m8.6 8.6 2.1 2.1M5.6 18.4l2.1-2.1m8.6-8.6 2.1-2.1" /><circle cx="12" cy="12" r="7" /></>,
  }
  return <svg aria-hidden="true" className="size-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{paths[section]}</svg>
}

export function SetupWorkspace({ section, onSectionChange, season, leagueName, children, archivedLeague = false }: {
  section: SetupSection
  onSectionChange: (section: SetupSection) => void
  season: Season | null
  leagueName: string
  children: ReactNode
  archivedLeague?: boolean
}) {
  const { t } = useTranslation()
  const { season: seasonSections, league: leagueSections } = visibleSetupSections(season?.format === 'team_duel' || season?.format === 'mixer', archivedLeague)
  const availableSections: SetupSection[] = [...seasonSections, ...leagueSections]
  return <div className="overflow-clip rounded-2xl border border-[#2B3D58] bg-[#111C2E] shadow-[0_12px_32px_-12px_rgba(2,6,23,0.75)] md:grid md:grid-cols-[12.5rem_minmax(0,1fr)] lg:grid-cols-[13.5rem_minmax(0,1fr)]">
    <div className="border-b border-[#2B3D58] bg-[#0B1422] p-4 md:hidden">
      <label htmlFor="setup-section" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#34D399]">{t('setup.title')}</label>
      <select id="setup-section" value={availableSections.includes(section) ? section : ''} onChange={event => onSectionChange(event.target.value as SetupSection)} className="ds-interactive min-h-11 w-full min-w-0 rounded-xl border border-[#64748B] bg-[#080D16] px-3 py-2 text-base font-semibold text-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34D399]">
        {!availableSections.includes(section) && <option value="" disabled>{t('workspace.unavailableSection')}</option>}
        {seasonSections.length > 0 && <optgroup label={season?.name ?? t('workspace.seasonGroup')}>
          {seasonSections.map(item => <option key={item} value={item}>{t('workspace.mobileSeasonSection', { section: t(item === 'teams' && season?.format === 'mixer' ? 'mixer.title' : `workspace.sections.${item}`) })}</option>)}
        </optgroup>}
        <optgroup label={t('workspace.leagueGroup')}>
          {leagueSections.map(item => <option key={item} value={item}>{t(`workspace.sections.${item}`)}</option>)}
        </optgroup>
      </select>
    </div>
    <aside className="hidden border-r border-[#2B3D58] bg-[#0B1422] p-3 md:block">
      <nav aria-label={t('setup.sectionsLabel')} className="sticky top-[calc(var(--league-header-height,8rem)+0.75rem)] space-y-6">
        {[{ scope: 'season', label: season?.name ?? t('workspace.seasonGroup'), items: seasonSections }, { scope: 'league', label: t('workspace.leagueGroup'), items: leagueSections }].filter(group => group.items.length > 0).map(group => <div key={group.scope}>
          <p className="mb-2 break-words px-3 text-xs font-bold uppercase tracking-wider text-[#B6C2D4]">{group.label}</p>
          <ul className="space-y-1">{group.items.map(item => <li key={item}>
            <button type="button" aria-current={section === item ? 'page' : undefined} onClick={() => onSectionChange(item)} className={`ds-interactive flex min-h-11 w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34D399] ${section === item ? 'border-[#34D399]/60 bg-[#263750] text-[#F8FAFC] shadow-[inset_3px_0_0_#34D399]' : 'border-transparent text-[#B6C2D4] hover:border-[#64748B]/40 hover:bg-[#19283D] hover:text-[#F8FAFC]'}`}>
              <SetupSectionIcon section={item} /><span className="min-w-0 break-words">{t(item === 'teams' && season?.format === 'mixer' ? 'mixer.title' : `workspace.sections.${item}`)}</span>
            </button>
          </li>)}</ul>
        </div>)}
      </nav>
    </aside>
    <div className="min-w-0 bg-[#080D16]/60 p-4 sm:p-5 lg:p-7">
      <p className="mb-3 break-words text-xs font-medium text-[#B6C2D4]">{leagueName} / {seasonSetupSections.includes(section as (typeof seasonSetupSections)[number]) ? season?.name ?? t('workspace.seasonGroup') : t('workspace.leagueGroup')}</p>
      {children}
    </div>
  </div>
}
