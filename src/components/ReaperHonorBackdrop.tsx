import { useEffect, useRef, useState, type RefObject } from 'react'
import reaperArtUrl from '../assets/reaper-giant-slayer.jpg'
import type { SideHonorSummary } from '../hooks/useMatchPlayerMeta'
import type { HonorStage } from '../lib/rankingHonors'

const VERTEX_SHADER_SRC = `
attribute vec2 aPos;
void main() {
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`

const SHARED_REAPER_GLSL = `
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
    p = rot * p * 2.04 + vec2(13.7, 29.1);
    a *= 0.49;
  }
  return v;
}

float ridgedFbm(vec2 p) {
  float v = 0.0;
  float a = 0.54;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 3; i++) {
    float n = 1.0 - abs(noise(p) * 2.0 - 1.0);
    v += a * n * n;
    p = rot * p * 2.08 + vec2(7.3, 19.4);
    a *= 0.48;
  }
  return v;
}

vec2 ashParticles(vec2 uv, float asp, float t, float tierNorm, vec2 bladeCenter) {
  vec2 p = vec2(uv.x * asp, uv.y);
  float ash = 0.0;
  float embers = 0.0;

  for (float layer = 0.0; layer < 2.0; layer++) {
    float sc = mix(6.5, 11.5, layer);
    float spd = mix(0.22, 0.42, layer) * (0.75 + 0.55 * tierNorm);
    vec2 q = p * sc + vec2(-t * spd, -t * spd * 0.28 + sin(p.x * 2.4 + t * 0.7) * 0.22);
    vec2 id = floor(q);
    vec2 f = fract(q) - 0.5;
    float h1 = hash(id + layer * 41.3);
    float h2 = hash(id + layer * 89.7);
    float h3 = hash(id + layer * 13.9);
    float density = mix(0.62, 0.30, tierNorm);
    if (h1 > density) {
      vec2 jitter = (vec2(h2, h3) - 0.5) * 0.58;
      jitter.y += sin(t * (1.2 + h1 * 1.5) + h2 * 6.28) * 0.08;
      vec2 d = f - jitter;
      float ang = h3 * 6.28 + t * (0.6 + h1);
      mat2 rot = mat2(cos(ang), -sin(ang), sin(ang), cos(ang));
      d = rot * d;
      float r = length(vec2(d.x * 1.65, d.y * 0.9));
      float sz = mix(0.055, 0.036, layer);
      float flake = smoothstep(sz, sz * 0.15, r) * (0.35 + 0.65 * h2);
      float nearBlade = smoothstep(0.62, 0.08, length(uv - bladeCenter));
      if (h3 > (0.86 - tierNorm * 0.14) && nearBlade > 0.12) {
        embers += flake * nearBlade * 1.45;
      } else {
        ash += flake * mix(0.55, 0.32, layer);
      }
    }
  }
  return vec2(ash, embers);
}

// Renders the faithful monochrome silver-ash Grim Reaper with GPU cloth-wind,
// sub-pixel blood-crimson scythe edge gleam, and progressive glowing red eyes.
vec3 renderReaperScene(
  sampler2D tex,
  vec2 uv,
  float asp,
  float t,
  float stage,
  float flipX,
  float vMin,
  float vMax,
  float anchorX,
  float textCalmMode
) {
  float sx = uv.x;
  float sy = 1.0 - uv.y;
  float tierNorm = clamp((stage - 1.0) / 4.0, 0.0, 1.0);
  float fx = (flipX > 0.5) ? (1.0 - sx) : sx;

  // 1. Continuous volumetric monochrome silver-ash background smoke
  vec2 smokeP = vec2(sx * asp * 0.85, sy * 1.15);
  float windSpd = 0.065 + tierNorm * 0.055;
  vec2 warp = vec2(
    fbm(smokeP * 1.45 + vec2(-t * windSpd * 1.1, t * 0.025)),
    fbm(smokeP * 1.45 + vec2(4.2 - t * windSpd * 0.8, -t * 0.032))
  );
  float s1 = fbm(smokeP * 1.9 + warp * 1.05 + vec2(-t * windSpd * 1.5, t * 0.02));
  float s2 = fbm(smokeP * 3.4 - warp * 0.75 + vec2(-t * windSpd * 2.1, -t * 0.04));
  float bgCloud = clamp(s1 * 0.68 + s2 * 0.38, 0.0, 1.0);

  float smokeLight = mix(0.24, 0.96, tierNorm);
  float textCalm = (textCalmMode < 0.5)
    ? smoothstep(-0.08, 0.58, sx)
    : ((flipX > 0.5) ? smoothstep(0.62, 0.16, sx) : smoothstep(0.38, 0.84, sx));
  float cloudLum = pow(bgCloud, mix(1.65, 1.15, tierNorm)) * (0.28 + 0.72 * textCalm) * smokeLight;
  vec3 bgCol = mix(
    vec3(0.026, 0.028, 0.033),
    vec3(0.42, 0.44, 0.49),
    clamp(cloudLum * 1.32, 0.0, 1.0)
  );
  float cloudHighlight = smoothstep(0.52, 0.86, bgCloud) * (0.25 + 0.75 * textCalm) * mix(0.06, 0.46, tierNorm);
  bgCol += vec3(0.38, 0.40, 0.45) * cloudHighlight;

  // 2. Aspect-preserving UV mapping of the 16:9 Reaper artwork
  float texAsp = 16.0 / 9.0;
  float vSpan = vMax - vMin;
  float texV = vMin + sy * vSpan;
  float uPerX = (asp * vSpan) / texAsp;
  float texU = 0.722 + (fx - anchorX) * uPerX;

  // 3. GPU-driven living motion (subtle breathing + tattered cloak wind-flow)
  float breathe = sin(t * (1.10 + tierNorm * 0.25)) * (0.0032 + tierNorm * 0.0022);
  float bodyMask = smoothstep(0.05, 0.35, texV) * smoothstep(0.45, 0.62, texU);
  float skullDist = length(vec2((texU - 0.722) * 1.45, texV - 0.295));
  float skullLock = smoothstep(0.08, 0.17, skullDist);

  float rightTatters = smoothstep(0.75, 0.87, texU) * smoothstep(0.36, 0.54, texV);
  float lowerRobe = smoothstep(0.48, 0.58, texU) * smoothstep(0.84, 0.68, texU) * smoothstep(0.56, 0.76, texV);
  float hoodEdge = smoothstep(0.10, 0.22, skullDist) * smoothstep(0.48, 0.26, skullDist) * smoothstep(0.50, 0.16, texV);
  float clothMask = clamp(rightTatters + lowerRobe * 0.65 + hoodEdge * 0.22, 0.0, 1.0) * skullLock;

  float windWave1 = sin(texV * 24.0 - t * (2.2 + tierNorm * 1.1) + texU * 11.0);
  float windWave2 = fbm(vec2(texU * 8.0 - t * 0.75, texV * 9.0 + t * 0.25)) - 0.5;
  float windAmp = (0.0045 + tierNorm * 0.0065) * clothMask;

  vec2 sampleUV = vec2(
    texU + (windWave1 * 0.55 + windWave2 * 1.15) * windAmp,
    texV - breathe * bodyMask + windWave2 * windAmp * 0.45
  );

  float inBounds =
    smoothstep(0.02, 0.34, sampleUV.x) *
    smoothstep(1.00, 0.96, sampleUV.x) *
    smoothstep(-0.01, 0.02, sampleUV.y) *
    smoothstep(1.01, 0.97, sampleUV.y);

  vec3 texCol = vec3(0.0);
  if (inBounds > 0.001) {
    texCol = texture2D(tex, clamp(sampleUV, 0.001, 0.999)).rgb;
  }

  // 4. Living mist motion inside the artwork + cold lunar rim on scythe spine
  float lum = dot(texCol, vec3(0.299, 0.587, 0.114));
  float rawRed = max(0.0, texCol.r - max(texCol.g, texCol.b));
  float redMask = smoothstep(0.016, 0.085, rawRed);
  vec3 monoTex = vec3(lum * 0.96, lum * 0.98, lum * 1.02);
  texCol = mix(monoTex, texCol, mix(0.22, 1.0, smoothstep(0.0, 0.55, tierNorm)));

  float mistArea = smoothstep(0.14, 0.44, lum) * (1.0 - redMask) * smoothstep(0.09, 0.20, skullDist);
  float movingMist = (s2 - 0.5) * 0.28 * (0.35 + 0.65 * tierNorm);
  texCol += vec3(0.88, 0.91, 0.96) * movingMist * mistArea;

  float presence = mix(0.46, 1.12, tierNorm);
  float reaperMask = inBounds * mix(0.66, 1.0, tierNorm);
  float haloDist = length(vec2((sampleUV.x - 0.72) * 1.35, (sampleUV.y - 0.24) * 1.65));
  float mistHalo = exp(-haloDist * 3.8) * mistArea * smoothstep(0.22, 1.0, tierNorm) * 0.42;

  float sBlade = (sampleUV.x - 0.55) / 0.39;
  float bladeSpineArc = 0.082 + 0.365 * pow(clamp((sampleUV.x - 0.58) / 0.34, 0.0, 1.0), 2.0)
                        - 0.235 * clamp((sampleUV.x - 0.58) / 0.34, 0.0, 1.0);
  float onBladeX = smoothstep(-0.02, 0.06, sBlade) * smoothstep(1.04, 0.94, sBlade);
  float spineDist = abs(sampleUV.y - (bladeSpineArc + 0.022));
  float lunarSweep = exp(-pow((sBlade - fract(t * 0.14 + 0.35)) * 4.5, 2.0));
  float steelRim = exp(-spineDist * 65.0) * onBladeX * smoothstep(0.14, 0.42, lum) * (0.18 + 0.55 * lunarSweep) * (0.25 + 0.75 * tierNorm);

  vec3 artShaded = texCol * presence + vec3(0.78, 0.82, 0.88) * (steelRim * 0.46 + mistHalo);
  vec3 col = mix(bgCol, artShaded, reaperMask);
  float seamSoft = smoothstep(0.56, 0.24, sampleUV.x) * inBounds;
  col = mix(col, max(col, bgCol * 1.08), seamSoft * 0.45);

  // 5. Surgical blood-crimson scythe edge pulse, under-blade blood smoke & ribcage veins
  float bladeZone = smoothstep(0.38, 0.28, sampleUV.y) * smoothstep(0.53, 0.59, sampleUV.x) * smoothstep(0.97, 0.91, sampleUV.x);
  float ribZone = smoothstep(0.45, 0.54, sampleUV.y) * smoothstep(0.90, 0.82, sampleUV.y)
                * smoothstep(0.64, 0.70, sampleUV.x) * smoothstep(0.84, 0.78, sampleUV.x);

  float bladeRed = redMask * bladeZone * inBounds;
  float ribRed = redMask * ribZone * inBounds;
  float smolderWave = 0.58 + 0.42 * sin(t * (1.7 + tierNorm * 1.0) - sBlade * 4.8);
  float glintCycle = fract(t * (0.19 + tierNorm * 0.13));
  float glintPos = glintCycle * 1.38 - 0.15;
  float bladeGlint = exp(-pow((sBlade - glintPos) * (8.0 - tierNorm * 1.5), 2.0)) * smoothstep(0.0, 0.10, glintCycle) * smoothstep(1.0, 0.72, glintCycle);

  float edgeGain = mix(0.06, 1.85, pow(tierNorm, 1.15));
  vec3 bloodGlow = vec3(0.92, 0.08, 0.07) * bladeRed * (0.48 + 0.52 * smolderWave) * edgeGain;
  bloodGlow += vec3(1.0, 0.42, 0.30) * bladeRed * bladeGlint * mix(0.08, 1.80, pow(tierNorm, 1.2));

  float ribPulse = pow(0.5 + 0.5 * sin(t * 1.55 - sampleUV.y * 4.0), 2.4);
  bloodGlow += vec3(0.86, 0.10, 0.08) * ribRed * (0.30 + 0.85 * ribPulse) * smoothstep(0.20, 1.0, tierNorm) * 1.45;

  float bladeEdgeV = 0.145 - 0.235 * clamp(sBlade, 0.0, 1.0) + 0.365 * pow(clamp(sBlade, 0.0, 1.0), 2.0);
  float dv = sampleUV.y - bladeEdgeV;
  float underBlade = smoothstep(-0.008, 0.012, dv) * smoothstep(0.095 + tierNorm * 0.055, 0.008, dv) * onBladeX * inBounds;
  float bSmokeN = fbm(vec2(sampleUV.x * 16.0 - t * 0.55, sampleUV.y * 18.0 - t * 0.85));
  float bWisp = smoothstep(0.40, 0.80, bSmokeN) * underBlade * (0.45 + 0.55 * smolderWave + 0.5 * bladeGlint);
  bloodGlow += vec3(0.62, 0.05, 0.05) * bWisp * smoothstep(0.10, 1.0, tierNorm) * 0.95;

  float razorCurve = exp(-abs(dv) * 195.0) * onBladeX * inBounds * (0.28 + 0.72 * bladeGlint) * smoothstep(0.45, 1.0, tierNorm);
  bloodGlow += vec3(1.0, 0.44, 0.34) * razorCurve * 0.72;

  // 6. Progressive glowing red eyes locked sub-pixel to both hollow skull sockets
  vec2 eyeL = vec2(0.713, 0.285);
  vec2 eyeR = vec2(0.742, 0.285);
  vec2 dL = (sampleUV - eyeL) * vec2(texAsp, 1.0);
  vec2 dR = (sampleUV - eyeR) * vec2(texAsp, 1.0);
  float rL = length(vec2(dL.x * 0.88, dL.y * 1.18));
  float rR = length(vec2(dR.x * 0.88, dR.y * 1.18));

  float socketCavity = smoothstep(0.16, 0.025, lum);
  float eyeBreath = 0.82 + 0.18 * sin(t * (2.1 + tierNorm * 1.2)) + 0.24 * bladeGlint * smoothstep(0.35, 1.0, tierNorm);

  float coreRadius = mix(0.0055, 0.0095, tierNorm);
  float eyeCores = (exp(-pow(rL / coreRadius, 2.0)) + exp(-pow(rR / coreRadius, 2.0))) * (0.35 + 0.65 * socketCavity);
  float auraRadius = mix(0.011, 0.023, tierNorm);
  float eyeAuras = exp(-pow(rL / auraRadius, 2.0)) + exp(-pow(rR / auraRadius, 2.0));

  float bounceRadius = mix(0.022, 0.048, tierNorm);
  float bounce = (exp(-pow(length(dL) / bounceRadius, 2.0)) + exp(-pow(length(dR) / bounceRadius, 2.0)))
               * smoothstep(0.03, 0.24, lum) * smoothstep(0.25, 1.0, tierNorm);

  vec2 wL = dL - vec2(0.004, -0.014);
  vec2 wR = dR - vec2(0.006, -0.014);
  float trailMaskL = smoothstep(0.006, -0.008, dL.y) * exp(-pow(wL.x / 0.016, 2.0)) * exp(-pow(wL.y / 0.024, 2.0));
  float trailMaskR = smoothstep(0.006, -0.008, dR.y) * exp(-pow(wR.x / 0.016, 2.0)) * exp(-pow(wR.y / 0.024, 2.0));
  float eyeWispN = fbm(vec2(sampleUV.x * 55.0 - t * 1.4, sampleUV.y * 55.0 + t * 2.2));
  float eyeWisps = (trailMaskL + trailMaskR) * smoothstep(0.38, 0.78, eyeWispN) * smoothstep(0.50, 1.0, tierNorm);

  float eyeGain = mix(0.22, 2.45, pow(tierNorm, 1.25)) * eyeBreath * inBounds;
  vec3 eyeCol = vec3(0.95, 0.06, 0.05) * eyeAuras * eyeGain * mix(0.28, 0.85, tierNorm);
  eyeCol += vec3(1.0, 0.16, 0.10) * eyeCores * eyeGain * 1.35;
  float hotPupil = (exp(-pow(rL / 0.0038, 2.0)) + exp(-pow(rR / 0.0038, 2.0))) * smoothstep(0.45, 1.0, tierNorm);
  eyeCol += vec3(1.0, 0.78, 0.68) * hotPupil * eyeBreath * 1.35 * inBounds;
  eyeCol += vec3(0.75, 0.07, 0.06) * bounce * 0.62 * eyeBreath * inBounds;
  eyeCol += vec3(0.95, 0.10, 0.08) * eyeWisps * 1.05 * eyeBreath * inBounds;
  col += bloodGlow + eyeCol;

  // 7. Foreground parallax silver-ash mist veils passing in front of Death
  vec2 fgP = vec2(sx * asp * 1.15 - t * (0.11 + tierNorm * 0.09), sy * 2.15 + t * 0.025);
  float fgFog = fbm(fgP + vec2(fbm(fgP * 1.4 + t * 0.06) * 0.7, 0.0));
  float floorBand = smoothstep(0.22, 0.96, sy);
  float fgVeil = smoothstep(0.45, 0.85, fgFog) * floorBand * mix(0.08, 0.30, tierNorm);
  col = mix(col, vec3(0.48, 0.51, 0.57), fgVeil);

  // 8. Fine drifting monochrome ash flakes & sparse blade-edge micro-embers
  vec2 bladeCenterScreen = vec2((flipX > 0.5) ? (1.0 - anchorX) : anchorX, 0.72);
  vec2 parts = ashParticles(uv, asp, t, tierNorm, bladeCenterScreen);
  col += vec3(0.76, 0.79, 0.84) * parts.x * mix(0.18, 0.74, tierNorm);
  col += vec3(1.0, 0.24, 0.18) * parts.y * smoothstep(0.15, 1.0, tierNorm) * 1.25;

  return col;
}
`

