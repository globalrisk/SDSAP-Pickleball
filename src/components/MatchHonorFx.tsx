import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { Link } from 'react-router-dom'
import { useLeague } from '../context/LeagueContext'
import { usesRanked } from '../lib/ranked'
import {
  getExclusiveHonorTheme,
  type PlayerHonorEntry,
} from '../lib/rankingHonors'
import type { SideHonorSummary } from '../hooks/useMatchPlayerMeta'
import type { PlayerRankingRow } from '../types'
import { PlayerAvatar } from './PlayerAvatar'
import { RankedBadge } from './RankCrest'
import { ReaperMatchBackdrop } from './ReaperHonorBackdrop'

const VERTEX_SHADER_SRC = `
attribute vec2 aPos;
void main() {
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`

const FRAGMENT_SHADER_SRC = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
  precision highp float;
#else
  precision mediump float;
#endif

uniform vec2  uRes;
uniform float uTime;
uniform float uLeftTopMode;
uniform float uLeftBotMode;
uniform float uLeftStage;
uniform float uLeftFire;
uniform float uRightTopMode;
uniform float uRightBotMode;
uniform float uRightStage;
uniform float uRightFire;

float hash(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.53);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.52;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = rot * p * 2.03 + vec2(13.7, 27.3);
    a *= 0.49;
  }
  return v;
}

float ridgedFbm(vec2 p) {
  float v = 0.0;
  float a = 0.55;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 3; i++) {
    float n = 1.0 - abs(noise(p) * 2.0 - 1.0);
    v += a * n * n;
    p = rot * p * 2.12 + vec2(9.2, 19.4);
    a *= 0.48;
  }
  return v;
}

float particleLayer(vec2 p, float t, float scale, float speed, float density, float driftX) {
  vec2 gp = p * scale;
  gp.y -= t * speed;
  gp.x += sin(gp.y * 0.55 + t * 1.4) * 0.42 - t * driftX;
  vec2 id = floor(gp);
  vec2 f = fract(gp) - 0.5;
  float rnd = hash(id);
  if (rnd < 1.0 - density) return 0.0;
  vec2 jitter = vec2(hash(id + 7.1) - 0.5, hash(id + 19.3) - 0.5) * 0.60;
  vec2 d = f - jitter;
  d.y *= 0.72;
  float pulse = 0.55 + 0.45 * sin(t * (3.5 + rnd * 5.0) + rnd * 40.0);
  return smoothstep(0.11, 0.015, length(d)) * pulse;
}

vec3 blackbodyFire(float h, float hotCap) {
  vec3 c0 = vec3(0.05, 0.02, 0.02);
  vec3 c1 = vec3(0.36, 0.03, 0.015);
  vec3 c2 = vec3(0.82, 0.17, 0.02);
  vec3 c3 = vec3(0.98, 0.52, 0.07);
  vec3 c4 = vec3(1.00, 0.86, 0.44);
  vec3 c5 = vec3(1.00, 0.97, 0.88);
  vec3 col = mix(c0, c1, smoothstep(0.02, 0.24, h));
  col = mix(col, c2, smoothstep(0.22, 0.50, h));
  col = mix(col, c3, smoothstep(0.48, 0.78, h));
  col = mix(col, c4, smoothstep(0.76, 1.08, h));
  col = mix(col, c5, smoothstep(1.05, 1.38, h) * hotCap);
  return col;
}

