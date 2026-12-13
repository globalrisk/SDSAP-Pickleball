import { useEffect, useId, useRef, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import {
  getExclusiveHonorTheme,
  type BettingHonor,
  type ExclusiveHonorTheme,
  type GiantSlayerHonor,
  type HonorStage,
  type PlayerHonorEntry,
  type PodiumHonor,
  type StreakHonor,
} from '../lib/rankingHonors'
import { ReaperHonorBackdrop } from './ReaperHonorBackdrop'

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
uniform float uCrestX;
uniform float uPodiumMode;   // 0 = none, 1 = Top1 Storm, 2 = Top2 Gold, 3 = Top3 Silver
uniform float uPodiumStage;  // 1.0 .. 5.0 (Top1 consecutive count)
uniform float uFireStage;    // 0.0 = off, 1.0 .. 5.0 (3W .. 7W+)
uniform float uBetStage;     // 0.0 = off, 1.0 .. 5.0 (Bet King consecutive tournament wins)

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
  for (int i = 0; i < 5; i++) {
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
  for (int i = 0; i < 4; i++) {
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
  gp.x += sin(gp.y * 0.55 + t * 1.4) * 0.45 - t * driftX;
  vec2 id = floor(gp);
  vec2 f = fract(gp) - 0.5;
  float rnd = hash(id);
  if (rnd < 1.0 - density) return 0.0;
  vec2 jitter = vec2(hash(id + 7.1) - 0.5, hash(id + 19.3) - 0.5) * 0.62;
  vec2 d = f - jitter;
  d.y *= 0.70;
  float dist = length(d);
  float pulse = 0.55 + 0.45 * sin(t * (3.5 + rnd * 5.0) + rnd * 40.0);
  return smoothstep(0.11, 0.015, dist) * pulse;
}

float diamondSparks(vec2 p, float t, float sc, float speed, float dens, float driftX) {
  vec2 g = p * sc;
  g.y -= t * speed;
  g.x += sin(g.y * 0.6 + t * 1.5) * 0.35 - t * driftX;
  vec2 id = floor(g);
  vec2 f = fract(g) - 0.5;
  float rnd = hash(id);
  if (rnd < 1.0 - dens) return 0.0;
  vec2 j = vec2(hash(id + 5.7) - 0.5, hash(id + 14.3) - 0.5) * 0.58;
  vec2 d = abs(f - j);
  float star = smoothstep(0.11, 0.01, d.x + d.y * 0.85)
             + smoothstep(0.06, 0.005, min(d.x, d.y)) * smoothstep(0.16, 0.02, length(d)) * 0.65;
  float twinkle = pow(0.5 + 0.5 * sin(t * (4.0 + rnd * 6.5) + rnd * 38.0), 1.8);
  return star * twinkle;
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

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float aspect = uRes.x / max(uRes.y, 1.0);
  vec2 p = vec2(uv.x * aspect, uv.y);
  float t = uTime;
  float grain = noise(p * 18.0) * 0.014;
  vec2 cPos = vec2(uCrestX * aspect, 0.52);
  vec2 rel = p - cPos;
  float dist = length(vec2(rel.x * 0.78, rel.y * 1.12));

  vec3 col = mix(vec3(0.035, 0.043, 0.060), vec3(0.050, 0.043, 0.054), uv.x) + grain;

  // ================================================================
  // 1. PODIUM LAYER (#1 Supreme Storm >> #2 Gold Aether >> #3 Quiet Silver)
  // ================================================================
  if (uPodiumMode > 0.5 && uPodiumMode < 1.5) {
    // TOP 1: SUPREME ABYSSAL THRONE (full-width royal amethyst storm + electric lightning)
    float k = clamp((uPodiumStage - 1.0) / 4.0, 0.0, 1.0);
    col = mix(vec3(0.045, 0.024, 0.082), vec3(0.020, 0.016, 0.042), uv.x) + grain;

    vec2 wq = vec2(
      fbm(p * vec2(1.6, 2.1) + vec2(-t * 0.34, -t * 0.16)),
      fbm(p * vec2(1.6, 2.1) + vec2(3.7, 6.1) + vec2(t * 0.20, t * 0.22))
    );
    float cloud = fbm(p * vec2(2.0, 2.3) + (1.15 + k * 0.70) * wq + vec2(-t * 0.40, 0.0));
    float horizFalloff = smoothstep(0.08, 0.92, abs(uv.x - uCrestX) * 1.28);
    float cloudMask = exp(-dist * (1.05 - k * 0.55)) + (0.28 + k * 0.44) * mix(1.0, 0.58, horizFalloff);
    float storm = smoothstep(0.36 - k * 0.14, 0.80, cloud) * cloudMask * (0.42 + k * 0.85);

    vec3 voidDeep = vec3(0.28, 0.09, 0.58);
    vec3 voidMid  = vec3(0.60, 0.32, 0.98);
    vec3 voidArc  = vec3(0.96, 0.91, 1.00);
    vec3 royalGold = vec3(0.95, 0.80, 0.48);

    col += mix(voidDeep, voidMid, smoothstep(0.12, 0.65, storm)) * storm;

    float ang = atan(rel.y, rel.x);
    float rayN = noise(vec2(ang * 4.2 + t * 0.18, 2.3)) * 0.65
               + noise(vec2(ang * 8.4 - t * 0.12, 5.1)) * 0.35;
    col += mix(voidMid, voidArc, 0.55) * smoothstep(0.42, 0.84, rayN) * exp(-dist * (1.05 - k * 0.32)) * (0.28 + k * 0.45);
    col += mix(voidMid, voidArc, 0.45 + k * 0.25) * exp(-dist * dist * (3.0 - k * 1.1)) * (0.42 + k * 0.55) * (0.9 + 0.1 * sin(t * 2.8));

    float lk = 0.28 + k * 0.72;
    float pulse = pow(0.5 + 0.5 * sin(t * (3.6 + k * 2.8) + noise(vec2(floor(t * 2.8), 1.3)) * 6.0), 1.8);
    float r1 = ridgedFbm(p * vec2(2.5, 3.1) + vec2(-t * 1.05, t * 0.30) + wq * 1.2);
    float r2 = ridgedFbm(p * vec2(3.7, 4.3) + vec2(t * 0.72, -t * 0.48) + 4.3);
    float b1 = pow(smoothstep(0.75 - k * 0.11, 0.95, r1), 3.4);
    float b2 = pow(smoothstep(0.79 - k * 0.09, 0.96, r2), 3.8);
    float region = exp(-dist * (1.05 - k * 0.55)) + (0.22 + 0.48 * k) * mix(1.0, 0.65, horizFalloff);
    float bolts = (b1 * (0.7 + 0.5 * pulse) + b2 * (0.35 + 0.45 * (1.0 - pulse))) * region * lk;
    col += voidMid * bolts * 1.35;
    col += voidArc * pow(bolts, 1.45) * 1.85;

    float dens = 0.09 + k * 0.22;
    float s1 = particleLayer(p, t, 8.0, 0.58 + k * 0.40, dens, 0.24);
    float s2 = particleLayer(p + 5.7, t, 13.0, 0.85 + k * 0.45, dens * 0.75, 0.34);
    col += mix(voidArc, royalGold, 0.22) * (s1 * 1.15 + s2 * 0.7) * (0.45 + 0.55 * exp(-dist * 0.7)) * (0.75 + k * 0.85);
  } else if (uPodiumMode >= 1.5 && uPodiumMode < 2.5) {
    // TOP 2: REFINED SOVEREIGN GOLD (left-half aether & gentle cathedral rays)
    col = mix(vec3(0.044, 0.042, 0.050), vec3(0.032, 0.032, 0.038), uv.x) + grain;
    vec3 gDark = vec3(0.44, 0.31, 0.11);
    vec3 gMid  = vec3(0.80, 0.65, 0.36);
    vec3 gHot  = vec3(0.98, 0.90, 0.72);

    float crestFocus = smoothstep(0.85, 0.05, abs(uv.x - uCrestX) * 1.35);
    vec2 wq = vec2(
      fbm(p * vec2(1.4, 2.0) + vec2(-t * 0.12, -t * 0.17)),
      fbm(p * vec2(1.4, 2.0) + vec2(4.1, 2.8) + vec2(t * 0.08, -t * 0.13))
    );
    float mist = fbm(p * vec2(1.9, 2.3) + 0.95 * wq + vec2(-t * 0.15, -t * 0.12));
    float aether = smoothstep(0.42, 0.84, mist) * (exp(-dist * 1.35) + 0.16 * crestFocus) * 0.46;
    col += mix(gDark, gMid, smoothstep(0.10, 0.50, aether)) * aether;

    float ang = atan(rel.y, rel.x);
    float rayN = noise(vec2(ang * 3.8 + t * 0.09, 1.7));
    col += mix(gMid, gHot, 0.4) * smoothstep(0.48, 0.86, rayN) * exp(-dist * 1.45) * 0.25;
    col += mix(gMid, gHot, 0.35) * exp(-dist * dist * 3.8) * 0.34 * (0.93 + 0.07 * sin(t * 1.8));

    float m1 = particleLayer(p, t, 8.5, 0.36, 0.09, -0.06);
    col += gHot * m1 * exp(-dist * 1.05) * 0.72;
  } else if (uPodiumMode >= 2.5) {
    // TOP 3: QUIET GLACIAL SILVER (crest-only mist, no rays, no lightning)
    col = mix(vec3(0.055, 0.068, 0.088), vec3(0.044, 0.050, 0.064), uv.x) + grain;
    vec3 sDeep = vec3(0.12, 0.22, 0.34);
    vec3 sMid  = vec3(0.46, 0.64, 0.78);
    vec3 sIce  = vec3(0.84, 0.92, 0.98);

    float fog = fbm(p * vec2(1.8, 2.0) + vec2(-t * 0.18, 0.04));
    float mist = smoothstep(0.48, 0.86, fog) * exp(-dist * 1.85) * 0.34;
    col += mix(sDeep, sMid, smoothstep(0.10, 0.60, mist)) * mist;
    col += mix(sMid, sIce, 0.30) * exp(-dist * dist * 4.8) * 0.22;

    float c1 = particleLayer(p, t, 10.0, -0.12, 0.05, 0.22);
    col += sIce * c1 * exp(-dist * 1.65) * 0.48;
  }

  // ================================================================
  // 2. WIN STREAK FIRE LAYER (3W..7W+ — standalone OR overlapped with Top 1/2/3!)
  // ================================================================
  if (uFireStage > 0.0) {
    float k = clamp((uFireStage - 1.0) / 4.0, 0.0, 1.0);
    float hasPodium = step(0.5, uPodiumMode);
    float speed = 0.95 + k * 1.25;

    vec2 wind = vec2(-t * (0.22 + k * 0.38), -t * speed);
    vec2 q = vec2(
      fbm(p * vec2(2.1, 1.85) + wind),
      fbm(p * vec2(2.1, 1.85) + vec2(5.2, 1.3) + vec2(t * 0.16, -t * (speed * 1.25)))
    );
    float turb = fbm(p * vec2(2.7, 2.2) + (1.05 + k * 0.75) * q + vec2(-t * 0.14, -t * (speed * 1.45)));

    vec2 cRel = vec2((uv.x - uCrestX) * aspect * 0.80, (uv.y - 0.06) * 1.06);
    float cf = exp(-dot(cRel, cRel) * (3.2 - k * 1.95));

    // When overlapping a podium shader, let flames surge fiercely along the lower hearth & crest
    // while leaving upper podium lightning/rays cleanly visible!
    float reach = mix(0.18 + k * 0.88, 0.16 + k * 0.62, hasPodium);
    float hs = mix(1.0, 0.22 + k * 0.66, smoothstep(0.14, 0.92, abs(uv.x - uCrestX) * 1.35));
    float baseFire = smoothstep(reach, 0.0, uv.y) * hs;

    if (hasPodium < 0.5) {
      float smokeBand = smoothstep(0.0, 0.45, uv.y) * smoothstep(0.95, 0.22, uv.y) * (0.30 + 0.70 * cf);
      float smoke = smoothstep(0.36, 0.76, turb) * smokeBand * (0.22 + k * 0.38);
      col *= (1.0 - smoke * 0.55);
    }

    float rawHeat = (cf * (0.58 + k * 1.08) + baseFire * (0.28 + k * 1.05))
                  * (0.30 + 1.58 * turb)
                  - uv.y * (0.68 - k * 0.44 + hasPodium * 0.12);

    float flicker = 0.93 + 0.07 * sin(t * (7.5 + k * 4.0) + p.x * 2.5) * cos(t * 5.3);
    float heat = clamp(rawHeat * flicker, 0.0, 1.48);

    float fireAlpha = smoothstep(0.06, 0.36, heat);
    vec3 fireCol = blackbodyFire(heat, smoothstep(0.30, 1.0, k));

    float bounce = (cf * 0.52 + smoothstep(0.52, 0.0, uv.y) * 0.20 * hs) * (0.12 + k * 0.34) * flicker;
    col += vec3(0.75, 0.18, 0.03) * bounce * mix(1.0, 0.55, hasPodium);

    // Overlap uses additive luminance so Top 1 lightning & Top 2 rays shine through the flames
    float coverMix = mix(0.72 + k * 0.16, 0.42 + k * 0.14, hasPodium);
    col = mix(col, fireCol, fireAlpha * coverMix) + fireCol * smoothstep(0.45, 1.35, heat) * (0.28 + k * 0.56);

    float emberEdge = smoothstep(0.055, 0.0, uv.y) * (0.45 + 0.55 * turb) * (0.30 + k * 0.95) * hs;
    col += vec3(1.0, 0.48, 0.12) * emberEdge;

    float sd = 0.035 + k * 0.235;
    float s1 = particleLayer(p, t, 8.5, 0.85 + k * 0.95, sd, 0.28 + k * 0.22);
    float s2 = particleLayer(p + 9.4, t, 14.0, 1.20 + k * 1.25, sd * 0.72, 0.42 + k * 0.28);
    float sparkRegion = (0.32 + 0.68 * cf + 0.32 * hs) * smoothstep(1.0, 0.22, uv.y);
    vec3 sparkCol = mix(vec3(1.0, 0.44, 0.09), vec3(1.0, 0.90, 0.62), smoothstep(0.40, 1.0, k));
    col += sparkCol * (s1 * 1.12 + s2 * 0.62) * sparkRegion * (0.50 + k * 0.85);
  }

  // ================================================================
  // 3. BETTING KING LAYER (1x..5x+ — Emerald-Jade & Liquid-Gold Alchemy)
  // ================================================================
  if (uBetStage > 0.5) {
    float k = clamp((uBetStage - 1.0) / 4.0, 0.0, 1.0);
    float hasOther = max(step(0.5, uPodiumMode), step(0.5, uFireStage));
    float zoneMask = mix(1.0, smoothstep(0.24, 0.78, uv.x), hasOther);

    if (hasOther < 0.5) {
      col = mix(vec3(0.024, 0.044, 0.046), vec3(0.032, 0.060, 0.056), uv.y) + grain;
    }

    vec2 bwq = vec2(
      fbm(p * vec2(1.5, 1.9) + vec2(-t * (0.14 + k * 0.22), -t * (0.08 + k * 0.14))),
      fbm(p * vec2(1.5, 1.9) + vec2(4.2, 7.1) + vec2(t * (0.10 + k * 0.16), t * 0.12))
    );
    float bCloud = fbm(p * vec2(1.9, 2.2) + (0.85 + k * 0.90) * bwq + vec2(-t * (0.16 + k * 0.24), 0.0));
    float bReach = mix(exp(-dist * (1.25 - k * 0.58)) + (0.14 + k * 0.36), 0.62 + k * 0.32, hasOther);
    float bMist = smoothstep(0.46 - k * 0.16, 0.84, bCloud) * bReach * (0.42 + k * 0.72) * zoneMask;

    vec3 jadeAbyss = vec3(0.02, 0.24, 0.18);
    vec3 jadeVivid = vec3(0.06, 0.68, 0.46);
    vec3 jadeMint  = vec3(0.32, 0.96, 0.74);
    float overlapAtten = mix(1.0, 0.65, hasOther);
    col += mix(jadeAbyss, jadeVivid, smoothstep(0.08, 0.55, bMist)) * bMist * overlapAtten;
    col += jadeMint * smoothstep(0.55, 1.10, bMist) * (0.18 + k * 0.48) * overlapAtten;

    if (uBetStage >= 1.5) {
      float shaftK = smoothstep(1.5, 5.0, uBetStage);
      float sweep = sin((p.x * 2.4 - p.y * 1.1) + t * (0.45 + shaftK * 0.45) + bwq.x * 1.8);
      float beam = pow(max(0.0, sweep), 5.0 - shaftK * 2.0) * (exp(-dist * 0.95) + 0.18 + shaftK * 0.25) * zoneMask;
      vec3 beamCol = mix(vec3(0.14, 0.78, 0.54), vec3(0.95, 0.84, 0.38), 0.28 + shaftK * 0.32);
      col += beamCol * beam * (0.16 + shaftK * 0.38) * overlapAtten;
    }

    if (uBetStage >= 2.5) {
      float veinK = smoothstep(2.5, 5.0, uBetStage);
      float br = ridgedFbm(p * vec2(2.3, 2.8) + vec2(-t * (0.42 + veinK * 0.45), t * 0.16) + bwq * 1.25);
      float vein = pow(smoothstep(0.76 - veinK * 0.11, 0.96, br), 3.4 - veinK * 0.6)
                 * (exp(-dist * 0.78) + 0.22 + veinK * 0.34) * zoneMask;
      float bpulse = 0.72 + 0.38 * sin(t * (2.6 + veinK * 2.4) + p.x * 1.6);
      col += vec3(0.96, 0.72, 0.16) * vein * bpulse * (0.65 + veinK * 1.05) * overlapAtten;
      col += vec3(1.00, 0.96, 0.76) * pow(vein, 1.55) * bpulse * (0.55 + veinK * 1.35) * overlapAtten;
    }

    if (uBetStage >= 4.5 && hasOther < 0.5) {
      float wave = fract(t * 0.34);
      float ring = exp(-abs(dist - wave * 2.4) * 16.0) * (1.0 - wave);
      col += mix(vec3(0.24, 0.96, 0.70), vec3(1.0, 0.90, 0.48), 0.55) * ring * 0.55;
    }

    float bDens = 0.05 + k * 0.16;
    float sGold = diamondSparks(p, t, 8.2, 0.32 + k * 0.62, bDens, 0.10 + k * 0.14) * zoneMask;
    float sJade = diamondSparks(p + 5.3, t, 10.5, 0.22 + k * 0.40, bDens * 0.85, -0.06) * zoneMask;
    col += vec3(1.00, 0.88, 0.44) * sGold * (0.52 + k * 0.78);
    col += vec3(0.36, 0.98, 0.76) * sJade * (0.35 + k * 0.52);

    if (hasOther < 0.5) {
      col += mix(vec3(0.05, 0.55, 0.36), vec3(0.92, 0.72, 0.20), k * 0.48) * smoothstep(0.14, 0.0, uv.y) * (0.14 + k * 0.34);
    }
  }

  float vig = smoothstep(0.0, 0.08, uv.y) * smoothstep(1.0, 0.88, uv.y);
  col *= (0.86 + 0.14 * vig);
  col = (col * (2.51 * col + vec3(0.03))) / (col * (2.43 * col + vec3(0.59)) + vec3(0.14));

  gl_FragColor = vec4(col, 1.0);
}
`

function ProceduralHonorBackdrop({
  entry,
  rowRef,
  anchorRef,
}: {
  entry: PlayerHonorEntry
  rowRef: RefObject<HTMLElement | null>
  anchorRef: RefObject<HTMLElement | null>
}) {
  const hostRef = useRef<HTMLDivElement>(null)
  const podiumMode =
    entry.podium?.kind === 'top1'
      ? 1
      : entry.podium?.kind === 'top2'
        ? 2
        : entry.podium?.kind === 'top3'
          ? 3
          : 0
  const podiumStage = entry.podium?.kind === 'top1' ? entry.podium.stage : 1
  const fireStage = entry.streak ? entry.streak.stage : 0
  const betStage = entry.betting ? entry.betting.stage : 0

  useEffect(() => {
    const host = hostRef.current
    const row = rowRef.current
    if (!host || !row) return

    // Create a fresh canvas per effect lifecycle so React StrictMode double-mount
    // and remounts never reuse a lost WebGL context.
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
    const uCrestX = ctx.getUniformLocation(program, 'uCrestX')
    const uPodiumMode = ctx.getUniformLocation(program, 'uPodiumMode')
    const uPodiumStage = ctx.getUniformLocation(program, 'uPodiumStage')
    const uFire = ctx.getUniformLocation(program, 'uFireStage')
    const uBet = ctx.getUniformLocation(program, 'uBetStage')

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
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
      if (canvas.parentNode === host) {
        host.removeChild(canvas)
      }
    }
    canvas.addEventListener('webglcontextlost', handleContextLost)

    const drawFrame = (ts: number) => {
      if (disposed || ctx.isContextLost()) return
      const rect = row.getBoundingClientRect()
      const w = Math.max(2, Math.floor(rect.width * dpr))
      const h = Math.max(2, Math.floor(rect.height * dpr))
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
        ctx.viewport(0, 0, w, h)
      }
      let crestX = 0.16
      const anchor = anchorRef.current
      if (anchor && rect.width > 0) {
        const ar = anchor.getBoundingClientRect()
        crestX = Math.max(0.05, Math.min(0.85, (ar.left + ar.width * 0.5 - rect.left) / rect.width))
      }
      const elapsed = reduced ? 2.4 : (ts - startTs) * 0.001
      ctx.uniform2f(uRes, w, h)
      ctx.uniform1f(uTime, elapsed)
      ctx.uniform1f(uCrestX, crestX)
      ctx.uniform1f(uPodiumMode, podiumMode)
      ctx.uniform1f(uPodiumStage, podiumStage)
      ctx.uniform1f(uFire, fireStage)
      ctx.uniform1f(uBet, betStage)
      ctx.drawArrays(ctx.TRIANGLES, 0, 6)
      if (!reduced) {
        rafId = requestAnimationFrame(drawFrame)
      } else {
        rafId = null
      }
    }

    const scheduleFrame = () => {
      if (disposed || rafId !== null) return
      rafId = requestAnimationFrame(drawFrame)
    }

    const handleMotionChange = (event: MediaQueryListEvent) => {
      reduced = event.matches
      if (reduced && rafId !== null) {
        cancelAnimationFrame(rafId)
        rafId = null
        drawFrame(performance.now())
      } else if (!reduced) {
        scheduleFrame()
      }
    }

    mediaQuery?.addEventListener?.('change', handleMotionChange)

    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            if (reduced) drawFrame(performance.now())
          })
        : null
    observer?.observe(row)

    // Draw initial frame synchronously, then mount canvas into host container.
    host.appendChild(canvas)
    drawFrame(performance.now())

    return () => {
      disposed = true
      if (rafId !== null) cancelAnimationFrame(rafId)
      observer?.disconnect()
      mediaQuery?.removeEventListener?.('change', handleMotionChange)
      canvas.removeEventListener('webglcontextlost', handleContextLost)
      if (canvas.parentNode === host) {
        host.removeChild(canvas)
      }
      if (!ctx.isContextLost()) {
        ctx.deleteBuffer(buffer)
        ctx.deleteProgram(program)
        ctx.deleteShader(vs)
        ctx.deleteShader(fs)
        try {
          ctx.getExtension('WEBGL_lose_context')?.loseContext()
        } catch {
          // Ignore cleanup failures in headless contexts.
        }
      }
    }
  }, [anchorRef, betStage, fireStage, podiumMode, podiumStage, rowRef])

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 h-full w-full"
    />
  )
}

export function ExclusiveShaderBackdrop({
  entry,
  rowRef,
  anchorRef,
  variant = 'row',
}: {
  entry: PlayerHonorEntry
  rowRef: RefObject<HTMLElement | null>
  anchorRef: RefObject<HTMLElement | null>
  variant?: 'row' | 'hero'
}) {
  if (entry.giantSlayer && !entry.podium) {
    return (
      <ReaperHonorBackdrop
        stage={entry.giantSlayer.stage}
        mode={variant}
        containerRef={rowRef}
      />
    )
  }
  return <ProceduralHonorBackdrop entry={entry} rowRef={rowRef} anchorRef={anchorRef} />
}

export function ExclusiveHairlineFrame({ theme }: { theme: ExclusiveHonorTheme }) {
  if (theme.frameLevel === 'quiet') {
    return (
      <>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-20 h-px"
          style={{
            background: `linear-gradient(90deg, ${theme.trimColor}88, ${theme.trimColor}44 45%, transparent 85%)`,
          }}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-px"
          style={{
            background: `linear-gradient(90deg, ${theme.trimColor}77, ${theme.trimColor}33 45%, transparent 85%)`,
          }}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 z-20 w-[2px]"
          style={{ background: `${theme.trimColor}aa` }}
        />
      </>
    )
  }

  if (theme.frameLevel === 'royal') {
    return (
      <>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-20 h-px"
          style={{
            background: `linear-gradient(90deg, ${theme.trimColor}33, ${theme.trimColor}bb 25%, ${theme.trimAccent}99 50%, ${theme.trimColor}55 80%, transparent)`,
          }}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-px"
          style={{
            background: `linear-gradient(90deg, ${theme.trimColor}44, ${theme.trimColor}bb 25%, ${theme.trimAccent}88 50%, ${theme.trimColor}55 80%, transparent)`,
          }}
        />
        <span
          aria-hidden="true"
          className="honor-edge-gleam pointer-events-none absolute top-0 left-0 z-20 h-px w-1/4"
          style={{
            background: `linear-gradient(90deg, transparent, ${theme.trimAccent}, transparent)`,
          }}
        />
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 z-20 h-full w-2.5 opacity-80"
          viewBox="0 0 10 80"
          preserveAspectRatio="none"
        >
          <line x1="1.5" y1="0" x2="1.5" y2="80" stroke={theme.trimColor} strokeWidth="1.5" />
          <polygon points="1.5,35 5,40 1.5,45" fill={theme.trimAccent} />
        </svg>
      </>
    )
  }

  // Supreme (#1 Throne): double imperial metallic rim + sculpted both-side finials + twin gleam
  return (
    <>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-20 h-[2px]"
        style={{
          background: `linear-gradient(90deg, ${theme.trimColor}44, ${theme.trimColor}ee 18%, ${theme.trimAccent} 50%, ${theme.trimColor}ee 82%, ${theme.trimColor}44)`,
        }}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-3 top-[3px] z-20 h-px opacity-45"
        style={{
          background: `linear-gradient(90deg, transparent, ${theme.trimAccent} 25%, #ffffff 50%, ${theme.trimAccent} 75%, transparent)`,
        }}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-[2px]"
        style={{
          background: `linear-gradient(90deg, ${theme.trimColor}55, ${theme.trimColor}ee 20%, ${theme.trimAccent} 50%, ${theme.trimColor}ee 80%, ${theme.trimColor}55)`,
        }}
      />
      <span
        aria-hidden="true"
        className="honor-edge-gleam pointer-events-none absolute top-0 left-0 z-20 h-[2px] w-2/5"
        style={{
          background: `linear-gradient(90deg, transparent, #ffffff, ${theme.trimAccent}, transparent)`,
        }}
      />
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 z-20 h-full w-3.5"
        viewBox="0 0 14 80"
        preserveAspectRatio="none"
      >
        <line x1="2" y1="0" x2="2" y2="80" stroke={theme.trimAccent} strokeWidth="2" />
        <polygon points="2,30 8.5,40 2,50" fill={theme.trimAccent} />
        <polygon points="2,35 5.5,40 2,45" fill="#ffffff" />
      </svg>
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 z-20 h-full w-3.5 opacity-90"
        viewBox="0 0 14 80"
        preserveAspectRatio="none"
      >
        <line x1="12" y1="0" x2="12" y2="80" stroke={theme.trimColor} strokeWidth="1.5" />
        <polygon points="12,32 6.5,40 12,48" fill={theme.trimAccent} />
      </svg>
    </>
  )
}

