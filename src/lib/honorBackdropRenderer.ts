import king from '../assets/honors/king.webp'
import general from '../assets/honors/general.webp'
import knight from '../assets/honors/knight.webp'
import betKing from '../assets/honors/bet-king.webp'
import reaper from '../assets/reaper-giant-slayer.jpg'
import fireUrl from '../assets/honors/on-fire.mp4'
import firePosterUrl from '../assets/honors/on-fire.webp'
import { HONOR_FRAGMENT_SHADER, HONOR_VERTEX_SHADER } from './honorBackdropShader'
import { visibleBettingHonor, type HonorStage, type PlayerHonorEntry } from './rankingHonors'

export const portraitArt = { top1: king, top2: general, top3: knight, betting: betKing, giantSlayer: reaper }
export type HonorPortrait = { kind: keyof typeof portraitArt; stage: HonorStage }
export type BackdropVariant = 'row' | 'hero' | 'home' | 'away'

export function getHonorPortrait(entry: PlayerHonorEntry): HonorPortrait | null {
  if (entry.podium) return { kind: entry.podium.kind, stage: entry.podium.stage ?? 1 }
  if (entry.giantSlayer) return { kind: 'giantSlayer', stage: entry.giantSlayer.stage }
  const betting = visibleBettingHonor(entry)
  if (betting) return { kind: 'betting', stage: betting.stage }
  return null
}

const portraitMode = { giantSlayer: 0, top1: 1, top2: 2, top3: 3, betting: 4 }
const fireLevels = {
  1: { height: 68, profileHeight: 0.34, width: 0.59, opacity: 0.68, sparks: 0, second: 0 },
  2: { height: 96, profileHeight: 0.50, width: 0.77, opacity: 0.78, sparks: 6, second: 0 },
  3: { height: 125, profileHeight: 0.66, width: 1.0, opacity: 0.91, sparks: 15, second: 0 },
  4: { height: 158, profileHeight: 0.82, width: 1.0, opacity: 1, sparks: 24, second: 0.50 },
  5: { height: 185, profileHeight: 0.97, width: 1.0, opacity: 1, sparks: 42, second: 0.84 },
} satisfies Record<HonorStage, {
  height: number; profileHeight: number; width: number; opacity: number; sparks: number; second: number
}>

function drawRisingSparks(
  target: CanvasRenderingContext2D,
  count: number,
  width: number,
  height: number,
  rise: number,
  time: number,
) {
  // Stagger launch times, direction and burn time so the embers lift off in small groups.
  const unit = Math.min(1.5, Math.max(0.55, width / 560))
  for (let index = 0; index < count; index++) {
    const phase = index * 2.39996
    const age = (time * (0.42 + 0.15 * Math.sin(phase)) + index * 0.618034) % 1
    const spread = 0.36 + 0.50 * Math.sin(phase * 8.13) ** 2
    const x = width * ((index % 3 === 0 ? 0.24 : 0.64) + 0.23 * Math.sin(phase))
      + width * 0.07 * Math.sin(phase + age * 5) * age
    const y = height - rise * (spread * age * (1.5 - 0.5 * age))
    const fade = Math.sin(age * Math.PI) * (0.54 + 0.46 * Math.sin(phase + age * 17) ** 2)
    target.globalAlpha = fade * 0.8
    target.strokeStyle = index % 5 === 0 ? '#ffd399' : '#ed512e'
    target.lineWidth = unit * (index % 5 === 0 ? 1.6 : 1)
    target.beginPath()
    target.moveTo(x, y)
    target.lineTo(x - unit * Math.sin(phase + age * 5) * 2, y + unit * (2 + 2 * (1 - age)))
    target.stroke()
  }
}
type Draw = (time: number, reduced: boolean) => void
const visibleBackdrops = new Map<Draw, boolean>()
let frame: number | null = null
let lastDraw = -Infinity
let motion: MediaQueryList | null | undefined
let fireVideo: HTMLVideoElement | undefined
let firePoster: HTMLImageElement | undefined

function requestFrame() {
  if (frame === null && visibleBackdrops.size > 0 && !document.hidden) {
    frame = requestAnimationFrame(drawFrame)
  }
}

function syncPlayback() {
  if (document.hidden && frame !== null) {
    cancelAnimationFrame(frame)
    frame = null
  }
  const plays = !document.hidden && !motion?.matches && [...visibleBackdrops.values()].includes(true)
  if (plays && fireVideo?.paused) void fireVideo.play().catch(() => {})
  else if (!plays && fireVideo && !fireVideo.paused) fireVideo.pause()
  requestFrame()
}

