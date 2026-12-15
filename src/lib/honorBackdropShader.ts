export const HONOR_VERTEX_SHADER = `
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

export const HONOR_FRAGMENT_SHADER = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
  precision highp float;
#else
  precision mediump float;
#endif

uniform sampler2D uTex;
uniform vec2  uRes;
uniform float uTime;
uniform float uStage;
uniform float uHeroMode;
uniform float uRole; // 0 Reaper, 1 King, 2 General, 3 Knight, 4 Oracle, 5 Frostbite, 6 Executioner
uniform float uPortraitFocus; // 0 uses default framing
uniform float uMatchSide; // 0 ranking/profile, -1 home, 1 away

${SHARED_REAPER_GLSL}

vec3 renderPortrait(vec2 uv, float aspect) {
  float level = (uStage - 1.0) * 0.25;
  float t = uTime;
  bool king = uRole == 1.0;
  bool general = uRole == 2.0;
  bool knight = uRole == 3.0;
  bool betting = uRole == 4.0;
  bool match = abs(uMatchSide) > 0.5;
  // Home (left half, uMatchSide = -1) stays unflipped so the character sits toward the center VS
  // and dark smoke sits behind Home player names on the left; Away (right half, +1) mirrors to face left.
  float x = uMatchSide > 0.5 ? 1.0 - uv.x : uv.x;
  float y = 1.0 - uv.y;
  vec3 tint = king ? vec3(1.0, 0.53, 0.09)
    : general ? vec3(1.0, 0.08, 0.03)
    : knight ? vec3(0.22, 0.67, 1.0)
    : vec3(0.035, 1.0, 0.49);
  vec2 eyes = king ? vec2(0.772, 0.176)
    : general ? vec2(0.706, 0.209)
    : knight ? vec2(0.768, 0.116)
    : vec2(0.735, 0.167);
  const float artAspect = 16.0 / 9.0;
  float heroAnchor = mix(0.55, 0.738, smoothstep(0.75, 1.45, aspect));
  float anchor = match ? 0.74 : mix(0.738, heroAnchor, uHeroMode);
  float span = match ? 0.78 : mix(0.63, 0.96, uHeroMode);
  float artY = -0.026 + y * span;
  if (uPortraitFocus > 0.0) {
    // Show the upper body of both figures within the two halves of the diagonal split.
    span = 1.35;
    artY = eyes.y + (y - uPortraitFocus) * span;
  }
  vec2 art = vec2(eyes.x + (x - anchor) * aspect * span / artAspect, artY);
  vec2 distanceToFace = (art - eyes) * vec2(artAspect, 1.0);
  // The face moves with the eye glow, while the cloth and surrounding mist drift farther.
  float flutter = smoothstep(0.12, 0.65, length(distanceToFace));
  art.y -= sin(t * 1.27) * (0.006 + 0.006 * level) * smoothstep(0.0, 0.38, art.y);
  art.x += sin(art.y * 23.0 - t * 2.4) * (0.002 + 0.004 * level) * flutter;
  float bounds = smoothstep(0.0, 0.22, art.x) * smoothstep(1.0, 0.96, art.x)
    * smoothstep(-0.01, 0.02, art.y) * smoothstep(1.005, 0.97, art.y);

  vec2 smokePoint = vec2(x * aspect * 0.83, y * 2.0);
  float drift = 0.08 + 0.13 * level;
  float warp = fbm(smokePoint * 1.4 + vec2(-t * drift, t * 0.04));
  float ash = fbm(smokePoint + vec2(warp * 1.25 - t * drift, -warp * 0.4));
  float clouds = fbm(smokePoint * 2.7 - vec2(warp, 0.0) + vec2(-t * drift * 1.6, t * 0.025));
  vec3 background = vec3(0.025, 0.029, 0.039)
    + vec3(0.29, 0.31, 0.36) * pow(ash, 2.3) * (0.32 + 0.44 * level);
  vec3 color = texture2D(uTex, clamp(art, 0.001, 0.999)).rgb;
  {
    // Sharpen portraits cleanly on both Retina hero/podium banners and compact rows/match cards.
    vec2 dx = vec2(1.10 / 836.0, 0.0);
    vec2 dy = vec2(0.0, 1.10 / 470.0);
    vec3 average = (texture2D(uTex, art + dx).rgb + texture2D(uTex, art - dx).rgb
                  + texture2D(uTex, art + dy).rgb + texture2D(uTex, art - dy).rgb) * 0.25;
    color = clamp(color + mix(0.42, 0.86, uHeroMode) * (color - average), 0.0, 1.0);
  }
  float luminance = dot(color, vec3(0.299, 0.587, 0.114));
  float beat = 0.5 + 0.5 * sin(t * 2.4 - uRole * 3.0);
  float scan = general ? art.y + distanceToFace.x * 0.22
    : knight ? art.x * 2.0 - 0.8 : distanceToFace.x * 0.54 + 0.66 + y * 0.15;
  float glint = exp(-abs(scan - fract(t * 0.21 + uRole * 0.32)) * 19.0)
    * smoothstep(0.16, 0.55, luminance) * smoothstep(0.26, 0.98, level);
  vec3 metal = betting ? vec3(1.0, 0.66, 0.16) : tint;
  vec3 col = mix(background, color * (0.76 + 0.25 * level + 0.14 * beat) + metal * glint * 1.6, bounds);
  vec2 eyeOffset = (art - eyes) * vec2(artAspect, 1.0);
  if (king || betting) eyeOffset.x = abs(eyeOffset.x) - (king ? 0.013 : 0.019);
  if (knight) eyeOffset.y += eyeOffset.x * 0.26;
  float eyeGlow = exp(-length(eyeOffset * vec2(9.0, 12.0)) * 7.0);
  col += tint * eyeGlow * (0.35 + beat * 1.3) * (0.12 + 0.88 * level);
  col += tint * exp(-abs(eyeOffset.y) * 245.0 - abs(eyeOffset.x) * 16.0)
    * pow(beat, 6.0) * smoothstep(0.55, 1.0, level) * 1.35;

  float rays = pow(0.5 + 0.5 * sin(atan(distanceToFace.y, distanceToFace.x) * 32.0 + 2.0 * ash + t * 0.55), 5.0);
  float flame = smoothstep(0.38, 0.78, clouds + 0.12 * sin(distanceToFace.x * 12.0 + t * 2.0));
  float frost = pow(max(0.0, 1.0 - abs(clouds - 0.51) * 10.0), 4.0);
  float aura = king ? rays * (1.0 - y) : general ? flame * y : knight ? frost * 0.55 : clouds;
  float mantle = smoothstep(0.48, 1.0, level) * smoothstep(0.2, 0.5, abs(distanceToFace.x));
  col += tint * mantle * (0.08 + ash) * (0.18 + 1.2 * aura) * smoothstep(1.6, 0.36, length(distanceToFace));
  col += tint * pow(ash, 3.0) * (0.22 + 0.78 * level) * smoothstep(0.12, 0.5, length(distanceToFace));
  col += tint * pow(level, 6.0) * smoothstep(0.4, 0.82, luminance) * (0.22 + 0.45 * beat);

  float veil = smoothstep(0.45, 0.85, clouds) * smoothstep(0.22, 1.0, y) * (0.08 + 0.22 * level);
  col = mix(col, mix(vec3(0.42, 0.46, 0.52), tint, 0.28), veil);
  vec2 ashSpecks = ashParticles(vec2(x, uv.y), aspect, t, level, vec2(anchor, 0.64));
  col += (betting ? metal : mix(tint, vec3(0.8, 0.82, 0.86), 0.44)) * ashSpecks.x * (0.19 + 0.76 * level);
  col += tint * ashSpecks.y * level;
  if (match) return col * (0.42 + 0.58 * smoothstep(0.16, 0.62, x));
  return col * (0.42 + 0.58 * smoothstep(0.24, 0.56, uv.x));
}

vec2 frostBladeSegment(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return vec2(length(pa - ba * h), h);
}

vec3 northrendSnow(vec2 uv, float asp, float t, float lv) {
  vec3 col = vec3(0.0);
  float cAsp = clamp(asp, 1.4, 9.0);
  for (float layer = 0.0; layer < 2.0; layer++) {
    float cy = mix(5.8, 11.2, layer);
    float cx = cy * cAsp * 0.64;
    float wx = mix(0.42, 0.82, layer) * (0.85 + 0.60 * lv);
    float wy = mix(-0.18, -0.36, layer) * (0.85 + 0.45 * lv);
    vec2 g = vec2(uv.x * cx + t * wx, uv.y * cy - t * wy + sin(uv.x * 5.5 + t * 1.4) * 0.14);
    vec2 id = floor(g);
    vec2 f = fract(g) - 0.5;
    float h1 = hash(id + layer * 41.3);
    float h2 = hash(id + layer * 89.7);
    float h3 = hash(id + layer * 13.9);
    if (h1 > mix(0.83, 0.54, lv)) {
      vec2 d = f - (vec2(h2, h3) - 0.5) * 0.46;
      float ang = t * (0.9 + h1 * 1.1) + h3 * 6.28;
      vec2 rd = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * d;
      float sz = mix(0.048, 0.034, layer) * (0.68 + 0.55 * h2);
      float core = smoothstep(sz, sz * 0.15, length(d));
      float star = (exp(-abs(rd.x) * 32.0) * exp(-abs(rd.y) * 9.0)
                  + exp(-abs(rd.y) * 32.0) * exp(-abs(rd.x) * 9.0))
                  * smoothstep(sz * 3.4, 0.0, length(d)) * 0.65;
      float tw = 0.48 + 0.52 * sin(t * (5.5 + h1 * 8.0) + h2 * 6.28);
      col += mix(vec3(0.28, 0.78, 1.18), vec3(1.05, 1.32, 1.50), core) * (core + star) * tw * (0.32 + 0.68 * lv);
    }
  }
  return col;
}

vec3 renderFrostbiteScene(vec2 uv, float aspect) {
  float level = (uStage - 1.0) * 0.25;
  float t = uTime;
  bool match = abs(uMatchSide) > 0.5;
  float x = uMatchSide > 0.5 ? 1.0 - uv.x : uv.x;
  float y = 1.0 - uv.y;
  const float artAspect = 16.0 / 9.0;
  vec2 eyes = vec2(0.759, 0.231);
  float heroAnchor = mix(0.56, 0.745, smoothstep(0.75, 1.45, aspect));
  float anchor = match ? 0.74 : mix(0.745, heroAnchor, uHeroMode);
  float span = match ? 0.78 : mix(0.68, 0.96, uHeroMode);
  float artY = 0.02 + y * span;
  if (uPortraitFocus > 0.0) {
    span = 1.35;
    artY = eyes.y + (y - uPortraitFocus) * span;
  }
  vec2 art = vec2(eyes.x + (x - anchor) * aspect * span / artAspect, artY);
  vec2 distanceToFace = (art - eyes) * vec2(artAspect, 1.0);

  float flutter = smoothstep(0.10, 0.52, length(distanceToFace))
    * smoothstep(0.74, 0.34, art.x) * smoothstep(0.24, 0.88, art.y);
  art.y -= sin(t * 1.18) * (0.0045 + 0.005 * level) * smoothstep(0.0, 0.38, art.y);
  art.x += sin(art.y * 21.0 - t * (2.4 + 0.9 * level)) * (0.0025 + 0.0045 * level) * flutter;
  float bounds = smoothstep(0.0, 0.20, art.x) * smoothstep(1.0, 0.96, art.x)
    * smoothstep(-0.01, 0.02, art.y) * smoothstep(1.005, 0.97, art.y);

  vec2 sp = vec2(x * aspect * 0.84, y * 1.9);
  float drift = 0.14 + 0.22 * level;
  float warp = fbm(sp * 1.45 + vec2(t * drift, t * 0.04));
  float mist = fbm(sp + vec2(warp * 1.25 + t * drift, -warp * 0.45));
  float clouds = fbm(sp * 2.6 - vec2(warp, 0.0) + vec2(t * drift * 1.5, t * 0.03));
  float frostRibbons = ridgedFbm(sp * 2.4 + vec2(warp * 0.7 + t * drift * 0.8, -t * 0.14));

  vec3 iceCyan = vec3(0.20, 0.78, 1.10);
  vec3 background = vec3(0.018, 0.026, 0.042)
    + vec3(0.08, 0.30, 0.52) * pow(mist, 2.2) * (0.32 + 0.50 * level);

  vec3 color = texture2D(uTex, clamp(art, 0.001, 0.999)).rgb;
  {
    vec2 dx = vec2(1.15 / 1344.0, 0.0);
    vec2 dy = vec2(0.0, 1.15 / 756.0);
    vec3 avg = (texture2D(uTex, art + dx).rgb + texture2D(uTex, art - dx).rgb
              + texture2D(uTex, art + dy).rgb + texture2D(uTex, art - dy).rgb) * 0.25;
    color = clamp(color + mix(0.38, 0.68, uHeroMode) * (color - avg), 0.0, 1.0);
  }

  float lum = dot(color, vec3(0.299, 0.587, 0.114));
  float beat = 0.5 + 0.5 * sin(t * 2.3);
  float scan = art.x * 1.35 + art.y * 0.78 - 0.65;
  float glint = exp(-abs(scan - fract(t * 0.22)) * 20.0)
    * smoothstep(0.20, 0.58, lum) * smoothstep(0.18, 0.95, level);

  vec3 col = mix(background, color * (0.76 + 0.22 * level + 0.08 * beat) + iceCyan * glint * 1.35, bounds);

  // Tight, piercing Helm of Domination frost-blue eyes + Stage IV-V razor flare.
  vec2 eyeOff = (art - eyes) * vec2(artAspect, 1.0);
  eyeOff.x = abs(eyeOff.x) - 0.022;
  float eyeCore = exp(-length(eyeOff * vec2(19.0, 28.0)) * 6.5);
  float eyeHalo = exp(-length(eyeOff * vec2(11.0, 16.0)) * 5.0) * 0.42;
  vec3 eyeCol = vec3(0.24, 0.86, 1.35);
  col += eyeCol * (eyeCore + eyeHalo) * (0.42 + beat * 0.70) * (0.32 + 0.65 * level);
  col += vec3(0.48, 0.94, 1.38) * exp(-abs(eyeOff.y) * 290.0 - abs(eyeOff.x) * 18.0)
    * pow(beat, 5.0) * smoothstep(0.48, 1.0, level) * 1.05;

  // Frostmourne runeblade pulse & curling soul-frost mist.
  vec2 hilt = vec2(0.798, 0.665);
  vec2 tip = vec2(0.458, 0.382);
  vec2 bSeg = frostBladeSegment(art * vec2(artAspect, 1.0), hilt * vec2(artAspect, 1.0), tip * vec2(artAspect, 1.0));
  float onBlade = exp(-bSeg.x * 26.0);
  float bladeAura = exp(-bSeg.x * 7.5);
  float runeWave = 0.55 + 0.45 * sin(bSeg.y * 8.5 - t * (3.2 + level * 1.8));
  float bladeMist = fbm(vec2(art.x * 7.5 + t * 0.65, art.y * 7.5 + t * 1.1));
  col += vec3(0.16, 0.82, 1.28) * onBlade * runeWave * (0.24 + 0.56 * level);
  col += vec3(0.12, 0.66, 1.10) * bladeAura * smoothstep(0.32, 0.82, bladeMist) * (0.20 + 0.50 * level);

  // Stage-scaled Northrend blizzard veil & glacial mantle shimmer.
  float mantle = smoothstep(0.35, 1.0, level) * smoothstep(0.16, 0.54, length(distanceToFace));
  col += iceCyan * mantle * pow(frostRibbons, 2.3) * (0.16 + 0.44 * level) * smoothstep(1.5, 0.30, length(distanceToFace));
  float lowBlizzard = smoothstep(0.45, 1.0, y) * smoothstep(0.38, 0.85, clouds) * (0.10 + 0.26 * level);
  col += vec3(0.12, 0.58, 0.92) * lowBlizzard;

  // Driving Northrend snow & sparkling diamond-dust crystals.
  col += northrendSnow(vec2(x, uv.y), aspect, t, level);

  if (match) return col * (0.42 + 0.58 * smoothstep(0.16, 0.62, x));
  return col * (0.42 + 0.58 * smoothstep(0.22, 0.56, uv.x));
}

vec3 oracleStarfield(vec2 uv, float asp, float t, float lv) {
  vec3 col = vec3(0.0);
  float cAsp = clamp(asp, 1.4, 9.0);
  for (float layer = 0.0; layer < 2.0; layer++) {
    float cy = mix(5.2, 10.2, layer);
    float cx = cy * cAsp * 0.65;
    float rise = mix(0.10, 0.24, layer) * (0.75 + 0.55 * lv);
    float drift = mix(0.06, 0.14, layer);
    vec2 g = vec2(uv.x * cx - t * drift, uv.y * cy - t * rise);
    vec2 id = floor(g);
    vec2 f = fract(g) - 0.5;
    float h1 = hash(id + layer * 53.7);
    float h2 = hash(id + layer * 97.3);
    float h3 = hash(id + layer * 23.1);
    if (h1 > mix(0.84, 0.56, lv)) {
      vec2 d = f - (vec2(h2, h3) - 0.5) * 0.48;
      float sz = mix(0.046, 0.032, layer) * (0.68 + 0.55 * h2);
      float core = smoothstep(sz, sz * 0.12, length(d));
      // Crisp upright 4-point celestial star cross
      float crossStar = (exp(-abs(d.x) * 38.0) * exp(-abs(d.y) * 9.5)
                       + exp(-abs(d.y) * 38.0) * exp(-abs(d.x) * 9.5))
                       * smoothstep(sz * 4.2, 0.0, length(d)) * 0.72;
      float twinkle = 0.38 + 0.62 * pow(0.5 + 0.5 * sin(t * (3.6 + h1 * 6.5) + h2 * 6.2831), 2.0);
      // Mix bioluminescent emerald fate-motes with warm starlight gold sparkles
      vec3 starCol = h3 > 0.46
        ? mix(vec3(0.14, 0.95, 0.62), vec3(0.88, 1.25, 1.05), core)
        : mix(vec3(1.10, 0.86, 0.34), vec3(1.40, 1.28, 0.92), core);
      col += starCol * (core + crossStar) * twinkle * (0.34 + 0.74 * lv);
    }
  }
  return col;
}

vec3 renderOracleScene(vec2 uv, float aspect) {
  float level = (uStage - 1.0) * 0.25;
  float t = uTime;
  bool match = abs(uMatchSide) > 0.5;
  float x = uMatchSide > 0.5 ? 1.0 - uv.x : uv.x;
  float y = 1.0 - uv.y;
  const float artAspect = 16.0 / 9.0;
  vec2 brow = vec2(0.747, 0.184);
  vec2 astrolabe = vec2(0.727, 0.453);
  float heroAnchor = mix(0.56, 0.742, smoothstep(0.75, 1.45, aspect));
  float anchor = match ? 0.74 : mix(0.742, heroAnchor, uHeroMode);
  float span = match ? 0.78 : mix(0.66, 0.96, uHeroMode);
  float artY = 0.015 + y * span;
  if (uPortraitFocus > 0.0) {
    span = 1.35;
    artY = brow.y + (y - uPortraitFocus) * span;
  }
  vec2 art = vec2(brow.x + (x - anchor) * aspect * span / artAspect, artY);
  vec2 distBrow = (art - brow) * vec2(artAspect, 1.0);

  // Living breathing stance + flowing star-embroidered cloak wind
  float cloakFlutter = smoothstep(0.12, 0.55, length(distBrow))
    * smoothstep(0.72, 0.34, art.x) * smoothstep(0.26, 0.88, art.y);
  art.y -= sin(t * 1.15) * (0.004 + 0.005 * level) * smoothstep(0.0, 0.38, art.y);
  art.x += sin(art.y * 20.0 - t * (2.1 + 0.75 * level)) * (0.0022 + 0.0042 * level) * cloakFlutter;
  float bounds = smoothstep(0.0, 0.20, art.x) * smoothstep(1.0, 0.96, art.x)
    * smoothstep(-0.01, 0.02, art.y) * smoothstep(1.005, 0.97, art.y);

  // Deep obsidian & emerald-jade astral nebula
  vec2 sp = vec2(x * aspect * 0.82, y * 1.85);
  float drift = 0.07 + 0.12 * level;
  float warp = fbm(sp * 1.35 + vec2(-t * drift, t * 0.035));
  float nebula = fbm(sp + vec2(warp * 1.2 - t * drift, -warp * 0.4));
  float clouds = fbm(sp * 2.5 - vec2(warp, 0.0) + vec2(-t * drift * 1.4, t * 0.02));

  vec3 jade = vec3(0.08, 0.92, 0.56);
  vec3 gold = vec3(1.12, 0.84, 0.26);
  vec3 background = vec3(0.016, 0.028, 0.028)
    + vec3(0.06, 0.34, 0.24) * pow(nebula, 2.2) * (0.34 + 0.54 * level);

  vec3 color = texture2D(uTex, clamp(art, 0.001, 0.999)).rgb;
  {
    vec2 dx = vec2(1.15 / 1344.0, 0.0);
    vec2 dy = vec2(0.0, 1.15 / 756.0);
    vec3 avg = (texture2D(uTex, art + dx).rgb + texture2D(uTex, art - dx).rgb
              + texture2D(uTex, art + dy).rgb + texture2D(uTex, art - dy).rgb) * 0.25;
    color = clamp(color + mix(0.38, 0.68, uHeroMode) * (color - avg), 0.0, 1.0);
  }

  float lum = dot(color, vec3(0.299, 0.587, 0.114));
  float beat = 0.5 + 0.5 * sin(t * 2.1);

  // Sweeping starlight gold sheen across embroidered robe & brass astrolabe
  float scan = art.x * 1.25 - art.y * 0.65 - 0.15;
  float glint = exp(-abs(scan - fract(t * 0.20)) * 20.0)
    * smoothstep(0.18, 0.55, lum) * smoothstep(0.16, 0.95, level);

  vec3 col = mix(background, color * (0.78 + 0.22 * level + 0.08 * beat) + gold * glint * 1.35, bounds);

  // 1. Third-eye brow sigil glow + horizontal astral flare at Stage IV-V (tight so blindfold stays crisp)
  float browDist = length(distBrow * vec2(18.0, 22.0));
  float browCore = exp(-browDist * 7.5);
  float browHalo = exp(-browDist * 2.6) * 0.24;
  col += mix(jade, vec3(0.78, 1.18, 0.98), 0.35) * (browCore + browHalo) * (0.30 + 0.50 * beat) * (0.28 + 0.58 * level);
  col += mix(jade, gold, 0.35) * exp(-abs(distBrow.y) * 300.0 - abs(distBrow.x) * 18.0)
    * pow(beat, 5.0) * smoothstep(0.50, 1.0, level) * 0.85;

  // 2. Levitating Celestial Astrolabe: crisp gem-like emerald star heart, subtle expanding prophecy ripples
  //    & rotating golden ring glint (calibrated for brightness-175 so the golden armillary rings stay sharp!).
  vec2 relAstro = (art - astrolabe) * vec2(artAspect, 1.0);
  float dAstro = length(relAstro);
  float angleAstro = atan(relAstro.y, relAstro.x);
  float corePulse = 0.72 + 0.28 * sin(t * 2.8);
  float starCore = exp(-dAstro * 34.0);
  float starAura = exp(-dAstro * 6.5);
  col += mix(jade, vec3(0.85, 1.20, 1.02), starCore) * starCore * corePulse * (0.24 + 0.36 * level);
  col += jade * starAura * (0.08 + 0.16 * level) * (0.85 + 0.15 * corePulse);

  // Expanding concentric prophecy ripples radiating smoothly outward from the astrolabe
  float rippleBand = smoothstep(0.06, 0.11, dAstro) * smoothstep(0.32, 0.11, dAstro);
  float ripples = pow(0.5 + 0.5 * sin(dAstro * 44.0 - t * (3.0 + level * 1.6)), 4.5) * rippleBand;
  col += mix(jade, gold, 0.38) * ripples * (0.14 + 0.34 * level);

  // Rotating golden starlight catch along the concentric armillary ring band
  float ringZone = smoothstep(0.060, 0.095, dAstro) * smoothstep(0.160, 0.115, dAstro);
  float rotBeam = pow(0.5 + 0.5 * sin(angleAstro * 2.0 - t * (1.5 + level * 0.9)), 6.0);
  col += gold * ringZone * rotBeam * (0.20 + 0.38 * level);

  // 3. Stage-scaled emerald-jade nebula aura & twinkling celestial starfield
  float mantle = smoothstep(0.32, 1.0, level) * smoothstep(0.18, 0.58, length(distBrow));
  col += jade * mantle * pow(nebula, 2.4) * (0.16 + 0.42 * level) * smoothstep(1.5, 0.32, length(distBrow));
  float lowMist = smoothstep(0.45, 1.0, y) * smoothstep(0.38, 0.85, clouds) * (0.10 + 0.24 * level);
  col += vec3(0.06, 0.52, 0.36) * lowMist;

  col += oracleStarfield(vec2(x, uv.y), aspect, t, level);

  if (match) return col * (0.42 + 0.58 * smoothstep(0.16, 0.62, x));
  return col * (0.42 + 0.58 * smoothstep(0.22, 0.56, uv.x));
}

// Restrained razor-thin electric-violet void lightning filament with brief staccato flickers.
vec3 executionerVoidArc(vec2 p, vec2 a, vec2 b, float t, float seed, float rate, float duty, float amp) {
  float cycle = t * rate + seed * 4.13;
  float id = floor(cycle);
  float phase = fract(cycle);
  float f1 = smoothstep(0.0, 0.025, phase) * smoothstep(duty * 0.52, 0.04, phase);
  float f2 = smoothstep(duty * 0.48, duty * 0.55, phase) * smoothstep(duty, duty * 0.60, phase) * 0.68;
  float strike = max(f1, f2);
  if (strike <= 0.002) return vec3(0.0);

  float r1 = hash(vec2(id, seed * 17.3)) - 0.5;
  float r2 = hash(vec2(id + 5.1, seed * 29.7)) - 0.5;
  vec2 endB = b + vec2(r1 * 0.18, r2 * 0.14);

  vec2 ab = endB - a;
  float len = max(length(ab), 0.001);
  vec2 dir = ab / len;
  vec2 nrm = vec2(-dir.y, dir.x);
  vec2 rel = p - a;
  float along = dot(rel, dir) / len;
  float perp = dot(rel, nrm);

  float snap = floor(t * 11.0 + seed * 11.0) + id * 7.0;
  float env = sin(clamp(along, 0.0, 1.0) * 3.14159);
  float kink = (fbm(vec2(along * 7.2, snap * 0.71 + seed * 5.0)) - 0.5) * amp
             + (noise(vec2(along * 24.0, snap * 1.87 + seed * 13.0)) - 0.5) * amp * 0.36;

  float inSeg = smoothstep(-0.01, 0.03, along) * smoothstep(1.01, 0.94, along);
  float dMain = abs(perp - kink * env);
  float core = exp(-dMain * 340.0) * inSeg;
  float glow = exp(-dMain * 62.0) * inSeg;

  float branchStart = 0.28 + 0.34 * hash(vec2(id * 2.3, seed * 9.1));
  float branchDir = hash(vec2(id * 4.1, seed * 3.7)) > 0.5 ? 1.0 : -1.0;
  float bAlong = (along - branchStart) / max(0.36, 1.0 - branchStart);
  float inBranch = smoothstep(0.0, 0.04, bAlong) * smoothstep(1.0, 0.80, bAlong);
  float mainOffsetAtStart = (fbm(vec2(branchStart * 7.2, snap * 0.71 + seed * 5.0)) - 0.5) * amp * sin(branchStart * 3.14159);
  float bKink = mainOffsetAtStart + branchDir * bAlong * (0.11 + 0.07 * abs(r1))
              + (noise(vec2(bAlong * 20.0, snap * 2.3 + seed * 19.0)) - 0.5) * amp * 0.42 * sin(clamp(bAlong, 0.0, 1.0) * 3.14159);
  float dBranch = abs(perp - bKink);
  float bCore = exp(-dBranch * 390.0) * inBranch * 0.65;
  float bGlow = exp(-dBranch * 78.0) * inBranch * 0.52;

  vec3 arcDeep = vec3(0.46, 0.10, 0.96);
  vec3 arcCore = vec3(0.76, 0.46, 1.15);
  return (arcCore * (core + bCore) + arcDeep * (glow + bGlow) * 0.65) * strike;
}

vec3 renderExecutionerScene(vec2 uv, float aspect) {
  float lv = clamp((uStage - 1.0) * 0.25, 0.0, 1.0);
  float t = uTime;
  bool match = abs(uMatchSide) > 0.5;
  float x = uMatchSide > 0.5 ? 1.0 - uv.x : uv.x;
  float y = 1.0 - uv.y;
  const float artAspect = 16.0 / 9.0;
  vec2 eyes = vec2(0.772, 0.258);
  vec2 eclipseCenter = vec2(0.774, 0.232);
  vec2 axeBlade = vec2(0.512, 0.345);

  float heroAnchor = mix(0.56, 0.745, smoothstep(0.75, 1.45, aspect));
  float anchor = match ? 0.74 : mix(0.745, heroAnchor, uHeroMode);
  float span = match ? 0.78 : mix(0.66, 0.96, uHeroMode);
  float artY = 0.015 + y * span;
  if (uPortraitFocus > 0.0) {
    span = 1.35;
    artY = eyes.y + (y - uPortraitFocus) * span;
  }
  vec2 art = vec2(eyes.x + (x - anchor) * aspect * span / artAspect, artY);
  vec2 distFace = (art - eyes) * vec2(artAspect, 1.0);

  // Slow oppressive breathing + heavy tattered void-cloak drift
  float flutter = smoothstep(0.12, 0.54, length(distFace))
    * smoothstep(0.74, 0.32, art.x) * smoothstep(0.28, 0.88, art.y);
  art.y -= sin(t * 1.05) * (0.0035 + 0.0045 * lv) * smoothstep(0.0, 0.38, art.y);
  art.x += sin(art.y * 19.0 - t * (1.85 + 0.65 * lv)) * (0.0022 + 0.0040 * lv) * flutter;
  float bounds = smoothstep(0.0, 0.20, art.x) * smoothstep(1.0, 0.96, art.x)
    * smoothstep(-0.01, 0.02, art.y) * smoothstep(1.005, 0.97, art.y);

  // Heavy rolling abyssal void nebula & dark shadow smoke
  vec2 sp = vec2(x * aspect * 0.78, y * 1.75);
  float drift = 0.065 + 0.095 * lv;
  float warp = fbm(sp * 1.35 + vec2(-t * drift, t * 0.022));
  float mist = fbm(sp + vec2(warp * 1.35 - t * drift, -warp * 0.45));
  float clouds = fbm(sp * 2.35 - vec2(warp * 1.1, 0.0) + vec2(-t * drift * 1.35, t * 0.018));
  float nebulaVeins = ridgedFbm(sp * 1.9 + vec2(warp * 0.85 - t * drift * 0.9, t * 0.03));

  vec3 voidDeep = vec3(0.32, 0.06, 0.68);
  vec3 voidElectric = vec3(0.58, 0.16, 1.05);
  vec3 voidRim = vec3(0.84, 0.56, 1.22);

  vec3 background = vec3(0.008, 0.004, 0.016)
    + vec3(0.14, 0.03, 0.28) * pow(mist, 2.3) * (0.35 + 0.55 * lv)
    + vec3(0.24, 0.05, 0.46) * pow(nebulaVeins, 3.0) * pow(mist, 1.4) * (0.20 + 0.45 * lv);

  vec3 color = texture2D(uTex, clamp(art, 0.001, 0.999)).rgb;
  {
    vec2 dx = vec2(1.15 / 1344.0, 0.0);
    vec2 dy = vec2(0.0, 1.15 / 756.0);
    vec3 avg = (texture2D(uTex, art + dx).rgb + texture2D(uTex, art - dx).rgb
              + texture2D(uTex, art + dy).rgb + texture2D(uTex, art - dy).rgb) * 0.25;
    color = clamp(color + mix(0.36, 0.68, uHeroMode) * (color - avg), 0.0, 1.0);
  }

  // Isolate the painted violet armor & greataxe runes directly from the portrait
  float lum = dot(color, vec3(0.299, 0.587, 0.114));
  float purpleChroma = max(0.0, color.b - color.g * 1.10) * smoothstep(0.04, 0.26, color.r - color.g * 0.85);
  float runeMask = smoothstep(0.018, 0.12, purpleChroma);
  float beat = 0.5 + 0.5 * sin(t * 1.85);

  // Calibrated for HonorAnimation's brightness(1.75) wrapper so armor & void stay pitch-obsidian
  vec3 moodyArt = pow(max(color, 0.0), vec3(1.28)) * (0.50 + 0.14 * lv + 0.04 * beat);

  float scan = art.x * 1.25 + art.y * 0.72 - 0.55;
  float glint = exp(-abs(scan - fract(t * 0.16)) * 22.0)
    * smoothstep(0.20, 0.58, lum) * smoothstep(0.20, 0.95, lv);

  vec3 col = mix(background, moodyArt + vec3(0.62, 0.42, 0.88) * glint * 0.55, bounds);

  // 1. Abyssal Void-Eclipse Singularity: pitch-black event horizon + swirling ultraviolet rim
  vec2 relEc = (art - eclipseCenter) * vec2(artAspect, 1.0);
  float rEc = length(relEc);
  float angEc = atan(relEc.y, relEc.x);
  float outsideHood = smoothstep(0.065, 0.145, length(distFace));
  float blackHoleCore = smoothstep(0.172, 0.138, rEc) * outsideHood;
  col *= (1.0 - blackHoleCore * 0.55);

  float coronaRim = exp(-abs(rEc - 0.181) * 44.0);
  float coronaTendrilBand = exp(-abs(rEc - 0.208) * 11.5) * smoothstep(0.168, 0.192, rEc);
  float swirl = ridgedFbm(vec2(angEc * 2.8 + t * 0.36, rEc * 14.0 - t * (0.75 + lv * 0.55)));
  float flareArc = 0.48 + 0.52 * sin(angEc * 2.0 - t * (1.05 + lv * 0.55) + swirl * 2.4);
  col += mix(voidElectric, voidRim, 0.28) * coronaRim * flareArc * outsideHood * (0.16 + 0.28 * lv);
  col += voidDeep * coronaTendrilBand * pow(swirl, 1.6) * outsideHood * (0.28 + 0.52 * lv);

  // 2. Pulsing armor & greataxe runes
  float runeWave = 0.45 + 0.55 * sin(t * 2.2 - art.y * 9.0 + art.x * 5.0);
  float axeDist = length((art - axeBlade) * vec2(artAspect, 1.0));
  float runeZone = smoothstep(0.11, 0.22, rEc);
  col += voidElectric * runeMask * runeZone * bounds * (0.26 + 0.62 * runeWave) * (0.22 + 0.58 * lv);
  col += voidDeep * exp(-axeDist * 8.5) * (0.55 + 0.45 * sin(t * 2.4 - axeDist * 14.0)) * (0.12 + 0.24 * lv);

  // 3. Cold piercing violet eyes inside pitch-black hood shadow
  vec2 eyeOff = (art - eyes) * vec2(artAspect, 1.0);
  eyeOff.x = abs(eyeOff.x) - 0.020;
  float eyeCore = exp(-length(eyeOff * vec2(21.0, 29.0)) * 6.8);
  float eyeHalo = exp(-length(eyeOff * vec2(11.5, 16.5)) * 5.2) * 0.34;
  col += mix(voidElectric, voidRim, 0.35) * (eyeCore + eyeHalo) * (0.36 + beat * 0.56) * (0.30 + 0.65 * lv);
  col += voidRim * exp(-abs(eyeOff.y) * 320.0 - abs(eyeOff.x) * 18.0)
    * pow(beat, 6.0) * smoothstep(0.55, 1.0, lv) * 0.62;

  // 4. Restrained, eerie razor-thin purple void arcs
  vec2 lp = art * vec2(artAspect, 1.0);
  vec2 ecTopL = vec2(0.688, 0.145) * vec2(artAspect, 1.0);
  vec2 ecTopR = vec2(0.845, 0.135) * vec2(artAspect, 1.0);
  vec2 axeP = vec2(0.495, 0.335) * vec2(artAspect, 1.0);
  vec2 cloakP = vec2(0.56, 0.54) * vec2(artAspect, 1.0);

  float dutyBase = mix(0.11, 0.30, lv);
  float rateBase = mix(0.38, 0.72, lv);

  vec3 bolts = executionerVoidArc(lp, ecTopL, vec2(0.44, 0.10) * vec2(artAspect, 1.0), t, 1.3, rateBase * 0.92, dutyBase, 0.09);
  bolts += executionerVoidArc(lp, vec2(0.680, 0.228) * vec2(artAspect, 1.0), axeP, t, 3.1, rateBase * 0.85, dutyBase * 0.88, 0.08) * smoothstep(0.10, 0.65, lv);
  bolts += executionerVoidArc(lp, ecTopR, vec2(0.98, 0.22) * vec2(artAspect, 1.0), t, 5.7, rateBase * 1.05, dutyBase * 0.80, 0.08) * smoothstep(0.35, 0.90, lv);
  bolts += executionerVoidArc(lp, cloakP, vec2(0.24, 0.66) * vec2(artAspect, 1.0), t, 7.9, rateBase * 0.78, dutyBase * 0.76, 0.11) * smoothstep(0.62, 1.0, lv);
  col += bolts * (0.42 + 0.34 * lv);

  // Subtle deep-violet void storm breath + coiling shadow mist
  float voidStorm = pow(max(0.0, sin(t * rateBase * 4.5 + 1.1)), 12.0) * (0.08 + 0.16 * lv);
  col += vec3(0.32, 0.08, 0.68) * pow(clouds, 1.8) * voidStorm * smoothstep(0.05, 0.72, x);

  float lowMist = smoothstep(0.38, 1.0, y) * smoothstep(0.34, 0.82, clouds) * (0.14 + 0.26 * lv);
  col = mix(col, col + vec3(0.20, 0.05, 0.42) * lowMist, 0.85);
  float voidShroud = smoothstep(0.55, 0.05, x) * smoothstep(0.38, 0.80, mist) * (0.16 + 0.20 * lv);
  col += vec3(0.14, 0.03, 0.30) * voidShroud;

  col *= match ? (0.44 + 0.56 * smoothstep(0.14, 0.60, x)) : (0.48 + 0.52 * smoothstep(0.18, 0.54, uv.x));
  // Pre-compress slightly so main()'s shared tone-map (0.18) + gamma (0.97) matches the obsidian void curve
  col = col / (1.0 + col * 0.24);
  return pow(max(col, 0.0), vec3(1.05));
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float asp = uRes.x / max(uRes.y, 1.0);
  vec3 col;
  if (uRole < 0.5) {
    float vMin = mix(0.015, 0.0, uHeroMode);
    float vMax = abs(uMatchSide) > 0.5 ? 0.74 : mix(0.615, 0.94, uHeroMode);
    if (uPortraitFocus > 0.0) {
      vMin = 0.285 - uPortraitFocus * 0.88;
      vMax = vMin + 0.88;
    }
    float anchorX = abs(uMatchSide) > 0.5 ? 0.72 : mix(0.748, 0.742, uHeroMode);
    col = renderReaperScene(uTex, uv, asp, uTime, uStage, uMatchSide > 0.5 ? 1.0 : 0.0,
      vMin, vMax, anchorX, abs(uMatchSide));
    float flankX = uMatchSide > 0.5 ? 1.0 - uv.x : uv.x;
    float outerRead = smoothstep(0.54, 0.0, flankX);
    col *= abs(uMatchSide) > 0.5 ? (1.0 - outerRead * 0.42) : (1.0 - outerRead * 0.28);
  } else if (uRole > 5.5) {
    col = renderExecutionerScene(uv, asp);
  } else if (uRole > 4.5) {
    col = renderFrostbiteScene(uv, asp);
  } else if (uRole > 3.5) {
    col = renderOracleScene(uv, asp);
  } else {
    col = renderPortrait(uv, asp);
  }
  col = col / (1.0 + col * 0.18);
  col = clamp(pow(max(col, 0.0), vec3(0.97)), 0.0, 1.0);
  // Match CSS brightness(1.75) saturate(1.05) in-shader to avoid per-frame DOM filter recompositing.
  col = clamp(col * 1.75, 0.0, 1.0);
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = clamp(mix(vec3(lum), col, 1.05), 0.0, 1.0);
  gl_FragColor = vec4(col, 1.0);
}
`