const ROMANS: Record<HonorStage, string> = {
  1: 'I',
  2: 'II',
  3: 'III',
  4: 'IV',
  5: 'V',
}

function PodiumTag({ podium }: { podium: PodiumHonor }) {
  const { t } = useTranslation()

  if (podium.kind === 'top1') {
    const roman = podium.count > 5 ? `${podium.count}×` : ROMANS[podium.stage]
    const label =
      podium.count === 1
        ? t('rankings.honorTop1Single', { roman })
        : t('rankings.honorTop1Consecutive', { roman, count: podium.count })

    return (
      <span
        data-honor-kind="top1"
        data-honor-stage={podium.stage}
        className="font-serif-crest inline-flex max-w-full items-center gap-1.5 rounded-[3px] px-2.5 py-0.5 text-[11px] font-bold leading-tight tracking-[0.1em] uppercase"
        style={{
          background: 'linear-gradient(180deg, rgba(24, 14, 42, 0.92), rgba(10, 7, 20, 0.92))',
          border: '1px solid rgba(216, 196, 255, 0.85)',
          color: '#ffffff',
          boxShadow: '0 0 10px rgba(167, 139, 250, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.28)',
        }}
      >
        <svg className="h-3 w-3 shrink-0" viewBox="0 0 14 14" aria-hidden="true">
          <polygon points="7,0.5 13,7 7,13.5 1,7" fill="#c4b5fd" stroke="#ffffff" strokeWidth="0.9" />
          <polygon points="7,3.5 10,7 7,10.5 4,7" fill="#ffffff" />
        </svg>
        <span className="truncate">{label}</span>
      </span>
    )
  }

  if (podium.kind === 'top2') {
    return (
      <span
        data-honor-kind="top2"
        className="font-serif-crest inline-flex max-w-full items-center gap-1.5 rounded-[3px] px-2 py-0.5 text-[11px] leading-tight tracking-[0.08em] uppercase"
        style={{
          background: 'rgba(12, 12, 18, 0.82)',
          border: '1px solid rgba(200, 170, 110, 0.68)',
          color: '#e6d3a7',
          boxShadow: 'inset 0 1px 0 rgba(246, 231, 194, 0.15)',
        }}
      >
        <svg className="h-2.5 w-2.5 shrink-0" viewBox="0 0 12 12" aria-hidden="true">
          <polygon points="6,0.5 11,6 6,11.5 1,6" fill="#c8aa6e" stroke="#f5e6c4" strokeWidth="0.7" />
        </svg>
        <span className="truncate">{t('rankings.honorTop2')}</span>
      </span>
    )
  }

  return (
    <span
      data-honor-kind="top3"
      className="font-serif-crest inline-flex max-w-full items-center rounded-[2px] px-1.5 py-0.5 text-[11px] leading-tight tracking-[0.08em] uppercase"
      style={{
        background: 'rgba(12, 17, 26, 0.75)',
        border: '1px solid rgba(132, 174, 204, 0.45)',
        color: '#bdd4e6',
      }}
    >
      <span className="truncate">{t('rankings.honorTop3')}</span>
    </span>
  )
}