function drawFrame(now: number) {
  frame = null
  const reduced = Boolean(motion?.matches)
  if (reduced || now - lastDraw >= 31) {
    lastDraw = now
    for (const draw of visibleBackdrops.keys()) draw(reduced ? 2.4 : now / 1000, reduced)
  }
  if (!reduced) requestFrame()
}

export function watchHonorBackdrop(draw: Draw, hasFire: boolean): () => void {
  if (visibleBackdrops.size === 0) {
    motion = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    motion?.addEventListener?.('change', syncPlayback)
    document.addEventListener('visibilitychange', syncPlayback)
    window.addEventListener('pageshow', syncPlayback)
  }
  visibleBackdrops.set(draw, hasFire)
  syncPlayback()
  return () => {
    visibleBackdrops.delete(draw)
    if (visibleBackdrops.size === 0) {
      motion?.removeEventListener?.('change', syncPlayback)
      document.removeEventListener('visibilitychange', syncPlayback)
      window.removeEventListener('pageshow', syncPlayback)
      if (frame !== null) cancelAnimationFrame(frame)
      frame = null
    }
    syncPlayback()
  }
}

function makePortraitRenderer(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' })
  if (!gl) return null
  const ctx = gl
  const program = ctx.createProgram()
  if (!program) return null

  for (const [type, source] of [
    [ctx.VERTEX_SHADER, HONOR_VERTEX_SHADER],
    [ctx.FRAGMENT_SHADER, HONOR_FRAGMENT_SHADER],
  ] as const) {
    const shader = ctx.createShader(type)
    if (!shader) {
      ctx.deleteProgram(program)
      return null
    }
    ctx.shaderSource(shader, source)
    ctx.compileShader(shader)
    if (!ctx.getShaderParameter(shader, ctx.COMPILE_STATUS)) {
      ctx.deleteShader(shader)
      ctx.deleteProgram(program)
      return null
    }
    ctx.attachShader(program, shader)
    ctx.deleteShader(shader)
  }
  ctx.linkProgram(program)
  if (!ctx.getProgramParameter(program, ctx.LINK_STATUS)) {
    ctx.deleteProgram(program)
    return null
  }

  ctx.useProgram(program)
  ctx.bindBuffer(ctx.ARRAY_BUFFER, ctx.createBuffer())
  ctx.bufferData(ctx.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), ctx.STATIC_DRAW)
  const pos = ctx.getAttribLocation(program, 'aPos')
  ctx.enableVertexAttribArray(pos)
  ctx.vertexAttribPointer(pos, 2, ctx.FLOAT, false, 0, 0)
  const uniforms = {
    resolution: ctx.getUniformLocation(program, 'uRes'),
    time: ctx.getUniformLocation(program, 'uTime'),
    stage: ctx.getUniformLocation(program, 'uStage'),
    role: ctx.getUniformLocation(program, 'uRole'),
    hero: ctx.getUniformLocation(program, 'uHeroMode'),
    side: ctx.getUniformLocation(program, 'uMatchSide'),
    focus: ctx.getUniformLocation(program, 'uPortraitFocus'),
  }
  const textures = new Map<HonorPortrait['kind'], WebGLTexture | null>()
  return {
    render(target: CanvasRenderingContext2D, portrait: HonorPortrait, variant: BackdropVariant, time: number, focus = 0) {
      if (ctx.isContextLost()) return
      if (!textures.has(portrait.kind)) {
        // Cache pending and failed loads so scrolling never restarts a download.
        textures.set(portrait.kind, null)
        const img = new Image()
        img.onload = () => {
          if (ctx.isContextLost()) return
          const texture = ctx.createTexture()
          if (!texture) return
          ctx.bindTexture(ctx.TEXTURE_2D, texture)
          ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MIN_FILTER, ctx.LINEAR)
          ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_S, ctx.CLAMP_TO_EDGE)
          ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_T, ctx.CLAMP_TO_EDGE)
          ctx.texImage2D(ctx.TEXTURE_2D, 0, ctx.RGB, ctx.RGB, ctx.UNSIGNED_BYTE, img)
          textures.set(portrait.kind, texture)
          requestFrame()
        }
        img.src = portraitArt[portrait.kind]
      }
      const texture = textures.get(portrait.kind)
      if (!texture) return

      const { width, height } = target.canvas
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width
        canvas.height = height
      }
      ctx.viewport(0, 0, width, height)
      ctx.bindTexture(ctx.TEXTURE_2D, texture)
      ctx.uniform2f(uniforms.resolution, width, height)
      ctx.uniform1f(uniforms.time, time)
      ctx.uniform1f(uniforms.stage, portrait.stage)
      ctx.uniform1f(uniforms.role, portraitMode[portrait.kind])
      ctx.uniform1f(uniforms.focus, focus)
      ctx.uniform1f(uniforms.hero, variant === 'hero' ? 1 : 0)
      ctx.uniform1f(uniforms.side, variant === 'home' ? -1 : variant === 'away' ? 1 : 0)
      ctx.drawArrays(ctx.TRIANGLE_STRIP, 0, 4)
      target.drawImage(canvas, 0, 0)
    },
  }
}

