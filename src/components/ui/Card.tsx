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
      className={`ds-interactive group relative flex min-w-0 items-center justify-between gap-3 rounded-2xl border border-ds-border-elevated/80 hover:border-ds-gold/70 hover:bg-ds-elevated active:translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-accent focus-visible:ring-offset-2 focus-visible:ring-offset-ds-bg ${cardToneClasses[tone]} ${padded ? 'p-4 sm:p-5' : ''} ${className}`.trim()}
      {...props}
    >
      <div className="min-w-0 flex-1">{children}</div>
      {showChevron ? (
        <span
          aria-hidden="true"
          className="flex size-6 shrink-0 items-center justify-center text-ds-muted group-hover:text-ds-gold-bright"
        >
          <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.25}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
          </svg>
        </span>
      ) : null}
    </Link>
  )
}
