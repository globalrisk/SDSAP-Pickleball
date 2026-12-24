export type ButtonVariant = 'primary' | 'secondary' | 'tertiary' | 'danger' | 'dangerSolid'
export type ButtonSize = 'md' | 'lg'

export const buttonBaseClass =
  'ds-interactive inline-flex items-center justify-center gap-2 rounded-xl font-bold select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34D399] focus-visible:ring-offset-2 focus-visible:ring-offset-[#080D16] disabled:pointer-events-none disabled:cursor-not-allowed disabled:border-[#334155]/70 disabled:bg-[#162235] disabled:text-[#64748B] disabled:shadow-none disabled:no-underline aria-disabled:pointer-events-none aria-disabled:cursor-not-allowed aria-disabled:border-[#334155]/70 aria-disabled:bg-[#162235] aria-disabled:text-[#64748B] aria-disabled:shadow-none'

export const buttonVariantClasses: Record<ButtonVariant, string> = {
  primary:
    'border border-[#34D399] bg-[#34D399] text-[#052E24] shadow-[0_4px_14px_-2px_rgba(52,211,153,0.34),inset_0_1px_0_rgba(255,255,255,0.28)] hover:border-[#4DE0AA] hover:bg-[#4DE0AA] active:translate-y-px active:border-[#10B981] active:bg-[#10B981]',
  secondary:
    'border border-[#64748B] bg-[#263750] text-[#F8FAFC] shadow-[0_2px_8px_-2px_rgba(2,6,23,0.55),inset_0_1px_0_rgba(248,250,252,0.06)] hover:border-[#94A3B8] hover:bg-[#304564] active:translate-y-px active:bg-[#1E2D43]',
  tertiary:
    'border border-transparent bg-transparent text-[#34D399] underline decoration-[#34D399]/60 underline-offset-4 hover:bg-[#19283D]/80 hover:text-[#6EE7B7] hover:decoration-[#6EE7B7] active:bg-[#263750]/80',
  danger:
    'border border-[#F87171] bg-[#19283D]/60 text-[#F87171] hover:border-[#FCA5A5] hover:bg-[#F87171]/15 hover:text-[#FECACA] active:translate-y-px active:bg-[#F87171]/25 focus-visible:ring-[#F87171]',
  dangerSolid:
    'border border-[#DC2626] bg-[#DC2626] text-white shadow-[0_4px_14px_-2px_rgba(220,38,38,0.38)] hover:border-[#EF4444] hover:bg-[#EF4444] active:translate-y-px active:bg-[#B91C1C] focus-visible:ring-[#F87171]',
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
  default: 'border-[#2B3D58] bg-[#111C2E] text-[#F8FAFC] shadow-[0_10px_28px_-12px_rgba(2,6,23,0.72)]',
  elevated: 'border-[#64748B]/75 bg-[#19283D] text-[#F8FAFC] shadow-[0_20px_44px_-12px_rgba(2,6,23,0.85)]',
  accent: 'border-[#34D399]/55 bg-gradient-to-br from-[#13293A] via-[#111C2E] to-[#111C2E] text-[#F8FAFC] shadow-[0_12px_32px_-12px_rgba(52,211,153,0.18)]',
  warning: 'border-amber-400/50 bg-[#221D15] text-amber-100 shadow-[0_10px_28px_-12px_rgba(2,6,23,0.65)]',
  danger: 'border-[#F87171]/55 bg-[#26141C] text-rose-100 shadow-[0_10px_28px_-12px_rgba(2,6,23,0.65)]',
}

export const fieldInputBaseClass =
  'ds-interactive min-h-11 w-full rounded-xl border border-[#64748B] bg-[#080D16] px-3.5 py-2.5 text-base font-medium text-[#F8FAFC] placeholder:text-[#8E9FB8] hover:border-[#94A3B8] focus:border-[#34D399] focus:outline-none focus:ring-2 focus:ring-[#34D399]/30 disabled:cursor-not-allowed disabled:border-[#334155] disabled:bg-[#111C2E] disabled:text-[#64748B] sm:text-sm'

export const fieldInputErrorClass =
  'border-[#F87171] bg-[#22131A] focus:border-[#F87171] focus:ring-[#F87171]/35'
