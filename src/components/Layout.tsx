import type { ReactNode, Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { isSupabaseConfigured } from '../lib/supabase'
import { readCachedHolidayTheme } from '../features/holiday-theme/themeHint'
import { AppLoadingScreen, ButtonLink, ErrorPanel, LoadingPanel, NoticeBanner } from './ui'

export function SetupBanner() {
  const { t } = useTranslation()
  if (isSupabaseConfigured) return null

  return (
    <NoticeBanner tone="warning" title={t('error.supabaseTitle')} className="mb-6">
      {t('error.supabaseMessage')}
    </NoticeBanner>
  )
}

export function LoadingState() {
  const { t } = useTranslation()
  return <LoadingPanel label={t('common.loading')} />
}

export function FullScreenLoadingState({
  title,
  useCachedTheme = false,
}: {
  title?: string
  useCachedTheme?: boolean
}) {
  const { t } = useTranslation()
  const themeId = useCachedTheme ? readCachedHolidayTheme() : null
  return <AppLoadingScreen label={t('common.loading')} title={title} themeId={themeId} />
}

export function ErrorState({ message, action }: { message: string; action?: ReactNode }) {
  const { t } = useTranslation()
  return <ErrorPanel title={t('error.title')} message={message} action={action} />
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
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 ref={headingRef} tabIndex={-1} className="ds-page-title wrap-anywhere">
          {title}
        </h1>
        {subtitle && <p className="mt-1 text-sm leading-relaxed text-ds-muted">{subtitle}</p>}
      </div>
      {action && (
        <ButtonLink to={action.to} variant="primary" size="lg" className="w-full sm:w-auto">
          {action.label}
        </ButtonLink>
      )}
    </div>
  )
}
