import { useTranslation } from 'react-i18next'
import { Button } from './ui'

export function MatchingPlayers({ matches, labels, actionLabel, onUse }: {
  matches: { id: string; name: string }[]
  labels: ReadonlyMap<string, string>
  actionLabel: (id: string) => string
  onUse: (id: string) => void
}) {
  const { t } = useTranslation()
  if (matches.length === 0) return null

  return (
    <div className="mt-3 rounded-xl border border-amber-400/40 bg-amber-500/10 p-3.5 text-sm text-amber-100">
      <p role="status" className="font-semibold text-amber-200">{t('players.matchingNames')}</p>
      <ul className="mt-2 divide-y divide-amber-400/20">
        {matches.map(player => (
          <li key={player.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
            <span className="min-w-0 break-words font-medium text-[#F8FAFC]">{labels.get(player.id) ?? player.name}</span>
            <Button type="button" variant="secondary" onClick={() => onUse(player.id)}>
              {actionLabel(player.id)}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  )
}
