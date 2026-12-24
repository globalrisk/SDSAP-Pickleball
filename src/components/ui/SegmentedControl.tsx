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
      className={`inline-flex min-w-0 items-stretch gap-1 rounded-xl border border-[#64748B]/80 bg-[#080D16] p-1 ${fullWidth ? 'w-full' : ''} ${className}`.trim()}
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
            className={`ds-interactive relative flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-[10px] border px-3 py-2 text-center text-sm leading-tight select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34D399] focus-visible:ring-offset-1 focus-visible:ring-offset-[#080D16] disabled:cursor-not-allowed disabled:opacity-45 ${
              selected
                ? 'border-[#34D399] bg-[#263750] font-bold text-[#F8FAFC] shadow-[0_2px_10px_-2px_rgba(2,6,23,0.65),inset_0_-2px_0_#34D399]'
                : 'border-transparent bg-transparent font-medium text-[#B6C2D4] hover:border-[#64748B]/50 hover:bg-[#19283D] hover:text-[#F8FAFC] active:bg-[#263750]/80'
            }`}
          >
            {selected ? (
              <span
                aria-hidden="true"
                className="inline-block size-2 shrink-0 rounded-full bg-[#34D399]"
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
      className={`flex min-w-0 items-stretch gap-1 rounded-xl border border-[#64748B]/80 bg-[#080D16] p-1 ${className}`.trim()}
    >
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          className={({ isActive }) =>
            `ds-interactive relative flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-[10px] border px-3 py-2 text-center text-sm leading-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34D399] focus-visible:ring-offset-1 focus-visible:ring-offset-[#080D16] ${
              isActive
                ? 'border-[#34D399] bg-[#263750] font-bold text-[#F8FAFC] shadow-[0_2px_10px_-2px_rgba(2,6,23,0.65),inset_0_-2px_0_#34D399]'
                : 'border-transparent bg-transparent font-medium text-[#B6C2D4] hover:border-[#64748B]/50 hover:bg-[#19283D] hover:text-[#F8FAFC]'
            }`
          }
        >
          {({ isActive }) => (
            <>
              {isActive ? (
                <span aria-hidden="true" className="inline-block size-2 shrink-0 rounded-full bg-[#34D399]" />
              ) : null}
              <span className="min-w-0 break-words">{item.label}</span>
            </>
          )}
        </NavLink>
      ))}
    </nav>
  )
}
