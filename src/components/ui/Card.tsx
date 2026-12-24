import type { ComponentPropsWithoutRef, ReactNode } from 'react'
import { Link, type LinkProps } from 'react-router-dom'
import { cardToneClasses, type CardTone } from './styles'

export interface CardProps extends ComponentPropsWithoutRef<'div'> {
  tone?: CardTone
  padded?: boolean
  as?: 'div' | 'section' | 'article'
}

export function Card({
  tone = 'default',
  padded = true,
  as = 'div',
  className = '',
  children,
  ...props
}: CardProps) {
  const Component = as
  return (
    <Component
      className={`min-w-0 rounded-2xl border ${cardToneClasses[tone]} ${padded ? 'p-4 sm:p-5' : ''} ${className}`.trim()}
      {...props}
    >
      {children}
    </Component>
  )
}

export interface CardLinkProps extends LinkProps {
  tone?: CardTone
  padded?: boolean
  showChevron?: boolean
  children: ReactNode
}

export function CardLink({
  tone = 'default',
  padded = true,
  showChevron = true,
  className = '',
  children,
  ...props
}: CardLinkProps) {
  return (
    <Link
      className={`ds-interactive group relative flex min-w-0 items-center justify-between gap-3 rounded-2xl border border-[#64748B]/70 hover:border-[#34D399]/75 hover:bg-[#19283D] active:translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34D399] focus-visible:ring-offset-2 focus-visible:ring-offset-[#080D16] ${cardToneClasses[tone]} ${padded ? 'p-4 sm:p-5' : ''} ${className}`.trim()}
      {...props}
    >
      <div className="min-w-0 flex-1">{children}</div>
      {showChevron ? (
        <span
          aria-hidden="true"
          className="ds-interactive flex size-9 shrink-0 items-center justify-center rounded-xl border border-[#64748B]/60 bg-[#263750] text-[#F8FAFC] group-hover:border-[#34D399] group-hover:bg-[#34D399] group-hover:text-[#052E24]"
        >
          <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.25}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
          </svg>
        </span>
      ) : null}
    </Link>
  )
}