vec3 renderPodiumAura(
  vec2 p,
  float aspect,
  float t,
  vec2 center,
  float podiumMode,
  float podiumStage,
  float mask
) {
  if (podiumMode < 0.5 || mask <= 0.001) return vec3(0.0);
  vec3 outCol = vec3(0.0);
  vec2 cPos = vec2(center.x * aspect, center.y);
  vec2 rel = p - cPos;
  float dist = length(vec2(rel.x * 0.72, rel.y * 1.05));

  if (podiumMode < 1.5) {
    float k = clamp((podiumStage - 1.0) / 4.0, 0.0, 1.0);
    vec2 wq = vec2(
      fbm(p * vec2(1.6, 2.0) + vec2(-t * 0.30, -t * 0.14)),
      fbm(p * vec2(1.6, 2.0) + vec2(3.7, 6.1) + vec2(t * 0.18, t * 0.20))
    );
    float cloud = fbm(p * vec2(2.0, 2.2) + (1.15 + k * 0.65) * wq + vec2(-t * 0.36, 0.0));
    float storm = smoothstep(0.34 - k * 0.12, 0.80, cloud) * (exp(-dist * 0.85) + 0.32 + k * 0.28) * mask * (0.45 + k * 0.65);
    vec3 voidDeep = vec3(0.28, 0.09, 0.58);
    vec3 voidMid  = vec3(0.60, 0.32, 0.98);
    vec3 voidArc  = vec3(0.96, 0.91, 1.00);
    outCol += mix(voidDeep, voidMid, smoothstep(0.10, 0.62, storm)) * storm;
    float r1 = ridgedFbm(p * vec2(2.5, 3.0) + vec2(-t * 0.95, t * 0.26) + wq * 1.1);
    float bolt = pow(smoothstep(0.73 - k * 0.10, 0.95, r1), 3.2) * (exp(-dist * 0.85) + 0.25 + k * 0.30) * mask * (0.35 + k * 0.65);
    float pulse = 0.65 + 0.45 * pow(0.5 + 0.5 * sin(t * (3.8 + k * 2.4) + noise(vec2(floor(t * 2.8), 1.3)) * 6.0), 1.7);
    outCol += voidMid * bolt * pulse * 1.25 + voidArc * pow(bolt, 1.4) * pulse * 1.7;
    outCol += mix(voidArc, vec3(0.95, 0.80, 0.48), 0.20) * particleLayer(p, t, 8.5, 0.65 + k * 0.35, 0.08 + k * 0.14, 0.20) * mask * 0.85;
  } else if (podiumMode < 2.5) {
    vec3 gDark = vec3(0.46, 0.32, 0.11);
    vec3 gMid  = vec3(0.86, 0.69, 0.38);
    vec3 gHot  = vec3(0.99, 0.91, 0.72);
    vec2 wq = vec2(fbm(p * 1.5 - t * 0.12), fbm(p * 1.5 + vec2(4.1, 2.8) + t * 0.09));
    float mist = fbm(p * 1.9 + 0.9 * wq - t * 0.14);
    float aeth = smoothstep(0.38, 0.82, mist) * (exp(-dist * 0.95) + 0.24) * mask * 0.60;
    outCol += mix(gDark, gMid, smoothstep(0.10, 0.52, aeth)) * aeth;
    float ang = atan(rel.y, rel.x);
    outCol += mix(gMid, gHot, 0.4) * smoothstep(0.46, 0.85, noise(vec2(ang * 3.8 + t * 0.09, 1.7))) * exp(-dist * 1.15) * mask * 0.28;
    outCol += gHot * particleLayer(p, t, 8.5, 0.38, 0.10, -0.05) * mask * 0.70;
  } else {
    vec3 sDeep = vec3(0.14, 0.28, 0.46);
    vec3 sMid  = vec3(0.50, 0.74, 0.94);
    vec3 sIce  = vec3(0.88, 0.95, 1.00);
    float mist = smoothstep(0.42, 0.84, fbm(p * 1.85 - vec2(t * 0.16, 0.0))) * (exp(-dist * 1.12) + 0.22) * mask * 0.54;
    outCol += mix(sDeep, sMid, smoothstep(0.10, 0.58, mist)) * mist + mix(sMid, sIce, 0.35) * exp(-dist * dist * 3.1) * mask * 0.26;
    outCol += sIce * particleLayer(p + 1.9, t, 9.5, -0.14, 0.08, 0.18) * mask * 0.62;
  }
  return outCol;
}

