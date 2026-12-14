import { useEffect, useMemo, useRef, type CSSProperties } from 'react'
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
  variant = 'row',
  portraitFocus,
  clipPath,
  className = 'absolute inset-0',
}: {
  portrait?: HonorPortrait | null
  fire?: HonorStage | null
  variant?: BackdropVariant
  portraitFocus?: number
  clipPath?: string
  className?: string
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const kind = portrait?.kind
  const stage = portrait?.stage
  const scene = useMemo(() => kind && stage ? { kind, stage } : null, [kind, stage])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || (!scene && !fire)) return
    const target = canvas.getContext('2d')
    if (!target) return

    const draw = (time: number, reduced: boolean) => {
      target.clearRect(0, 0, canvas.width, canvas.height)
      if (scene) paintHonorPortrait(target, scene, variant, time, portraitFocus)
      if (fire) paintOnFire(target, fire, variant, reduced, time)
    }
    const resize = () => {
      const { width, height } = canvas.getBoundingClientRect()
      const scale = variant === 'hero'
        ? Math.min(2, 1920 / (width || 1), 1080 / (height || 1))
        : Math.min(window.devicePixelRatio || 1, 860 / (width || 1), 340 / (height || 1), 1.25)
      canvas.width = Math.max(2, Math.round(width * scale))
      canvas.height = Math.max(2, Math.round(height * scale))
      draw(2.4, true)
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
      target.clearRect(0, 0, canvas.width, canvas.height)
    }
  }, [scene, fire, variant, portraitFocus])

  if (!portrait && !fire) return null
  const match = variant === 'home' || variant === 'away'
  const backdrop: CSSProperties | undefined = portrait ? {
    backgroundImage: `linear-gradient(90deg, rgba(8,12,21,${match ? '.86' : '.95'}), rgba(8,12,21,${match ? '.24' : '.16'}) 56%, rgba(8,12,21,.08) 100%), url("${portraitArt[portrait.kind]}")`,
    backgroundSize: 'auto, cover',
    backgroundPosition: `center, ${match ? '76%' : '74%'} ${portrait.kind === 'giantSlayer' ? '26%' : '18%'}`,
    transform: variant === 'away' ? 'scaleX(-1)' : undefined,
  } : undefined
  return (
    <div aria-hidden="true" className={`pointer-events-none ${className} ${!portrait && fire ? 'mix-blend-screen' : ''}`} style={clipPath ? { clipPath } : undefined} data-honor-portrait={portrait?.kind} data-portrait-stage={portrait?.stage} data-on-fire-stage={fire ?? undefined}>
      {portrait && <div className="absolute inset-0" style={backdrop} />}
      <canvas ref={canvasRef} className="relative block h-full w-full" />
    </div>
  )
}
