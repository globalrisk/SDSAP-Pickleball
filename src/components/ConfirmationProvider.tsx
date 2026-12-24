import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router-dom'
import * as AlertDialog from '@radix-ui/react-alert-dialog'
import { ConfirmationContext, type ConfirmationOptions } from '../lib/confirmation'

interface ConfirmationRequest extends ConfirmationOptions {
  message: string
  resolve: (confirmed: boolean) => void
  trigger: HTMLElement | null
}

export function ConfirmationProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const location = useLocation()
  const [request, setRequest] = useState<ConfirmationRequest | null>(null)
  const [acknowledged, setAcknowledged] = useState(false)
  const pending = useRef<ConfirmationRequest | null>(null)
  const returnFocus = useRef<HTMLElement | null>(null)

  const finish = useCallback((confirmed: boolean) => {
    const current = pending.current
    if (!current) return
    pending.current = null
    setRequest(null)
    current.resolve(confirmed)
  }, [])

  const confirm = useCallback((message: string, options: ConfirmationOptions = {}) => {
    // Prevent a double click from queuing the same destructive action twice.
    if (pending.current) return Promise.resolve(false)
    return new Promise<boolean>((resolve) => {
      const next = { ...options, message, resolve, trigger: document.activeElement instanceof HTMLElement ? document.activeElement : null }
      pending.current = next
      returnFocus.current = next.trigger
      setAcknowledged(false)
      setRequest(next)
    })
  }, [])

  useEffect(() => { finish(false) }, [location.pathname, finish])
  useEffect(() => () => {
    pending.current?.resolve(false)
    pending.current = null
  }, [])

  return <ConfirmationContext.Provider value={confirm}>
    {children}
    <AlertDialog.Root open={request !== null}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="themed-overlay fixed inset-0 z-[90] bg-black/70 backdrop-blur-sm" />
        <AlertDialog.Content
          onEscapeKeyDown={(event) => { event.preventDefault(); finish(false) }}
          onCloseAutoFocus={(event) => { event.preventDefault(); if (returnFocus.current?.isConnected) returnFocus.current.focus() }}
          className={`themed-dialog fixed top-1/2 left-1/2 z-[100] max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border p-5 text-[#F8FAFC] shadow-[0_20px_44px_-12px_rgba(2,6,23,0.9)] focus:outline-none sm:p-6 ${request?.details ? 'border-amber-400/55 bg-[#1F1A14]' : 'border-[#64748B]/80 bg-[#19283D]'}`}
        >
          {!request?.details ? <div className={`mb-4 flex size-12 items-center justify-center rounded-2xl border ${request?.tone === 'danger' ? 'border-[#F87171]/45 bg-[#F87171]/15 text-[#F87171]' : 'border-[#34D399]/45 bg-[#34D399]/15 text-[#34D399]'}`}>
            <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3 2.5 20h19L12 3Z" /><path d="M12 9v4m0 3h.01" /></svg>
          </div> : null}
          <AlertDialog.Title className="ds-section-title">{request?.title ?? t('common.confirmTitle')}</AlertDialog.Title>
          {request?.details ? <div className="mt-4">{request.details}</div> : null}
          <AlertDialog.Description className="mt-2.5 whitespace-pre-line text-sm leading-6 text-[#B6C2D4]">{request?.message}</AlertDialog.Description>
          {request?.acknowledgment && (
            <label className="mt-3 flex min-h-11 items-center gap-3 text-sm font-bold">
              <input type="checkbox" className="size-5 shrink-0" checked={acknowledged}
                onChange={event => setAcknowledged(event.target.checked)} />
              {request.acknowledgment}
            </label>
          )}
          <div className="mt-6 flex flex-col-reverse gap-3 border-t border-[#2B3D58] pt-5 sm:flex-row sm:justify-end">
            <AlertDialog.Cancel onClick={() => finish(false)} className="ds-interactive min-h-11 rounded-xl border border-[#64748B] bg-[#263750] px-5 py-2.5 text-sm font-bold text-[#F8FAFC] shadow-sm hover:border-[#94A3B8] hover:bg-[#304564] active:translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34D399] focus-visible:ring-offset-2 focus-visible:ring-offset-[#19283D]">{request?.cancelLabel ?? t('common.cancel')}</AlertDialog.Cancel>
            <AlertDialog.Action disabled={Boolean(request?.acknowledgment && !acknowledged)} onClick={() => finish(true)} className={`ds-interactive min-h-12 disabled:opacity-40 rounded-xl border px-5 py-2.5 text-sm font-bold shadow-sm active:translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[#19283D] ${request?.tone === 'danger' ? 'border-[#DC2626] bg-[#DC2626] text-white hover:border-[#EF4444] hover:bg-[#EF4444] focus-visible:ring-[#F87171]' : 'border-[#34D399] bg-[#34D399] text-[#052E24] hover:border-[#4DE0AA] hover:bg-[#4DE0AA] focus-visible:ring-[#34D399]'}`}>{request?.confirmLabel ?? t('common.confirm')}</AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  </ConfirmationContext.Provider>
}
