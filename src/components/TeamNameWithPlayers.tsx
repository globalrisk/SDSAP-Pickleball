import { Link } from 'react-router-dom'
import { useLeague } from '../context/LeagueContext'

export interface TeamPlayerLink {
  name: string
  poolPlayerId?: string
}

function PlayerLabel({ player }: { player: TeamPlayerLink }) {
  const { leaguePath } = useLeague()
  if (!player.poolPlayerId) {
    return <span className="text-[#B6C2D4]">{player.name}</span>
  }

  return (
    <Link
      to={leaguePath(`/players/${player.poolPlayerId}`)}
      className="ds-interactive font-medium text-[#34D399] underline decoration-[#34D399]/55 underline-offset-4 hover:text-[#6EE7B7] hover:decoration-[#6EE7B7]"
      onClick={(e) => e.stopPropagation()}
    >
      {player.name}
      <span aria-hidden="true" className="ml-0.5 inline-block text-[11px] leading-none no-underline">›</span>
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
        <span className="min-w-0 text-base font-bold text-[#F8FAFC] [overflow-wrap:anywhere]">{name}</span>
      </div>
      {linkedPlayers.length > 0 && (
        <p
          className={`mt-1 whitespace-normal text-xs leading-relaxed text-[#B6C2D4] [overflow-wrap:anywhere] sm:text-sm ${alignEnd ? 'sm:text-right' : stackPlayers ? '' : 'pl-5'}`}
        >
          {linkedPlayers.map((player, index) => (
            <span key={`${player.name}-${index}`} className={stackPlayers ? 'block' : undefined}>
              {index > 0 && !stackPlayers ? <span className="mx-1.5 text-[#64748B]">·</span> : null}
              <PlayerLabel player={player} />
            </span>
          ))}
        </p>
      )}
    </div>
  )
}
