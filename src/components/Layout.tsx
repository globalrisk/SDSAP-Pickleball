import type { Ref } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { isSupabaseConfigured } from '../lib/supabase'

export function SetupBanner() {
  const { t } = useTranslation()
  if (isSupabaseConfigured) return null

  return (
    <div className="mb-6 rounded-xl border border-amber-400/35 bg-amber-950/40 px-4 py-3 text-sm text-amber-100">
      <p className="font-semibold text-amber-200">{t('error.supabaseTitle')}</p>
      <p className="mt-1">{t('error.supabaseMessage')}</p>
    </div>
  )
}

export function LoadingState() {
  const { t } = useTranslation()
  return (
    <div role="status" className="flex items-center justify-center py-16">
      <span className="sr-only">{t('common.loading')}</span>
      <div aria-hidden="true" className="h-8 w-8 animate-spin rounded-full border-4 border-slate-700 border-t-emerald-400" />
    </div>
  )
}

export function ErrorState({ message }: { message: string }) {
  const { t } = useTranslation()
  return (
    <div className="rounded-xl border border-rose-500/40 bg-rose-950/45 px-4 py-3 text-sm text-rose-200">
      <p className="font-semibold text-rose-100">{t('error.title')}</p>
      <p className="mt-1 break-words">{message}</p>
    </div>
  )
}

export function PageHeader({
  title,
  subtitle,
  action,
  headingRef,
}: {
  title: string
  subtitle?: string
  action?: { label: string; to: string }
  headingRef?: Ref<HTMLHeadingElement>
}) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:mb-6 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 ref={headingRef} tabIndex={-1} className="break-words text-xl font-extrabold tracking-tight text-white sm:text-2xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-300">{subtitle}</p>}
      </div>
      {action && (
        <Link
          to={action.to}
          className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-[0_2px_12px_rgba(16,185,129,0.28)] hover:bg-emerald-500 active:bg-emerald-700 sm:w-auto sm:py-2"
        >
          {action.label}
        </Link>
      )}
    </div>
  )
}
