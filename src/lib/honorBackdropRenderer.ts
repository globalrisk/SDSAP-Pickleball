import king from '../assets/honors/king.webp'
import general from '../assets/honors/general.webp'
import knight from '../assets/honors/knight.webp'
import oracle from '../assets/honors/oracle.jpg'
import reaper from '../assets/reaper-giant-slayer.jpg'
import frostbite from '../assets/honors/frostbite.jpg'
import executioner from '../assets/honors/executioner.jpg'
import { HONOR_FRAGMENT_SHADER, HONOR_VERTEX_SHADER } from './honorBackdropShader'
import { HONOR_FIRE_FRAGMENT_SHADER, HONOR_FIRE_VERTEX_SHADER } from './honorFireShader'
import { visibleBettingHonor, type HonorStage, type PlayerHonorEntry } from './rankingHonors'

export const portraitArt = { top1: king, top2: general, top3: knight, betting: oracle, giantSlayer: reaper, frostbite, executioner }
export type HonorPortrait = { kind: keyof typeof portraitArt; stage: HonorStage }
export type BackdropVariant = 'row' | 'hero' | 'home' | 'away'

export function getHonorPortrait(entry: PlayerHonorEntry): HonorPortrait | null {
  if (entry.podium) return { kind: entry.podium.kind, stage: entry.podium.stage ?? 1 }
  if (entry.giantSlayer) return { kind: 'giantSlayer', stage: entry.giantSlayer.stage }
  if (entry.frostbite) return { kind: 'frostbite', stage: entry.frostbite.stage }
  const betting = visibleBettingHonor(entry)
  if (betting) return { kind: 'betting', stage: betting.stage }
  return null
}

const portraitMode = { giantSlayer: 0, top1: 1, top2: 2, top3: 3, betting: 4, frostbite: 5, executioner: 6 }

type Draw = (time: number, reduced: boolean, updatePortrait: boolean, updateFire: boolean) => void
const visibleBackdrops = new Map<Draw, boolean>()
let frame: number | null = null
let lastPortraitDraw = -Infinity
let lastFireDraw = -Infinity
let motion: MediaQueryList | null | undefined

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
  requestFrame()
}

function resumePlayback() {
  if (!document.hidden && sharedRenderer === null) {
    sharedRenderer = undefined
  }
  syncPlayback()
}

function drawFrame(now: number) {
  frame = null
  const reduced = Boolean(motion?.matches)
  const hasFire = [...visibleBackdrops.values()].includes(true)
  const updatePortrait = reduced || now - lastPortraitDraw >= 31
  const updateFire = hasFire && (reduced || now - lastFireDraw >= 15)
  if (updatePortrait) lastPortraitDraw = now
  if (updateFire) lastFireDraw = now
  if (updatePortrait || updateFire) {
    const t = reduced ? 2.4 : now / 1000
    for (const draw of visibleBackdrops.keys()) draw(t, reduced, updatePortrait, updateFire)
  }
  if (!reduced) requestFrame()
}

export function watchHonorBackdrop(draw: Draw, hasFire: boolean): () => void {
  if (visibleBackdrops.size === 0) {
    motion = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    motion?.addEventListener?.('change', syncPlayback)
    document.addEventListener('visibilitychange', resumePlayback)
    window.addEventListener('pageshow', resumePlayback)
  }
  visibleBackdrops.set(draw, hasFire)
  syncPlayback()
  return () => {
    visibleBackdrops.delete(draw)
    if (visibleBackdrops.size === 0) {
      motion?.removeEventListener?.('change', syncPlayback)
      document.removeEventListener('visibilitychange', resumePlayback)
      window.removeEventListener('pageshow', resumePlayback)
      if (frame !== null) cancelAnimationFrame(frame)
      frame = null
    }
    syncPlayback()
  }
}