// Share one WebGL context and a single fire decoder across rankings and schedules.
let portraitRenderer: ReturnType<typeof makePortraitRenderer> | undefined
export function paintHonorPortrait(target: CanvasRenderingContext2D, portrait: HonorPortrait, variant: BackdropVariant, time: number, focus = 0) {
  if (portraitRenderer === undefined) {
    const canvas = document.createElement('canvas')
    try {
      portraitRenderer = makePortraitRenderer(canvas)
      canvas.addEventListener('webglcontextlost', (event) => {
        event.preventDefault()
        portraitRenderer = null
        requestFrame()
      })
      canvas.addEventListener('webglcontextrestored', () => {
        portraitRenderer = makePortraitRenderer(canvas)
        requestFrame()
      })
    } catch {
      portraitRenderer = null
    }
  }
  portraitRenderer?.render(target, portrait, variant, time, focus)
}

export function paintOnFire(target: CanvasRenderingContext2D, level: HonorStage, variant: BackdropVariant, reduced: boolean, time: number) {
  if (!firePoster) {
    firePoster = new Image()
    firePoster.onload = requestFrame
    firePoster.src = firePosterUrl
  }
  if (!reduced && !fireVideo) {
    fireVideo = document.createElement('video')
    fireVideo.muted = true
    fireVideo.loop = true
    fireVideo.playsInline = true
    fireVideo.addEventListener('loadeddata', requestFrame)
    fireVideo.src = fireUrl
    syncPlayback()
  }
  const source = !reduced && fireVideo && !fireVideo.paused && !fireVideo.seeking && fireVideo.readyState >= 2
    ? fireVideo : firePoster.naturalWidth > 0 ? firePoster : null
  if (!source) return

  const { width, height } = target.canvas
  const profile = variant === 'hero'
  const match = variant === 'home' || variant === 'away'
  const intensity = fireLevels[level]
  const firePixels = profile
    ? height * intensity.profileHeight
    : intensity.height * Math.min(height / 202, width / (match ? 540 : 850))
  const showSecondary = intensity.second > 0
  const primaryWidth = width * intensity.width
  const primaryLeft = (width - primaryWidth) * (variant === 'row' || profile ? 0.86 : 0.5)

  target.save()
  if (variant === 'away') {
    target.translate(width, 0)
    target.scale(-1, 1)
  }
  target.globalCompositeOperation = 'screen'
  if (showSecondary) {
    // The second plume faces the other direction and burns lower than the main surge.
    const secondaryWidth = width * (level === 5 ? 0.83 : 0.63)
    const secondaryHeight = firePixels * (level === 5 ? 0.65 : 0.46)
    target.save()
    target.translate(secondaryWidth, 0)
    target.scale(-1, 1)
    target.globalAlpha = intensity.second
    target.drawImage(source, 0, height - secondaryHeight, secondaryWidth, secondaryHeight)
    target.restore()
  }
  target.globalAlpha = intensity.opacity
  target.drawImage(source, primaryLeft, height - firePixels, primaryWidth, firePixels)
  if (profile && level >= 3) {
    // Light the lower part of the banner as the fire swells around the portrait.
    target.globalAlpha = (level - 2) * (0.116 + 0.033 * Math.sin(time * 4.8))
    target.save()
    target.translate(width * 0.57, height)
    target.scale(width * 0.65, firePixels)
    const glow = target.createRadialGradient(0, 0, 0, 0, 0, 1)
    glow.addColorStop(0, '#ac2112')
    glow.addColorStop(1, '#000')
    target.fillStyle = glow
    target.fillRect(-1, -1, 2, 1)
    target.restore()
  }
  drawRisingSparks(target, intensity.sparks, width, height, firePixels * 0.85, time)
  target.restore()
}
