import * as Dialog from '@radix-ui/react-dialog'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { NamedPoolPlayer } from '../lib/playerMatches'

import { searchable } from '../lib/playerSearch'

// Mobile keyboards can shrink the visual viewport without changing dvh.
function trackVisibleArea(sheet: HTMLDivElement | null) {
  const viewport = window.visualViewport
  if (!sheet || !viewport) return
  const resize = () => {
    const { height, offsetTop } = viewport
    sheet.style.setProperty('--picker-bottom', Math.max(0, window.innerHeight - offsetTop - height) + 'px')
    sheet.style.setProperty('--picker-height', Math.max(0, height - 8) + 'px')
  }
  resize()
  viewport.addEventListener('resize', resize)
  viewport.addEventListener('scroll', resize)
  return () => {
    viewport.removeEventListener('resize', resize)
    viewport.removeEventListener('scroll', resize)
  }
}

interface Props {
  id: string
  players: NamedPoolPlayer[]
  personal?: string
  value: string
  disabled?: boolean
  onValueChange: (id: string) => void
}

export function PlayerPicker({ id, players, personal, value, disabled, onValueChange }: Props) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const title = useRef<HTMLHeadingElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const selected = players.find((p) => p.id === value)
  const matches = players.filter((p) => searchable(p.name).includes(searchable(query)))
  const mine = matches.find((p) => p.id === personal)
  const ordered = mine ? [mine, ...matches.filter((p) => p !== mine)] : matches
  const rect = trigger.current?.getBoundingClientRect()
  const label = id === 'match-player-filter' ? t('ux.search') : t('personal.chooseName')
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        setQuery('')
        setOpen(next)
      }}
    >
      <Dialog.Trigger
        ref={trigger}
        id={id}
        disabled={disabled}
        aria-label={label + (selected ? ' · ' + selected.name : '')}
        className="ds-interactive flex min-h-11 min-w-0 flex-1 items-center justify-between gap-2 rounded-xl border border-[#64748B] bg-[#263750] px-3.5 text-sm font-semibold text-[#F8FAFC] shadow-[0_2px_8px_-2px_rgba(2,6,23,0.55)] hover:border-[#94A3B8] hover:bg-[#304564] active:translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34D399] focus-visible:ring-offset-2 focus-visible:ring-offset-[#080D16] disabled:cursor-not-allowed disabled:border-[#334155]/70 disabled:bg-[#162235] disabled:text-[#64748B] disabled:shadow-none"
      >
        <span className="truncate">{selected?.name ?? label}</span>
        <svg
          aria-hidden
          className="shrink-0 text-[#B6C2D4]"
          width="17"
          height="17"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
        >
          <circle cx="10" cy="10" r="7" />
          <path d="m15 15 6 6" />
        </svg>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="themed-overlay fixed inset-0 z-40 bg-black/70 backdrop-blur-[2px] md:bg-black/35" />
        <Dialog.Content
          ref={trackVisibleArea}
          aria-describedby={undefined}
          onOpenAutoFocus={(e) => {
            e.preventDefault()
            const browseFirst = window.matchMedia('(pointer: coarse), (max-width: 767px)').matches
            const initial = browseFirst ? title : input
            initial.current?.focus({ preventScroll: true })
          }}
          style={
            rect
              ? ({
                  '--picker-x': Math.max(12, Math.min(rect.left, innerWidth - 396)) + 'px',
                  '--picker-y': Math.max(12, Math.min(rect.bottom + 6, innerHeight * 0.34)) + 'px',
                } as React.CSSProperties)
              : undefined
          }
          className="themed-popover fixed inset-x-0 bottom-[var(--picker-bottom,0px)] z-50 flex max-h-[min(85dvh,var(--picker-height,100dvh))] flex-col rounded-t-2xl border border-[#64748B]/80 bg-[#19283D] p-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-[#F8FAFC] shadow-[0_20px_44px_-12px_rgba(2,6,23,0.9)] md:pointer-fine:inset-auto md:pointer-fine:top-[var(--picker-y)] md:pointer-fine:left-[var(--picker-x)] md:pointer-fine:max-h-[62dvh] md:w-96 md:mx-auto md:pointer-fine:mx-0 md:rounded-2xl"
          onKeyDown={(event) => {
            if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return
            event.preventDefault()
            const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('input,[data-choice]'))
            const index = items.indexOf(document.activeElement as HTMLElement)
            items[(index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus()
          }}
        >
          <div className="mb-2 flex shrink-0 items-center justify-between gap-2">
            <Dialog.Title ref={title} tabIndex={-1} className="ds-card-title outline-none">{t('personal.selectName')}</Dialog.Title>
            <Dialog.Close aria-label={t('common.close')} className="ds-interactive grid size-11 place-items-center rounded-xl border border-[#64748B]/70 bg-[#263750] text-lg font-bold text-[#F8FAFC] hover:border-[#94A3B8] hover:bg-[#304564]">
              ×
            </Dialog.Close>
          </div>
          <div className="flex shrink-0 items-center gap-1 rounded-xl border border-[#64748B] bg-[#080D16] focus-within:border-[#34D399] focus-within:ring-2 focus-within:ring-[#34D399]/30">
            <input
              ref={input}
              className="min-h-11 min-w-0 flex-1 bg-transparent px-3.5 text-sm text-[#F8FAFC] placeholder:text-[#8E9FB8] focus:outline-none"
              placeholder={t('ux.search')}
              aria-label={t('ux.search')}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && ordered[0] && !event.nativeEvent.isComposing) {
                  onValueChange(ordered[0].id)
                  setOpen(false)
                }
              }}
            />
            {query && (
              <button
                type="button"
                className="ds-interactive min-h-11 rounded-lg px-3 text-xs font-bold text-[#34D399] hover:bg-[#19283D]"
                onClick={() => {
                  setQuery('')
                  input.current?.focus()
                }}
              >
                {t('ux.clear')}
              </button>
            )}
          </div>
          <div className="mt-2.5 min-h-0 space-y-1 overflow-y-auto overscroll-contain">
            {!ordered.length && (
              <p role="status" className="p-3 text-sm text-[#B6C2D4]">
                {t('ux.empty')}
              </p>
            )}
            {ordered.map((p) => (
              <button
                key={p.id}
                type="button"
                data-choice
                aria-pressed={p.id === value}
                className="ds-interactive flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-transparent px-3.5 py-2.5 text-left text-sm font-medium text-[#F8FAFC] wrap-anywhere hover:bg-[#263750] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#34D399] aria-pressed:border-[#34D399]/60 aria-pressed:bg-[#263750] aria-pressed:font-bold aria-pressed:text-[#34D399]"
                onClick={() => {
                  onValueChange(p.id)
                  setOpen(false)
                }}
              >
                <span>
                  {mine === p && '★ ' + t('ux.personal') + ' · '}
                  {p.name}
                </span>
                {p.id === value && <span aria-hidden="true" className="shrink-0 font-bold">✓</span>}
              </button>
            ))}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
