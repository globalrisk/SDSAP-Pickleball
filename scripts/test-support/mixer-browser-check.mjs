import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { createServer } from 'vite'
import { startLocalSupabase } from './local-supabase.mjs'

const require = createRequire(import.meta.url)
const { chromium } = require(process.env.CODEX_BROWSER_PACKAGES ? `${process.env.CODEX_BROWSER_PACKAGES}/playwright` : 'playwright')
const api = await startLocalSupabase()
let python, solverUrl
python = spawn(process.env.DUEL_CPSAT_PYTHON || 'python', ['scripts/test-support/duel-solver-server.py'], { env: { ...process.env, SUPABASE_URL: api.url, SUPABASE_ANON_KEY: 'local-anon-key' }, windowsHide: true, stdio: ['ignore', 'pipe', 'inherit'] })
const solverLines = createInterface({ input: python.stdout })
solverUrl = await new Promise((resolve, reject) => {
  python.once('error', reject)
  solverLines.once('line', line => resolve(JSON.parse(line).url))
})
process.env.VITE_SUPABASE_URL = api.url
process.env.VITE_SUPABASE_ANON_KEY = 'local-anon-key'
const vite = await createServer({ server: { host: '127.0.0.1', port: 5196, strictPort: true, proxy: solverUrl ? { '/api/mixer-solve': solverUrl } : undefined } })
let browser
try {
  const { supabase } = await vite.ssrLoadModule('/src/lib/supabase.ts')
  const login = await supabase.auth.signInWithPassword({ email: 'admin@example.test', password: 'local-test-password' })
  if (login.error) throw login.error
  const duel = await vite.ssrLoadModule('/src/lib/leagueTeamDuelApi.ts')
  const { saveSeasonRoster } = await vite.ssrLoadModule('/src/lib/seasonRosterApi.ts')
  const { seasonId, leagueId, players } = api.seeded
  await duel.setSeasonFormat(seasonId, 'mixer')
  await saveSeasonRoster(seasonId, players.slice(0, 11).map(p => p.id))
  await api.db.query('UPDATE public.league_players SET rating=1500,rating_deviation=90 WHERE league_id=$1', [leagueId])
  await vite.listen()
  browser = await chromium.launch({ headless: true, executablePath: process.env.DUEL_BROWSER_EXECUTABLE, channel: process.env.DUEL_BROWSER_EXECUTABLE ? undefined : process.env.DUEL_BROWSER_CHANNEL || 'chrome' })
  const page = await browser.newPage({ viewport: { width: 360, height: 1000 } })
  page.setDefaultTimeout(30000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.addInitScript(() => localStorage.setItem('sdsap-lang', 'en'))
  await page.goto('http://127.0.0.1:5196/leagues/duel-verification/login')
  await page.getByRole('button', { name: 'EN', exact: true }).click()
  await page.locator('input[autocomplete="username"]').fill('admin@example.test')
  await page.locator('input[type="password"]').fill('local-test-password')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await page.waitForURL('**/setup')
  const setup = 'http://127.0.0.1:5196/leagues/duel-verification/setup?section=teams'
  await page.goto(setup.replace('section=teams', 'section=prizes'))
  await page.getByLabel('1st place').fill('3000')
  await page.getByLabel('2nd place').fill('2000')
  await page.getByLabel('3rd place').fill('1000')
  const savedPrizes = page.waitForResponse(response => response.url().includes('/pickle_season_settings') && response.request().method() === 'POST')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  assert.ok((await savedPrizes).ok())
  await page.reload()
  await page.getByLabel('1st place').waitFor()
  assert.equal(await page.getByLabel('3rd place').inputValue(), '1000')
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await page.goto(setup)
  await page.getByRole('button', { name: 'EN', exact: true }).click()
  page.on('response', async response => {
    if (response.status() >= 400 && (response.url().includes('/rpc/') || response.url().includes('/api/'))) console.error(response.url(), (await response.text()).slice(0,250))
  })
  await page.getByLabel('Matches (3–33)').fill('15')
  await page.getByLabel('Courts', {exact:true}).selectOption('2')
  await page.getByText('6 players × 5 games · 5 players × 6 games').waitFor()
  await page.getByRole('button', { name: 'Generate preview' }).click()
  await page.getByText('Schedule preview', {exact:true}).waitFor()
  for (const width of [360,390]) {
    await page.setViewportSize({width, height:840})
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
  await page.getByRole('button', {name:'Confirm and save matches'}).click()
  await page.getByText('Original Free Style schedule').waitFor()
  const before = (await api.db.query('SELECT mixer_plan FROM public.seasons WHERE id=$1',[seasonId])).rows[0].mixer_plan
  assert.equal(before.games.length,15)
  await page.goto('http://127.0.0.1:5196/leagues/duel-verification/matches')
  await page.getByRole('button',{name:'Replace player',exact:true}).first().click()
  await page.getByLabel('Player to replace').selectOption({index:1})
  await page.getByLabel('Replacement teammate').selectOption({index:1})
  await page.locator('fieldset').getByRole('button',{name:'Replace player'}).first().click()
  await page.getByRole('alertdialog').getByRole('button',{name:'Replace player'}).click()
  await page.getByLabel('Player to replace').waitFor({state:'hidden'})
  const saved = (await api.db.query('SELECT mixer_plan,mixer_lineup_revision FROM public.seasons WHERE id=$1',[seasonId])).rows[0]
  assert.deepEqual(saved.mixer_plan,before)
  assert.equal(saved.mixer_lineup_revision,1)
  assert.deepEqual(errors,[])
  console.log('PASS Free Style preview, save and substitution')
} catch (error) {
  const page = browser?.contexts()[0]?.pages()[0]
  if (page) console.error((await page.locator('body').innerText()).slice(0, 1300))
  throw error
} finally {
  await browser?.close()
  await vite.close()
  await api.close()
  python?.kill()
}
