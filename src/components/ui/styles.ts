export type ButtonVariant = 'primary' | 'secondary' | 'tertiary' | 'danger' | 'dangerSolid'
export type ButtonSize = 'md' | 'lg'

export const buttonBaseClass =
  'ds-interactive inline-flex items-center justify-center gap-2 rounded-xl font-semibold select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-accent focus-visible:ring-offset-2 focus-visible:ring-offset-ds-bg disabled:pointer-events-none disabled:cursor-not-allowed disabled:border-ds-border-subtle/70 disabled:bg-ds-surface disabled:text-ds-border disabled:shadow-none disabled:no-underline aria-disabled:pointer-events-none aria-disabled:cursor-not-allowed aria-disabled:border-ds-border-subtle/70 aria-disabled:bg-ds-surface aria-disabled:text-ds-border aria-disabled:shadow-none'

export const buttonVariantClasses: Record<ButtonVariant, string> = {
  primary:
    'ds-btn-primary border border-ds-accent-soft/70 bg-ds-accent font-bold text-ds-accent-ink hover:border-ds-gold-bright/80 hover:bg-ds-accent-hover active:translate-y-px active:border-ds-accent-active active:bg-ds-accent-active',
  secondary:
    'ds-btn-secondary border border-ds-border-elevated bg-ds-secondary text-ds-text hover:border-ds-gold/65 hover:bg-ds-secondary-hover active:translate-y-px active:bg-ds-secondary-active',
  tertiary:
    'border border-transparent bg-transparent text-ds-accent underline decoration-ds-accent/60 underline-offset-4 hover:bg-ds-elevated/80 hover:text-ds-accent-soft hover:decoration-ds-accent-soft active:bg-ds-secondary/80',
  danger:
    'border border-[#F87171] bg-ds-elevated/70 text-[#F87171] shadow-[var(--shadow-secondary)] hover:border-[#FCA5A5] hover:bg-[#F87171]/15 hover:text-[#FECACA] active:translate-y-px active:bg-[#F87171]/25 focus-visible:ring-[#F87171]',
  dangerSolid:
    'border border-[#DC2626] bg-[#DC2626] font-bold text-white shadow-[0_8px_20px_-6px_rgba(220,38,38,0.45),0_1px_0_rgba(255,255,255,0.22)_inset] hover:border-[#EF4444] hover:bg-[#EF4444] active:translate-y-px active:bg-[#B91C1C] focus-visible:ring-[#F87171]',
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
  default: 'ds-card-surface border-ds-border-subtle bg-ds-surface text-ds-text',
  elevated: 'ds-card-elevated ds-hex-frame border-ds-border-elevated bg-ds-elevated text-ds-text',
  accent: 'ds-card-surface ds-hex-frame border-ds-gold/45 bg-ds-accent-surface text-ds-text',
  warning: 'border-amber-400/45 bg-[#201A12] text-amber-100 shadow-[var(--shadow-card)]',
  danger: 'border-[#F87171]/50 bg-[#24131B] text-rose-100 shadow-[var(--shadow-card)]',
}

export const fieldInputBaseClass =
  'ds-interactive min-h-11 w-full rounded-xl border border-ds-border-elevated bg-ds-bg/95 px-3.5 py-2.5 text-base font-medium text-ds-text shadow-[inset_0_2px_6px_rgba(1,5,14,0.65)] placeholder:text-ds-muted/70 hover:border-ds-gold/55 focus:border-ds-accent focus:outline-none focus:ring-2 focus:ring-ds-accent/30 disabled:cursor-not-allowed disabled:border-ds-border-subtle disabled:bg-ds-surface disabled:text-ds-border sm:text-sm'

export const fieldInputErrorClass =
  'border-[#F87171] bg-[#22131A] focus:border-[#F87171] focus:ring-[#F87171]/35'