const ROW_HERO_FRAGMENT_SRC = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
  precision highp float;
#else
  precision mediump float;
#endif

uniform sampler2D uTex;
uniform vec2  uRes;
uniform float uTime;
uniform float uStage;
uniform float uHeroMode; // 0 = ranking row, 1 = tall profile hero

${SHARED_REAPER_GLSL}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float asp = uRes.x / max(uRes.y, 1.0);
  float vMin = mix(0.015, 0.0, uHeroMode);
  float vMax = mix(0.615, 0.94, uHeroMode);
  float anchorX = mix(0.748, 0.742, uHeroMode);

  vec3 col = renderReaperScene(uTex, uv, asp, uTime, uStage, 0.0, vMin, vMax, anchorX, 0.0);

  // Soft smoky readability vignette behind player name/badge on left side
  float leftRead = smoothstep(0.52, 0.0, uv.x);
  col = mix(col, col * 0.56 + vec3(0.025, 0.028, 0.033), leftRead * 0.62);

  col = col / (1.0 + col * 0.18);
  col = pow(max(col, 0.0), vec3(0.97));
  gl_FragColor = vec4(col, 1.0);
}
`

const MATCH_REAPER_FRAGMENT_SRC = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
  precision highp float;
#else
  precision mediump float;
#endif

uniform sampler2D uTex;
uniform vec2  uRes;
uniform float uTime;
uniform float uReaperSide;   // 0 = left side (mirrored facing VS), 1 = right side (facing left toward VS)
uniform float uReaperStage;  // 1.0 .. 5.0
uniform float uOppTopMode;   // opposing side podium top mode: 0 none, 1 Top1, 2 Top2, 3 Top3
uniform float uOppBotMode;   // opposing side podium bottom mode
uniform float uOppStage;     // opposing Top1 stage
uniform float uOppFire;      // opposing win streak fire stage
uniform float uSameFire;     // win streak fire on the Reaper's own side (if overlapped)

${SHARED_REAPER_GLSL}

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

vec3 renderOppPodium(vec2 p, float asp, float t, vec2 center, float mode, float stage, float mask) {
  if (mode < 0.5 || mask <= 0.001) return vec3(0.0);
  vec3 outCol = vec3(0.0);
  vec2 cPos = vec2(center.x * asp, center.y);
  vec2 rel = p - cPos;
  float dist = length(vec2(rel.x * 0.72, rel.y * 1.05));

  if (mode < 1.5) {
    float k = clamp((stage - 1.0) / 4.0, 0.0, 1.0);
    vec2 wq = vec2(
      fbm(p * vec2(1.6, 2.0) + vec2(-t * 0.30, -t * 0.14)),
      fbm(p * vec2(1.6, 2.0) + vec2(3.7, 6.1) + vec2(t * 0.18, t * 0.20))
    );
    float cloud = fbm(p * vec2(2.0, 2.2) + (1.15 + k * 0.65) * wq + vec2(-t * 0.36, 0.0));
    float storm = smoothstep(0.34 - k * 0.12, 0.80, cloud) * (exp(-dist * 0.85) + 0.32 + k * 0.28) * mask * (0.45 + k * 0.65);
    outCol += mix(vec3(0.28, 0.09, 0.58), vec3(0.60, 0.32, 0.98), smoothstep(0.10, 0.62, storm)) * storm;
    float r1 = ridgedFbm(p * vec2(2.5, 3.0) + vec2(-t * 0.95, t * 0.26) + wq * 1.1);
    float bolt = pow(smoothstep(0.73 - k * 0.10, 0.95, r1), 3.2) * (exp(-dist * 0.85) + 0.25 + k * 0.30) * mask * (0.35 + k * 0.65);
    float pulse = 0.65 + 0.45 * pow(0.5 + 0.5 * sin(t * (3.8 + k * 2.4)), 1.7);
    outCol += vec3(0.60, 0.32, 0.98) * bolt * pulse * 1.25 + vec3(0.96, 0.91, 1.0) * pow(bolt, 1.4) * pulse * 1.7;
    outCol += vec3(0.95, 0.88, 1.0) * particleLayer(p, t, 8.5, 0.65 + k * 0.35, 0.08 + k * 0.14, 0.20) * mask * 0.85;
  } else if (mode < 2.5) {
    vec2 wq = vec2(fbm(p * 1.5 - t * 0.12), fbm(p * 1.5 + vec2(4.1, 2.8) + t * 0.09));
    float mist = fbm(p * 1.9 + 0.9 * wq - t * 0.14);
    float aeth = smoothstep(0.38, 0.82, mist) * (exp(-dist * 0.95) + 0.24) * mask * 0.60;
    outCol += mix(vec3(0.46, 0.32, 0.11), vec3(0.86, 0.69, 0.38), smoothstep(0.10, 0.52, aeth)) * aeth;
    outCol += vec3(0.99, 0.91, 0.72) * particleLayer(p, t, 8.5, 0.38, 0.10, -0.05) * mask * 0.70;
  } else {
    float mist = smoothstep(0.42, 0.84, fbm(p * 1.85 - vec2(t * 0.16, 0.0))) * (exp(-dist * 1.12) + 0.22) * mask * 0.54;
    outCol += mix(vec3(0.14, 0.28, 0.46), vec3(0.50, 0.74, 0.94), smoothstep(0.10, 0.58, mist)) * mist;
    outCol += vec3(0.88, 0.95, 1.00) * particleLayer(p + 1.9, t, 9.5, -0.14, 0.08, 0.18) * mask * 0.62;
  }
  return outCol;
}

vec3 renderSideFire(vec2 p, vec2 uv, float asp, float t, float centerX, float fireStage, float mask, float atten) {
  if (fireStage < 0.5 || mask <= 0.001) return vec3(0.0);
  vec2 cPos = vec2(centerX * asp, 0.38);
  vec2 rel = p - cPos;
  float dist = length(vec2(rel.x * 0.72, rel.y * 1.05));
  float k = clamp((fireStage - 1.0) / 4.0, 0.0, 1.0);
  float speed = 0.92 + k * 1.15;
  vec2 q = vec2(
    fbm(p * vec2(2.0, 1.8) + vec2(-t * 0.22, -t * speed)),
    fbm(p * vec2(2.0, 1.8) + vec2(4.9, 1.4) + vec2(t * 0.15, -t * speed * 1.2))
  );
  float turb = fbm(p * vec2(2.5, 2.1) + (1.0 + k * 0.65) * q + vec2(-t * 0.14, -t * speed * 1.4));
  float reach = mix(0.24 + k * 0.64, 0.18 + k * 0.44, atten);
  float baseFire = smoothstep(reach, 0.0, uv.y) * mask;
  float rawHeat = (exp(-dist * 1.45) * (0.50 + k * 0.72) * mask + baseFire * (0.35 + k * 0.88))
                * (0.30 + 1.52 * turb)
                - uv.y * (0.62 - k * 0.35 + atten * 0.12);
  float flicker = 0.93 + 0.07 * sin(t * (7.2 + k * 3.6) + p.x * 2.4);
  float heat = clamp(rawHeat * flicker, 0.0, 1.45);
  vec3 fc = blackbodyFire(heat, smoothstep(0.30, 1.0, k));
  return fc * smoothstep(0.08, 0.48, heat) * mix(0.88, 0.48, atten);
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float asp = uRes.x / max(uRes.y, 1.0);
  vec2 p = vec2(uv.x * asp, uv.y);
  float t = uTime;

  // flipX = 1.0 when Reaper is on LEFT (facing right toward VS), 0.0 when Reaper is on RIGHT (facing left toward VS)
  float flipX = 1.0 - uReaperSide;
  vec3 col = renderReaperScene(uTex, uv, asp, t, uReaperStage, flipX, 0.01, 0.76, 0.665, 1.0);

  // Subtle lower fire glow if the Reaper's side also has an active win streak
  if (uSameFire > 0.5) {
    float sameMask = (uReaperSide < 0.5) ? smoothstep(0.56, 0.14, uv.x) : smoothstep(0.44, 0.86, uv.x);
    col += renderSideFire(p, uv, asp, t, (uReaperSide < 0.5) ? 0.22 : 0.78, uSameFire, sameMask, 1.0);
  }

  // Opposing side transition across VS center
  float oppZone = (uReaperSide < 0.5) ? smoothstep(0.44, 0.62, uv.x) : smoothstep(0.56, 0.38, uv.x);
  bool hasOppHonor = uOppTopMode > 0.5 || uOppBotMode > 0.5 || uOppFire > 0.5;
  vec3 oppBase = mix(vec3(0.036, 0.044, 0.068), vec3(0.044, 0.052, 0.080), uv.y);

  if (hasOppHonor) {
    float oppIsRight = 1.0 - uReaperSide;
    float oppCenterX = (oppIsRight > 0.5) ? 0.80 : 0.20;
    vec3 oppCol = oppBase;
    bool hasSplit = uOppTopMode > 0.5 && uOppBotMode > 0.5 && abs(uOppTopMode - uOppBotMode) > 0.25;
    if (hasSplit) {
      float slope = (oppIsRight > 0.5) ? (uv.x - 0.78) * 0.55 : (0.22 - uv.x) * 0.55;
      float d = (uv.y - 0.48) - slope;
      oppCol += renderOppPodium(p, asp, t, vec2(oppCenterX, 0.70), uOppTopMode, uOppStage, smoothstep(0.010, 0.022, d));
      oppCol += renderOppPodium(p, asp, t, vec2(oppCenterX, 0.28), uOppBotMode, uOppStage, smoothstep(-0.010, -0.022, d));
      oppCol += vec3(0.75, 0.80, 0.90) * exp(-abs(d) * 140.0) * 0.24;
    } else {
      float singleMode = (uOppTopMode > 0.5) ? uOppTopMode : uOppBotMode;
      oppCol += renderOppPodium(p, asp, t, vec2(oppCenterX, 0.54), singleMode, uOppStage, 1.0);
    }
    oppCol += renderSideFire(p, uv, asp, t, oppCenterX, uOppFire, 1.0, (uOppTopMode > 0.5 || uOppBotMode > 0.5) ? 1.0 : 0.0);
    col = mix(col, oppCol, oppZone);

    // Subtle smoky clash rim right down the VS center
    float clashLine = exp(-pow((uv.x - 0.50) * 28.0, 2.0));
    vec3 oppTint = (uOppTopMode < 1.5 && uOppTopMode > 0.5) ? vec3(0.45, 0.28, 0.78) : vec3(0.68, 0.54, 0.30);
    col += mix(vec3(0.55, 0.12, 0.12), oppTint, 0.5) * clashLine * 0.20;
  } else {
    // Calm dark smoky slate on opposing side when unhonored
    col = mix(col, oppBase + col * 0.25, oppZone * 0.78);
  }

  float edgeDark = smoothstep(0.46, 0.0, uv.x) * 0.24 + smoothstep(0.54, 1.0, uv.x) * 0.22;
  col *= (1.0 - edgeDark);
  col = col / (1.0 + col * 0.18);
  col = pow(max(col, 0.0), vec3(0.97));
  gl_FragColor = vec4(col, 1.0);
}
`

