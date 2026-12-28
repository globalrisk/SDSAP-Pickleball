import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdir, readFile, readdir } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { createServer } from 'vite'
import { startLocalSupabase } from './local-supabase.mjs'

const require = createRequire(import.meta.url)
const { chromium } = require(process.env.CODEX_BROWSER_PACKAGES ? `${process.env.CODEX_BROWSER_PACKAGES}/playwright` : 'playwright')
const migration = '20261118024352_require_variety_duel_drafts.sql'
const api = await startLocalSupabase({ beforeMigration: migration })
let python, solverUrl
python = spawn(process.env.DUEL_CPSAT_PYTHON || 'python', ['scripts/test-support/duel-solver-server.py'], { env: { ...process.env, SUPABASE_URL: api.url, SUPABASE_ANON_KEY: 'local-anon-key' }, windowsHide: true, stdio: ['ignore', 'pipe', 'inherit'] })
const solverLines = createInterface({ input: python.stdout })
solverUrl = await new Promise((resolve, reject) => {
  python.once('error', reject)
  solverLines.once('line', line => resolve(JSON.parse(line).url))
})
const solverEvents = []
solverLines.on('line', line => {
  const event = JSON.parse(line)
  if (event.event === 'duel_search') solverEvents.push(event)
})
process.env.VITE_SUPABASE_URL = api.url
process.env.VITE_SUPABASE_ANON_KEY = 'local-anon-key'
const vite = await createServer({ server: { host: '127.0.0.1', port: 5174, strictPort: true, hmr: false, proxy: solverUrl ? { '/api/duel-solve': solverUrl } : undefined } })
let browser
try {
  const { supabase } = await vite.ssrLoadModule('/src/lib/supabase.ts')
  const login = await supabase.auth.signInWithPassword({ email: 'admin@example.test', password: 'local-test-password' })
  if (login.error) throw login.error
  const duel = await vite.ssrLoadModule('/src/lib/leagueTeamDuelApi.ts')
  const { saveSeasonRoster } = await vite.ssrLoadModule('/src/lib/seasonRosterApi.ts')
  const { seasonId, leagueId, players } = api.seeded
  await duel.setSeasonFormat(seasonId, 'team_duel')
  await saveSeasonRoster(seasonId, players.slice(0, 8).map(p => p.id))
  await api.db.query('UPDATE public.league_players SET rating=1500,rating_deviation=90 WHERE league_id=$1', [leagueId])
  const context = await duel.fetchFlexibleDuelContext(leagueId, seasonId)
  const { findDuelSchedule } = await vite.ssrLoadModule('/src/lib/testFixtures/flexibleDuelReference.ts')
  const { duelScheduleId, measureDuelSchedule } = await vite.ssrLoadModule('/src/lib/flexibleDuel.ts')
  const pool = [...context.pool].sort((a, b) => a.id.localeCompare(b.id))
  const oldSquads = [pool.slice(0, 4), pool.slice(4)]
  const oldIds = oldSquads.map(side => side.map(p => p.id))
  const settings = { maxPartnerMeetings: 2, maxOpponentMeetings: 3, maxMatchProbability: .65, maxRatingDifference: null }
  const games = findDuelSchedule(oldSquads, settings, .500001)
  const oldPlan = { version: 1, engine: 'cp-sat', settings, inputKey: JSON.stringify([1, context.key, settings]),
    splitId: oldIds.map(side => side.join(':')).join('|'), squads: oldIds,
    option: { id: duelScheduleId(games), kind: 'balance', games, metrics: measureDuelSchedule(oldSquads, games) } }
  const oldDraft = await supabase.rpc('save_league_duel_plan_atomic', { p_season_id: seasonId, p_plan: oldPlan, p_names: ['Existing Alpha', 'Existing Beta'],
    p_expected_rating_revision: context.revision, p_expected_rating_fingerprint: context.fingerprint, p_expected_plan_hash: null, p_colors: ['#9333ea', '#0891b2'] })
  assert.equal(oldDraft.error, null)
  for (const file of (await readdir('supabase/migrations')).filter(name => name.endsWith('.sql') && name >= migration).sort()) {
    await api.db.exec(await readFile(`supabase/migrations/${file}`, 'utf8'))
  }
  await api.db.query('INSERT INTO public.global_skills SELECT pool_player_id, rating, rating_deviation FROM public.league_players WHERE league_id=$1', [leagueId])
  const row = () => api.db.query('SELECT duel_draft_plan,duel_draft_plan_hash FROM public.seasons WHERE id=$1', [seasonId]).then(r => r.rows[0])
  assert.equal((await fetch(solverUrl + '/api/duel-solve')).status, 200)
  assert.equal((await fetch(solverUrl + '/api/duel-solve', { method: 'POST', body: '{}' })).status, 401)
  const player = await api.addAccount({ email: 'solver-player@example.test' })
  assert.equal((await fetch(solverUrl + '/api/duel-solve', { method: 'POST', body: '{}', headers: { Authorization: `Bearer ${player.token}` } })).status, 403)
  await vite.listen()
  browser = await chromium.launch({ headless: true, executablePath: process.env.DUEL_BROWSER_EXECUTABLE, channel: process.env.DUEL_BROWSER_EXECUTABLE ? undefined : process.env.DUEL_BROWSER_CHANNEL || 'chrome' })
  const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } })
  page.setDefaultTimeout(30000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.addInitScript(() => localStorage.setItem('sdsap-lang', 'en'))
  await page.goto('http://127.0.0.1:5174/leagues/duel-verification/login')
  await page.getByRole('button', { name: 'EN', exact: true }).click()
  await page.locator('input[autocomplete="username"]').fill('admin@example.test')
  await page.locator('input[type="password"]').fill('local-test-password')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await page.waitForURL('**/setup')
  const setup = 'http://127.0.0.1:5174/leagues/duel-verification/setup?section=teams'
  await page.goto(setup)
  await page.getByRole('button', { name: 'EN', exact: true }).click()
  assert.equal(await page.getByLabel('Scheduling mode', { exact: true }).count(), 0)
  const partner = page.getByLabel('Maximum games with the same partner', { exact: true })
  const opponent = page.getByLabel('Maximum games against the same opponent', { exact: true })
  await page.getByText('Advanced limits', { exact: true }).click()
  await partner.waitFor()
  assert.equal(await partner.inputValue(), '2')
  assert.equal(await opponent.inputValue(), '3')
  const messages = JSON.parse(await readFile('src/i18n/locales/en.json', 'utf8')).flexibleDuel.notice
  await page.getByText(messages.refreshDraft, { exact: true }).waitFor()
  await opponent.selectOption('2')
  assert.equal(await opponent.locator('option[value="1"]').evaluate(o => o.disabled), true)
  const radios = page.locator('input[type="radio"][name^="duel-"]')
  const save = page.getByRole('button', { name: 'Save draft', exact: true })
  const generate = page.getByRole('button', { name: 'Create Matches', exact: true })
  const preview = page.getByRole('region', { name: 'Schedule preview', exact: true })
  assert.equal(await generate.isDisabled(), true)
  async function ready() {
    await preview.waitFor()
    await page.waitForFunction(() => [...document.querySelectorAll('button')].some(b => b.textContent === 'Create Matches' && !b.disabled))
    assert.equal(await preview.count(), 1)
    assert.equal(await radios.count(), 0)
    assert.equal(await page.getByLabel('Season win chances', { exact: true }).count(), 1)
    assert.equal(await page.getByText(/^(More variety|Closest games|Refresh schedules)$/i).count(), 0)
  }
  const gapMode = page.getByLabel('Maximum ranking-point difference', { exact: true })
  const gapPoints = page.getByLabel('Ranking points', { exact: true })
  assert.equal(await gapMode.inputValue(), 'none')
  await gapMode.selectOption('limit')
  assert.equal(await gapPoints.inputValue(), '400')
  await gapPoints.fill('-1')
  assert.equal(await page.getByRole('button', { name: 'Generate Teams and Matches', exact: true }).isDisabled(), true)
  await gapPoints.fill('400')
  const probability = page.getByLabel('Maximum match win probability (%)', { exact: true })
  assert.equal(await probability.inputValue(), '65')
  await probability.fill('49')
  assert.equal(await page.getByRole('button', { name: 'Generate Teams and Matches', exact: true }).isDisabled(), true)
  await probability.fill('50')
  await page.getByRole('button', { name: 'Generate Teams and Matches', exact: true }).click()
  await page.getByText('Lowest feasible win probability cap is 50.01% at 0.01 percentage-point precision.').waitFor()
  assert.equal(await probability.inputValue(), '50')
  assert.equal(await generate.isDisabled(), true)
  await probability.fill('65')
  const ids = players.slice(0, 8).map(p => p.id).sort()
  const splits = []
  for (let a = 1; a < 6; a++) for (let b = a + 1; b < 7; b++) for (let c = b + 1; c < 8; c++) {
    const home = [ids[0], ids[a], ids[b], ids[c]]
    splits.push(home.join(':') + '|' + ids.filter(id => !home.includes(id)).join(':'))
  }
  for (const [status, message] of [
    ['INFEASIBLE', messages.noValid],
    ['UNKNOWN', messages.rosterLimited],
  ]) {
    await page.route('**/api/duel-solve', route => route.fulfill({ status: 200, contentType: 'application/x-ndjson', body: JSON.stringify({ type: 'result', result: { options: [], status, scope: 'roster', totalSplits: 35, provenInfeasibleSplitIds: status === 'INFEASIBLE' ? splits : [] } }) + '\n' }))
    await page.getByRole('button', { name: /^(Generate Teams and Matches|Shuffle Squads|Continue checking conditions)$/ }).click()
    await page.getByText(message, { exact: true }).waitFor()
    assert.equal(await generate.isDisabled(), true)
    await page.unroute('**/api/duel-solve')
    await probability.fill('70')
    await page.getByRole('button', { name: 'Generate Teams and Matches', exact: true }).waitFor()
    await probability.fill('65')
  }
  await probability.fill('70')
  await page.getByRole('button', { name: 'Generate Teams and Matches', exact: true }).waitFor()
  await probability.fill('65')
  await page.getByRole('button', { name: 'Generate Teams and Matches', exact: true }).click()
  await ready()
  assert.equal((await row()).duel_draft_plan_hash, oldDraft.data.hash)
  assert.equal((await api.db.query('SELECT count(*)::int n FROM public.matches WHERE season_id=$1', [seasonId])).rows[0].n, 0)
  assert.equal(await page.getByRole('textbox', { name: 'Squad A name', exact: true }).inputValue(), 'Existing Alpha')
  assert.equal(await page.getByText('Player experience', { exact: true }).count(), 0)
  // Editing a limit invalidates the preview and confirmation immediately.
  await gapPoints.fill('300')
  await preview.waitFor({ state: 'hidden' })
  await gapMode.selectOption('none')
  assert.equal(await gapPoints.count(), 0)
  await gapMode.selectOption('limit')
  assert.equal(await gapPoints.inputValue(), '400')
  await probability.fill('60')
  await preview.waitFor({ state: 'hidden' })
  assert.equal(await generate.isDisabled(), true)
  await probability.fill('65')
  await ready()
  // The earlier preview is reusable for the original settings.
  await page.getByRole('button', { name: 'Find best achievable balance', exact: true }).click()
  await page.getByText('Lowest feasible win probability cap is 50.01% at 0.01 percentage-point precision.').waitFor()
  assert.equal(await probability.inputValue(), '65')
  await page.getByRole('button', { name: 'Apply limit and preview schedule', exact: true }).click()
  await ready()
  assert.equal(await probability.inputValue(), '50.01')
  assert.equal((await row()).duel_draft_plan_hash, oldDraft.data.hash)
  await probability.fill('65')
  await ready()
  const names = page.getByRole('textbox', { name: /^Squad [AB] name$/ })
  await names.nth(0).fill('Local Alpha')
  await names.nth(1).fill('Local Beta')
  await page.getByText('Inspect matches, counts, and player difficulty', { exact: true }).click()
  assert.equal(await page.locator('details table').count(), 4)
  await mkdir('artifacts.local/flexible-duel', { recursive: true })
  await page.screenshot({ path: 'artifacts.local/flexible-duel/desktop.png', fullPage: true })
  await save.click()
  await page.getByText('Draft saved with these squads, limits, and matches.', { exact: true }).waitFor()
  const saved = await row()
  assert.equal(saved.duel_draft_plan.engine, 'cp-sat')
  assert.equal(saved.duel_draft_plan.settings.maxRatingDifference, 400)
  assert.equal(saved.duel_draft_plan.option.kind, 'variety')
  assert.equal(saved.duel_draft_plan.settings.maxMatchProbability, .65)
  assert.ok(saved.duel_draft_plan.option.metrics.worstFavorite <= .65 + 1e-12)
  await page.reload()
  await page.getByText('Advanced limits', { exact: true }).click()
  await generate.waitFor()
  await ready()
  assert.deepEqual((await row()).duel_draft_plan, saved.duel_draft_plan)
  assert.equal(await probability.inputValue(), '65')
  assert.equal(await gapPoints.inputValue(), '400')
  assert.equal(await names.nth(0).inputValue(), 'Local Alpha')
  const squadA = () => names.nth(0).locator('xpath=../..').getByRole('listitem').allTextContents()
  const originalSquad = await squadA()
  await page.getByRole('button', { name: 'Shuffle Squads', exact: true }).click()
  await ready()
  const shuffledSquad = await squadA()
  assert.notDeepEqual(shuffledSquad, originalSquad)
  assert.equal(await names.nth(0).inputValue(), 'Local Alpha')
  await page.getByRole('button', { name: 'Shuffle Squads', exact: true }).click()
  await ready()
  assert.notDeepEqual(await squadA(), shuffledSquad)
  assert.equal(await partner.inputValue(), '2')
  assert.equal(await names.nth(1).inputValue(), 'Local Beta')
  // The request must stop immediately when the settings change.
  await partner.selectOption('1')
  assert.equal(await generate.isEnabled(), false)
  await page.getByRole('button', { name: 'Generate Teams and Matches', exact: true }).click()
  await ready()
  // A changed rating snapshot must reject the old preview, preserving storage.
  await api.db.query('UPDATE public.global_skills SET rating=rating+1 WHERE pool_player_id=$1', [players[0].id])
  await generate.click()
  await page.getByText('Ratings or roster changed. Run a fresh search before saving.', { exact: true }).waitFor()
  assert.equal((await api.db.query('SELECT count(*)::int n FROM public.matches WHERE season_id=$1', [seasonId])).rows[0].n, 0)
  await page.getByRole('button', { name: 'Generate Teams and Matches', exact: true }).click()
  await ready()
  // The mobile navigation keeps language settings off this screen.
  await page.getByRole('button', { name: 'VI', exact: true }).click()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('region', { name: 'Xem trước lịch đấu', exact: true }).waitFor()
  assert.equal(await page.getByText(/^(Đa dạng hơn|Trận đấu cân bằng nhất|Đổi lịch đấu)$/).count(), 0)
  await page.screenshot({ path: 'artifacts.local/flexible-duel/mobile-vi.png', fullPage: true })
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'mobile page overflows')
  await page.setViewportSize({ width: 1280, height: 1000 })
  await page.getByRole('button', { name: 'EN', exact: true }).click()
  await page.setViewportSize({ width: 390, height: 844 })
  await generate.click()
  await page.getByText('Saved limits: partner 1; opponent 2; ranking-point difference 400.', { exact: true }).waitFor()
  const final = await row()
  const matches = (await api.db.query('SELECT round_number,duel_sequence_number,home_pool_player_ids,away_pool_player_ids FROM public.matches WHERE season_id=$1 ORDER BY duel_sequence_number', [seasonId])).rows
  assert.deepEqual(matches.map(m => ({ roundNumber: m.round_number, sequenceNumber: m.duel_sequence_number, homePoolPlayerIds: m.home_pool_player_ids, awayPoolPlayerIds: m.away_pool_player_ids })), final.duel_draft_plan.option.games)
  const fixtureIds = (await api.db.query('SELECT id FROM public.matches WHERE season_id=$1', [seasonId])).rows.map(m => m.id)
  await duel.clearUnplayedLeagueDuelFixtures(seasonId, fixtureIds)
  await saveSeasonRoster(seasonId, players.map(p => p.id))
  await page.goto(setup)
  await page.getByRole('button', { name: 'Generate Teams and Matches', exact: true }).click()
  await page.getByRole('button', { name: 'Cancel search', exact: true }).click()
  await page.getByText('Search cancelled.', { exact: true }).waitFor()
  assert.equal(await generate.isDisabled(), true)
  await page.getByRole('button', { name: 'Generate Teams and Matches', exact: true }).click()
  await page.goto('http://127.0.0.1:5174/leagues/duel-verification/matches')
  assert.equal((await api.db.query('SELECT count(*)::int n FROM public.matches WHERE season_id=$1', [seasonId])).rows[0].n, 0)
  assert.deepEqual(errors, [])
  const generated = solverEvents.find(event => event.mode === 'generate' && event.outcome === 'feasible')
  assert.ok(generated, 'completed search telemetry is missing')
  assert.ok(generated.firstPreviewMs >= generated.contextMs && generated.firstPreviewMs <= generated.requestMs)
  assert.equal(generated.rosterSize, 8)
  assert.equal(generated.qualitySource, 'result')
  assert.equal(generated.quality.fixtures, 6)
  assert.ok(generated.quality.worstFavoritePct <= generated.capPct)
  assert.ok(generated.quality.decisiveSeasonFavoritePct <= 55)
  assert.ok(solverEvents.some(event => event.outcome === 'infeasible' && event.balanceStatus === 'proved' && event.recommendedCapPct === 50.01))
  assert.ok(solverEvents.some(event => event.mode === 'balance' && event.outcome === 'proved'))
  assert.ok(solverEvents.some(event => event.outcome === 'rejected' && event.errorCode === 'SOLVER_FORBIDDEN'))
  const telemetry = JSON.stringify(solverEvents)
  for (const privateValue of [leagueId, seasonId, api.token, ...players.flatMap(player => [player.id, player.name])]) {
    assert.ok(!telemetry.includes(privateValue), 'solver telemetry includes private input')
  }
  console.log(`PASS browser (CP-SAT): real search, one schedule preview, legacy draft refresh, filters, squad shuffle, detail matrices, exact save/reload/generate, stale rejection, cancellation/navigation, English/Vietnamese, mobile layout, anonymous timing and quality logs`)
} catch (error) {
  const page = browser?.contexts()[0]?.pages()[0]
  if (page) console.error((await page.locator('body').innerText()).slice(0, 6000))
  throw error
} finally {
  await browser?.close()
  await vite.close()
  await api.close()
  python?.kill()
}
