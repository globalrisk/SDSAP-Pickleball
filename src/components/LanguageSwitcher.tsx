import { useTranslation } from 'react-i18next'

export function LanguageSwitcher() {
  const { i18n, t } = useTranslation()
  const current = i18n.language.startsWith('vi') ? 'vi' : 'en'

  function setLanguage(lang: 'vi' | 'en') {
    void i18n.changeLanguage(lang)
  }

  return (
    <div
      className="inline-flex items-center gap-1 rounded-xl border border-ds-border/80 bg-ds-bg p-0.5"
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
            className={`ds-interactive inline-flex min-h-11 min-w-11 items-center justify-center rounded-[10px] border px-3 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-accent ${
              active
                ? 'border-ds-accent bg-ds-secondary text-ds-text shadow-[inset_0_-2px_0_var(--color-ds-accent)]'
                : 'border-transparent bg-transparent text-ds-muted hover:bg-ds-elevated hover:text-ds-text'
            }`}
          >
            {t(`language.${lang}`)}
          </button>
        )
      })}
    </div>
  )
}