vec3 renderSideAura(
  vec2 p,
  vec2 uv,
  float aspect,
  float t,
  float centerX,
  float isRight,
  float topMode,
  float botMode,
  float podiumStage,
  float fireStage,
  float sideMask
) {
  vec3 outCol = vec3(0.0);
  bool hasSplit = topMode > 0.5 && botMode > 0.5 && abs(topMode - botMode) > 0.25;
  float hasPodium = (topMode > 0.5 || botMode > 0.5) ? 1.0 : 0.0;

  if (hasSplit) {
    // Diagonal Rift Cut: razor-sharp dark obsidian seam separating teammate podiums with zero blending.
    float slope = isRight > 0.5 ? (uv.x - 0.78) * 0.55 : (0.22 - uv.x) * 0.55;
    float d = (uv.y - 0.48) - slope;
    float topZone = smoothstep(0.010, 0.022, d);
    float botZone = smoothstep(-0.010, -0.022, d);
    float seamGlint = exp(-abs(d) * 140.0) * sideMask * smoothstep(0.04, 0.22, sideMask);
    outCol += renderPodiumAura(p, aspect, t, vec2(centerX, 0.70), topMode, podiumStage, sideMask * topZone);
    outCol += renderPodiumAura(p, aspect, t, vec2(centerX, 0.28), botMode, podiumStage, sideMask * botZone);
    outCol += vec3(0.75, 0.80, 0.90) * seamGlint * 0.26;
  } else {
    float singleMode = topMode > 0.5 ? topMode : botMode;
    outCol += renderPodiumAura(p, aspect, t, vec2(centerX, 0.54), singleMode, podiumStage, sideMask);
  }

  if (fireStage > 0.0) {
    vec2 cPos = vec2(centerX * aspect, 0.38);
    vec2 rel = p - cPos;
    float dist = length(vec2(rel.x * 0.72, rel.y * 1.05));
    float k = clamp((fireStage - 1.0) / 4.0, 0.0, 1.0);
    float speed = 0.92 + k * 1.15;
    vec2 q = vec2(
      fbm(p * vec2(2.0, 1.8) + vec2(-t * 0.22, -t * speed)),
      fbm(p * vec2(2.0, 1.8) + vec2(4.9, 1.4) + vec2(t * 0.15, -t * speed * 1.2))
    );
    float turb = fbm(p * vec2(2.5, 2.1) + (1.0 + k * 0.65) * q + vec2(-t * 0.14, -t * speed * 1.4));
    float reach = mix(0.24 + k * 0.64, 0.18 + k * 0.46, hasPodium);
    float baseFire = smoothstep(reach, 0.0, uv.y) * sideMask;
    float rawHeat = (exp(-dist * 1.45) * (0.50 + k * 0.72) * sideMask + baseFire * (0.35 + k * 0.88))
                  * (0.30 + 1.52 * turb)
                  - uv.y * (0.62 - k * 0.35 + hasPodium * 0.10);
    float flicker = 0.93 + 0.07 * sin(t * (7.2 + k * 3.6) + p.x * 2.4);
    float heat = clamp(rawHeat * flicker, 0.0, 1.45);
    vec3 fc = blackbodyFire(heat, smoothstep(0.30, 1.0, k));
    outCol += fc * smoothstep(0.08, 0.48, heat) * mix(0.88, 0.58, hasPodium);
    outCol += vec3(1.0, 0.48, 0.12) * smoothstep(0.055, 0.0, uv.y) * sideMask * (0.45 + 0.55 * turb) * (0.35 + k * 0.75);
    vec3 sparkCol = mix(vec3(1.0, 0.44, 0.09), vec3(1.0, 0.90, 0.62), smoothstep(0.40, 1.0, k));
    outCol += sparkCol * particleLayer(p + 3.7, t, 9.5, 0.90 + k * 0.95, 0.04 + k * 0.16, 0.24) * sideMask * smoothstep(1.0, 0.20, uv.y) * (0.55 + k * 0.70);
  }

  return outCol;
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float aspect = uRes.x / max(uRes.y, 1.0);
  vec2 p = vec2(uv.x * aspect, uv.y);
  float t = uTime;
  float grain = noise(p * 18.0) * 0.012;

  vec3 col = mix(vec3(0.036, 0.046, 0.072), vec3(0.044, 0.052, 0.082), uv.y) + grain;

  bool hasLeft = uLeftTopMode > 0.5 || uLeftBotMode > 0.5 || uLeftFire > 0.5;
  bool hasRight = uRightTopMode > 0.5 || uRightBotMode > 0.5 || uRightFire > 0.5;

  float leftMask = hasRight ? smoothstep(0.60, 0.18, uv.x) : smoothstep(0.88, 0.10, uv.x);
  float rightMask = hasLeft ? smoothstep(0.40, 0.82, uv.x) : smoothstep(0.12, 0.90, uv.x);

  if (hasLeft) {
    col += renderSideAura(p, uv, aspect, t, hasRight ? 0.20 : 0.24, 0.0, uLeftTopMode, uLeftBotMode, uLeftStage, uLeftFire, leftMask);
  }
  if (hasRight) {
    col += renderSideAura(p, uv, aspect, t, hasLeft ? 0.80 : 0.76, 1.0, uRightTopMode, uRightBotMode, uRightStage, uRightFire, rightMask);
  }

  float vig = smoothstep(0.0, 0.08, uv.y) * smoothstep(1.0, 0.88, uv.y);
  col *= (0.86 + 0.14 * vig);
  col = (col * (2.51 * col + vec3(0.03))) / (col * (2.43 * col + vec3(0.59)) + vec3(0.14));

  gl_FragColor = vec4(col, 1.0);
}
`

function podiumHex(mode: 0 | 1 | 2 | 3): string | null {
  if (mode === 1) return '#a78bfa'
  if (mode === 2) return '#c8aa6e'
  if (mode === 3) return '#7ca5c4'
  return null
}

function sideTopTrimHex(side: SideHonorSummary): string | null {
  if (!side.hasHonor) return null
  if (side.giantSlayerStage > 0 && side.podiumMode === 0) return '#dc2626'
  return podiumHex(side.topPodiumMode) ?? podiumHex(side.podiumMode) ?? '#ea762a'
}

function sideBottomTrimHex(side: SideHonorSummary): string | null {
  if (!side.hasHonor) return null
  if (side.giantSlayerStage > 0 && side.podiumMode === 0) return '#dc2626'
  if (side.hasSplit) return podiumHex(side.bottomPodiumMode) ?? podiumHex(side.podiumMode) ?? '#ea762a'
  return podiumHex(side.podiumMode) ?? '#ea762a'
}

function ProceduralMatchHonorBackdrop({
  left,
  right,
  cardRef,
}: {
  left: SideHonorSummary
  right: SideHonorSummary
  cardRef: RefObject<HTMLElement | null>
}) {
  const hostRef = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(true)
  const active = left.hasHonor || right.hasHonor

  // Gate WebGL context creation to cards near the viewport so long schedules stay 60fps.
  useEffect(() => {
    const card = cardRef.current
    if (!active || !card || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0]
        if (entry) setVisible(entry.isIntersecting)
      },
      { rootMargin: '140px 0px' },
    )
    observer.observe(card)
    return () => observer.disconnect()
  }, [active, cardRef])

  useEffect(() => {
    const host = hostRef.current
    const card = cardRef.current
    if (!active || !visible || !host || !card) return

    const canvas = document.createElement('canvas')
    canvas.setAttribute('aria-hidden', 'true')
    canvas.className = 'block h-full w-full'

    let gl: WebGLRenderingContext | null = null
    try {
      gl = canvas.getContext('webgl', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: 'low-power',
      })
    } catch {
      return
    }
    if (!gl || gl.isContextLost()) return
    const ctx = gl

    const compile = (type: number, src: string) => {
      const shader = ctx.createShader(type)
      if (!shader) return null
      ctx.shaderSource(shader, src)
      ctx.compileShader(shader)
      if (!ctx.getShaderParameter(shader, ctx.COMPILE_STATUS)) {
        ctx.deleteShader(shader)
        return null
      }
      return shader
    }

    const vs = compile(ctx.VERTEX_SHADER, VERTEX_SHADER_SRC)
    const fs = compile(ctx.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC)
    if (!vs || !fs) {
      if (vs) ctx.deleteShader(vs)
      if (fs) ctx.deleteShader(fs)
      return
    }

    const program = ctx.createProgram()
    if (!program) {
      ctx.deleteShader(vs)
      ctx.deleteShader(fs)
      return
    }
    ctx.attachShader(program, vs)
    ctx.attachShader(program, fs)
    ctx.linkProgram(program)
    if (!ctx.getProgramParameter(program, ctx.LINK_STATUS)) {
      ctx.deleteProgram(program)
      ctx.deleteShader(vs)
      ctx.deleteShader(fs)
      return
    }

    ctx.useProgram(program)
    const buffer = ctx.createBuffer()
    ctx.bindBuffer(ctx.ARRAY_BUFFER, buffer)
    ctx.bufferData(
      ctx.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      ctx.STATIC_DRAW,
    )
    const posLoc = ctx.getAttribLocation(program, 'aPos')
    ctx.enableVertexAttribArray(posLoc)
    ctx.vertexAttribPointer(posLoc, 2, ctx.FLOAT, false, 0, 0)

    const uRes = ctx.getUniformLocation(program, 'uRes')
    const uTime = ctx.getUniformLocation(program, 'uTime')
    const uLeftTopMode = ctx.getUniformLocation(program, 'uLeftTopMode')
    const uLeftBotMode = ctx.getUniformLocation(program, 'uLeftBotMode')
    const uLeftStage = ctx.getUniformLocation(program, 'uLeftStage')
    const uLeftFire = ctx.getUniformLocation(program, 'uLeftFire')
    const uRightTopMode = ctx.getUniformLocation(program, 'uRightTopMode')
    const uRightBotMode = ctx.getUniformLocation(program, 'uRightBotMode')
    const uRightStage = ctx.getUniformLocation(program, 'uRightStage')
    const uRightFire = ctx.getUniformLocation(program, 'uRightFire')

    const dpr = Math.min(window.devicePixelRatio || 1, 1.25)
    const mediaQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null
    let reduced = Boolean(mediaQuery?.matches)
    const startTs = performance.now()
    let rafId: number | null = null
    let disposed = false

    const handleContextLost = (event: Event) => {
      event.preventDefault()
      if (rafId !== null) {
        cancelAnimationFrame(rafId)
        rafId = null
      }
      if (canvas.parentNode === host) host.removeChild(canvas)
    }
    canvas.addEventListener('webglcontextlost', handleContextLost)

    const drawFrame = (ts: number) => {
      if (disposed || ctx.isContextLost()) return
      const rect = card.getBoundingClientRect()
      const w = Math.max(2, Math.floor(rect.width * dpr))
      const h = Math.max(2, Math.floor(rect.height * dpr))
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
        ctx.viewport(0, 0, w, h)
      }
      const elapsed = reduced ? 2.4 : (ts - startTs) * 0.001
      ctx.uniform2f(uRes, w, h)
      ctx.uniform1f(uTime, elapsed)
      ctx.uniform1f(uLeftTopMode, left.topPodiumMode)
      ctx.uniform1f(uLeftBotMode, left.bottomPodiumMode)
      ctx.uniform1f(uLeftStage, left.podiumStage)
      ctx.uniform1f(uLeftFire, left.fireStage)
      ctx.uniform1f(uRightTopMode, right.topPodiumMode)
      ctx.uniform1f(uRightBotMode, right.bottomPodiumMode)
      ctx.uniform1f(uRightStage, right.podiumStage)
      ctx.uniform1f(uRightFire, right.fireStage)
      ctx.drawArrays(ctx.TRIANGLES, 0, 6)
      if (!reduced) {
        rafId = requestAnimationFrame(drawFrame)
      } else {
        rafId = null
      }
    }

    const handleMotionChange = (event: MediaQueryListEvent) => {
      reduced = event.matches
      if (reduced && rafId !== null) {
        cancelAnimationFrame(rafId)
        rafId = null
        drawFrame(performance.now())
      } else if (!reduced && !disposed && rafId === null) {
        rafId = requestAnimationFrame(drawFrame)
      }
    }
    mediaQuery?.addEventListener?.('change', handleMotionChange)

    host.appendChild(canvas)
    drawFrame(performance.now())

    return () => {
      disposed = true
      if (rafId !== null) cancelAnimationFrame(rafId)
      mediaQuery?.removeEventListener?.('change', handleMotionChange)
      canvas.removeEventListener('webglcontextlost', handleContextLost)
      if (canvas.parentNode === host) host.removeChild(canvas)
      if (!ctx.isContextLost()) {
        ctx.deleteBuffer(buffer)
        ctx.deleteProgram(program)
        ctx.deleteShader(vs)
        ctx.deleteShader(fs)
        try {
          ctx.getExtension('WEBGL_lose_context')?.loseContext()
        } catch {
          // Ignore headless context teardown issues.
        }
      }
    }
  }, [
    active,
    cardRef,
    left.bottomPodiumMode,
    left.fireStage,
    left.podiumStage,
    left.topPodiumMode,
    right.bottomPodiumMode,
    right.fireStage,
    right.podiumStage,
    right.topPodiumMode,
    visible,
  ])

  if (!active) return null

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 h-full w-full"
    />
  )
}

export function MatchHonorBackdrop({
  left,
  right,
  cardRef,
}: {
  left: SideHonorSummary
  right: SideHonorSummary
  cardRef: RefObject<HTMLElement | null>
}) {
  if (left.giantSlayerStage > 0 || right.giantSlayerStage > 0) {
    return <ReaperMatchBackdrop left={left} right={right} cardRef={cardRef} />
  }
  return <ProceduralMatchHonorBackdrop left={left} right={right} cardRef={cardRef} />
}

export function MatchCardTrim({
  left,
  right,
}: {
  left: SideHonorSummary
  right: SideHonorSummary
}) {
  const lTop = sideTopTrimHex(left)
  const rTop = sideTopTrimHex(right)
  if (!lTop && !rTop) return null

  const lBot = sideBottomTrimHex(left) ?? lTop
  const rBot = sideBottomTrimHex(right) ?? rTop
  const topStart = lTop ?? '#334155'
  const topEnd = rTop ?? '#334155'
  const botStart = lBot ?? '#334155'
  const botEnd = rBot ?? '#334155'
  const center = left.podiumMode === 1 || right.podiumMode === 1 ? '#f5f0ff' : '#f5e6c4'
  const thick = left.podiumMode === 1 || right.podiumMode === 1

  return (
    <>
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 top-0 z-20 ${thick ? 'h-[2px]' : 'h-px'}`}
        style={{
          background: `linear-gradient(90deg, ${topStart}55, ${topStart}ee 24%, ${center}cc 50%, ${topEnd}ee 76%, ${topEnd}55)`,
        }}
      />
      <span
        aria-hidden="true"
        className={`honor-edge-gleam pointer-events-none absolute top-0 left-0 z-20 ${thick ? 'h-[2px] w-1/3' : 'h-px w-1/4'}`}
        style={{
          background: `linear-gradient(90deg, transparent, #ffffff, ${center}, transparent)`,
        }}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-px"
        style={{
          background: `linear-gradient(90deg, ${botStart}44, ${botStart}cc 28%, ${botEnd}cc 72%, ${botEnd}44)`,
        }}
      />
    </>
  )
}

