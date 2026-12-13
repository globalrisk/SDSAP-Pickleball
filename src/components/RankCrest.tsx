import { useId } from 'react'
import { division } from '../lib/ranked'

// Rim, light, enamel, shadow and ink. Each tier has its own cut and metalwork.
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

const cuts = [
  'M60 20 85 34 81 63 60 76 39 63 35 34Z',
  'M60 15 89 36 78 65 60 76 42 65 31 36Z',
  'M60 10 88 38 79 61 60 79 41 61 32 38Z',
  'M60 8 71 28 94 32 78 51 81 72 60 63 39 72 42 51 26 32 49 28Z',
  'M60 8 87 26 90 49 60 79 30 49 33 26Z',
  'M60 6 82 21 94 40 60 80 26 40 38 21Z',
  'M60 9 76 24 91 25 84 58 60 80 36 58 29 25 44 24Z',
  'M60 6 72 24 94 19 87 44 96 56 74 62 60 81 46 62 24 56 33 44 26 19 48 24Z',
]

export function RankCrest({score,className}:{score:number;className:string}) {
  const id = useId().replace(/:/g,'')
  const {index,label} = division(score)
  const [rim,light,stone,shadow] = finishes[index]!
  const metal = index >= 6 ? '#ffce69' : rim
  const shade = index >= 6 ? '#a75b23' : shadow
  const fill = (key:string) => 'url(#'+id+key+')'
  const numeral = label.split(' ')[1]
  return <svg className={'shrink-0 '+className} viewBox="0 0 120 108" aria-hidden="true">
    <defs>
      <linearGradient id={id+'m'} x1="0" y1="0" x2=".26" y2="1">
        <stop stopColor="white"/><stop offset=".23" stopColor={metal}/>
        <stop offset=".44" stopColor={shade}/><stop offset=".52" stopColor={light}/>
        <stop offset=".74" stopColor={metal}/><stop offset="1" stopColor={shade}/>
      </linearGradient>
      <linearGradient id={id+'g'} x1=".16" y1="0" x2=".72" y2="1">
        <stop stopColor={light}/><stop offset=".45" stopColor={stone}/><stop offset="1" stopColor={shadow}/>
      </linearGradient>
    </defs>
    <g strokeLinejoin="round" stroke="#101b38" strokeWidth="2">
      {index>=4 && <circle cx="60" cy="53" r="40" fill="#10234a" stroke={metal} strokeWidth="3"/>}
      {[false,true].map(reverse=><g key={String(reverse)} transform={reverse?'translate(120 0) scale(-1 1)':undefined}>
        {index>=2 && <g fill={fill('m')}>
          {index>=4 && <path d="M43 44 3 16 10 40 41 61Z"/>}
          <path d={index>=3?'M43 57 5 39 15 60 46 74Z':'M42 51 16 39 21 59 45 74Z'}/>
          {index>=3 && <path d="M46 70 16 62 29 78 50 87Z"/>}
          {index>=4 && <path d="M5 19 37 42 12 33Z" fill={light} stroke="none"/>}
          {index>=6 && <path d="M41 40 20 3 50 25 60 2 60 42Z" fill={fill('m')}/>}
          {index===7 && <path d="M33 31 10 2 17 31 43 54 26 26Z" fill={fill('g')} stroke={metal}/>}
        </g>}
      </g>)}
      <path d="M60 11 93 33 84 79 60 103 36 79 27 33Z" fill={fill('m')}/>
      <path d="M60 21 86 37 78 77 60 95 42 77 34 37Z" fill="#111f3e" stroke={shade}/>
      <path d={cuts[index]} fill={fill('m')}/>
      <g transform="translate(60 43) scale(.83) translate(-60 -43)" stroke="none">
        <path d={cuts[index]} fill={fill('g')}/>
        <path d="M60 17 80 38 60 70 40 38Z" fill={shadow}/>
        <path d="M60 17 40 38 60 34Z" fill={light}/>
        <path d="M60 17 60 34 80 38Z" fill={rim}/>
        <path d="M40 38 60 34 60 70Z" fill={stone}/>
        <path d="M60 34 80 38 60 70Z" fill={fill('g')}/>
        <path d="M60 26 66 40 74 43 65 46 60 58 55 46 46 43 54 40Z" fill="white"/>
      </g>
      {index>=3 && <path d="M39 16 41 24 49 26 41 28 39 36 37 28 29 26 37 24Z" fill="white" stroke="none"/>}
      {numeral && <g>
        <path d="M35 70 60 75 85 70 79 87 60 96 41 87Z" fill="#101c36" stroke={metal}/>
        <text x="60" y="89" textAnchor="middle" fill={light} fontFamily="Georgia, serif" fontSize="16" fontWeight="bold" stroke="none">{numeral}</text>
      </g>}
    </g>
  </svg>
}

// Pre-rendered from the 3D models so a full leaderboard needs no WebGL contexts.
const artwork = import.meta.glob<string>('../assets/ranks/*.webp', {
  eager: true, import: 'default', query: '?url',
})

export function RankedBadge({ score, className }: { score: number; className: string }) {
  const { index, name, label } = division(score)
  const src = artwork['../assets/ranks/' + name.toLowerCase() + '.webp']
  if (!src) return <RankCrest score={score} className={className} />

  const numeral = label.split(' ')[1]
  const [rim, light] = finishes[index]!
  return <svg className={'shrink-0 ' + className} viewBox="0 0 120 108" aria-hidden="true">
    <image href={src} width="120" height="88" y={numeral ? 0 : 10} />
    {numeral && <g>
      <path d="M34 76L60 79 86 76 82 98 60 105 38 98Z" fill="#101c36" stroke={rim} strokeWidth="2"/>
      <text x="60" y="97" textAnchor="middle" fill={light} fontFamily="Georgia, serif" fontSize="21" fontWeight="bold">{numeral}</text>
    </g>}
  </svg>
}
