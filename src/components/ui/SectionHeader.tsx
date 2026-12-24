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
          <p className="mb-1 text-xs font-bold tracking-wider text-[#34D399] uppercase">
            {eyebrow}
          </p>
        ) : null}
        <Heading id={headingId} className="ds-section-title break-words">
          {title}
        </Heading>
        {subtitle ? (
          <p className="mt-1 text-sm text-[#B6C2D4]">{subtitle}</p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  )
}