function compileProgram(
  ctx: WebGLRenderingContext,
  vertexSource: string,
  fragmentSource: string,
): WebGLProgram | null {
  const program = ctx.createProgram()
  if (!program) return null
  for (const [type, source] of [
    [ctx.VERTEX_SHADER, vertexSource],
    [ctx.FRAGMENT_SHADER, fragmentSource],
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
  return program
}

function makeBackdropRenderer(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl', {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    powerPreference: 'low-power',
  })
  if (!gl) return null
  const ctx = gl

  const portraitProgram = compileProgram(ctx, HONOR_VERTEX_SHADER, HONOR_FRAGMENT_SHADER)
  const fireProgram = compileProgram(ctx, HONOR_FIRE_VERTEX_SHADER, HONOR_FIRE_FRAGMENT_SHADER)
  if (!portraitProgram && !fireProgram) return null

  const quad = ctx.createBuffer()
  ctx.bindBuffer(ctx.ARRAY_BUFFER, quad)
  ctx.bufferData(ctx.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), ctx.STATIC_DRAW)

  const portraitPos = portraitProgram ? ctx.getAttribLocation(portraitProgram, 'aPos') : -1
  const portraitUniforms = portraitProgram
    ? {
        resolution: ctx.getUniformLocation(portraitProgram, 'uRes'),
        time: ctx.getUniformLocation(portraitProgram, 'uTime'),
        stage: ctx.getUniformLocation(portraitProgram, 'uStage'),
        role: ctx.getUniformLocation(portraitProgram, 'uRole'),
        hero: ctx.getUniformLocation(portraitProgram, 'uHeroMode'),
        side: ctx.getUniformLocation(portraitProgram, 'uMatchSide'),
        focus: ctx.getUniformLocation(portraitProgram, 'uPortraitFocus'),
      }
    : null

  const firePos = fireProgram ? ctx.getAttribLocation(fireProgram, 'aPos') : -1
  const fireUniforms = fireProgram
    ? {
        resolution: ctx.getUniformLocation(fireProgram, 'uRes'),
        time: ctx.getUniformLocation(fireProgram, 'uTime'),
        stage: ctx.getUniformLocation(fireProgram, 'uStage'),
        hero: ctx.getUniformLocation(fireProgram, 'uHeroMode'),
        side: ctx.getUniformLocation(fireProgram, 'uMatchSide'),
        hasPortrait: ctx.getUniformLocation(fireProgram, 'uHasPortrait'),
      }
    : null

  const textures = new Map<HonorPortrait['kind'], WebGLTexture | null>()

  const syncSize = (width: number, height: number) => {
    if (canvas.width < width) canvas.width = width
    if (canvas.height < height) canvas.height = height
    ctx.viewport(0, 0, width, height)
  }

  return {
    renderPortrait(
      target: CanvasRenderingContext2D,
      portrait: HonorPortrait,
      variant: BackdropVariant,
      time: number,
      focus = 0,
    ) {
      if (!portraitProgram || !portraitUniforms || ctx.isContextLost()) return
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
          lastPortraitDraw = -Infinity
          requestFrame()
        }
        img.src = portraitArt[portrait.kind]
      }
      const texture = textures.get(portrait.kind)
      if (!texture) return

      const { width, height } = target.canvas
      syncSize(width, height)
      ctx.useProgram(portraitProgram)
      ctx.bindBuffer(ctx.ARRAY_BUFFER, quad)
      ctx.enableVertexAttribArray(portraitPos)
      ctx.vertexAttribPointer(portraitPos, 2, ctx.FLOAT, false, 0, 0)
      ctx.bindTexture(ctx.TEXTURE_2D, texture)
      ctx.uniform2f(portraitUniforms.resolution, width, height)
      ctx.uniform1f(portraitUniforms.time, time)
      ctx.uniform1f(portraitUniforms.stage, portrait.stage)
      ctx.uniform1f(portraitUniforms.role, portraitMode[portrait.kind])
      ctx.uniform1f(portraitUniforms.focus, focus)
      ctx.uniform1f(portraitUniforms.hero, variant === 'hero' ? 1 : 0)
      ctx.uniform1f(portraitUniforms.side, variant === 'home' ? -1 : variant === 'away' ? 1 : 0)
      ctx.drawArrays(ctx.TRIANGLE_STRIP, 0, 4)
      target.imageSmoothingEnabled = false
      target.drawImage(canvas, 0, canvas.height - height, width, height, 0, 0, width, height)
    },

    renderFire(
      target: CanvasRenderingContext2D,
      level: HonorStage,
      variant: BackdropVariant,
      time: number,
      hasPortrait = false,
    ): boolean {
      if (!fireProgram || !fireUniforms || ctx.isContextLost()) return false
      const { width, height } = target.canvas
      syncSize(width, height)
      ctx.enable(ctx.SCISSOR_TEST)
      ctx.scissor(0, 0, width, height)
      ctx.clearColor(0, 0, 0, 0)
      ctx.clear(ctx.COLOR_BUFFER_BIT)
      ctx.disable(ctx.SCISSOR_TEST)
      ctx.useProgram(fireProgram)
      ctx.bindBuffer(ctx.ARRAY_BUFFER, quad)
      ctx.enableVertexAttribArray(firePos)
      ctx.vertexAttribPointer(firePos, 2, ctx.FLOAT, false, 0, 0)
      ctx.uniform2f(fireUniforms.resolution, width, height)
      ctx.uniform1f(fireUniforms.time, time)
      ctx.uniform1f(fireUniforms.stage, level)
      ctx.uniform1f(fireUniforms.hero, variant === 'hero' ? 1 : 0)
      ctx.uniform1f(fireUniforms.side, variant === 'home' ? -1 : variant === 'away' ? 1 : 0)
      ctx.uniform1f(fireUniforms.hasPortrait, hasPortrait ? 1 : 0)
      ctx.drawArrays(ctx.TRIANGLE_STRIP, 0, 4)
      target.imageSmoothingEnabled = false
      target.drawImage(canvas, 0, canvas.height - height, width, height, 0, 0, width, height)
      return true
    },
  }
}

