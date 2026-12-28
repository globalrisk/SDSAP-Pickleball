import { expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { PlayerProfileHero } from './PlayerProfileHero'
import type { Ranked } from '../lib/ranked'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, unknown>) =>
      key === 'rankings.progress.toNextRank'
        ? `${params?.remaining} RP to ${params?.rank}`
        : params?.count != null ? `${key}:${params.count}` : key,
    i18n: { language: 'en' },
  }),
}))

const placementRanked: Ranked = {
  q: 1,
  rp: 1500,
  official: 1500,
  delta: 0,
  movement: 0,
  wins: 0,
  points: {},
  placements: [],
  openings: { 1: 1500 },
}

const placedRanked: Ranked = {
  q: 1,
  rp: 2350,
  official: 2350,
  delta: 18,
  movement: 0,
  wins: 12,
  peak: 2380,
  best: 2410,
  points: {},
  placements: ['W', 'W', 'W', 'W', 'W'],
  openings: { 1: 1500 },
  finish: {
    id: 'f1',
    score: 2350,
    previous: 2320,
    change: 30,
    reveal: false,
    promotion: false,
    record: false,
  },
}

it('shows the Bet King portrait and fire layer together above the placement tracker', () => {
  const html = renderToStaticMarkup(
    <PlayerProfileHero
      name="Kizaru"
      subtitle="Unranked · Placement 0/5"
      ranked={placementRanked}
      honorOverride={{
        podium: null,
        streak: { count: 4, stage: 2 },
        betting: { count: 1, stage: 1, latestNetProfit: '20000.000000', latestSeasonName: 'Special season' },
      }}
    />,
  )

  expect(html).toContain('data-profile-hero="true"')
  expect(html).toContain('data-streak-honor="2"')
  expect(html).toContain('data-betting-honor="1"')
  expect(html).toContain('data-honor-portrait="betting"')
  expect(html).toContain('data-on-fire-stage="2"')
  expect(html).toContain('data-honor-kind="streak"')
  expect(html).toContain('matchHonors.streak.title II')
  expect(html).toContain('matchHonors.streak.detail:4')
  expect(html).not.toContain('aria-label="Win streak active"')
  expect(html).toContain('data-honor-kind="betting"')
  expect(html).toContain('matchHonors.betting.title')
  expect(html).not.toContain('honor-crest-jade')
  expect(html).toContain('About placements')
  expect(html).toContain('0/5')
})

it('shows King and next-rank progress while hiding the overlapping Bet King', () => {
  const html = renderToStaticMarkup(
    <PlayerProfileHero
      name="Hoang Nam"
      subtitle="#1 · Grandmaster"
      ranked={{ ...placedRanked, streakArrows: 2 }}
      honorOverride={{
        podium: { kind: 'top1', count: 3, stage: 3 },
        streak: null,
        betting: { count: 5, stage: 5, latestNetProfit: '120000.000000', latestSeasonName: 'Season 22' },
      }}
    />,
  )

  expect(html).toContain('data-podium-honor="top1"')
  expect(html).not.toContain('data-betting-honor=')
  expect(html).not.toContain('data-honor-kind="betting"')
  expect(html).toContain('data-honor-portrait="top1"')
  expect(html).toContain('lol_grandmaster.png')
  expect(html).toContain('role="progressbar"')
  expect(html).toContain('aria-label="Win streak active"')
  expect(html).toContain('50 RP to Challenger')
  expect(html).not.toContain('2350 RP')
  expect(html).not.toContain('2410 RP')
  expect(html).toContain('Season peak')
  expect(html).toContain('Personal best')
})

