import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { LanguageSwitcher } from '../components/LanguageSwitcher'

export function NotFoundPage() {
  const { t } = useTranslation()

  useEffect(() => {
    document.title = `${t('notFound.title')} · ${t('app.title')}`
  }, [t])

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#070a12] bg-[radial-gradient(ellipse_at_top,_rgba(16,185,129,0.12),_transparent_58%)] px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-slate-700/80 bg-[#0b111e] p-6 text-center shadow-2xl sm:p-10">
        <div className="mb-8 flex justify-center">
          <LanguageSwitcher />
        </div>
        <p className="text-7xl font-black text-emerald-400">404</p>
        <h1 className="mt-4 text-2xl font-bold text-white">{t('notFound.title')}</h1>
        <p className="mt-3 text-sm leading-6 text-slate-400">{t('notFound.message')}</p>
        <Link
          to="/"
          className="mt-8 inline-flex min-h-12 items-center justify-center rounded-xl bg-emerald-600 px-6 py-3 font-bold text-white transition-colors hover:bg-emerald-500"
        >
          {t('notFound.backHome')}
        </Link>
      </div>
    </main>
  )
}
