import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { NamedPoolPlayer } from '../lib/playerMatches'
import { PlayerAvatar } from './PlayerAvatar'
import { HolidayAvatarAccessory } from '../features/holiday-theme'

export function PlayerStoryStrip({ players, selected, avatars, onSelect, showAll = false }: {
  players: NamedPoolPlayer[]
  selected: string
  avatars: Map<string,string | null | undefined>
  onSelect: (id: string) => void
  showAll?: boolean
}) {
  const { t } = useTranslation()
  const rail = useRef<HTMLDivElement>(null)
  const [hidden, setHidden] = useState(false)
  useLayoutEffect(() => {
    const el = rail.current!
    const active = el.querySelector<HTMLElement>('[aria-pressed=true]')
    if (active) {
      const delta = active.getBoundingClientRect().left - el.getBoundingClientRect().left
      if (delta < 0 || delta + active.offsetWidth > el.clientWidth) el.scrollLeft += delta - (el.clientWidth - active.offsetWidth) / 2
    }
  }, [selected, players.length])
  useEffect(() => {
    if (showAll) return
    let last = window.scrollY
    function scroll() {
      const y = window.scrollY
      if (Math.abs(y - last) < 10 && y > 0) return
      setHidden(y > last && y > 80)
      last = y
    }
    window.addEventListener('scroll', scroll, { passive: true })
    return () => window.removeEventListener('scroll', scroll)
  }, [showAll])
  return <div ref={rail} data-holiday-story-strip=""
    className={`[scrollbar-width:none] ${showAll ? '' : 'sticky top-[var(--league-header-height)] z-10'} flex gap-1 overflow-x-auto bg-[#080D16] py-2 motion-safe:transition-opacity has-[:focus-visible]:pointer-events-auto has-[:focus-visible]:opacity-100 ${hidden ? 'pointer-events-none opacity-0' : ''}`}>
    {(showAll ? [{ id: '', name: t('feed.allPlayers') }, ...players] : players).map(p => (
      <button key={p.id} type="button" data-player-id={p.id}
        aria-label={p.name} aria-pressed={p.id === selected}
        className={`ds-interactive flex ${p.id ? 'w-16' : 'w-20'} shrink-0 flex-col items-center gap-1 rounded-xl pt-2 pb-1 text-xs hover:bg-white/5 focus-visible:outline-offset-[-2px]`}
        onClick={() => onSelect(p.id)}>
        <span className={`relative flex rounded-full p-0.5 ${p.id === selected ? 'ring-2 ring-ds-accent' : ''}`}>
          {p.id ? <PlayerAvatar name={p.name} avatarUrl={avatars.get(p.id)} size="md" /> : (
            <span className={`grid size-9 place-items-center rounded-full ${selected ? 'bg-slate-800 text-slate-300' : 'bg-ds-accent/15 text-ds-accent-soft'}`}>
              <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                <circle cx="9" cy="8" r="3.5" />
                <path d="M2 20v-1a7 5 0 0 1 14 0v1 M16 5a3.5 3.5 0 0 1 0 7 M18 15q4 1 4 5" />
              </svg>
            </span>
          )}
          {p.id && p.id === selected ? <HolidayAvatarAccessory size="sm" /> : null}
        </span>
        <span className={`w-full truncate font-medium ${p.id === selected ? 'text-ds-accent-soft' : 'text-[#CBD5E1]'}`}>{p.name}</span>
      </button>
    ))}
  </div>
}
