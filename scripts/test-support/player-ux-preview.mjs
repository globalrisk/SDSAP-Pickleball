import { createServer } from 'vite'
process.env.VITE_SUPABASE_URL = 'http://127.0.0.1:5201'
process.env.VITE_SUPABASE_ANON_KEY = 'fixture-only'
const league = {
  id: 'demo',
  name: 'SDSAP · Giải bóng Pickleball mùa hè',
  slug: 'demo',
  status: 'active',
  is_default: true,
}
const seasons = ['active', 'archived'].map((status, i) => ({
  id: 's' + i,
  league_id: 'demo',
  status,
  format: 'round_robin',
  starts_at: '2026-01-01',
  name: i ? 'Spring 2026' : 'Summer 2026',
}))
const players = Array.from({ length: 80 }, (_, i) => ({
  name: ['Minh', 'Huy', 'Nam', 'Long', 'Đặng Đức Bảo', 'Nguyễn Thị Hồng Phương Anh'][i] || 'Player ' + (i + 1),
  id: 'p' + i,
  pool_player_id: 'p' + i,
  team_id: 't' + Math.floor(i / 2),
  created_at: '2026-01-01',
  rating: 1500,
  rating_deviation: 80,
  status: 'active',
}))
const teams = Array.from({ length: 40 }, (_, i) => ({
  id: 't' + i,
  name: 'Team ' + (i + 1),
  color: '#16b495',
  players: players.slice(i * 2, i * 2 + 2),
  season_id: 's0',
}))
const vite = await createServer({
  server: { host: '127.0.0.1', port: 5201, strictPort: true },
  plugins: [
    {
      name: 'ux-preview',
      configureServer(server) {
        server.middlewares.use('/rest/v1', (req, res) => {
          const url = new URL(req.url, 'http://local')
          const season = url.searchParams.get('season_id')?.slice(3) || 's0'
          const matches = Array.from({ length: 40 }, (_, i) => {
            const home = teams[(i % 20) * 2],
              away = teams[(i % 20) * 2 + 1],
              done = i >= 20 || season === 's1'
            return {
              id: 'm' + i,
              season_id: season,
              home_team: home,
              away_team: away,
              home_team_id: home.id,
              away_team_id: away.id,
              round_number: i < 20 ? 2 : 1,
              status: done ? 'completed' : 'scheduled',
              winner_team_id: done ? home.id : null,
              winner: done ? home : null,
              home_score: done ? 11 : null,
              away_score: done ? 7 : null,
              live_status: !done && i === 0 ? 'playing' : null,
              live_court_number: i === 0 ? 2 : null,
              result_recorded_at: done ? '2026-02-01' : null,
              created_at: '2026-01-01',
            }
          })
          const data = {
            leagues: [league],
            seasons: url.searchParams.has('status') ? [seasons[0]] : seasons,
            teams,
            matches,
            league_players: players.map((p) => ({ ...p, player_pool: p })),
            'rpc/balancing_players': players.map((p) => ({ ...p, player_pool: p })),
            player_pool: players,
            'rpc/my_player_account':
              req.headers.authorization?.endsWith('linked-user') && !req.headers.authorization.endsWith('unlinked-user')
                ? { playerId: 'p0', name: 'Minh' }
                : null,
          }
          res.setHeader('Content-Type', 'application/json')
          const key = url.pathname.slice(1)
          if (Number(url.searchParams.get('offset')) > 0) {
            res.end('[]')
            return
          }
          res.end(JSON.stringify(Object.hasOwn(data, key) ? data[key] : []))
        })
      },
    },
  ],
})
await vite.listen()
console.log('Synthetic tournament at http://127.0.0.1:5201/leagues/demo')
