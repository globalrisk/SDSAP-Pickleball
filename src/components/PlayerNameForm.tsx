import { useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/AuthContext'
import { renameMyPlayer } from '../lib/playerNameApi'
import { Button, TextInput } from './ui'

export function PlayerNameForm({ playerId, playerName }: { playerId: string; playerName: string }) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const client = useQueryClient()
  const [name, setName] = useState(playerName)
  const [pending, setPending] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save(event: FormEvent) {
    event.preventDefault()
    if (pending || !user) return
    setSaved(false)
    setError(null)
    const trimmed = name.trim()
    if (!trimmed || Array.from(trimmed).length > 120) {
      setError(t('me.playerNameInvalid'))
      return
    }
    setPending(true)
    try {
      const account = await renameMyPlayer(playerId, trimmed)
      setName(account.name)
      setSaved(true)
      // Update the header/menu immediately and refresh names in every league.
      // Cancel older identity reads so they cannot restore the pre-save name.
      await client.cancelQueries({ queryKey: ['player-account', user.id] })
      client.setQueryData(['player-account', user.id], account)
      await Promise.all([
        'player-account', 'player-pool', 'shared-player-identities', 'player-rankings',
        'player-profile', 'teams-with-players', 'matches',
        'bets', 'pickle-points', 'pickle-preview', 'team-duel', 'league-duel-draft',
      ].map(key => client.invalidateQueries({ queryKey: [key] })))
    } catch (failure) {
      const code = (failure as { code?: string }).code
      setError(t(code === '22023' ? 'me.playerNameInvalid' : code === '42501' ? 'me.playerNameLinkChanged' : 'me.playerNameError'))
      if (code === '42501') void client.invalidateQueries({ queryKey: ['player-account', user.id] })
    } finally { setPending(false) }
  }

  return <form onSubmit={event => void save(event)} className="mt-5 space-y-3 border-t border-[#2B3D58] pt-5">
    <label htmlFor="my-player-name" className="block text-sm font-semibold text-[#F8FAFC]">{t('me.playerName')}</label>
    <TextInput id="my-player-name" type="text" required autoComplete="nickname" disabled={pending} value={name}
      onChange={event => { setName(event.target.value); setSaved(false); setError(null) }}
      aria-describedby="my-player-name-help" invalid={Boolean(error)} />
    <p id="my-player-name-help" className="text-xs text-[#B6C2D4]">{t('me.playerNameHelp')}</p>
    <Button type="submit" variant="primary" disabled={pending || name.trim() === playerName}>
      {t(pending ? 'common.loading' : 'me.savePlayerName')}
    </Button>
    {saved ? <p role="status" className="text-sm font-semibold text-[#34D399]">{t('me.playerNameSaved')}</p> : null}
    {error ? <p role="alert" className="text-sm font-medium text-[#FCA5A5]">{error}</p> : null}
  </form>
}
