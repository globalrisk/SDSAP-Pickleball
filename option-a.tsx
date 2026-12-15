import './src/index.css'
import i18n from './src/i18n'
import {createRoot} from 'react-dom/client'
import {MemoryRouter,Routes,Route} from 'react-router-dom'
import {QueryClient,QueryClientProvider} from '@tanstack/react-query'
import {LeagueProvider} from './src/context/LeagueContext'
import {MatchTeams} from './src/components/MatchTeams'
import {resolveSideHonor} from './src/hooks/useMatchPlayerMeta'
const c=new QueryClient({defaultOptions:{queries:{staleTime:Infinity}}})
c.setQueryData(['leagues'],[{id:'l',slug:'sdsap'}])
const h={byPlayerId:{a:{podium:{kind:'top1',stage:1}},c:{giantSlayer:{stage:3,kills:6}}},executioner:{playerId:'d',stage:4,count:4}}
const team=(name,ids,names)=>({name,color:name.endsWith("A")?"#2563eb":"#ea580c",players:ids.map((pool_player_id,i)=>({pool_player_id,name:names[i]}))})
const match={home_team:team('Squad A',['a','b'],['Trọng','Lộc']),away_team:team('Squad B',['c','d'],['Tuấn Anh','Đức Drive Drop'])}
function Sample() {
  return (
    <main className="mx-auto max-w-md">
      <div className="flex items-center justify-between py-4">
        <strong>SDSAP League · Option A</strong>
        <button className="rounded-lg border border-slate-600 px-3 py-2" onClick={() => i18n.changeLanguage(i18n.language === 'vi' ? 'en' : 'vi')}>VI / EN</button>
      </div>
      <section className="overflow-hidden rounded-xl border border-slate-700">
        <div className="flex justify-between px-3 py-3 text-sm font-bold text-emerald-300">
          Game 2 · Round 1 <span className="text-sky-200">Sample</span>
        </div>
        <div inert>
          <MatchTeams match={match} honors={h} left={resolveSideHonor(['a','b'],h)}
            right={resolveSideHonor(['c','d'],h)} rankingsById={new Map()} />
        </div>
        <div className="p-3 text-xs">
          <div className="flex justify-between">59% <span>ESTIMATED WIN CHANCE</span> 41%</div>
          <div className="mt-2 h-2 overflow-hidden rounded bg-orange-600"><div className="h-full w-[59%] bg-blue-600" /></div>
        </div>
      </section>
      <a className="mt-5 block rounded-lg bg-emerald-800 p-3 text-center font-bold" href="/">Open league app →</a>
    </main>
  )
}

createRoot(document.querySelector('#root')).render(
  <QueryClientProvider client={c}>
    <MemoryRouter initialEntries={['/sdsap']}>
      <Routes>
        <Route path="/:leagueSlug" element={<LeagueProvider><Sample /></LeagueProvider>} />
      </Routes>
    </MemoryRouter>
  </QueryClientProvider>
)