// Share one WebGL context across portraits and fire in rankings, profiles, and match cards.
let sharedRenderer: ReturnType<typeof makeBackdropRenderer> | undefined
let activeCanvas: HTMLCanvasElement | undefined
function getSharedRenderer() {
  if (sharedRenderer === undefined) {
    const canvas = document.createElement('canvas')
    activeCanvas = canvas
    try {
      sharedRenderer = makeBackdropRenderer(canvas)
      canvas.addEventListener('webglcontextlost', (event) => {
        event.preventDefault()
        if (activeCanvas !== canvas) return
        sharedRenderer = null
        requestFrame()
        // Loss can arrive after visibilitychange. Give Chrome time to restore
        // the context, then retry once on a fresh canvas if it never does.
        window.setTimeout(() => {
          if (activeCanvas !== canvas || sharedRenderer !== null) return
          sharedRenderer = undefined
          requestFrame()
        }, 1000)
      })
      canvas.addEventListener('webglcontextrestored', () => {
        if (activeCanvas !== canvas) return
        try {
          sharedRenderer = makeBackdropRenderer(canvas)
        } catch {
          sharedRenderer = undefined
        }
        requestFrame()
      })
    } catch {
      sharedRenderer = null
    }
  }
  return sharedRenderer
}

export function paintHonorPortrait(
  target: CanvasRenderingContext2D,
  portrait: HonorPortrait,
  variant: BackdropVariant,
  time: number,
  focus = 0,
) {
  getSharedRenderer()?.renderPortrait(target, portrait, variant, time, focus)
}

function paintFireFallback2D(
  target: CanvasRenderingContext2D,
  level: HonorStage,
  variant: BackdropVariant,
  time: number,
) {
  const { width, height } = target.canvas
  const lv = (level - 1) / 4
  const reach = height * (variant === 'hero' ? 0.45 + 0.35 * lv : 0.62 + 0.32 * lv)
  const pulse = 0.88 + 0.12 * Math.sin(time * 4.5)

  target.save()
  if (variant === 'away') {
    target.translate(width, 0)
    target.scale(-1, 1)
  }
  target.globalCompositeOperation = 'lighter'

  const grad = target.createLinearGradient(0, height, 0, height - reach)
  grad.addColorStop(0, `rgba(255, 232, 140, ${(0.55 + 0.35 * lv) * pulse})`)
  grad.addColorStop(0.28, `rgba(255, 118, 18, ${(0.52 + 0.35 * lv) * pulse})`)
  grad.addColorStop(0.68, `rgba(210, 36, 8, ${0.32 + 0.28 * lv})`)
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)')
  target.fillStyle = grad
  target.fillRect(0, height - reach, width, reach)

  const count = Math.round(10 + 28 * lv)
  const unit = Math.min(1.8, Math.max(0.75, width / 500))
  for (let i = 0; i < count; i++) {
    const phase = i * 2.39996
    const age = (time * (0.48 + 0.18 * Math.sin(phase)) + i * 0.618034) % 1
    const x = width * (0.12 + 0.82 * ((i * 0.381966) % 1)) + Math.sin(phase + age * 6) * 14 * unit
    const y = height - height * (0.12 + 0.88 * age)
    const fade = Math.sin(age * Math.PI)
    target.globalAlpha = fade * (0.55 + 0.4 * lv)
    target.fillStyle = i % 3 === 0 ? '#fff2b2' : '#ff7b1c'
    target.beginPath()
    target.arc(x, y, unit * (i % 3 === 0 ? 1.8 : 1.2), 0, Math.PI * 2)
    target.fill()
  }
  target.restore()
}

export function paintOnFire(
  target: CanvasRenderingContext2D,
  level: HonorStage,
  variant: BackdropVariant,
  _reduced: boolean,
  time: number,
  hasPortrait = false,
) {
  const rendered = getSharedRenderer()?.renderFire(target, level, variant, time, hasPortrait)
  if (!rendered) {
    paintFireFallback2D(target, level, variant, time)
  }
}