function PlayerHonorMiniTags({ entry }: { entry: PlayerHonorEntry }) {
  return (
    <>
      {entry.podium?.kind === 'top1' ? (
        <span className="font-serif-crest inline-flex items-center rounded border border-violet-300/80 bg-[#140a24]/90 px-1 py-px text-[9px] font-bold tracking-wider text-white uppercase">
          {entry.podium.count > 1 ? `#1·${entry.podium.count}×` : '#1'}
        </span>
      ) : entry.podium?.kind === 'top2' ? (
        <span className="font-serif-crest inline-flex items-center rounded border border-[#c8aa6e]/75 bg-[#0d0d14]/90 px-1 py-px text-[9px] font-bold tracking-wider text-[#e6d3a7] uppercase">
          #2
        </span>
      ) : entry.podium?.kind === 'top3' ? (
        <span className="font-serif-crest inline-flex items-center rounded border border-[#84aecc]/55 bg-[#0c111a]/85 px-1 py-px text-[9px] font-bold tracking-wider text-[#bdd4e6] uppercase">
          #3
        </span>
      ) : null}
      {entry.giantSlayer ? (
        <span
          data-honor-kind="giant-slayer"
          className="font-serif-crest inline-flex items-center gap-0.5 rounded border border-red-500/80 bg-[#140a0c]/92 px-1 py-px text-[9px] font-bold tracking-wider text-red-100 uppercase"
        >
          <svg
            className="h-2.5 w-2.5 shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M5 21L17 4" />
            <path d="M17 4C11.5 3 6.2 5.2 3.5 9.8C8.4 7.6 12.8 7.8 15.8 9.2" />
          </svg>
          {entry.giantSlayer.kills}
        </span>
      ) : null}
      {entry.streak ? (
        <span className="font-serif-crest inline-flex items-center rounded border border-orange-400/80 bg-[#140808]/90 px-1 py-px text-[9px] font-bold tracking-wider text-orange-100 uppercase">
          {entry.streak.count}W
        </span>
      ) : null}
    </>
  )
}

