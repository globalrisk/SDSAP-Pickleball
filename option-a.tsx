import './src/index.css'
import i18n from './src/i18n'
import {function Sample() {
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
