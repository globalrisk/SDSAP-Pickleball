import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/AuthContext'
import { useLeague } from '../context/LeagueContext'
import { LanguageSwitcher } from './LanguageSwitcher'
import { validatePasswordChange } from '../lib/playerAuth'
import { PlayerNameForm } from './PlayerNameForm'
import { PlayerAvatarForm } from './PlayerAvatarForm'
import { useQuery } from '@tanstack/react-query'
import { fetchPlayerTitlesMap } from '../lib/api'
import { PlayerBadgeEditor } from './PlayerBadgeEditor'
import { PlayerTitleBadge } from './PlayerTitleBadge'
import { Button, ButtonLink, Card, FormField, NoticeBanner, TextInput } from './ui'
import { PlayerThemeSettings } from '../features/holiday-theme'

export function MyAccountSettings({ playerId, playerName, avatarUrl, isLeagueMember = false }: { playerId?: string; playerName?: string; avatarUrl?: string | null; isLeagueMember?: boolean }) {
  const { t } = useTranslation()
  const { user, isAdmin, changePassword } = useAuth()
  const { league, leaguePath } = useLeague()
  const [current, setCurrent] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [pending, setPending] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function save(event: FormEvent) {
    event.preventDefault()
    if (pending) return
    setSaved(false)
    setError(null)
    const invalid = validatePasswordChange(current, password, confirmation)
    if (invalid) {
      setError(t(invalid === 'currentRequired' ? 'me.currentPasswordRequired' : invalid === 'tooShort' ? 'auth.passwordHelp' : 'auth.passwordMismatch'))
      return
    }
    setPending(true)
    try {
      await changePassword(current, password)
      setCurrent(''); setPassword(''); setConfirmation(''); setSaved(true)
    } catch (failure) {
      const code = (failure as { code?: string }).code
      const key = code === 'invalid_credentials' || code === 'invalid_current_password' ? 'wrongCurrent'
        : code === 'weak_password' ? 'weakPassword' : code === 'same_password' ? 'samePassword'
        : code === 'reauthentication_needed' || code === 'session_not_found' || (failure as Error).message === 'PASSWORD_SESSION' ? 'sessionExpired'
        : code === 'over_request_rate_limit' ? 'rateLimited' : 'passwordError'
      setError(t(`me.${key}`))
    } finally { setPending(false) }
  }
  return (
    <div className="grid items-start gap-6 md:grid-cols-2">
      <Card as="section" tone="default" className="space-y-4">
        <h2 className="ds-section-title">{t('me.tabs.settings')}</h2>
        <dl className="space-y-3 rounded-xl border border-[#2B3D58] bg-[#0B1422] p-4 text-sm">
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wider text-[#B6C2D4]">{t('adminAccount.email')}</dt>
            <dd className="mt-1 break-all font-semibold text-[#F8FAFC]">{user?.email ?? '—'}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wider text-[#B6C2D4]">{t('me.linkedPlayer')}</dt>
            <dd className="mt-1 font-semibold text-[#F8FAFC]">{playerName ?? t('me.notLinked')}</dd>
          </div>
        </dl>
        <p className="text-xs text-[#B6C2D4]">{t('me.identityHelp')}</p>
        {playerId && playerName !== undefined ? <PlayerAvatarForm key={`avatar:${playerId}`} playerId={playerId} playerName={playerName} avatarUrl={avatarUrl} /> : null}
        {playerId && playerName !== undefined ? <PlayerNameForm key={playerId} playerId={playerId} playerName={playerName} /> : null}
        {playerId && isLeagueMember ? <PlayerBadgeSettings key={`${league.id}:${playerId}`} playerId={playerId} /> : null}
        <PlayerThemeSettings />
        <div className="border-t border-[#2B3D58] pt-4">
          <h3 className="mb-2 text-sm font-bold text-[#F8FAFC]">{t('language.label')}</h3>
          <div className="inline-flex"><LanguageSwitcher /></div>
        </div>
        {isAdmin ? (
          <div className="pt-1">
            <ButtonLink to={leaguePath('/account')} variant="secondary" size="md" showArrow>
              {t('me.adminUsername')}
            </ButtonLink>
          </div>
        ) : null}
      </Card>
      <Card as="section" tone="default" className="space-y-4">
        <h2 className="ds-section-title">{t('me.changePassword')}</h2>
        <form onSubmit={event => void save(event)} className="space-y-4">
          <FormField label={t('me.currentPassword')} required>
            {({ inputId }) => (
              <TextInput id={inputId} type="password" required autoComplete="current-password" disabled={pending} value={current} onChange={event => { setCurrent(event.target.value); setSaved(false) }} />
            )}
          </FormField>
          <FormField label={t('me.newPassword')} helpText={t('auth.passwordHelp')} required>
            {({ inputId, describedBy }) => (
              <TextInput id={inputId} aria-describedby={describedBy} type="password" required minLength={8} autoComplete="new-password" disabled={pending} value={password} onChange={event => { setPassword(event.target.value); setSaved(false) }} />
            )}
          </FormField>
          <FormField label={t('auth.confirmPassword')} required>
            {({ inputId }) => (
              <TextInput id={inputId} type="password" required minLength={8} autoComplete="new-password" disabled={pending} value={confirmation} onChange={event => { setConfirmation(event.target.value); setSaved(false) }} />
            )}
          </FormField>
          <Button type="submit" variant="primary" size="lg" fullWidth loading={pending} loadingLabel={t('common.loading')}>
            {t('me.changePassword')}
          </Button>
          {saved ? <NoticeBanner tone="success">{t('me.passwordSaved')}</NoticeBanner> : null}
          {error ? <NoticeBanner tone="danger" role="alert">{error}</NoticeBanner> : null}
        </form>
      </Card>
    </div>
  )
}

function PlayerBadgeSettings({ playerId }: { playerId: string }) {
  const { t } = useTranslation()
  const { league } = useLeague()
  const badges = useQuery({
    queryKey: ['player-badges', league.id],
    queryFn: () => fetchPlayerTitlesMap(league.id),
  })
  const badge = badges.data?.get(playerId)
  return (
    <div className="border-t border-[#2B3D58] pt-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-[#F8FAFC]">{t('badges.label')}</h3>
        {badge ? <PlayerTitleBadge title={badge} /> : null}
      </div>
      {badges.isPending ? (
        <p role="status" className="text-sm text-[#B6C2D4]">{t('common.loading')}</p>
      ) : badges.isError ? (
        <div className="space-y-2">
          <p role="alert" className="text-sm text-[#F87171]">{t('badges.loadError')}</p>
          <Button variant="secondary" size="md" onClick={() => void badges.refetch()}>{t('me.retry')}</Button>
        </div>
      ) : (
        <PlayerBadgeEditor playerId={playerId} badge={badge?.label ?? ''} />
      )}
    </div>
  )
}
