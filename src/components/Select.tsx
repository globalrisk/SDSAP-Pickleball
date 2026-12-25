import { Children, isValidElement, type ComponentPropsWithoutRef, type ReactNode } from 'react'
import * as SelectPrimitive from '@radix-ui/react-select'

type OptionProps = ComponentPropsWithoutRef<'option'>
type SelectProps = Omit<ComponentPropsWithoutRef<'button'>, 'value' | 'defaultValue' | 'onChange' | 'children'> & {
  value?: string | number
  defaultValue?: string | number
  onValueChange: (value: string) => void
  required?: boolean
  children: ReactNode
}

export function Select({ children, value, defaultValue, onValueChange, disabled, required, name, className = '', ...props }: SelectProps) {
  const options = Children.toArray(children).flatMap((child) => {
    if (!isValidElement<OptionProps>(child) || child.type !== 'option') return []
    return [{ value: String(child.props.value ?? child.props.children ?? ''), label: child.props.children, disabled: child.props.disabled }]
  })
  const placeholder = options.find((option) => option.value === '')?.label

  return <SelectPrimitive.Root
    value={value == null ? undefined : String(value)}
    defaultValue={defaultValue == null ? undefined : String(defaultValue)}
    onValueChange={(next) => onValueChange(next === '__empty__' ? '' : next)} disabled={disabled} required={required} name={name}
  >
    <SelectPrimitive.Trigger {...props}
      className={`ds-interactive group inline-flex min-h-11 w-full min-w-0 items-center justify-between gap-3 rounded-xl border border-ds-border bg-ds-secondary px-3.5 py-2 text-left text-sm font-semibold text-ds-text hover:border-ds-muted hover:bg-ds-secondary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-accent focus-visible:ring-offset-2 focus-visible:ring-offset-ds-bg disabled:cursor-not-allowed disabled:border-ds-border-subtle/70 disabled:bg-ds-surface disabled:text-ds-border disabled:shadow-none data-[state=open]:border-ds-accent data-[state=open]:ring-2 data-[state=open]:ring-ds-accent/25 ${className}`}
    >
      <span className="min-w-0 truncate"><SelectPrimitive.Value placeholder={placeholder} /></span>
      <SelectPrimitive.Icon className="shrink-0 text-ds-muted transition-transform duration-150 group-data-[state=open]:rotate-180 group-data-[state=open]:text-ds-accent">
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
    <SelectPrimitive.Portal>
      <SelectPrimitive.Content position="popper" sideOffset={6} collisionPadding={12}
        className="themed-popover z-[80] max-h-[min(22rem,var(--radix-select-content-available-height))] min-w-[var(--radix-select-trigger-width)] max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-2xl border border-ds-border/80 bg-ds-elevated p-1.5 text-ds-text shadow-[0_20px_44px_-12px_rgba(2,6,23,0.85)]"
      >
        {/* Mounting Radix scroll buttons scrolls the focused option back into view mid-swipe. */}
        <SelectPrimitive.Viewport className="overscroll-y-contain">
          {options.map((option) => <SelectPrimitive.Item key={option.value} value={option.value || '__empty__'} disabled={option.disabled}
            className="ds-interactive relative flex min-h-11 cursor-pointer select-none items-center rounded-xl py-2.5 pr-10 pl-3 text-sm font-medium text-ds-text [overflow-wrap:anywhere] outline-none data-[highlighted]:bg-ds-secondary data-[highlighted]:text-white data-[state=checked]:border data-[state=checked]:border-ds-accent/50 data-[state=checked]:bg-ds-secondary data-[state=checked]:font-bold data-[state=checked]:text-ds-accent data-[disabled]:pointer-events-none data-[disabled]:opacity-40"
          >
            <SelectPrimitive.ItemText>{option.label}</SelectPrimitive.ItemText>
            <SelectPrimitive.ItemIndicator className="absolute right-3 text-ds-accent">
              <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 4 4L19 6" /></svg>
            </SelectPrimitive.ItemIndicator>
          </SelectPrimitive.Item>)}
        </SelectPrimitive.Viewport>
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  </SelectPrimitive.Root>
}
