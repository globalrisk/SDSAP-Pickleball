import { useEffect, useId, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/AuthContext'
import {
  playerAvatarAccept,
  PlayerAvatarError,
  validatePlayerAvatar,
} from '../lib/playerAvatar'
import { removeMyPlayerAvatar, uploadMyPlayerAvatar } from '../lib/playerAvatarApi'
import type { PlayerAccount } from '../lib/betsApi'
import { PlayerAvatar } from './PlayerAvatar'

export function PlayerAvatarForm({
  playerId,
  playerName,
  avatarUrl,
}: {
  playerId: string
  playerName: string
  avatarUrl?: string | null
}) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const client = useQueryClient()
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)

  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [pendingAction, setPendingAction] = useState<'save' | 'remove' | null>(null)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null)
      return
    }
    const objectUrl = URL.createObjectURL(selectedFile)
    setPreviewUrl(objectUrl)
    return () => {
      URL.revokeObjectURL(objectUrl)
    }
  }, [selectedFile])

  const validationError = selectedFile ? validatePlayerAvatar(selectedFile) : null
  const pending = pendingAction !== null

  async function syncAccountCache(account: PlayerAccount) {
    if (!user) return
    await client.cancelQueries({ queryKey: ['player-account', user.id] })
    client.setQueryData(['player-account', user.id], account)
    await Promise.all(
      [
        'player-account',
        'player-pool',
        'shared-player-identities',
        'player-rankings',
        'player-profile',
      ].map((key) => client.invalidateQueries({ queryKey: [key] })),
    )
  }

  function clearSelection() {
    setSelectedFile(null)
    if (inputRef.current) inputRef.current.value = ''
  }

  function resolveUploadError(failure: unknown): string {
    if (failure instanceof PlayerAvatarError) {
      return t(`me.avatarValidation.${failure.code}`)
    }
    const code = (failure as { code?: string })?.code
    if (code === '42501') {
      if (user) void client.invalidateQueries({ queryKey: ['player-account', user.id] })
      return t('me.playerNameLinkChanged')
    }
    if (code === '22023') {
      return t('me.avatarValidation.invalid')
    }
    return t('me.avatarUploadError')
  }

  async function handleSave() {
    if (pending || !user || !selectedFile || validationError) return
    setStatusMessage(null)
    setErrorMessage(null)
    setPendingAction('save')
    try {
      const account = await uploadMyPlayerAvatar(playerId, selectedFile)
      clearSelection()
      setStatusMessage(t('me.avatarSaved'))
      await syncAccountCache(account)
    } catch (failure) {
      setErrorMessage(resolveUploadError(failure))
    } finally {
      setPendingAction(null)
    }
  }

  async function handleRemove() {
    if (pending || !user || !avatarUrl) return
    setStatusMessage(null)
    setErrorMessage(null)
    setPendingAction('remove')
    try {
      const account = await removeMyPlayerAvatar(playerId)
      clearSelection()
      setStatusMessage(t('me.avatarRemoved'))
      await syncAccountCache(account)
    } catch (failure) {
      setErrorMessage(resolveUploadError(failure))
    } finally {
      setPendingAction(null)
    }
  }

  const displayedUrl = validationError ? avatarUrl : (previewUrl ?? avatarUrl)
  const helpId = `${inputId}-help`
  const errorId = `${inputId}-error`

  return (
    <div id="profile-picture-section" className="mt-5 space-y-3 border-t border-slate-800 pt-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <PlayerAvatar
          name={playerName}
          avatarUrl={displayedUrl}
          size="2xl"
          className="ring-2 ring-emerald-400/35"
        />
        <div className="min-w-0 flex-1 space-y-2">
          <label htmlFor={inputId} className="block text-sm font-semibold text-slate-200">
            {t('me.avatarTitle')}
          </label>
          <input
            ref={inputRef}
            id={inputId}
            type="file"
            accept={playerAvatarAccept}
            disabled={pending}
            aria-describedby={`${helpId}${validationError || errorMessage ? ` ${errorId}` : ''}`}
            aria-invalid={validationError || errorMessage ? true : undefined}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0] ?? null
              setSelectedFile(file)
              setStatusMessage(null)
              setErrorMessage(null)
            }}
            className="block min-h-11 w-full min-w-0 rounded-lg border border-slate-700 bg-[#070a12] p-1 text-sm text-slate-200 file:mr-2 file:min-h-9 file:cursor-pointer file:rounded-md file:border-0 file:bg-emerald-950/70 file:px-3 file:font-semibold file:text-emerald-200 hover:file:bg-emerald-900/70 disabled:opacity-60 aria-invalid:border-rose-500"
          />
          <p id={helpId} className="text-xs text-slate-400">
            {t('me.avatarHelp')}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {selectedFile ? (
          <>
            <button
              type="button"
              disabled={pending || Boolean(validationError)}
              onClick={() => void handleSave()}
              className="min-h-11 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0b111e] disabled:opacity-50"
            >
              {pendingAction === 'save' ? t('me.avatarUploading') : t('me.saveAvatar')}
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                clearSelection()
                setErrorMessage(null)
                inputRef.current?.focus()
              }}
              className="min-h-11 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-semibold text-slate-200 hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 disabled:opacity-50"
            >
              {t('common.cancel')}
            </button>
          </>
        ) : avatarUrl ? (
          <button
            type="button"
            disabled={pending}
            onClick={() => void handleRemove()}
            className="min-h-11 rounded-lg border border-rose-500/40 bg-rose-950/40 px-4 py-2 text-sm font-semibold text-rose-200 hover:bg-rose-900/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 disabled:opacity-50"
          >
            {pendingAction === 'remove' ? t('common.loading') : t('me.removeAvatar')}
          </button>
        ) : null}
      </div>

      {statusMessage ? (
        <p role="status" className="text-sm font-semibold text-emerald-300">
          {statusMessage}
        </p>
      ) : null}
      {validationError ? (
        <p id={errorId} role="alert" className="text-sm text-rose-400">
          {t(`me.avatarValidation.${validationError}`)}
        </p>
      ) : errorMessage ? (
        <p id={errorId} role="alert" className="text-sm text-rose-400">
          {errorMessage}
        </p>
      ) : null}
    </div>
  )
}
