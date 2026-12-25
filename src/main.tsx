import { Tables } from './components/Tables'
import { StrictMode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createBrowserRouter, createRoutesFromElements, Outlet, Route, RouterProvider } from 'react-router-dom'
import { AppLayout } from './App'
import { ConfirmationProvider } from './components/ConfirmationProvider'
import { AuthProvider } from './context/AuthContext'
import { DefaultLeagueRedirect, LeagueProvider } from './context/LeagueContext'
import { SeasonProvider } from './context/SeasonContext'
import { UndoResultProvider } from './context/UndoResultContext'
import { Dashboard } from './pages/Dashboard'
import { StandingsPage } from './pages/Standings'
import { MatchesPage } from './pages/Matches'
import { RankingsPage } from './pages/Rankings'
import { BetsPage } from './pages/Bets'
import { PlayerProfilePage } from './pages/PlayerProfile'
import { MyProfilePage } from './pages/MyProfile'
import { SignedInRoute } from './components/SignedInRoute'
import { PlayersPage } from './pages/Players'
import { SetupPage } from './pages/Setup'
import { LiveTournamentPage } from './pages/LiveTournament'
import { MatchPlannerPage } from './pages/MatchPlanner'
import { AdminLoginPage } from './pages/AdminLogin'
import { PlayerSignupPage } from './pages/PlayerSignup'
import { AdminAccountPage } from './pages/AdminAccount'
import { CreateLeaguePage } from './pages/CreateLeague'
import { NotFoundPage } from './pages/NotFound'
import { AdminRoute } from './components/AdminRoute'
import { LazyTeamDuelLoginPage, LazyTeamDuelPage } from './components/LazyTeamDuelRoutes'
import { AdminHolidayThemesPage } from './features/holiday-theme'
import './i18n'
import './index.css'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
    },
  },
})

const router = createBrowserRouter(createRoutesFromElements(
  <Route element={<ConfirmationProvider><Outlet /></ConfirmationProvider>}>
    <Route path="/" element={<DefaultLeagueRedirect />} />
    <Route path="team-duel" element={<LazyTeamDuelPage />} />
    <Route path="team-duel/events/:eventId" element={<LazyTeamDuelPage />} />
    <Route path="team-duel/login" element={<LazyTeamDuelLoginPage />} />
    <Route path="players" element={<DefaultLeagueRedirect path="/players" />} />
    <Route path="leagues/:leagueSlug" element={
      <LeagueProvider>
        <SeasonProvider>
          <UndoResultProvider>
            <Outlet />
          </UndoResultProvider>
        </SeasonProvider>
      </LeagueProvider>
    }>
      <Route element={<AppLayout />}>
        <Route index element={<Dashboard />} />
        <Route path="live" element={<LiveTournamentPage />} />
        <Route element={<Tables />}><Route path="standings" element={<StandingsPage />} /><Route path="rankings" element={<RankingsPage />} /></Route>
        <Route path="matches" element={<MatchesPage />} />
        <Route path="bets" element={<BetsPage />} />
        <Route path="players" element={<AdminRoute><PlayersPage /></AdminRoute>} />
        <Route path="players/:playerId" element={<PlayerProfilePage />} />
        <Route path="me" element={<SignedInRoute><MyProfilePage /></SignedInRoute>} />
        <Route path="login" element={<AdminLoginPage />} />
        <Route path="signup" element={<PlayerSignupPage />} />
        <Route path="setup" element={<AdminRoute><SetupPage /></AdminRoute>} />
        <Route path="account" element={<AdminRoute><AdminAccountPage /></AdminRoute>} />
        <Route path="admin/leagues/new" element={<AdminRoute><CreateLeaguePage /></AdminRoute>} />
        <Route path="admin/themes" element={<AdminRoute><AdminHolidayThemesPage /></AdminRoute>} />
      </Route>
      <Route path="match-planner" element={<MatchPlannerPage />} />
    </Route>
    <Route path="*" element={<NotFoundPage />} />
  </Route>,
))

const root: Root = import.meta.hot?.data.root ?? createRoot(document.getElementById('root')!)
if (import.meta.hot) import.meta.hot.data.root = root
root.render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>
  </StrictMode>,
)
