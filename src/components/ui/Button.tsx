import { forwardRef, type ComponentPropsWithoutRef, type ReactNode } from 'react'
import { Link, type LinkProps } from 'react-router-dom'
import {
  buttonBaseClass,
  getButtonClasses,
  type ButtonSize,
  type ButtonVariant,
} from './styles'

function Spinner() {
  return (
    <span
      aria-hidden="true"
      className="inline-block size-4 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent"
    />
  )
}

export interface ButtonProps extends ComponentPropsWithoutRef<'button'> {
  variant?: ButtonVariant
  size?: ButtonSize
  fullWidth?: boolean
  loading?: boolean
  loadingLabel?: string
  leadingIcon?: ReactNode
  trailingIcon?: ReactNode
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    type = 'button',
    variant = 'secondary',
    size,
    fullWidth = false,
    loading = false,
    loadingLabel,
    leadingIcon,
    trailingIcon,
    disabled,
    className = '',
    children,
    ...props
  },
  ref,
) {
  const isDisabled = disabled || loading
  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={getButtonClasses({ variant, size, fullWidth, className })}
      {...props}
    >
      {loading ? <Spinner /> : leadingIcon ? <span aria-hidden="true" className="shrink-0">{leadingIcon}</span> : null}
      <span className="min-w-0">{loading && loadingLabel ? loadingLabel : children}</span>
      {!loading && trailingIcon ? <span aria-hidden="true" className="shrink-0">{trailingIcon}</span> : null}
    </button>
  )
})

export interface ButtonLinkProps extends LinkProps {
  variant?: ButtonVariant
  size?: ButtonSize
  fullWidth?: boolean
  leadingIcon?: ReactNode
  trailingIcon?: ReactNode
  showArrow?: boolean
}

export function ButtonLink({
  variant = 'secondary',
  size,
  fullWidth = false,
  leadingIcon,
  trailingIcon,
  showArrow = false,
  className = '',
  children,
  ...props
}: ButtonLinkProps) {
  const arrow = showArrow ? (
    <svg aria-hidden="true" className="size-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.25}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
    </svg>
  ) : null

  return (
    <Link className={getButtonClasses({ variant, size, fullWidth, className })} {...props}>
      {leadingIcon ? <span aria-hidden="true" className="shrink-0">{leadingIcon}</span> : null}
      <span className="min-w-0">{children}</span>
      {trailingIcon ? <span aria-hidden="true" className="shrink-0">{trailingIcon}</span> : arrow}
    </Link>
  )
}

export interface IconButtonProps extends Omit<ComponentPropsWithoutRef<'button'>, 'aria-label'> {
  'aria-label': string
  variant?: 'secondary' | 'ghost' | 'danger'
  loading?: boolean
}

const iconVariantClasses: Record<'secondary' | 'ghost' | 'danger', string> = {
  secondary:
    'ds-btn-secondary border border-ds-border-elevated bg-ds-secondary text-ds-text hover:border-ds-gold/65 hover:bg-ds-secondary-hover active:translate-y-px active:bg-ds-secondary-active',
  ghost:
    'border border-ds-border-subtle bg-ds-elevated/75 text-ds-text hover:border-ds-gold/55 hover:bg-ds-secondary active:translate-y-px active:bg-ds-secondary-active',
  danger:
    'border border-[#F87171] bg-ds-elevated/80 text-[#F87171] hover:bg-[#F87171]/15 hover:text-[#FECACA] active:translate-y-px focus-visible:ring-[#F87171]',
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  {
    type = 'button',
    variant = 'secondary',
    loading = false,
    disabled,
    className = '',
    children,
    ...props
  },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`${buttonBaseClass} size-11 min-h-11 min-w-11 shrink-0 p-0 ${iconVariantClasses[variant]} ${className}`.trim()}
      {...props}
    >
      {loading ? <Spinner /> : children}
    </button>
  )
})
