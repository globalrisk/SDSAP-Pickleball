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
      <label htmlFor={inputId ?? id} className="block text-sm font-semibold text-slate-200">{label}</label>
      <input
        ref={input}
        id={inputId ?? id}
        type="file"
        accept={leagueLogoAccept}
        disabled={disabled}
        aria-describedby={description}
        aria-invalid={invalid ? true : undefined}
        onChange={event => onChange(event.currentTarget.files?.[0] ?? null)}
        className="mt-1 block min-h-11 w-full min-w-0 rounded-lg border border-slate-700 bg-[#070a12] p-1 text-sm text-slate-200 file:mr-2 file:min-h-9 file:rounded-md file:border-0 file:bg-emerald-950/70 file:px-2 file:font-semibold file:text-emerald-200 aria-invalid:border-rose-500"
      />
      <p id={`${id}-help`} className="mt-1 text-sm text-slate-400">{t('leagueCreate.logoHint')}</p>
      {file && (
        <div className="mt-1 flex flex-wrap items-center justify-between gap-x-2">
          <p id={`${id}-file`} className="min-w-0 text-sm font-semibold text-slate-100 [overflow-wrap:anywhere]">{file.name}</p>
          <button type="button" disabled={disabled} onClick={() => {
            if (input.current) input.current.value = ''
            onChange(null)
            input.current?.focus()
          }} className="min-h-11 px-2 text-sm font-semibold text-emerald-300 underline hover:text-emerald-200">{t('leagueCreate.removeLogo')}</button>
        </div>
      )}
      {invalid && <p id={`${id}-error`} role="alert" className="mt-1 text-sm text-rose-400">{t(`leagueCreate.logoError.${invalid}`)}</p>}
    </div>
  )
}
