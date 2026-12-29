import { useEffect, useState } from 'react'
import { useIsFetching } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

export function GlobalLoadingOverlay() {
  const { t } = useTranslation()
  const isFetching = useIsFetching()
  const [visible, setVisible] = useState(false)

  const active = isFetching > 0

  useEffect(() => {
    if (!active) {
      setVisible(false)
      return
    }

    const timer = setTimeout(() => setVisible(true), 350)
    return () => clearTimeout(timer)
  }, [active])

  if (!visible) return null

  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-0 z-50"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div className="h-[3px] w-full overflow-hidden bg-ds-header/90">
        <div
          className="ds-global-loading-bar ds-loading-sweep h-full w-2/5 rounded-full"
          style={{
            background:
              'linear-gradient(90deg, transparent 0%, var(--color-ds-accent) 42%, var(--color-ds-gold-bright) 78%, transparent 100%)',
            boxShadow: '0 0 12px rgba(46, 229, 165, 0.6)',
          }}
        />
      </div>
      <span className="sr-only">{t('common.refreshing')}</span>
    </div>
  )
}
