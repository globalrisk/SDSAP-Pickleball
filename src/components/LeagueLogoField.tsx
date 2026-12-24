import { useEffect, useId, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { leagueLogoAccept, validateLeagueLogo } from '../lib/leagueLogo'

export function LeagueLogoField({ file, onChange, label, disabled, inputId }: {
  file: File | null
  onChange: (file: File | null) => void
  label: string
  disabled: boolean
  inputId?: string
}) {
  const { t } = useTranslation()
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!file && input.current) input.current.value = ''
  }, [file])

  const invalid = file ? validateLeagueLogo(file) : null
  const description = `${id}-help${file ? ` ${id}-file` : ''}${invalid ? ` ${id}-error` : ''}`

  return (
    <div className="min-w-0">
      <label htmlFor={inputId ?? id} className="block text-sm font-semibold text-[#F8FAFC]">{label}</label>
      <input
        ref={input}
        id={inputId ?? id}
        type="file"
        accept={leagueLogoAccept}
        disabled={disabled}
        aria-describedby={description}
        aria-invalid={invalid ? true : undefined}
        onChange={event => onChange(event.currentTarget.files?.[0] ?? null)}
        className="ds-interactive mt-1.5 block min-h-11 w-full min-w-0 rounded-xl border border-[#64748B] bg-[#080D16] p-1 text-sm text-[#F8FAFC] file:mr-2 file:min-h-9 file:cursor-pointer file:rounded-lg file:border-0 file:bg-[#263750] file:px-3 file:font-semibold file:text-[#F8FAFC] hover:file:bg-[#314563] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34D399] disabled:opacity-60 aria-invalid:border-[#F87171]"
      />
      <p id={`${id}-help`} className="mt-1 text-sm text-[#B6C2D4]">{t('leagueCreate.logoHint')}</p>
      {file && (
        <div className="mt-1 flex flex-wrap items-center justify-between gap-x-2">
          <p id={`${id}-file`} className="min-w-0 text-sm font-semibold text-[#F8FAFC] [overflow-wrap:anywhere]">{file.name}</p>
          <button type="button" disabled={disabled} onClick={() => {
            if (input.current) input.current.value = ''
            onChange(null)
            input.current?.focus()
          }} className="min-h-11 px-2 text-sm font-semibold text-[#34D399] underline underline-offset-4 hover:text-[#6EE7B7]">{t('leagueCreate.removeLogo')}</button>
        </div>
      )}
      {invalid && <p id={`${id}-error`} role="alert" className="mt-1 text-sm font-medium text-[#FCA5A5]">{t(`leagueCreate.logoError.${invalid}`)}</p>}
    </div>
  )
}
