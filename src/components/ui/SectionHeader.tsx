import type { ReactNode } from 'react'

export interface SectionHeaderProps {
  title: ReactNode
  subtitle?: ReactNode
  eyebrow?: ReactNode
  action?: ReactNode
  headingAs?: 'h2' | 'h3'
  headingId?: string
  className?: string
}

export function SectionHeader({
  title,
  subtitle,
  eyebrow,
  action,
  headingAs = 'h2',
  headingId,
  className = '',
}: SectionHeaderProps) {
  const Heading = headingAs
  return (
    <div className={`mb-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-2 ${className}`.trim()}>
      <div className="min-w-0 flex-1">
        {eyebrow ? (
          <p className="mb-1 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-ds-gold">
            <span aria-hidden="true" className="inline-block size-1.5 rotate-45 bg-ds-gold/85" />
            <span>{eyebrow}</span>
          </p>
        ) : null}
        <Heading id={headingId} className="ds-section-title break-words">
          {title}
        </Heading>
        {subtitle ? (
          <p className="mt-1 text-sm text-ds-muted">{subtitle}</p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  )
}
