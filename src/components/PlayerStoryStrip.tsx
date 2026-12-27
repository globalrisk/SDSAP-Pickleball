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
    className={`[scrollbar-width:none] ${showAll ? '' : 'sticky top-[var(--league-header-height)] z-10'} flex gap-1.5 overflow-x-auto border-y border-ds-gold/25 bg-[#060c17]/94 py-2 backdrop-blur-md motion-safe:transition-opacity has-[:focus-visible]:pointer-events-auto has-[:focus-visible]:opacity-100 ${hidden ? 'pointer-events-none opacity-0' : ''}`}>
    {(showAll ? [{ id: '', name: t('feed.allPlayers') }, ...players] : players).map(p => (
      <button key={p.id} type="button" data-player-id={p.id}
        aria-label={p.name} aria-pressed={p.id === selected}
        className={`ds-interactive flex ${p.id ? 'w-16' : 'w-20'} shrink-0 flex-col items-center gap-1.5 rounded-md pt-1.5 pb-1 text-xs hover:bg-ds-elevated/45 focus-visible:outline-offset-[-2px]`}
        onClick={() => onSelect(p.id)}>
        <span className={`relative flex rounded-full p-[2px] ${
          p.id === selected
            ? 'bg-gradient-to-b from-[#f5ebd4] via-[#c8aa6e] to-[#785a28] shadow-[0_0_16px_rgba(200,170,110,0.6)]'
            : 'bg-gradient-to-b from-[#5b7191] via-[#344864] to-[#1e2c42]'
        }`}>
          <span className="flex rounded-full bg-[#070d19] p-[1.5px]">
            {p.id ? <PlayerAvatar name={p.name} avatarUrl={avatars.get(p.id)} size="md" /> : (
              <span className={`grid size-9 place-items-center rounded-full ${selected ? 'bg-ds-elevated text-ds-muted' : 'bg-ds-gold/20 text-ds-gold-bright'}`}>
                <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                  <circle cx="9" cy="8" r="3.5" />
                  <path d="M2 20v-1a7 5 0 0 1 14 0v1 M16 5a3.5 3.5 0 0 1 0 7 M18 15q4 1 4 5" />
                </svg>
              </span>
            )}
          </span>
          {p.id === selected ? (
            <span aria-hidden="true" className="absolute -bottom-1 left-1/2 size-2 -translate-x-1/2 rotate-45 border border-[#070d19] bg-[#f0e6d2] shadow-[0_0_6px_#c8aa6e]" />
          ) : null}
          {p.id && p.id === selected ? <HolidayAvatarAccessory size="sm" /> : null}
        </span>
        <span className={`w-full truncate font-[var(--font-display)] text-[11px] tracking-wide ${p.id === selected ? 'font-bold text-ds-gold-bright' : 'font-semibold text-ds-muted'}`}>{p.name}</span>
      </button>
    ))}
  </div>
}
