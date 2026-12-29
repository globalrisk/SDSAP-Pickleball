import { lazy, Suspense, type ReactNode } from 'react'
import { FullScreenLoadingState } from './Layout'

const TeamDuelPage = lazy(() =>
  import('../pages/TeamDuel').then((module) => ({ default: module.TeamDuelPage })),
)
const TeamDuelLoginPage = lazy(() =>
  import('../pages/TeamDuel').then((module) => ({ default: module.TeamDuelLoginPage })),
)

function LazyPage({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<FullScreenLoadingState />}>
      {children}
    </Suspense>
  )
}

export function LazyTeamDuelPage() {
  return <LazyPage><TeamDuelPage /></LazyPage>
}

export function LazyTeamDuelLoginPage() {
  return <LazyPage><TeamDuelLoginPage /></LazyPage>
}
