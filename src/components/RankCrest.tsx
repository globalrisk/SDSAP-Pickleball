import { division } from '../lib/ranked'
import herald from '../assets/ranks/rank_icon_1.png'
import guardian from '../assets/ranks/rank_icon_2.png'
import crusader from '../assets/ranks/rank_icon_3.png'
import archon from '../assets/ranks/rank_icon_4.png'
import legend from '../assets/ranks/rank_icon_5.png'
import ancient from '../assets/ranks/rank_icon_6.png'
import divine from '../assets/ranks/rank_icon_7.png'
import immortal from '../assets/ranks/rank_icon_8.png'
import oneStar from '../assets/ranks/rank_star_1.png'
import twoStars from '../assets/ranks/rank_star_2.png'
import threeStars from '../assets/ranks/rank_star_3.png'
import fourStars from '../assets/ranks/rank_star_4.png'

// Tier colors used by the surrounding rank UI.
export const finishes = [
  ['#93a8c4','#e3eef9','#718298','#35435d','#29394c'],
  ['#ffba79','#ffebbf','#e7813d','#8c3a1f','#903e1c'],
  ['#e5f4ff','#ffffff','#a9c9eb','#51678d','#475977'],
  ['#ffe07d','#fffbd6','#ffb412','#b55306','#945707'],
  ['#73ffe2','#e1fffe','#15d4bc','#00766d','#007263'],
  ['#72e6ff','#f0fdff','#19baff','#2045bd','#0757ad'],
  ['#daa2ff','#fff0ff','#b269ff','#5320b7','#7629ad'],
  ['#ffab8e','#fff6d0','#ff435c','#a41442','#b01545'],
] as const

const medals = [herald, guardian, crusader, archon, legend, ancient, divine, immortal]
const stars: Record<string, string> = { IV: oneStar, III: twoStars, II: threeStars, I: fourStars }

export function RankCrest({ score, className }: { score: number; className: string }) {
  const { index, label } = division(score)
  const numeral = label.split(' ')[1]
  const overlay = numeral && stars[numeral]
  return <svg className={'shrink-0 ' + className} viewBox="0 0 256 256" aria-hidden="true">
    <image href={medals[index]} width="256" height="256" />
    {overlay && <image href={overlay} width="256" height="256" />}
  </svg>
}

export { RankCrest as RankedBadge }
