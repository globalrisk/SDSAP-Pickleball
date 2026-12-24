import { forwardRef, useId, type ComponentPropsWithoutRef, type ReactNode } from 'react'
import { fieldInputBaseClass, fieldInputErrorClass } from './styles'

export interface FormFieldProps {
  label: ReactNode
  htmlFor?: string
  helpText?: ReactNode
  error?: ReactNode
  required?: boolean
  className?: string
  children: ReactNode | ((ids: { inputId: string; helpId?: string; errorId?: string; describedBy?: string }) => ReactNode)
}

export function FormField({
  label,
  htmlFor,
  helpText,
  error,
  required = false,
  className = '',
  children,
}: FormFieldProps) {
  const generatedId = useId()
  const inputId = htmlFor ?? generatedId
  const helpId = helpText ? `${inputId}-help` : undefined
  const errorId = error ? `${inputId}-error` : undefined
  const describedBy = [errorId, helpId].filter(Boolean).join(' ') || undefined

  return (
    <div className={`min-w-0 space-y-1.5 ${className}`.trim()}>
      <label
        htmlFor={inputId}
        className="flex items-center gap-1 text-sm font-semibold text-[#F8FAFC]"
      >
        <span>{label}</span>
        {required ? <span aria-hidden="true" className="text-[#F87171]">*</span> : null}
      </label>
      {typeof children === 'function'
        ? children({ inputId, helpId, errorId, describedBy })
        : children}
      {error ? (
        <p id={errorId} role="alert" className="text-xs font-medium text-[#F87171]">
          {error}
        </p>
      ) : null}
      {helpText ? (
        <p id={helpId} className="text-xs leading-relaxed text-[#B6C2D4]">
          {helpText}
        </p>
      ) : null}
    </div>
  )
}

export interface TextInputProps extends ComponentPropsWithoutRef<'input'> {
  invalid?: boolean
}

export const TextInput = forwardRef<HTMLInputElement, TextInputProps>(function TextInput(
  { invalid = false, className = '', ...props },
  ref,
) {
  return (
    <input
      ref={ref}
      aria-invalid={invalid || props['aria-invalid']}
      className={`${fieldInputBaseClass} ${invalid ? fieldInputErrorClass : ''} ${className}`.trim()}
      {...props}
    />
  )
})

export interface TextAreaProps extends ComponentPropsWithoutRef<'textarea'> {
  invalid?: boolean
}

export const TextArea = forwardRef<HTMLTextAreaElement, TextAreaProps>(function TextArea(
  { invalid = false, className = '', ...props },
  ref,
) {
  return (
    <textarea
      ref={ref}
      aria-invalid={invalid || props['aria-invalid']}
      className={`${fieldInputBaseClass} ${invalid ? fieldInputErrorClass : ''} ${className}`.trim()}
      {...props}
    />
  )
})
