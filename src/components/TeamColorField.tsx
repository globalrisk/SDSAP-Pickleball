import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { DEFAULT_TEAM_COLORS } from '../lib/teamColors'

export function TeamColorField({ value, onChange, disabled = false }: {
  value: string; onChange: (color: string) => void; disabled?: boolean
}) {
  const { t } = useTranslation()
  const id = useId()
  return <div>
    <label htmlFor={id} className="block text-sm font-semibold text-[#F8FAFC]">{t('teamColors.label')}</label>
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <input id={id} type="color" value={value} onChange={event => onChange(event.target.value)} disabled={disabled}
        className="h-11 w-14 cursor-pointer rounded-xl border border-[#64748B] bg-[#080D16] p-1 disabled:opacity-50" />
      <span className="mr-2 text-xs font-mono text-[#B6C2D4]">{value.toUpperCase()}</span>
      {DEFAULT_TEAM_COLORS.map((color, side) => {
        const selected = value.toLowerCase() === color
        return <button key={color} type="button" disabled={disabled}
          aria-pressed={selected} onClick={() => onChange(color)}
          className={`ds-interactive inline-flex min-h-11 items-center gap-2 rounded-xl border px-3 text-sm font-semibold disabled:opacity-50 ${selected ? 'border-[#34D399] bg-[#263750] text-[#F8FAFC]' : 'border-[#64748B]/70 bg-[#19283D] text-[#F8FAFC] hover:border-[#94A3B8] hover:bg-[#263750]'}`}>
          <span aria-hidden="true" className="size-3 rounded-full ring-1 ring-white/25" style={{ backgroundColor: color }} />{t(side === 0 ? 'teamColors.blue' : 'teamColors.orange')}
        </button>
      })}
    </div>
  </div>
}