let sharedReaperImg: HTMLImageElement | null = null
let sharedReaperPromise: Promise<HTMLImageElement> | null = null

function loadReaperImage(): Promise<HTMLImageElement> {
  if (sharedReaperImg && sharedReaperImg.complete && sharedReaperImg.naturalWidth > 0) {
    return Promise.resolve(sharedReaperImg)
  }
  if (!sharedReaperPromise) {
    sharedReaperPromise = new Promise((resolve, reject) => {
      const img = new Image()
      img.decoding = 'async'
      img.onload = () => {
        sharedReaperImg = img
        resolve(img)
      }
      img.onerror = (err) => {
        sharedReaperPromise = null
        reject(err)
      }
      img.src = reaperArtUrl
    })
  }
  return sharedReaperPromise
}

function createReaperTexture(gl: WebGLRenderingContext, img: HTMLImageElement): WebGLTexture | null {
  const tex = gl.createTexture()
  if (!tex) return null
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img)
  return tex
}

export function ReaperHonorBackdrop({
  stage,
  mode = 'row',
  containerRef,
}: {
  stage: HonorStage
  mode?: 'row' | 'hero'
  containerRef: RefObject<HTMLElement | null>
}) {
  const hostRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const host = hostRef.current
    const container = containerRef.current
    if (!host || !container) return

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
    const fs = compile(ctx.FRAGMENT_SHADER, ROW_HERO_FRAGMENT_SRC)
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

    const uTex = ctx.getUniformLocation(program, 'uTex')
    const uRes = ctx.getUniformLocation(program, 'uRes')
    const uTime = ctx.getUniformLocation(program, 'uTime')
    const uStage = ctx.getUniformLocation(program, 'uStage')
    const uHeroMode = ctx.getUniformLocation(program, 'uHeroMode')

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
    const mediaQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null
    let reduced = Boolean(mediaQuery?.matches)
    const startTs = performance.now()
    let rafId: number | null = null
    let disposed = false
    let texture: WebGLTexture | null = null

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
      if (disposed || ctx.isContextLost() || !texture) return
      const rect = container.getBoundingClientRect()
      const w = Math.max(2, Math.floor(rect.width * dpr))
      const h = Math.max(2, Math.floor(rect.height * dpr))
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
        ctx.viewport(0, 0, w, h)
      }
      const elapsed = reduced ? 2.4 : (ts - startTs) * 0.001 + 2.4
      ctx.activeTexture(ctx.TEXTURE0)
      ctx.bindTexture(ctx.TEXTURE_2D, texture)
      ctx.uniform1i(uTex, 0)
      ctx.uniform2f(uRes, w, h)
      ctx.uniform1f(uTime, elapsed)
      ctx.uniform1f(uStage, stage)
      ctx.uniform1f(uHeroMode, mode === 'hero' ? 1.0 : 0.0)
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
      } else if (!reduced && !disposed && rafId === null && texture) {
        rafId = requestAnimationFrame(drawFrame)
      }
    }
    mediaQuery?.addEventListener?.('change', handleMotionChange)

    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            if (reduced && texture) drawFrame(performance.now())
          })
        : null
    observer?.observe(container)

    loadReaperImage()
      .then((img) => {
        if (disposed || ctx.isContextLost()) return
        texture = createReaperTexture(ctx, img)
        if (!texture) return
        if (canvas.parentNode !== host) host.appendChild(canvas)
        drawFrame(performance.now())
      })
      .catch(() => {
        // Fallback CSS background stays cleanly visible if artwork fails to load.
      })

    return () => {
      disposed = true
      if (rafId !== null) cancelAnimationFrame(rafId)
      observer?.disconnect()
      mediaQuery?.removeEventListener?.('change', handleMotionChange)
      canvas.removeEventListener('webglcontextlost', handleContextLost)
      if (canvas.parentNode === host) host.removeChild(canvas)
      if (!ctx.isContextLost()) {
        if (texture) ctx.deleteTexture(texture)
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
  }, [containerRef, mode, stage])

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 h-full w-full"
    />
  )
}

