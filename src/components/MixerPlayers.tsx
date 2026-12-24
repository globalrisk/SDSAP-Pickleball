import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { liveMixerPlayers, type mixerPlayers } from '../lib/mixerPlayers'
import type { MatchWithTeams } from '../types'

interface Props {
  names: Map<string, string>
  players: ReturnType<typeof mixerPlayers>
}

export function MixerPlayers({ names, players }: Props) {
  const { t, i18n } = useTranslation()
  const name = (id: string) => names.get(id) ?? '—'
  return <div className="divide-y divide-[#2B3D58] text-sm text-[#F8FAFC]">
    <p className="pb-2 text-xs leading-5 text-[#B6C2D4]">{t('mixer.playerHelp')}</p>
    {players.map(player => (
      <details key={player.id}>
        <summary className="min-h-11 cursor-pointer py-3 [overflow-wrap:anywhere]">
          <span className="font-bold">{name(player.id)}</span>
          <span className="mt-1 block text-xs text-[#B6C2D4]">
            {t('mixer.playerStats', { games: player.games, teammates: player.teammates.size, opponents: player.opponents.size })}
          </span>
        </summary>
        <div className="grid grid-cols-2 gap-4 pb-4">
          {(['teammates', 'opponents'] as const).map(key => (
            <div key={key} className="min-w-0">
              <h4 className="mb-1 font-semibold text-[#34D399]">{t('mixer.' + key)}</h4>
              {player[key].size === 0 && '—'}
              {[...player[key]].sort(([a, x], [b, y]) => y - x || name(a).localeCompare(name(b), i18n.language))
                .map(([id, games]) => <p key={id} className="flex justify-between gap-2 py-1">
                  <span className="[overflow-wrap:anywhere]">{name(id)}</span>
                  <span className="tabular-nums">{games}</span>
                </p>)}
            </div>
          ))}
        </div>
      </details>
    ))}
  </div>
}

export function LiveMixerPlayers({ matches, names }: { matches: MatchWithTeams[]; names: Props['names'] }) {
  const { t } = useTranslation()
  const [full, setFull] = useState(false)
  const players = liveMixerPlayers([...names.keys()], matches, full)
  return <details className="mb-5 rounded-xl border border-[#2B3D58] bg-[#111C2E] px-4 py-2">
    <summary className="min-h-11 cursor-pointer content-center font-bold text-[#34D399]">{t('mixer.players')}</summary>
    <div className="my-2 grid grid-cols-2 gap-2">
      {[false, true].map(value => <button key={String(value)} type="button" aria-pressed={full === value}
        className="min-h-11 rounded-xl bg-[#263750] px-2 text-sm font-bold text-white aria-pressed:bg-[#34D399] aria-pressed:text-[#052E24]"
        onClick={() => setFull(value)}>{t(value ? 'mixer.full' : 'mixer.played')}</button>)}
    </div>
    <MixerPlayers names={names} players={players} />
  </details>
}
