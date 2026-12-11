import { useTranslation } from 'react-i18next'

export function MatchingPlayers({ matches, labels, actionLabel, onUse }: {
  matches: { id: string; name: string }[]
  labels: ReadonlyMap<string, string>
  actionLabel: (id: string) => string
  onUse: (id: string) => void
}) {
  const { t } = useTranslation()
  if (matches.length === 0) return null

  return (
    <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
      <p role="status" className="font-semibold">{t('players.matchingNames')}</p>
      <ul className="mt-1 divide-y divide-amber-200">
        {matches.map(player => (
          <li key={player.id} className="flex flex-wrap items-center justify-between gap-x-2">
            <span className="min-w-0 break-words py-2">{labels.get(player.id) ?? player.name}</span>
            <button type="button" onClick={() => onUse(player.id)} className="min-h-11 font-semibold underline underline-offset-2">
              {actionLabel(player.id)}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
