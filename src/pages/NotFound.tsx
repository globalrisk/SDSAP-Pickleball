import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { LanguageSwitcher } from '../components/LanguageSwitcher'
import { ButtonLink, Card } from '../components/ui'

export function NotFoundPage() {
  const { t } = useTranslation()

  useEffect(() => {
    document.title = `${t('notFound.title')} · ${t('app.title')}`
  }, [t])

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#080D16] bg-[radial-gradient(ellipse_at_top,_rgba(52,211,153,0.12),_transparent_58%)] px-4 py-12">
      <Card tone="default" className="w-full max-w-md p-6 text-center sm:p-10">
        <div className="mb-8 flex justify-center">
          <LanguageSwitcher />
        </div>
        <p className="text-7xl font-black text-[#34D399] tabular-nums">404</p>
        <h1 className="ds-page-title mt-4">{t('notFound.title')}</h1>
        <p className="mt-3 text-sm leading-6 text-[#B6C2D4]">{t('notFound.message')}</p>
        <div className="mt-8">
          <ButtonLink to="/" variant="primary" size="lg" fullWidth>
            {t('notFound.backHome')}
          </ButtonLink>
        </div>
      </Card>
    </main>
  )
}
