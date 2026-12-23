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
  return <div className="rounded-2xl border border-teal-300/20 bg-linear-to-br from-teal-950/80 via-slate-900 to-slate-950 p-4 shadow-lg">
    <div className="mb-3 flex items-center justify-between gap-3">
      <p className="text-sm font-medium text-slate-100">{title}</p>
      <div className="shrink-0 text-right">
        <div className="text-2xl leading-tight font-bold tracking-tight text-teal-200 tabular-nums">{percent}%</div>
        {!complete && <div className="text-xs text-slate-300">{t('fixtureProgress.estimate')}</div>}
      </div>
    </div>
    <div role="progressbar" aria-label={title} aria-valuenow={percent}
      aria-valuetext={complete ? '100%' : t('fixtureProgress.value', { percent })}
      className="h-2.5 overflow-hidden rounded-full bg-slate-700/80">
      <div style={{ width: percent + '%' }}
        className="relative h-full overflow-hidden rounded-full bg-linear-to-r from-emerald-400 via-teal-300 to-cyan-200 motion-safe:transition-[width] motion-safe:duration-300">
        {!complete && <div className="fixture-sheen absolute inset-0 bg-linear-to-r from-transparent via-white/65 to-transparent" />}
      </div>
    </div>
  </div>
}
