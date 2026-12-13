import { useRef } from 'react'
import * as AlertDialog from '@radix-ui/react-alert-dialog'
import { useTranslation } from 'react-i18next'
import { ErrorState } from './Layout'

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
          className="themed-dialog fixed top-1/2 left-1/2 z-[100] max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-3xl border border-slate-700 bg-[#0d1424] p-6 text-slate-100 shadow-2xl"
        >
          <AlertDialog.Title className="text-xl font-bold text-white">{t(dirty ? 'setup.rosterUnsaved' : 'setup.seasonRosterSaved')}</AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-sm text-slate-400">{t(dirty ? 'setup.rosterUnsavedHelp' : 'setup.seasonRosterNext')}</AlertDialog.Description>
          {error && <div className="mt-3" role="alert"><ErrorState message={error} /></div>}
          <div className="mt-5 flex flex-wrap gap-2">
            <AlertDialog.Cancel disabled={saving} className="min-h-11 rounded-xl border border-slate-700 bg-slate-900 px-3 text-sm font-bold text-slate-200 hover:bg-slate-800 disabled:opacity-50">
              {t('setup.rosterStay')}
            </AlertDialog.Cancel>
            {dirty && <button type="button" disabled={saving} onClick={onDiscard} className="min-h-11 rounded-xl border border-rose-500/40 bg-rose-950/40 px-3 text-sm font-bold text-rose-200 hover:bg-rose-900/50 disabled:opacity-50">
              {t('setup.rosterDiscard')}
            </button>}
            <button type="button" disabled={!canSave || saving} onClick={onSave} className="min-h-11 rounded-xl bg-emerald-600 px-3 text-sm font-bold text-white hover:bg-emerald-500 disabled:opacity-50">
              {t(saving ? 'leagueSettings.saving' : dirty ? 'setup.rosterSaveAndContinue' : 'setup.rosterContinue')}
            </button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  )
}
