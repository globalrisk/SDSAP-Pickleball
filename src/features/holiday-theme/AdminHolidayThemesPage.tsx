import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ErrorState, LoadingState, PageHeader, SetupBanner } from '../../components/Layout'
import { PlayerAvatar } from '../../components/PlayerAvatar'
import { Select } from '../../components/Select'
import { Button, Card, NoticeBanner, StatusBadge, TextInput } from '../../components/ui'
import { useLeague } from '../../context/LeagueContext'
import { useConfirm } from '../../lib/confirmation'
import { useLeagueHolidayTheme } from './LeagueHolidayThemeContext'
import { HOLIDAY_THEMES } from './registry'
import type { AdminPlayerThemeGrantRow, HolidayThemeId } from './types'
import {
  useAdminHolidayThemeGrants,
  useGrantHolidayTheme,
  useRevokeHolidayTheme,
} from './useHolidayTheme'

export function AdminHolidayThemesPage() {
  const { t } = useTranslation()
  const { league, leagues } = useLeague()
  const confirm = useConfirm()
  const { adminPreviewTheme, setAdminPreviewTheme } = useLeagueHolidayTheme()

  const [selectedTheme, setSelectedTheme] = useState<HolidayThemeId>(HOLIDAY_THEMES[0].id)
  const [leagueFilter, setLeagueFilter] = useState<string>('all')
  const [accessFilter, setAccessFilter] = useState<'all' | 'granted' | 'not_granted'>('all')
  const [search, setSearch] = useState('')
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const grantsQuery = useAdminHolidayThemeGrants()
  const grantMutation = useGrantHolidayTheme()
  const revokeMutation = useRevokeHolidayTheme()

  const themeDef = HOLIDAY_THEMES.find((item) => item.id === selectedTheme) ?? HOLIDAY_THEMES[0]
  const rows = useMemo(() => grantsQuery.data ?? [], [grantsQuery.data])
  const busy = grantMutation.isPending || revokeMutation.isPending

  const leagueNameById = useMemo(
    () => new Map(leagues.map((item) => [item.id, item.name])),
    [leagues],
  )

  const grantedCount = useMemo(
    () => rows.filter((row) => row.grantedThemes.includes(selectedTheme)).length,
    [rows, selectedTheme],
  )

  const usingCount = useMemo(
    () => rows.filter((row) => row.activeTheme === selectedTheme).length,
    [rows, selectedTheme],
  )

  const currentLeagueMissingIds = useMemo(
    () =>
      rows
        .filter((row) => row.leagueIds.includes(league.id) && !row.grantedThemes.includes(selectedTheme))
        .map((row) => row.playerId),
    [rows, league.id, selectedTheme],
  )

  const allMissingIds = useMemo(
    () =>
      rows
        .filter((row) => !row.grantedThemes.includes(selectedTheme))
        .map((row) => row.playerId),
    [rows, selectedTheme],
  )

  const filteredRows = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    return rows.filter((row) => {
      if (leagueFilter !== 'all' && !row.leagueIds.includes(leagueFilter)) return false
      const hasGrant = row.grantedThemes.includes(selectedTheme)
      if (accessFilter === 'granted' && !hasGrant) return false
      if (accessFilter === 'not_granted' && hasGrant) return false
      if (query && !row.name.toLocaleLowerCase().includes(query)) return false
      return true
    })
  }, [rows, leagueFilter, accessFilter, search, selectedTheme])

  async function handleGrant(playerIds: string[], successText: string) {
    if (busy || playerIds.length === 0) return
    setStatusMessage(null)
    setErrorMessage(null)
    try {
      await grantMutation.mutateAsync({ themeKey: selectedTheme, playerIds })
      setStatusMessage(successText)
    } catch {
      setErrorMessage(t('holidayThemes.admin.actionError'))
    }
  }

  async function handleRevoke(playerIds: string[] | null, successText: string, confirmText?: string) {
    if (busy) return
    if (confirmText) {
      const ok = await confirm(confirmText, {
        title: t('holidayThemes.admin.revokeAll'),
        confirmLabel: t('holidayThemes.admin.revokeAll'),
        tone: 'danger',
      })
      if (!ok) return
    }
    setStatusMessage(null)
    setErrorMessage(null)
    try {
      await revokeMutation.mutateAsync({ themeKey: selectedTheme, playerIds })
      setStatusMessage(successText)
    } catch {
      setErrorMessage(t('holidayThemes.admin.actionError'))
    }
  }

  async function togglePlayerGrant(row: AdminPlayerThemeGrantRow) {
    const hasGrant = row.grantedThemes.includes(selectedTheme)
    if (hasGrant) {
      await handleRevoke(
        [row.playerId],
        t('holidayThemes.admin.revokedPlayer', { name: row.name, theme: t(themeDef.labelKey) }),
      )
    } else {
      await handleGrant(
        [row.playerId],
        t('holidayThemes.admin.grantedPlayer', { name: row.name, theme: t(themeDef.labelKey) }),
      )
    }
  }

  const isPreviewing = adminPreviewTheme === selectedTheme

  return (
    <div className="space-y-6">
      <SetupBanner />
      <PageHeader
        title={t('holidayThemes.admin.title')}
        subtitle={t('holidayThemes.admin.subtitle')}
      />

      <Card as="section" tone="elevated" className="space-y-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-2">
            <h2 className="ds-section-title">{t('holidayThemes.admin.chooseTheme')}</h2>
            <div className="flex flex-wrap gap-2" role="group" aria-label={t('holidayThemes.admin.chooseTheme')}>
              {HOLIDAY_THEMES.map((theme) => {
                const active = theme.id === selectedTheme
                return (
                  <button
                    key={theme.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setSelectedTheme(theme.id)
                      setStatusMessage(null)
                      setErrorMessage(null)
                    }}
                    className={`ds-interactive inline-flex min-h-11 items-center gap-2.5 rounded-xl border px-3.5 py-2 text-sm font-bold ${
                      active
                        ? 'border-ds-accent bg-ds-secondary text-ds-text shadow-[inset_0_0_0_1px_var(--color-ds-accent)]'
                        : 'border-ds-border-subtle bg-ds-bg/70 text-ds-muted hover:border-ds-border hover:text-ds-text'
                    }`}
                  >
                    <span aria-hidden="true">{theme.emoji}</span>
                    <span>{t(theme.labelKey)}</span>
                    <span aria-hidden="true" className="inline-flex items-center gap-1">
                      {theme.swatches.map((hex, index) => (
                        <span
                          key={`${hex}-${index}`}
                          className="inline-block size-3 rounded-full ring-1 ring-white/25"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </span>
                  </button>
                )
              })}
            </div>
            <p className="text-sm text-ds-muted">{t(themeDef.descriptionKey)}</p>
          </div>

          <div className="flex shrink-0 flex-wrap gap-2">
            <Button
              type="button"
              variant={isPreviewing ? 'primary' : 'secondary'}
              size="md"
              onClick={() => setAdminPreviewTheme(isPreviewing ? null : selectedTheme)}
            >
              {t(isPreviewing ? 'holidayThemes.admin.stopPreview' : 'holidayThemes.admin.preview')}
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-ds-border-subtle pt-4">
          <StatusBadge tone="info">
            {t('holidayThemes.admin.grantedCount', { count: grantedCount, total: rows.length })}
          </StatusBadge>
          <StatusBadge tone="success">
            {t('holidayThemes.admin.usingCount', { count: usingCount })}
          </StatusBadge>
          {isPreviewing ? (
            <StatusBadge tone="warning">{t('holidayThemes.admin.previewActive')}</StatusBadge>
          ) : null}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <Button
            type="button"
            variant="primary"
            size="md"
            disabled={busy || currentLeagueMissingIds.length === 0}
            onClick={() =>
              void handleGrant(
                currentLeagueMissingIds,
                t('holidayThemes.admin.grantedLeague', {
                  league: league.name,
                  count: currentLeagueMissingIds.length,
                  theme: t(themeDef.labelKey),
                }),
              )
            }
          >
            {t('holidayThemes.admin.grantCurrentLeague', {
              league: league.name,
              count: currentLeagueMissingIds.length,
            })}
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="md"
            disabled={busy || allMissingIds.length === 0}
            onClick={() =>
              void handleGrant(
                allMissingIds,
                t('holidayThemes.admin.grantedAll', {
                  count: allMissingIds.length,
                  theme: t(themeDef.labelKey),
                }),
              )
            }
          >
            {t('holidayThemes.admin.grantAllPlayers', { count: allMissingIds.length })}
          </Button>
          <Button
            type="button"
            variant="danger"
            size="md"
            disabled={busy || grantedCount === 0}
            onClick={() =>
              void handleRevoke(
                null,
                t('holidayThemes.admin.revokedAll', { theme: t(themeDef.labelKey) }),
                t('holidayThemes.admin.revokeAllConfirm', {
                  theme: t(themeDef.labelKey),
                  count: grantedCount,
                }),
              )
            }
          >
            {t('holidayThemes.admin.revokeAll')}
          </Button>
        </div>

        {statusMessage ? <NoticeBanner tone="success">{statusMessage}</NoticeBanner> : null}
        {errorMessage ? <NoticeBanner tone="danger" role="alert">{errorMessage}</NoticeBanner> : null}
      </Card>

      <Card as="section" tone="default" className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="flex-1 text-sm font-semibold text-ds-text">
            {t('holidayThemes.admin.searchPlayers')}
            <TextInput
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t('holidayThemes.admin.searchPlaceholder')}
              className="mt-1"
            />
          </label>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:w-auto">
            <div className="min-w-0 sm:w-44">
              <label className="mb-1 block text-xs font-semibold text-ds-muted">
                {t('holidayThemes.admin.filterLeague')}
              </label>
              <Select
                aria-label={t('holidayThemes.admin.filterLeague')}
                value={leagueFilter}
                onValueChange={setLeagueFilter}
              >
                <option value="all">{t('holidayThemes.admin.allLeagues')}</option>
                {leagues.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="min-w-0 sm:w-40">
              <label className="mb-1 block text-xs font-semibold text-ds-muted">
                {t('holidayThemes.admin.filterAccess')}
              </label>
              <Select
                aria-label={t('holidayThemes.admin.filterAccess')}
                value={accessFilter}
                onValueChange={(value) => setAccessFilter(value as 'all' | 'granted' | 'not_granted')}
              >
                <option value="all">{t('holidayThemes.admin.accessAll')}</option>
                <option value="granted">{t('holidayThemes.admin.accessGranted')}</option>
                <option value="not_granted">{t('holidayThemes.admin.accessNotGranted')}</option>
              </Select>
            </div>
          </div>
        </div>

        {grantsQuery.isPending ? (
          <LoadingState />
        ) : grantsQuery.isError ? (
          <ErrorState
            message={t('holidayThemes.admin.loadError')}
            action={
              <Button variant="secondary" size="md" onClick={() => void grantsQuery.refetch()}>
                {t('me.retry')}
              </Button>
            }
          />
        ) : filteredRows.length === 0 ? (
          <p className="rounded-xl border border-ds-border-subtle bg-ds-bg/50 px-4 py-6 text-center text-sm text-ds-muted">
            {t('holidayThemes.admin.empty')}
          </p>
        ) : (
          <ul className="divide-y divide-ds-border-subtle">
            {filteredRows.map((row) => {
              const hasGrant = row.grantedThemes.includes(selectedTheme)
              const isEquipped = row.activeTheme === selectedTheme
              const leagueNames = row.leagueIds
                .map((id) => leagueNameById.get(id))
                .filter((name): name is string => Boolean(name))
              return (
                <li
                  key={row.playerId}
                  className="flex flex-col gap-3 py-3.5 first:pt-1 last:pb-1 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <PlayerAvatar name={row.name} avatarUrl={row.avatarUrl} size="sm" tone="dark" />
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-bold text-ds-text">{row.name}</span>
                        {isEquipped ? (
                          <StatusBadge tone="success">{t('holidayThemes.admin.equippedBadge')}</StatusBadge>
                        ) : hasGrant ? (
                          <StatusBadge tone="info">{t('holidayThemes.admin.grantedBadge')}</StatusBadge>
                        ) : null}
                        {!row.hasAccount ? (
                          <StatusBadge tone="neutral">{t('holidayThemes.admin.noAccount')}</StatusBadge>
                        ) : null}
                      </div>
                      {leagueNames.length > 0 ? (
                        <p className="truncate text-xs text-ds-muted">{leagueNames.join(' · ')}</p>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex shrink-0">
                    <Button
                      type="button"
                      variant={hasGrant ? 'danger' : 'secondary'}
                      size="md"
                      fullWidth
                      className="sm:w-auto"
                      disabled={busy}
                      onClick={() => void togglePlayerGrant(row)}
                    >
                      {t(hasGrant ? 'holidayThemes.admin.revoke' : 'holidayThemes.admin.grant')}
                    </Button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </Card>
    </div>
  )
}
