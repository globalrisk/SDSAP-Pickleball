import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

interface Props {
  label: string
  milestone?: number
  saving?: boolean
  complete?: boolean
}

export function FixtureProgress({ label, milestone = 0, saving = false, complete = false }: Props) {
  const { t } = useTranslation()
  const [estimate, setEstimate] = useState(4)
  useEffect(() => {
    if (complete) return
    // Solvers don't report remaining work. Ease toward a ceiling between milestones.
    const timer = setInterval(() => {
      setEstimate(previous => previous + (97 - previous) * (saving ? 0.22 : 0.025))
    }, 250)
    return () => clearInterval(timer)
  }, [saving, complete])
  useEffect(() => {
    setEstimate(previous => Math.max(previous, milestone))
  }, [milestone])
  const percent = complete ? 100 : Math.min(96, Math.round(estimate))
  const title = complete ? t('fixtureProgress.ready') : label
  return <div className="rounded-2xl border border-[#34D399]/35 bg-[#19283D] p-4 shadow-[0_10px_28px_-12px_rgba(2,6,23,0.72)]">
    <div className="mb-3 flex items-center justify-between gap-3">
      <p className="text-sm font-semibold text-[#F8FAFC]">{title}</p>
      <div className="shrink-0 text-right">
        <div className="text-2xl leading-tight font-bold tracking-tight text-[#34D399] tabular-nums">{percent}%</div>
        {!complete && <div className="text-xs text-[#B6C2D4]">{t('fixtureProgress.estimate')}</div>}
      </div>
    </div>
    <div role="progressbar" aria-label={title} aria-valuenow={percent}
      aria-valuetext={complete ? '100%' : t('fixtureProgress.value', { percent })}
      className="h-2.5 overflow-hidden rounded-full bg-[#080D16] ring-1 ring-[#2B3D58]">
      <div style={{ width: percent + '%' }}
        className="relative h-full overflow-hidden rounded-full bg-linear-to-r from-[#10B981] via-[#34D399] to-[#6EE7B7] motion-safe:transition-[width] motion-safe:duration-300">
        {!complete && <div className="fixture-sheen absolute inset-0 bg-linear-to-r from-transparent via-white/65 to-transparent" />}
      </div>
    </div>
  </div>
}
