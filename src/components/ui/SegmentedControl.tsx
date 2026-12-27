import { useId, type KeyboardEvent, type ReactNode } from 'react'
import { NavLink } from 'react-router-dom'

export interface SegmentedOption<T extends string = string> {
  value: T
  label: ReactNode
  badge?: ReactNode
  disabled?: boolean
  id?: string
  controls?: string
}

export interface SegmentedControlProps<T extends string = string> {
  options: readonly SegmentedOption<T>[]
  value: T | null
  onValueChange: (value: T) => void
  ariaLabel: string
  mode?: 'filter' | 'tabs'
  className?: string
  fullWidth?: boolean
}

export function SegmentedControl<T extends string = string>({
  options,
  value,
  onValueChange,
  ariaLabel,
  mode = 'filter',
  className = '',
  fullWidth = true,
}: SegmentedControlProps<T>) {
  const baseId = useId()
  const isTabs = mode === 'tabs'

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (!isTabs) return
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    const enabled = options
      .map((opt, idx) => ({ opt, idx }))
      .filter(({ opt }) => !opt.disabled)
    if (!enabled.length) return
    const currentPos = enabled.findIndex((item) => item.idx === index)
    let nextItem = enabled[0]
    if (event.key === 'Home') nextItem = enabled[0]
    else if (event.key === 'End') nextItem = enabled[enabled.length - 1]
    else if (event.key === 'ArrowRight') nextItem = enabled[(currentPos + 1) % enabled.length]
    else if (event.key === 'ArrowLeft') nextItem = enabled[(currentPos - 1 + enabled.length) % enabled.length]
    onValueChange(nextItem.opt.value)
    const targetId = nextItem.opt.id ?? `${baseId}-${nextItem.opt.value}`
    document.getElementById(targetId)?.focus()
  }

  return (
    <div
      role={isTabs ? 'tablist' : 'group'}
      aria-label={ariaLabel}
      className={`inline-flex min-w-0 items-stretch gap-1 rounded-lg border border-ds-gold/35 bg-ds-bg/95 p-1 shadow-[inset_0_2px_8px_rgba(1,5,14,0.85)] ${fullWidth ? 'w-full' : ''} ${className}`.trim()}
    >
      {options.map((option, index) => {
        const selected = option.value === value
        const optionId = option.id ?? `${baseId}-${option.value}`
        return (
          <button
            key={option.value}
            id={optionId}
            type="button"
            role={isTabs ? 'tab' : undefined}
            aria-selected={isTabs ? selected : undefined}
            aria-pressed={!isTabs ? selected : undefined}
            aria-controls={isTabs ? option.controls : undefined}
            tabIndex={isTabs ? (selected ? 0 : -1) : undefined}
            disabled={option.disabled}
            onClick={() => onValueChange(option.value)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className={`ds-interactive relative flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-center font-[var(--font-display)] text-sm tracking-wide leading-tight select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-accent focus-visible:ring-offset-1 focus-visible:ring-offset-ds-bg disabled:cursor-not-allowed disabled:opacity-45 ${
              selected
                ? 'border-ds-gold/75 bg-gradient-to-b from-[#1e314e] to-[#111e33] font-bold text-ds-gold-bright shadow-[0_6px_16px_-6px_rgba(200,170,110,0.5),inset_0_1px_0_rgba(240,230,210,0.28)]'
                : 'border-transparent bg-transparent font-semibold text-ds-muted hover:border-ds-gold/25 hover:bg-ds-surface/80 hover:text-ds-text active:bg-ds-secondary/80'
            }`}
          >
            {selected ? (
              <span
                aria-hidden="true"
                className="inline-block size-1.5 shrink-0 rotate-45 bg-ds-gold-bright shadow-[0_0_8px_var(--color-ds-gold)]"
              />
            ) : null}
            <span className="min-w-0 break-words">{option.label}</span>
            {option.badge ? <span className="shrink-0">{option.badge}</span> : null}
          </button>
        )
      })}
    </div>
  )
}

export interface SegmentedNavItem {
  to: string
  label: ReactNode
  end?: boolean
}

export function SegmentedNav({
  items,
  ariaLabel,
  className = '',
}: {
  items: readonly SegmentedNavItem[]
  ariaLabel: string
  className?: string
}) {
  return (
    <nav
      aria-label={ariaLabel}
      className={`flex min-w-0 items-stretch gap-1 rounded-lg border border-ds-gold/35 bg-ds-bg/95 p-1 shadow-[inset_0_2px_8px_rgba(1,5,14,0.85)] ${className}`.trim()}
    >
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          className={({ isActive }) =>
            `ds-interactive relative flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-center font-[var(--font-display)] text-sm tracking-wide leading-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-accent focus-visible:ring-offset-1 focus-visible:ring-offset-ds-bg ${
              isActive
                ? 'border-ds-gold/75 bg-gradient-to-b from-[#1e314e] to-[#111e33] font-bold text-ds-gold-bright shadow-[0_6px_16px_-6px_rgba(200,170,110,0.5),inset_0_1px_0_rgba(240,230,210,0.28)]'
                : 'border-transparent bg-transparent font-semibold text-ds-muted hover:border-ds-gold/25 hover:bg-ds-surface/80 hover:text-ds-text'
            }`
          }
        >
          {({ isActive }) => (
            <>
              {isActive ? (
                <span aria-hidden="true" className="inline-block size-1.5 shrink-0 rotate-45 bg-ds-gold-bright shadow-[0_0_8px_var(--color-ds-gold)]" />
              ) : null}
              <span className="min-w-0 break-words">{item.label}</span>
            </>
          )}
        </NavLink>
      ))}
    </nav>
  )
}
