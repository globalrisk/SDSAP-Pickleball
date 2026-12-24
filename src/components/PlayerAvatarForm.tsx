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
import { Button } from './ui'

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
    <div id="profile-picture-section" className="mt-5 space-y-3 border-t border-[#2B3D58] pt-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <PlayerAvatar
          name={playerName}
          avatarUrl={displayedUrl}
          size="2xl"
          className="ring-2 ring-[#34D399]/40"
        />
        <div className="min-w-0 flex-1 space-y-2">
          <label htmlFor={inputId} className="block text-sm font-semibold text-[#F8FAFC]">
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
            className="ds-interactive block min-h-11 w-full min-w-0 rounded-xl border border-[#64748B] bg-[#080D16] p-1 text-sm text-[#F8FAFC] file:mr-2 file:min-h-9 file:cursor-pointer file:rounded-lg file:border-0 file:bg-[#263750] file:px-3 file:font-semibold file:text-[#F8FAFC] hover:file:bg-[#314563] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34D399] disabled:opacity-60 aria-invalid:border-[#F87171]"
          />
          <p id={helpId} className="text-xs text-[#B6C2D4]">
            {t('me.avatarHelp')}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {selectedFile ? (
          <>
            <Button
              type="button"
              variant="primary"
              disabled={pending || Boolean(validationError)}
              onClick={() => void handleSave()}
            >
              {pendingAction === 'save' ? t('me.avatarUploading') : t('me.saveAvatar')}
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={pending}
              onClick={() => {
                clearSelection()
                setErrorMessage(null)
                inputRef.current?.focus()
              }}
            >
              {t('common.cancel')}
            </Button>
          </>
        ) : avatarUrl ? (
          <Button
            type="button"
            variant="danger"
            disabled={pending}
            onClick={() => void handleRemove()}
          >
            {pendingAction === 'remove' ? t('common.loading') : t('me.removeAvatar')}
          </Button>
        ) : null}
      </div>

      {statusMessage ? (
        <p role="status" className="text-sm font-semibold text-[#34D399]">
          {statusMessage}
        </p>
      ) : null}
      {validationError ? (
        <p id={errorId} role="alert" className="text-sm font-medium text-[#FCA5A5]">
          {t(`me.avatarValidation.${validationError}`)}
        </p>
      ) : errorMessage ? (
        <p id={errorId} role="alert" className="text-sm font-medium text-[#FCA5A5]">
          {errorMessage}
        </p>
      ) : null}
    </div>
  )
}