function StreakTag({ streak }: { streak: StreakHonor }) {
  const { t } = useTranslation()
  const s = streak.stage
  const border =
    s >= 4
      ? 'rgba(234, 118, 42, 0.78)'
      : s >= 3
        ? 'rgba(214, 128, 56, 0.65)'
        : 'rgba(176, 112, 54, 0.50)'
  const text = s >= 5 ? '#ffedd5' : s >= 3 ? '#f7d8b4' : '#e5c49c'
  const dot = s >= 4 ? '#f97316' : s >= 2 ? '#d97706' : '#b45309'
  const label =
    s >= 5
      ? t('rankings.honorStreakGodlike', { count: streak.count })
      : s === 4
        ? t('rankings.honorStreakUnstoppable', { count: streak.count })
        : t('rankings.honorStreak', { count: streak.count })

  return (
    <span
      data-honor-kind="streak"
      data-honor-stage={streak.stage}
      className="font-serif-crest inline-flex max-w-full items-center gap-1.5 rounded-[3px] px-2 py-0.5 text-[11px] leading-tight tracking-[0.09em] uppercase"
      style={{
        background: 'rgba(12, 8, 9, 0.80)',
        border: `1px solid ${border}`,
        color: text,
        boxShadow: 'inset 0 1px 0 rgba(255, 220, 180, 0.14)',
      }}
    >
      <svg className="h-2.5 w-2.5 shrink-0" viewBox="0 0 12 12" aria-hidden="true">
        <polygon points="6,0.5 11,6 6,11.5 1,6" fill={dot} stroke="#fef3c7" strokeWidth="0.8" />
      </svg>
      <span className="truncate">{label}</span>
    </span>
  )
}

