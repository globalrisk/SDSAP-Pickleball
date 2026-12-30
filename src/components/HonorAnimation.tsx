import { useEffect, useMemo, useRef, type CSSProperties } from 'react'
import { useLeagueHolidayTheme } from '../features/holiday-theme/LeagueHolidayThemeContext'
import {
  paintHonorPortrait,
  paintOnFire,
  portraitArt,
  watchHonorBackdrop,
  type BackdropVariant,
  type HonorPortrait,
} from '../lib/honorBackdropRenderer'
import type { HonorStage } from '../lib/rankingHonors'

export function HonorAnimation({
  portrait,
  fire,
  overPortrait,
  variant = 'row',
  portraitFocus,
  clipPath,
}: {
  portrait?: HonorPortrait | null
  fire?: HonorStage | null
  overPortrait?: boolean
  variant?: BackdropVariant
  portraitFocus?: number
  clipPath?: string
}) {
  const { quietHonors } = useLeagueHolidayTheme()
  const portraitCanvasRef = useRef<HTMLCanvasElement>(null)
  const fireCanvasRef = useRef<HTMLCanvasElement>(null)
  const kind = portrait?.kind
  const stage = portrait?.stage
  const scene = useMemo(() => kind && stage ? { kind, stage } : null, [kind, stage])
  const hasPortraitBehindFire = overPortrait ?? Boolean(scene)

  useEffect(() => {
    if (quietHonors) return
    const portraitTarget = portraitCanvasRef.current?.getContext('2d')
    const fireTarget = fireCanvasRef.current?.getContext('2d')
    const canvas = portraitTarget?.canvas ?? fireTarget?.canvas
    if (!canvas) return

    const clear = (target: CanvasRenderingContext2D) =>
      target.clearRect(0, 0, target.canvas.width, target.canvas.height)

    const draw = (time: number, reduced: boolean, updatePortrait = true, updateFire = true) => {
      if (updatePortrait && portraitTarget && scene) {
        clear(portraitTarget)
        paintHonorPortrait(portraitTarget, scene, variant, time, portraitFocus)
      }
      if (updateFire && fireTarget && fire) {
        clear(fireTarget)
        paintOnFire(fireTarget, fire, variant, reduced, time, hasPortraitBehindFire)
      }
    }
    const resize = () => {
      const { width, height } = canvas.getBoundingClientRect()
      const rawDpr = window.devicePixelRatio || 1
      const heroDpr = Math.max(rawDpr, 2)
      const portraitScale = variant === 'hero'
        ? Math.min(heroDpr, 2560 / (width || 1), 1440 / (height || 1), 3)
        : Math.min(rawDpr, 1600 / (width || 1), 720 / (height || 1), 1.5)
      const fireScale = variant === 'hero'
        ? Math.min(heroDpr, 1920 / (width || 1), 1080 / (height || 1), 2.25)
        : Math.min(rawDpr, 1400 / (width || 1), 560 / (height || 1), 1.25)
      if (portraitTarget) {
        portraitTarget.canvas.width = Math.max(2, Math.round(width * portraitScale))
        portraitTarget.canvas.height = Math.max(2, Math.round(height * portraitScale))
      }
      if (fireTarget) {
        fireTarget.canvas.width = Math.max(2, Math.round(width * fireScale))
        fireTarget.canvas.height = Math.max(2, Math.round(height * fireScale))
      }
      draw(2.4, true, true, true)
    }
    let resizeObserver: ResizeObserver | undefined
    let unsubscribe: (() => void) | undefined
    const visible = () => {
      if (unsubscribe) return
      resize()
      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(resize)
        resizeObserver.observe(canvas)
      }
      unsubscribe = watchHonorBackdrop(draw, Boolean(fire))
    }
    const hidden = () => {
      unsubscribe?.()
      unsubscribe = undefined
      resizeObserver?.disconnect()
    }
    const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) visible()
      else hidden()
    })
    if (observer) observer.observe(canvas)
    else visible()

    return () => {
      observer?.disconnect()
      hidden()
      if (portraitTarget) clear(portraitTarget)
      if (fireTarget) clear(fireTarget)
    }
  }, [quietHonors, scene, fire, hasPortraitBehindFire, variant, portraitFocus])

  if (quietHonors || (!portrait && !fire)) return null
  const match = variant === 'home' || variant === 'away'
  const backdrop: CSSProperties | undefined = portrait ? {
    backgroundImage: `linear-gradient(90deg, rgba(8,12,21,${match ? '.86' : '.95'}), rgba(8,12,21,${match ? '.24' : '.16'}) 56%, rgba(8,12,21,.08) 100%), url("${portraitArt[portrait.kind]}")`,
    backgroundSize: 'auto, cover',
    backgroundPosition: `center, ${match ? '76%' : '74%'} ${portrait.kind === 'giantSlayer' ? '26%' : portrait.kind === 'executioner' ? '24%' : portrait.kind === 'frostbite' ? '22%' : '18%'}`,
    transform: variant === 'away' ? 'scaleX(-1)' : undefined,
  } : undefined
  const heroFireLayer = variant === 'hero' ? 'z-10' : ''
  return (
    <div aria-hidden="true" className={`pointer-events-none absolute inset-0 ${!portrait && fire ? `${heroFireLayer} mix-blend-screen` : ''}`} style={clipPath ? { clipPath } : undefined} data-honor-portrait={portrait?.kind} data-portrait-stage={portrait?.stage} data-on-fire-stage={fire ?? undefined}>
      {portrait && (
        <div className="absolute inset-0">
          <div className="absolute inset-0 brightness-175 saturate-105" style={backdrop} />
          <canvas ref={portraitCanvasRef} className="absolute inset-0 block h-full w-full" />
        </div>
      )}
      {fire && (
        <canvas
          ref={fireCanvasRef}
          data-honor-fire-layer
          className={`absolute inset-0 block h-full w-full ${portrait ? `${heroFireLayer} mix-blend-screen` : ''}`}
        />
      )}
    </div>
  )
}
