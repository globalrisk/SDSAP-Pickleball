import { useTranslation } from 'react-i18next'
import { useLeagueHolidayTheme } from './LeagueHolidayThemeContext'
import type { HolidayThemeId } from './types'

const DEFAULT_SWATCHES = ['#080D16', '#111C2E', '#34D399', '#38BDF8'] as const

function ThemeSwatches({ colors }: { colors: readonly string[] }) {
  return (
    <span aria-hidden="true" className="inline-flex shrink-0 items-center gap-1">
      {colors.map((color, index) => (
        <span
          key={`${color}-${index}`}
          className="inline-block size-3.5 rounded-full ring-1 ring-white/25"
          style={{ backgroundColor: color }}
        />
      ))}
    </span>
  )
}

/**
 * Full theme picker shown inside `/me?tab=settings` whenever a player has been granted ≥1 holiday theme.
 */
export function PlayerThemeSettings() {
  const { t } = useTranslation()
  const {
    availableThemes,
    savedTheme,
    reducedEffects,
    isSaving,
    saveError,
    selectTheme,
    setReducedEffects,
  } = useLeagueHolidayTheme()

  if (availableThemes.length === 0) return null

  async function handleSelect(next: HolidayThemeId | null) {
    if (isSaving || next === savedTheme) return
    try {
      await selectTheme(next)
    } catch {
      // Handled via saveError state
    }
  }

  async function handleToggleEffects() {
    if (isSaving) return
    try {
      await setReducedEffects(!reducedEffects)
    } catch {
      // Handled via saveError state
    }
  }

  return (
    <div className="space-y-3 border-t border-ds-border-subtle pt-4" data-testid="player-theme-settings">
      <div>
        <h3 className="text-sm font-bold text-ds-text">{t('holidayThemes.playerTitle')}</h3>
        <p className="mt-1 text-xs text-ds-muted">{t('holidayThemes.playerHelp')}</p>
      </div>

      <div role="radiogroup" aria-label={t('holidayThemes.playerTitle')} className="grid gap-2">
        <button
          type="button"
          role="radio"
          aria-checked={savedTheme === null}
          disabled={isSaving}
          onClick={() => void handleSelect(null)}
          className={`ds-interactive flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left disabled:opacity-60 ${
            savedTheme === null
              ? 'border-ds-accent bg-ds-secondary text-ds-text shadow-[inset_0_0_0_1px_var(--color-ds-accent)]'
              : 'border-ds-border-subtle bg-ds-bg/60 text-ds-text hover:border-ds-border hover:bg-ds-elevated'
          }`}
        >
          <span className="min-w-0">
            <span className="block text-sm font-bold">{t('holidayThemes.defaultTheme')}</span>
            <span className="block text-xs text-ds-muted">{t('holidayThemes.defaultDescription')}</span>
          </span>
          <ThemeSwatches colors={DEFAULT_SWATCHES} />
        </button>

        {availableThemes.map((theme) => {
          const active = savedTheme === theme.id
          return (
            <button
              key={theme.id}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={isSaving}
              onClick={() => void handleSelect(theme.id)}
              className={`ds-interactive flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left disabled:opacity-60 ${
                active
                  ? 'border-ds-accent bg-ds-secondary text-ds-text shadow-[inset_0_0_0_1px_var(--color-ds-accent)]'
                  : 'border-ds-border-subtle bg-ds-bg/60 text-ds-text hover:border-ds-border hover:bg-ds-elevated'
              }`}
            >
              <span className="min-w-0">
                <span className="flex items-center gap-1.5 text-sm font-bold">
                  <span aria-hidden="true">{theme.emoji}</span>
                  <span>{t(theme.labelKey)}</span>
                </span>
                <span className="block text-xs text-ds-muted">{t(theme.descriptionKey)}</span>
              </span>
              <ThemeSwatches colors={theme.swatches} />
            </button>
          )
        })}
      </div>

      {availableThemes.find((theme) => theme.id === savedTheme)?.Decorations ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-ds-border-subtle bg-ds-bg/60 px-3.5 py-2.5">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-ds-text">{t('holidayThemes.effectsLabel')}</p>
            <p className="text-xs text-ds-muted">{t('holidayThemes.effectsHelp')}</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={!reducedEffects}
            disabled={isSaving}
            onClick={() => void handleToggleEffects()}
            className={`ds-interactive inline-flex min-h-11 min-w-16 shrink-0 items-center justify-center rounded-xl border px-3 text-xs font-bold disabled:opacity-60 ${
              !reducedEffects
                ? 'border-ds-accent bg-ds-accent text-ds-accent-ink'
                : 'border-ds-border bg-ds-secondary text-ds-text'
            }`}
          >
            {t(reducedEffects ? 'holidayThemes.effectsOff' : 'holidayThemes.effectsOn')}
          </button>
        </div>
      ) : null}

      {saveError ? (
        <p role="alert" className="text-xs font-medium text-ds-danger">
          {t('holidayThemes.saveError')}
        </p>
      ) : null}
    </div>
  )
}

/**
 * Compact theme switcher shown in the app's More menu only when the player has ≥1 granted theme.
 */
export function QuickThemeSwitcher() {
  const { t } = useTranslation()
  const { availableThemes, savedTheme, isSaving, selectTheme } = useLeagueHolidayTheme()

  if (availableThemes.length === 0) return null

  return (
    <div
      className="my-1 space-y-2 rounded-xl border border-ds-border-subtle bg-ds-surface px-3.5 py-2.5 text-sm font-semibold text-ds-text"
      data-testid="quick-theme-switcher"
    >
      <div className="flex items-center justify-between gap-2">
        <span>{t('holidayThemes.playerTitle')}</span>
        {isSaving ? <span className="text-xs text-ds-muted">{t('common.loading')}</span> : null}
      </div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('holidayThemes.playerTitle')}>
        <button
          type="button"
          aria-pressed={savedTheme === null}
          disabled={isSaving}
          onClick={() => void selectTheme(null).catch(() => {})}
          className={`ds-interactive inline-flex min-h-11 items-center rounded-xl border px-3 text-xs font-bold disabled:opacity-60 ${
            savedTheme === null
              ? 'border-ds-accent bg-ds-secondary text-ds-accent'
              : 'border-ds-border-subtle bg-ds-bg/70 text-ds-muted hover:bg-ds-elevated hover:text-ds-text'
          }`}
        >
          {t('holidayThemes.defaultTheme')}
        </button>
        {availableThemes.map((theme) => {
          const active = savedTheme === theme.id
          return (
            <button
              key={theme.id}
              type="button"
              aria-pressed={active}
              disabled={isSaving}
              onClick={() => void selectTheme(theme.id).catch(() => {})}
              className={`ds-interactive inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold disabled:opacity-60 ${
                active
                  ? 'border-ds-accent bg-ds-secondary text-ds-accent'
                  : 'border-ds-border-subtle bg-ds-bg/70 text-ds-muted hover:bg-ds-elevated hover:text-ds-text'
              }`}
            >
              <span aria-hidden="true">{theme.emoji}</span>
              <span>{t(theme.labelKey)}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
