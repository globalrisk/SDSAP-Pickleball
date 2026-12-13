import { Link } from 'react-router-dom'
import { useLeague } from '../context/LeagueContext'

export interface TeamPlayerLink {
  name: string
  poolPlayerId?: string
}

function PlayerLabel({ player }: { player: TeamPlayerLink }) {
  const { leaguePath } = useLeague()
  if (!player.poolPlayerId) {
    return <span>{player.name}</span>
  }

  return (
    <Link
      to={leaguePath(`/players/${player.poolPlayerId}`)}
      className="text-emerald-300 underline-offset-2 hover:text-emerald-200 hover:underline"
      onClick={(e) => e.stopPropagation()}
    >
      {player.name}
    </Link>
  )
}

export function TeamNameWithPlayers({
  name,
  color,
  playerNames,
  players,
  alignEnd = false,
  stackPlayers = false,
}: {
  name: string
  color: string
  /** @deprecated Prefer `players` when profile links are needed */
  playerNames?: string[]
  players?: TeamPlayerLink[]
  alignEnd?: boolean
  stackPlayers?: boolean
}) {
  const linkedPlayers: TeamPlayerLink[] =
    players ?? (playerNames ?? []).map((playerName) => ({ name: playerName }))

  return (
    <div className={`min-w-0 ${alignEnd ? 'sm:text-right' : ''}`}>
      <div className={`flex items-center gap-2 ${alignEnd ? 'sm:justify-end' : ''}`}>
        <span
          className="inline-block h-3 w-3 shrink-0 rounded-full ring-1 ring-white/25"
          style={{ backgroundColor: color }}
        />
        <span className="min-w-0 font-semibold text-slate-100 [overflow-wrap:anywhere]">{name}</span>
      </div>
      {linkedPlayers.length > 0 && (
        <p
          className={`mt-0.5 whitespace-normal text-xs text-slate-400 [overflow-wrap:anywhere] ${alignEnd ? 'sm:text-right' : stackPlayers ? '' : 'pl-5'}`}
        >
          {linkedPlayers.map((player, index) => (
            <span key={`${player.name}-${index}`} className={stackPlayers ? 'block' : undefined}>
              {index > 0 && !stackPlayers ? ' · ' : null}
              <PlayerLabel player={player} />
            </span>
          ))}
        </p>
      )}
    </div>
  )
}
