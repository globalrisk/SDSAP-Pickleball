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
      className={`ds-interactive group inline-flex min-h-11 w-full min-w-0 items-center justify-between gap-3 rounded-xl border border-[#64748B] bg-[#263750] px-3.5 py-2 text-left text-sm font-semibold text-[#F8FAFC] shadow-[0_2px_8px_-2px_rgba(2,6,23,0.55)] hover:border-[#94A3B8] hover:bg-[#304564] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34D399] focus-visible:ring-offset-2 focus-visible:ring-offset-[#080D16] disabled:cursor-not-allowed disabled:border-[#334155]/70 disabled:bg-[#162235] disabled:text-[#64748B] disabled:shadow-none data-[state=open]:border-[#34D399] data-[state=open]:ring-2 data-[state=open]:ring-[#34D399]/25 ${className}`}
    >
      <span className="min-w-0 truncate"><SelectPrimitive.Value placeholder={placeholder} /></span>
      <SelectPrimitive.Icon className="shrink-0 text-[#B6C2D4] transition-transform duration-150 group-data-[state=open]:rotate-180 group-data-[state=open]:text-[#34D399]">
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
    <SelectPrimitive.Portal>
      <SelectPrimitive.Content position="popper" sideOffset={6} collisionPadding={12}
        className="themed-popover z-[80] max-h-[min(22rem,var(--radix-select-content-available-height))] min-w-[var(--radix-select-trigger-width)] max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-2xl border border-[#64748B]/80 bg-[#19283D] p-1.5 text-[#F8FAFC] shadow-[0_20px_44px_-12px_rgba(2,6,23,0.85)]"
      >
        {/* Mounting Radix scroll buttons scrolls the focused option back into view mid-swipe. */}
        <SelectPrimitive.Viewport className="overscroll-y-contain">
          {options.map((option) => <SelectPrimitive.Item key={option.value} value={option.value || '__empty__'} disabled={option.disabled}
            className="ds-interactive relative flex min-h-11 cursor-pointer select-none items-center rounded-xl py-2.5 pr-10 pl-3 text-sm font-medium text-[#F8FAFC] [overflow-wrap:anywhere] outline-none data-[highlighted]:bg-[#263750] data-[highlighted]:text-white data-[state=checked]:border data-[state=checked]:border-[#34D399]/50 data-[state=checked]:bg-[#263750] data-[state=checked]:font-bold data-[state=checked]:text-[#34D399] data-[disabled]:pointer-events-none data-[disabled]:opacity-40"
          >
            <SelectPrimitive.ItemText>{option.label}</SelectPrimitive.ItemText>
            <SelectPrimitive.ItemIndicator className="absolute right-3 text-[#34D399]">
              <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 4 4L19 6" /></svg>
            </SelectPrimitive.ItemIndicator>
          </SelectPrimitive.Item>)}
        </SelectPrimitive.Viewport>
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  </SelectPrimitive.Root>
}
