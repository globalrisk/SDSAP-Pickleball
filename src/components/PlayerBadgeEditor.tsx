import { useId, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/AuthContext'
import { useLeague } from '../context/LeagueContext'
import { updatePlayerBadge } from '../lib/api'
import { useMyPlayerAccount } from '../hooks/useBets'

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
        <form aria-label={t('badges.edit')} className="max-w-lg space-y-3 rounded-xl border border-slate-700/80 bg-[#0b111e] p-4 shadow-md" onSubmit={event => {
          event.preventDefault()
          if (!tooLong) mutation.mutate()
        }}>
          <label className="block text-sm font-semibold text-slate-200">
            {t('badges.label')}
            <input value={draft} onChange={event => setDraft(event.target.value)} disabled={mutation.isPending} aria-describedby={helpId} aria-invalid={tooLong}
              className="mt-1 min-h-11 w-full rounded-lg border border-slate-700 bg-[#070a12] px-3 text-base text-white placeholder:text-slate-500" />
          </label>
          <p id={helpId} className="text-sm text-slate-400">{t(isAdmin ? 'badges.help' : 'badges.ownHelp')}</p>
          {tooLong ? <p role="alert" className="text-sm text-rose-400">{t('badges.tooLong')}</p> : null}
          {mutation.isError ? <p role="alert" className="text-sm text-rose-400">{t('badges.error')}</p> : null}
          <div className="flex flex-wrap gap-2">
            <button disabled={mutation.isPending || tooLong || draft.trim() === badge} className="min-h-11 rounded-lg bg-emerald-600 px-4 py-2 font-semibold text-white hover:bg-emerald-500 disabled:opacity-50">
              {t(mutation.isPending ? 'badges.saving' : 'badges.save')}
            </button>
            <button type="button" disabled={mutation.isPending} onClick={() => { setEditing(false); mutation.reset() }} className="min-h-11 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-slate-200 hover:bg-slate-800 hover:text-white">{t('common.cancel')}</button>
          </div>
        </form>
      ) : <button type="button" onClick={() => { setDraft(badge); mutation.reset(); setEditing(true) }} className="min-h-11 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-semibold text-emerald-300 transition-colors hover:bg-slate-800 hover:text-emerald-200">{t('badges.edit')}</button>}
      {mutation.isSuccess ? <p role="status" className="mt-2 text-sm text-emerald-300">{t('badges.saved')}</p> : null}
    </div>
  )
}
