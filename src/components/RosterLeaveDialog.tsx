import { useRef } from 'react'
import * as AlertDialog from '@radix-ui/react-alert-dialog'
import { useTranslation } from 'react-i18next'
import { ErrorState } from './Layout'
import { Button } from './ui'
import { getButtonClasses } from './ui/styles'

export function RosterLeaveDialog({ open, canSave, dirty, saving, error, onStay, onDiscard, onSave }: {
  open: boolean
  canSave: boolean
  dirty: boolean
  saving: boolean
  error: string | null
  onStay: () => void
  onDiscard: () => void
  onSave: () => void
}) {
  const { t } = useTranslation()
  const trigger = useRef<HTMLElement | null>(null)

  return (
    <AlertDialog.Root open={open} onOpenChange={next => { if (!next && !saving) onStay() }}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="themed-overlay fixed inset-0 z-[90] bg-black/75 backdrop-blur-sm" />
        <AlertDialog.Content
          onOpenAutoFocus={() => { trigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null }}
          onCloseAutoFocus={event => {
            event.preventDefault()
            if (document.activeElement === document.body && trigger.current?.isConnected) {
              trigger.current.focus()
            }
          }}
          onEscapeKeyDown={event => { if (saving) event.preventDefault() }}
          className="themed-dialog fixed top-1/2 left-1/2 z-[100] max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-[#64748B]/75 bg-[#19283D] p-6 text-[#F8FAFC] shadow-2xl"
        >
          <AlertDialog.Title className="ds-section-title text-[#F8FAFC]">{t(dirty ? 'setup.rosterUnsaved' : 'setup.seasonRosterSaved')}</AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-sm text-[#B6C2D4]">{t(dirty ? 'setup.rosterUnsavedHelp' : 'setup.seasonRosterNext')}</AlertDialog.Description>
          {error && <div className="mt-3" role="alert"><ErrorState message={error} /></div>}
          <div className="mt-5 flex flex-wrap gap-2">
            <AlertDialog.Cancel disabled={saving} className={getButtonClasses({ variant: 'secondary' })}>
              {t('setup.rosterStay')}
            </AlertDialog.Cancel>
            {dirty && <Button type="button" variant="danger" disabled={saving} onClick={onDiscard}>
              {t('setup.rosterDiscard')}
            </Button>}
            <Button type="button" variant="primary" disabled={!canSave || saving} onClick={onSave}>
              {t(saving ? 'leagueSettings.saving' : dirty ? 'setup.rosterSaveAndContinue' : 'setup.rosterContinue')}
            </Button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  )
}