function BettingTag({ betting }: { betting: BettingHonor }) {
  const { t } = useTranslation()
  const s = betting.stage
  const label =
    betting.count <= 1
      ? t('rankings.honorBetKingSingle')
      : t('rankings.honorBetKingConsecutive', { count: betting.count })
  const border =
    s >= 5
      ? '#fef08a'
      : s >= 4
        ? 'rgba(253, 224, 71, 0.90)'
        : s >= 3
          ? 'rgba(250, 204, 21, 0.78)'
          : s >= 2
            ? 'rgba(110, 231, 183, 0.78)'
            : 'rgba(52, 211, 153, 0.65)'
  const background =
    s >= 5
      ? 'linear-gradient(90deg, rgba(6, 64, 46, 0.98), rgba(88, 58, 6, 0.95))'
      : s >= 3
        ? 'linear-gradient(90deg, rgba(6, 46, 35, 0.95), rgba(52, 36, 6, 0.92))'
        : 'rgba(4, 32, 26, 0.92)'
  const color = s >= 5 ? '#ffffff' : s >= 4 ? '#fef9c3' : s >= 3 ? '#fef08a' : s >= 2 ? '#d1fae5' : '#a7f3d0'
  const gemFill = s >= 3 ? '#fde047' : '#34d399'

  return (
    <span
      data-honor-kind="betting"
      data-honor-stage={betting.stage}
      className="font-serif-crest inline-flex max-w-full items-center gap-1.5 rounded-[3px] px-2 py-0.5 text-[11px] font-bold leading-tight tracking-[0.09em] uppercase"
      style={{
        background,
        border: `1px solid ${border}`,
        color,
        boxShadow:
          s >= 4
            ? '0 0 12px rgba(250, 204, 21, 0.35), inset 0 1px 0 rgba(254, 249, 195, 0.3)'
            : 'inset 0 1px 0 rgba(167, 243, 208, 0.18)',
      }}
    >
      <svg className="h-2.5 w-2.5 shrink-0" viewBox="0 0 12 12" aria-hidden="true">
        <polygon points="6,0.5 11,6 6,11.5 1,6" fill={gemFill} stroke="#fef9c3" strokeWidth="0.8" />
      </svg>
      <span className="truncate">{label}</span>
    </span>
  )
}

