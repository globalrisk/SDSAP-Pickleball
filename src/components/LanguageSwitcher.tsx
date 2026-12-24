import { useTranslation } from 'react-i18next'

export function LanguageSwitcher() {
  const { i18n, t } = useTranslation()
  const current = i18n.language.startsWith('vi') ? 'vi' : 'en'

  function setLanguage(lang: 'vi' | 'en') {
    void i18n.changeLanguage(lang)
  }

  return (
    <div
      className="inline-flex items-center gap-1 rounded-xl border border-[#64748B]/80 bg-[#080D16] p-0.5"
      role="group"
      aria-label={t('language.label')}
    >
      {(['vi', 'en'] as const).map((lang) => {
        const active = current === lang
        return (
          <button
            key={lang}
            type="button"
            aria-pressed={active}
            onClick={() => setLanguage(lang)}
            className={`ds-interactive inline-flex min-h-11 min-w-11 items-center justify-center rounded-[10px] border px-3 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34D399] ${
              active
                ? 'border-[#34D399] bg-[#263750] text-[#F8FAFC] shadow-[inset_0_-2px_0_#34D399]'
                : 'border-transparent bg-transparent text-[#B6C2D4] hover:bg-[#19283D] hover:text-[#F8FAFC]'
            }`}
          >
            {t(`language.${lang}`)}
          </button>
        )
      })}
    </div>
  )
}