it('renders a clean obsidian hero banner without honor attributes for a regular player', () => {
  const html = renderToStaticMarkup(
    <PlayerProfileHero
      name="Minh Tuan"
      subtitle="#8 · Master"
      ranked={{ ...placedRanked, rp: 2299 }}
      honorOverride={undefined}
    />,
  )

  expect(html).toContain('data-profile-hero="true"')
  expect(html).not.toContain('data-podium-honor=')
  expect(html).not.toContain('data-giant-slayer-honor=')
  expect(html).not.toContain('data-streak-honor=')
  expect(html).not.toContain('data-betting-honor=')
  expect(html).toContain('Minh Tuan')
  expect(html).toContain('Master')
  expect(html).toContain('1 RP to Grandmaster')
  expect(html).not.toContain('2299 RP')
  expect(html).toContain('lol_master.png')
  expect(html).not.toContain('lol_grandmaster.png')
})

it('renders Giant Slayer Grim Reaper hero banner with progressive stage tag with a compact profile crest', () => {
  const html = renderToStaticMarkup(
    <PlayerProfileHero
      name="Duc Anh"
      subtitle="#4 · Emerald I"
      ranked={placedRanked}
      honorOverride={{
        podium: null,
        streak: null,
        giantSlayer: { kills: 10, top1Kills: 4, stage: 5 },
      }}
    />,
  )

  expect(html).toContain('data-profile-hero="true"')
  expect(html).toContain('data-giant-slayer-honor="5"')
  expect(html).toContain('data-honor-kind="giant-slayer"')
  expect(html).toContain('matchHonors.giantSlayer.title V')
  expect(html).toContain('matchHonors.giantSlayer.detail:10')
  expect(html).toContain('data-honor-portrait="giantSlayer"')
})

it('renders the standalone Bet King portrait without the separate emblem', () => {
  const html = renderToStaticMarkup(
    <PlayerProfileHero
      name="Bettor"
      subtitle="Player profile"
      honorOverride={{
        podium: null,
        streak: null,
        betting: { count: 4, stage: 4, latestNetProfit: '20000', latestSeasonName: 'Tournament 12' },
      }}
    />,
  )
  expect(html).toContain('data-honor-portrait="betting"')
  expect(html).toContain('data-portrait-stage="4"')
  expect(html).not.toContain('honor-crest-jade')
})

it('shows the level V Executioner animation when it is the player’s only honor', () => {
  const html = renderToStaticMarkup(<PlayerProfileHero name="Player" subtitle="Player profile" executionerStage={5} executionerCount={8} />)
  expect(html).toContain('data-executioner-animation="5"')
  expect(html).toContain('matchHonors.executioner.title V')
  expect(html).toContain('matchHonors.executioner.detail:8')
})

it('renders Frostbite Lich King hero banner with stage tag and portrait', () => {
  const html = renderToStaticMarkup(
    <PlayerProfileHero
      name="Duc Anh"
      subtitle="#4 · Emerald I"
      ranked={placedRanked}
      honorOverride={{
        podium: null,
        streak: null,
        frostbite: { shutdowns: 5, maxStreakSnapped: 6, stage: 5 },
      }}
    />,
  )

  expect(html).toContain('data-frostbite-honor="5"')
  expect(html).toContain('data-honor-kind="frostbite"')
  expect(html).toContain('data-honor-portrait="frostbite"')
  expect(html).toContain('matchHonors.frostbite.title V')
  expect(html).toContain('matchHonors.frostbite.detail:5')
})

it('shows Climb Boost status on profile stats for active climb and balanced seasons and hides it once caught up', () => {
  for (const version of ['climb', 'balanced'] as const) {
    const activeSeason = {
      ...placedRanked,
      climbBoost: true,
      periods: [{ number: 1, started_at: '2027-01-01', ended_at: null, scoring_version: version }],
    }
    const activeHtml = renderToStaticMarkup(
      <PlayerProfileHero name="Mai" subtitle="#2 · Gold IV" ranked={activeSeason} honorOverride={undefined} />,
    )
    expect(activeHtml).toContain('Climb boost active')
    expect(activeHtml).not.toContain('1.5× RP')

    const caughtUpHtml = renderToStaticMarkup(
      <PlayerProfileHero
        name="Mai"
        subtitle="#2 · Gold IV"
        ranked={{ ...activeSeason, climbBoost: false }}
        honorOverride={undefined}
      />,
    )
    expect(caughtUpHtml).not.toContain('Climb boost active')
  }
})