export function MatchPlayerRow({
  name,
  poolPlayerId,
  ranking,
  honor,
  alignEnd = false,
}: {
  name: string
  poolPlayerId?: string
  ranking?: PlayerRankingRow
  honor?: PlayerHonorEntry
  alignEnd?: boolean
}) {
  const { league, leaguePath } = useLeague()
  const isRankedLeague = usesRanked(league.id)
  const theme = honor ? getExclusiveHonorTheme(honor) : null

  const avatarRing =
    honor?.podium?.kind === 'top1'
      ? 'ring-1 ring-violet-300/85'
      : honor?.podium?.kind === 'top2'
        ? 'ring-1 ring-[#c8aa6e]/80'
        : honor?.podium?.kind === 'top3'
          ? 'ring-1 ring-[#84aecc]/65'
          : honor?.giantSlayer
            ? honor.giantSlayer.stage >= 4
              ? 'ring-1 ring-red-400/90'
              : 'ring-1 ring-slate-300/75'
            : honor?.streak
              ? 'ring-1 ring-orange-400/80'
              : ''

  const crestNode = (() => {
    if (ranking?.ranked) {
      if (!ranking.provisional && ranking.rank !== null) {
        return (
          <span
            className={`inline-flex shrink-0 items-center justify-center ${theme?.crestClass ?? ''}`}
            style={theme?.crestStyle as CSSProperties | undefined}
          >
            <RankedBadge className="w-7 sm:w-8" score={ranking.ranked.official} />
          </span>
        )
      }
      return (
        <span
          aria-hidden="true"
          className="grid size-6 shrink-0 place-items-center rounded-full border border-dashed border-slate-500/80 bg-slate-900/90 text-[10px] font-bold text-slate-400"
        >
          ?
        </span>
      )
    }

    if (!isRankedLeague && ranking && ranking.rank !== null) {
      const rankPillClass =
        ranking.rank === 1
          ? 'border-violet-300/75 bg-violet-950/90 text-violet-100'
          : ranking.rank === 2
            ? 'border-[#c8aa6e]/70 bg-[#1a150b]/90 text-[#e6d3a7]'
            : ranking.rank === 3
              ? 'border-[#84aecc]/55 bg-slate-900/90 text-[#bdd4e6]'
              : 'border-slate-700 bg-slate-900/85 text-slate-300'
      return (
        <span
          aria-hidden="true"
          className={`font-serif-crest grid size-6 shrink-0 place-items-center rounded-full border text-[10px] font-bold ${rankPillClass}`}
        >
          {ranking.rank}
        </span>
      )
    }

    return null
  })()

  const nameNode = poolPlayerId ? (
    <Link
      to={leaguePath(`/players/${poolPlayerId}`)}
      onClick={(event) => event.stopPropagation()}
      className={`truncate text-xs font-bold underline-offset-2 hover:underline sm:text-[13px] ${
        honor?.podium?.kind === 'top1'
          ? 'text-white'
          : honor?.podium?.kind === 'top2'
            ? 'text-[#f4ecdc]'
            : 'text-slate-100'
      } drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]`}
    >
      {name}
    </Link>
  ) : (
    <span className="truncate text-xs font-bold text-slate-100 sm:text-[13px]">{name}</span>
  )

  return (
    <div
      className={`flex min-w-0 items-center gap-1.5 ${
        alignEnd ? 'flex-row-reverse text-right' : ''
      }`}
    >
      {crestNode}
      <PlayerAvatar
        name={name}
        avatarUrl={ranking?.avatarUrl}
        size="xs"
        tone="dark"
        className={avatarRing}
      />
      <div
        className={`flex min-w-0 flex-1 flex-wrap items-center gap-1 ${
          alignEnd ? 'justify-end' : ''
        }`}
      >
        {nameNode}
        {honor ? <PlayerHonorMiniTags entry={honor} /> : null}
      </div>
    </div>
  )
}
