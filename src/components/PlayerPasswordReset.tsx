import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { resetPlayerPassword } from '../lib/playerAuth'
import { Button, TextInput } from './ui'

type ResetAccount = { email: string; userId: string }

export function PlayerPasswordReset({ email, userId }: ResetAccount) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [saved, setSaved] = useState(false)

  return <>
    <Button type="button" variant="secondary" onClick={() => { setSaved(false); setOpen(true) }}>
      {t('bets.passwordReset.action')}
    </Button>
    {saved ? <p role="status" className="text-sm font-semibold text-[#34D399]">{t('bets.passwordReset.saved')}</p> : null}
    {open ? <PasswordResetDialog email={email} userId={userId}
      onClose={() => setOpen(false)} onSaved={() => setSaved(true)} /> : null}
  </>
}

function PasswordResetDialog({ email, userId, onClose, onSaved }: ResetAccount & { onClose: () => void; onSaved: () => void }) {
  const { t } = useTranslation()
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const descriptionId = useId()
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  useEffect(() => { dialog.current?.showModal() }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const form = event.currentTarget
    const fields = new FormData(form)
    const password = String(fields.get('password'))
    if (password !== fields.get('confirmation')) {
      setError(t('auth.passwordMismatch'))
      return
    }

    setError(null)
    setPending(true)
    const failure = await resetPlayerPassword(userId, email, password)
    setPending(false)
    if (failure) {
      setError(t(`bets.passwordReset.${failure}`))
      return
    }
    form.reset()
    onSaved()
    dialog.current?.close()
  }

  return <dialog ref={dialog} aria-labelledby={titleId} aria-describedby={descriptionId} onClose={onClose}
    onCancel={event => { if (pending) event.preventDefault() }}
    className="themed-dialog m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl border border-[#64748B]/70 bg-[#19283D] p-5 text-[#F8FAFC] shadow-2xl backdrop:bg-black/75">
    <h3 id={titleId} className="ds-section-title text-[#F8FAFC]">{t('bets.passwordReset.action')}</h3>
    <p id={descriptionId} className="mt-2 break-words text-sm text-[#B6C2D4]">{t('bets.passwordReset.description', { email })}</p>
    <form onSubmit={event => void submit(event)} className="mt-4 space-y-3">
      <label className="block text-sm font-semibold text-[#F8FAFC]">{t('me.newPassword')}
        <TextInput type="password" name="password" autoComplete="new-password" required disabled={pending} className="mt-1.5" />
      </label>
      <label className="block text-sm font-semibold text-[#F8FAFC]">{t('auth.confirmPassword')}
        <TextInput type="password" name="confirmation" autoComplete="new-password" required disabled={pending} className="mt-1.5" />
      </label>
      {error ? <p role="alert" className="text-sm font-medium text-[#FCA5A5]">{error}</p> : null}
      <div className="flex flex-wrap justify-end gap-2 pt-2">
        <Button type="button" variant="secondary" onClick={() => dialog.current?.close()} disabled={pending}>{t('common.cancel')}</Button>
        <Button type="submit" variant="primary" disabled={pending}>
          {t(pending ? 'common.loading' : 'bets.passwordReset.action')}
        </Button>
      </div>
    </form>
  </dialog>
}