export function BettingKingEmblem({
  stage,
  className = 'h-9 w-9',
}: {
  stage: HonorStage
  className?: string
}) {
  const uid = useId().replace(/:/g, '')
  const rim = stage >= 3 ? '#fde047' : '#6ee7b7'
  const core = stage >= 4 ? '#fef9c3' : '#34d399'
  const dark = '#062620'

  return (
    <span className={`relative inline-flex shrink-0 items-center justify-center ${className}`}>
      <svg className="h-full w-full drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]" viewBox="0 0 48 48" aria-hidden="true">
        <defs>
          <linearGradient id={`jg-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fef9c3" />
            <stop offset="45%" stopColor={rim} />
            <stop offset="100%" stopColor="#059669" />
          </linearGradient>
        </defs>
        {stage >= 4 ? (
          <path
            d="M24 2 L31 11 L43 9 L38 20 L46 24 L38 28 L43 39 L31 37 L24 46 L17 37 L5 39 L10 28 L2 24 L10 20 L5 9 L17 11 Z"
            fill="none"
            stroke={rim}
            strokeWidth="1.3"
            opacity={stage === 5 ? 0.95 : 0.6}
          />
        ) : null}
        <polygon
          points="24,5 41,17 35,39 13,39 7,17"
          fill={dark}
          stroke={`url(#jg-${uid})`}
          strokeWidth={stage >= 3 ? 2.4 : 1.8}
        />
        <polygon points="24,11 35,24 24,37 13,24" fill={`url(#jg-${uid})`} opacity="0.92" />
        <polygon points="24,16 30,24 24,32 18,24" fill={dark} stroke={core} strokeWidth="1.2" />
        <circle cx="24" cy="24" r={stage >= 4 ? 3.2 : 2.3} fill={core} />
        {stage >= 3 ? (
          <path
            d="M16 11 L24 4 L32 11"
            fill="none"
            stroke="#fef08a"
            strokeWidth="2"
            strokeLinecap="round"
          />
        ) : null}
      </svg>
    </span>
  )
}

function GiantSlayerTag({ giantSlayer }: { giantSlayer: GiantSlayerHonor }) {
  const { t } = useTranslation()
  const s = giantSlayer.stage
  const key = `rankings.honorGiantSlayer${s}` as const
  const label = t(key, { count: giantSlayer.kills })
  const border =
    s >= 5
      ? 'rgba(254, 202, 202, 0.85)'
      : s >= 4
        ? 'rgba(248, 113, 113, 0.78)'
        : s >= 3
          ? 'rgba(220, 38, 38, 0.68)'
          : s >= 2
            ? 'rgba(185, 28, 28, 0.56)'
            : 'rgba(148, 163, 184, 0.45)'
  const background =
    s >= 5
      ? 'linear-gradient(90deg, rgba(56, 12, 15, 0.96), rgba(15, 16, 20, 0.96))'
      : s >= 4
        ? 'linear-gradient(90deg, rgba(42, 12, 15, 0.95), rgba(13, 15, 19, 0.95))'
        : s >= 3
          ? 'linear-gradient(90deg, rgba(28, 13, 15, 0.93), rgba(13, 15, 19, 0.93))'
          : 'rgba(15, 17, 22, 0.90)'
  const color = s >= 5 ? '#ffffff' : s >= 4 ? '#fee2e2' : s >= 3 ? '#fecaca' : s >= 2 ? '#e2e8f0' : '#cbd5e1'

  return (
    <span
      data-honor-kind="giant-slayer"
      data-honor-stage={s}
      className="font-serif-crest inline-flex max-w-full items-center gap-1.5 rounded-[3px] px-2 py-0.5 text-[11px] font-bold leading-tight tracking-[0.09em] whitespace-nowrap uppercase"
      style={{
        background,
        border: `1px solid ${border}`,
        color,
        boxShadow:
          s >= 4
            ? '0 0 14px rgba(220, 38, 38, 0.42), inset 0 1px 0 rgba(254, 202, 202, 0.22)'
            : 'inset 0 1px 0 rgba(203, 213, 225, 0.14)',
      }}
    >
      <svg
        className="h-3 w-3 shrink-0"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M5 21L17 4" />
        <path d="M17 4C11.5 3 6.2 5.2 3.5 9.8C8.4 7.6 12.8 7.8 15.8 9.2" />
      </svg>
      <span className="truncate">{label}</span>
    </span>
  )
}

export function ExclusiveHonorTags({ entry }: { entry: PlayerHonorEntry }) {
  return (
    <>
      {entry.podium ? <PodiumTag podium={entry.podium} /> : null}
      {entry.giantSlayer ? <GiantSlayerTag giantSlayer={entry.giantSlayer} /> : null}
      {entry.streak ? <StreakTag streak={entry.streak} /> : null}
      {entry.betting ? <BettingTag betting={entry.betting} /> : null}
    </>
  )
}

/**
 * Forged dark-fantasy rank medallion for standard/non-ranked leagues
 * and placement rows, scaled by podium prestige.
 */
export function ExclusiveRankMedallion({
  rank,
  label,
  entry,
}: {
  rank: number | null
  label?: string
  entry: PlayerHonorEntry
}) {
  const theme = getExclusiveHonorTheme(entry)
  const isSupreme = theme.frameLevel === 'supreme'
  const isQuiet = theme.frameLevel === 'quiet'
  const sizeClass = isSupreme ? 'h-10 w-10' : isQuiet ? 'h-8 w-8' : 'h-9 w-9'

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center ${sizeClass} ${theme.crestClass}`}
      style={theme.crestStyle}
    >
      <svg className={sizeClass} viewBox="0 0 40 42" aria-hidden="true">
        <path
          d="M20 2L36 10L33 29L20 39L7 29L4 10Z"
          fill="#101c36"
          stroke={theme.trimColor}
          strokeWidth={isSupreme ? '2.4' : '1.9'}
          strokeLinejoin="round"
        />
        {!isQuiet && (
          <path
            d="M20 5.5L32.5 12L30 27.5L20 35.5L10 27.5L7.5 12Z"
            fill="none"
            stroke={theme.trimAccent}
            strokeWidth={isSupreme ? '1.1' : '0.85'}
            strokeOpacity={isSupreme ? '0.9' : '0.65'}
            strokeLinejoin="round"
          />
        )}
      </svg>
      <span
        className={`font-serif-crest absolute font-bold ${isSupreme ? 'text-sm text-white' : 'text-xs text-[#f4ecdc]'}`}
      >
        {label ?? rank ?? '—'}
      </span>
    </span>
  )
}
