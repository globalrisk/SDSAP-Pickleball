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
      className={`group inline-flex min-h-11 w-full min-w-0 items-center justify-between gap-3 rounded-xl border border-slate-700/90 bg-[#0d1424] px-3 py-2 text-left text-sm font-semibold text-slate-100 shadow-sm transition-colors hover:border-slate-500 hover:bg-slate-800/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#070a12] disabled:cursor-not-allowed disabled:opacity-50 data-[state=open]:border-emerald-400 data-[state=open]:ring-2 data-[state=open]:ring-emerald-500/20 ${className}`}
    >
      <span className="min-w-0 truncate"><SelectPrimitive.Value placeholder={placeholder} /></span>
      <SelectPrimitive.Icon className="shrink-0 text-slate-400 transition-transform group-data-[state=open]:rotate-180 group-data-[state=open]:text-emerald-300">
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
    <SelectPrimitive.Portal>
      <SelectPrimitive.Content position="popper" sideOffset={6} collisionPadding={12}
        className="themed-popover z-[80] max-h-[min(22rem,var(--radix-select-content-available-height))] min-w-[var(--radix-select-trigger-width)] max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-2xl border border-slate-700/90 bg-[#0d1424] p-1.5 text-slate-100 shadow-2xl shadow-black/70"
      >
        <SelectPrimitive.ScrollUpButton className="flex h-6 items-center justify-center text-slate-400">▴</SelectPrimitive.ScrollUpButton>
        <SelectPrimitive.Viewport>
          {options.map((option) => <SelectPrimitive.Item key={option.value} value={option.value || '__empty__'} disabled={option.disabled}
            className="relative flex min-h-11 cursor-pointer select-none items-center rounded-xl py-2.5 pr-10 pl-3 text-sm font-medium text-slate-200 [overflow-wrap:anywhere] outline-none data-[highlighted]:bg-slate-800 data-[highlighted]:text-white data-[state=checked]:bg-emerald-500/18 data-[state=checked]:font-bold data-[state=checked]:text-emerald-300 data-[disabled]:pointer-events-none data-[disabled]:opacity-40"
          >
            <SelectPrimitive.ItemText>{option.label}</SelectPrimitive.ItemText>
            <SelectPrimitive.ItemIndicator className="absolute right-3 text-emerald-400">
              <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 4 4L19 6" /></svg>
            </SelectPrimitive.ItemIndicator>
          </SelectPrimitive.Item>)}
        </SelectPrimitive.Viewport>
        <SelectPrimitive.ScrollDownButton className="flex h-6 items-center justify-center text-slate-400">▾</SelectPrimitive.ScrollDownButton>
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  </SelectPrimitive.Root>
}
