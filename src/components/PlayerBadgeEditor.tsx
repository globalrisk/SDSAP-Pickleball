import { useId, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/AuthContext'
import { useLeague } from '../context/LeagueContext'
import { updatePlayerBadge } from '../lib/api'
import { useMyPlayerAccount } from '../hooks/useBets'
import { Button, TextInput } from './ui'

export function PlayerBadgeEditor({ playerId, badge }: { playerId: string; badge: string }) {
  const { t } = useTranslation()
  const { user, isAdmin } = useAuth()
  const account = useMyPlayerAccount()
  const { league } = useLeague()
  const queryClient = useQueryClient()
  const helpId = useId()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(badge)
  const tooLong = [...draft.trim()].length > 60
  const mutation = useMutation({
    mutationFn: () => updatePlayerBadge(league.id, playerId, draft),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['player-badges', league.id] }),
        queryClient.invalidateQueries({ queryKey: ['player-profile', league.id] }),
        queryClient.invalidateQueries({ queryKey: ['player-rankings', league.id] }),
      ])
      setEditing(false)
    },
  })

  if (!isAdmin && (!user || account.data?.playerId !== playerId)) return null
  return (
    <div className="mb-6">
      {editing ? (
        <form aria-label={t('badges.edit')} className="max-w-lg space-y-3 rounded-2xl border border-[#2B3D58] bg-[#111C2E] p-4 shadow-[0_8px_24px_-12px_rgba(2,6,23,0.72)] sm:p-5" onSubmit={event => {
          event.preventDefault()
          if (!tooLong) mutation.mutate()
        }}>
          <label className="block text-sm font-semibold text-[#F8FAFC]">
            {t('badges.label')}
            <TextInput value={draft} onChange={event => setDraft(event.target.value)} disabled={mutation.isPending} aria-describedby={helpId} invalid={tooLong} className="mt-1.5" />
          </label>
          <p id={helpId} className="text-sm text-[#B6C2D4]">{t(isAdmin ? 'badges.help' : 'badges.ownHelp')}</p>
          {tooLong ? <p role="alert" className="text-sm font-medium text-[#FCA5A5]">{t('badges.tooLong')}</p> : null}
          {mutation.isError ? <p role="alert" className="text-sm font-medium text-[#FCA5A5]">{t('badges.error')}</p> : null}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="primary" disabled={mutation.isPending || tooLong || draft.trim() === badge}>
              {t(mutation.isPending ? 'badges.saving' : 'badges.save')}
            </Button>
            <Button type="button" variant="secondary" disabled={mutation.isPending} onClick={() => { setEditing(false); mutation.reset() }}>{t('common.cancel')}</Button>
          </div>
        </form>
      ) : <Button type="button" variant="secondary" onClick={() => { setDraft(badge); mutation.reset(); setEditing(true) }}>{t('badges.edit')}</Button>}
      {mutation.isSuccess ? <p role="status" className="mt-2 text-sm font-semibold text-[#34D399]">{t('badges.saved')}</p> : null}
    </div>
  )
}
