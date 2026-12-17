import { division } from '../lib/ranked'
import iron from '../assets/ranks/lol_iron.png'
import bronze from '../assets/ranks/lol_bronze.png'
import silver from '../assets/ranks/lol_silver.png'
import gold from '../assets/ranks/lol_gold.png'
import platinum from '../assets/ranks/lol_platinum.png'
import emerald from '../assets/ranks/lol_emerald.png'
import diamond from '../assets/ranks/lol_diamond.png'
import master from '../assets/ranks/lol_master.png'
import grandmaster from '../assets/ranks/lol_grandmaster.png'
import challenger from '../assets/ranks/lol_challenger.png'

// League of Legends tier colors used by the surrounding rank UI.
export const finishes = [
  ['#9ea3a8', '#dce0e5', '#686d73', '#35393f', '#262a2f'], // Iron
  ['#d9956b', '#f9dec8', '#a9623d', '#69361e', '#522815'], // Bronze
  ['#d4e4f2', '#ffffff', '#8fa7bf', '#4a5f75', '#384a5e'], // Silver
  ['#f5d06f', '#fff6cc', '#d49a2a', '#8a5c0d', '#6e4709'], // Gold
  ['#68e3d2', '#d9fff9', '#2aa89b', '#115e5a', '#0b4745'], // Platinum
  ['#5cf29c', '#d8ffe9', '#16b864', '#0a6337', '#074a29'], // Emerald
  ['#8cc8ff', '#ebf6ff', '#4b82f0', '#233d99', '#182b73'], // Diamond
  ['#de96ff', '#faeaff', '#a84ce8', '#5c1d8f', '#44136e'], // Master
  ['#ff8c82', '#ffe6e0', '#e63946', '#8c1522', '#6b0e18'], // Grandmaster
  ['#7ce8ff', '#fff7cf', '#f0b94b', '#1c5b8c', '#143f66'], // Challenger
] as const

const medals = [
  iron,
  bronze,
  silver,
  gold,
  platinum,
  emerald,
  diamond,
  master,
  grandmaster,
  challenger,
]

export function RankCrest({ score, className }: { score: number; className: string }) {
  const { index } = division(score)
  return (
    <svg className={'shrink-0 ' + className} viewBox="0 0 256 256" aria-hidden="true">
      <image href={medals[index]} width="256" height="256" />
    </svg>
  )
}

export { RankCrest as RankedBadge }
