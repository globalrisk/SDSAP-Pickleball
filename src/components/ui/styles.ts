export type ButtonVariant = 'primary' | 'secondary' | 'tertiary' | 'danger' | 'dangerSolid'
export type ButtonSize = 'md' | 'lg'

export const buttonBaseClass =
  'ds-interactive inline-flex items-center justify-center gap-2 rounded-xl font-semibold select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-accent focus-visible:ring-offset-2 focus-visible:ring-offset-ds-bg disabled:pointer-events-none disabled:cursor-not-allowed disabled:border-ds-border-subtle/70 disabled:bg-ds-surface disabled:text-ds-border disabled:shadow-none disabled:no-underline aria-disabled:pointer-events-none aria-disabled:cursor-not-allowed aria-disabled:border-ds-border-subtle/70 aria-disabled:bg-ds-surface aria-disabled:text-ds-border aria-disabled:shadow-none'

export const buttonVariantClasses: Record<ButtonVariant, string> = {
  primary:
    'border border-ds-accent bg-ds-accent text-ds-accent-ink hover:border-ds-accent-hover hover:bg-ds-accent-hover active:translate-y-px active:border-ds-accent-active active:bg-ds-accent-active',
  secondary:
    'border border-ds-border bg-ds-secondary text-ds-text hover:border-ds-muted hover:bg-ds-secondary-hover active:translate-y-px active:bg-ds-secondary-active',
  tertiary:
    'border border-transparent bg-transparent text-ds-accent underline decoration-ds-accent/60 underline-offset-4 hover:bg-ds-elevated/80 hover:text-ds-accent-soft hover:decoration-ds-accent-soft active:bg-ds-secondary/80',
  danger:
    'border border-[#F87171] bg-ds-elevated/60 text-[#F87171] hover:border-[#FCA5A5] hover:bg-[#F87171]/15 hover:text-[#FECACA] active:translate-y-px active:bg-[#F87171]/25 focus-visible:ring-[#F87171]',
  dangerSolid:
    'border border-[#DC2626] bg-[#DC2626] text-white hover:border-[#EF4444] hover:bg-[#EF4444] active:translate-y-px active:bg-[#B91C1C] focus-visible:ring-[#F87171]',
}

export const buttonSizeClasses: Record<ButtonSize, string> = {
  md: 'min-h-11 px-4 py-2.5 text-sm',
  lg: 'min-h-12 px-5 py-3 text-sm sm:text-base',
}

export function getButtonClasses({
  variant = 'secondary',
  size,
  fullWidth = false,
  className = '',
}: {
  variant?: ButtonVariant
  size?: ButtonSize
  fullWidth?: boolean
  className?: string
}) {
  const resolvedSize = size ?? (variant === 'primary' || variant === 'dangerSolid' ? 'lg' : 'md')
  return `${buttonBaseClass} ${buttonVariantClasses[variant]} ${buttonSizeClasses[resolvedSize]} ${fullWidth ? 'w-full' : ''} ${className}`.trim()
}

export type CardTone = 'default' | 'elevated' | 'accent' | 'warning' | 'danger'

export const cardToneClasses: Record<CardTone, string> = {
  default: 'border-ds-border-subtle bg-ds-surface text-ds-text',
  elevated: 'border-ds-border-elevated bg-ds-elevated text-ds-text',
  accent: 'border-ds-accent/55 bg-ds-accent-surface text-ds-text',
  warning: 'border-amber-400/50 bg-[#221D15] text-amber-100',
  danger: 'border-[#F87171]/55 bg-[#26141C] text-rose-100',
}

export const fieldInputBaseClass =
  'ds-interactive min-h-11 w-full rounded-xl border border-ds-border bg-ds-bg px-3.5 py-2.5 text-base font-medium text-ds-text placeholder:text-ds-muted/75 hover:border-ds-muted focus:border-ds-accent focus:outline-none focus:ring-2 focus:ring-ds-accent/30 disabled:cursor-not-allowed disabled:border-ds-border-subtle disabled:bg-ds-surface disabled:text-ds-border sm:text-sm'

export const fieldInputErrorClass =
  'border-[#F87171] bg-[#22131A] focus:border-[#F87171] focus:ring-[#F87171]/35'