export function ReaperMatchBackdrop({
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
  const reaperOnLeft = left.giantSlayerStage > 0
  const reaperStage = reaperOnLeft ? left.giantSlayerStage : right.giantSlayerStage
  const opp = reaperOnLeft ? right : left
  const sameFire = reaperOnLeft ? left.fireStage : right.fireStage

  useEffect(() => {
    const card = cardRef.current
    if (!reaperStage || !card || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0]
        if (entry) setVisible(entry.isIntersecting)
      },
      { rootMargin: '140px 0px' },
    )
    observer.observe(card)
    return () => observer.disconnect()
  }, [cardRef, reaperStage])

  useEffect(() => {
    const host = hostRef.current
    const card = cardRef.current
    if (!reaperStage || !visible || !host || !card) return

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
    const fs = compile(ctx.FRAGMENT_SHADER, MATCH_REAPER_FRAGMENT_SRC)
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

    const uTex = ctx.getUniformLocation(program, 'uTex')
    const uRes = ctx.getUniformLocation(program, 'uRes')
    const uTime = ctx.getUniformLocation(program, 'uTime')
    const uReaperSide = ctx.getUniformLocation(program, 'uReaperSide')
    const uReaperStage = ctx.getUniformLocation(program, 'uReaperStage')
    const uOppTopMode = ctx.getUniformLocation(program, 'uOppTopMode')
    const uOppBotMode = ctx.getUniformLocation(program, 'uOppBotMode')
    const uOppStage = ctx.getUniformLocation(program, 'uOppStage')
    const uOppFire = ctx.getUniformLocation(program, 'uOppFire')
    const uSameFire = ctx.getUniformLocation(program, 'uSameFire')

    const dpr = Math.min(window.devicePixelRatio || 1, 1.25)
    const mediaQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null
    let reduced = Boolean(mediaQuery?.matches)
    const startTs = performance.now()
    let rafId: number | null = null
    let disposed = false
    let texture: WebGLTexture | null = null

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
      if (disposed || ctx.isContextLost() || !texture) return
      const rect = card.getBoundingClientRect()
      const w = Math.max(2, Math.floor(rect.width * dpr))
      const h = Math.max(2, Math.floor(rect.height * dpr))
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
        ctx.viewport(0, 0, w, h)
      }
      const elapsed = reduced ? 2.4 : (ts - startTs) * 0.001 + 2.4
      ctx.activeTexture(ctx.TEXTURE0)
      ctx.bindTexture(ctx.TEXTURE_2D, texture)
      ctx.uniform1i(uTex, 0)
      ctx.uniform2f(uRes, w, h)
      ctx.uniform1f(uTime, elapsed)
      ctx.uniform1f(uReaperSide, reaperOnLeft ? 0.0 : 1.0)
      ctx.uniform1f(uReaperStage, reaperStage)
      ctx.uniform1f(uOppTopMode, opp.topPodiumMode)
      ctx.uniform1f(uOppBotMode, opp.bottomPodiumMode)
      ctx.uniform1f(uOppStage, opp.podiumStage)
      ctx.uniform1f(uOppFire, opp.fireStage)
      ctx.uniform1f(uSameFire, sameFire)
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
      } else if (!reduced && !disposed && rafId === null && texture) {
        rafId = requestAnimationFrame(drawFrame)
      }
    }
    mediaQuery?.addEventListener?.('change', handleMotionChange)

    loadReaperImage()
      .then((img) => {
        if (disposed || ctx.isContextLost()) return
        texture = createReaperTexture(ctx, img)
        if (!texture) return
        if (canvas.parentNode !== host) host.appendChild(canvas)
        drawFrame(performance.now())
      })
      .catch(() => {
        // Fallback CSS background stays cleanly visible if artwork fails to load.
      })

    return () => {
      disposed = true
      if (rafId !== null) cancelAnimationFrame(rafId)
      mediaQuery?.removeEventListener?.('change', handleMotionChange)
      canvas.removeEventListener('webglcontextlost', handleContextLost)
      if (canvas.parentNode === host) host.removeChild(canvas)
      if (!ctx.isContextLost()) {
        if (texture) ctx.deleteTexture(texture)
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
    cardRef,
    opp.bottomPodiumMode,
    opp.fireStage,
    opp.podiumStage,
    opp.topPodiumMode,
    reaperOnLeft,
    reaperStage,
    sameFire,
    visible,
  ])

  if (!reaperStage) return null

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 h-full w-full"
    />
  )
}
