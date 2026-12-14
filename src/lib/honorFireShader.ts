export const HONOR_FIRE_VERTEX_SHADER = `
attribute vec2 aPos;
void main() {
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`

export const HONOR_FIRE_FRAGMENT_SHADER = `
precision highp float;

uniform vec2 uRes;
uniform float uTime;
uniform float uStage;
uniform float uHeroMode;
uniform float uMatchSide;
uniform float uHasPortrait;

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
    p = rot * p * 2.03 + vec2(11.3, 27.9);
    a *= 0.49;
  }
  return v;
}

float ridgedFbm(vec2 p) {
  float v = 0.0;
  float a = 0.54;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    float n = 1.0 - abs(noise(p) * 2.0 - 1.0);
    v += a * n * n;
    p = rot * p * 2.07 + vec2(7.1, 19.7);
    a *= 0.48;
  }
  return v;
}

// Rich volcanic blackbody fire ramp: keeps deep fiery crimson & vivid molten orange
// throughout the flame body, reserving bright gold-white strictly for thin hottest filaments.
vec3 blackbodyFire(float heat) {
  float h = clamp(heat, 0.0, 1.45);
  vec3 c0 = vec3(0.0);
  vec3 c1 = vec3(0.68, 0.035, 0.004);   // Deep volcanic ember red
  vec3 c2 = vec3(1.42, 0.24, 0.008);    // Blazing scarlet-orange
  vec3 c3 = vec3(1.98, 0.72, 0.035);    // Molten solar amber-gold
  vec3 c4 = vec3(2.45, 1.68, 0.34);     // Incandescent golden core
  vec3 c5 = vec3(3.10, 2.70, 1.35);     // Thin white-hot plasma sparks/filaments

  vec3 col = mix(c0, c1, smoothstep(0.03, 0.28, h));
  col = mix(col, c2, smoothstep(0.24, 0.56, h));
  col = mix(col, c3, smoothstep(0.52, 0.84, h));
  col = mix(col, c4, smoothstep(0.80, 1.12, h));
  col = mix(col, c5, smoothstep(1.08, 1.42, h));
  return col;
}

// Crisp, tiny glowing cinders and motion-streaked sparks rising across the full card height.
vec3 renderEmbers(vec2 uv, float asp, float t, float lv, float horizBias) {
  vec3 col = vec3(0.0);
  float clampedAsp = clamp(asp, 1.4, 12.0);
  for (float layer = 0.0; layer < 3.0; layer++) {
    float cellY = mix(6.5, 13.5, layer * 0.5);
    float cellX = cellY * clampedAsp * 0.58;
    float speed = mix(0.72, 1.38, layer * 0.5) * (0.85 + 0.52 * lv);

    float sway = sin(uv.y * 6.5 - t * 2.8 + layer * 2.3 + uv.x * 5.0) * 0.022;
    vec2 g = vec2((uv.x + sway) * cellX, uv.y * cellY - t * speed);
    vec2 id = floor(g);
    vec2 f = fract(g) - 0.5;

    float h1 = hash(id + layer * 37.1);
    float h2 = hash(id + layer * 73.9);
    float h3 = hash(id + layer * 19.3);

    float threshold = mix(0.88, 0.62, lv) + layer * 0.03;
    if (h1 > threshold) {
      // Keep spark strictly inside its grid cell so halos never clip at cell boundaries.
      vec2 jitter = (vec2(h2, h3) - 0.5) * 0.42;
      jitter.x += sin(t * (3.2 + h1 * 3.0) + h2 * 6.2831) * 0.08;
      vec2 d = f - jitter;

      // Subtle rising streak tilt
      float tilt = -0.24 * sin(t * 2.5 + h3 * 6.2831);
      float ca = cos(tilt);
      float sa = sin(tilt);
      d = mat2(ca, -sa, sa, ca) * d;

      // Keep spark round-to-slender in pixel space regardless of aspect ratio
      vec2 shaped = vec2(d.x * 1.9, d.y * 0.85);
      float dist = length(shaped);

      float radius = mix(0.058, 0.042, layer * 0.5) * (0.65 + 0.55 * h2);
      float core = smoothstep(radius, radius * 0.14, dist);
      float halo = smoothstep(radius * 3.1, radius * 0.30, dist) * 0.42;

      float flicker = 0.50 + 0.50 * sin(t * (9.0 + h1 * 14.0) + h3 * 6.2831);
      float verticalFade = smoothstep(0.0, 0.08, uv.y) * smoothstep(1.02, 0.16, uv.y);
      float alpha = (core + halo) * flicker * verticalFade * (0.38 + 0.62 * horizBias);

      vec3 sparkCol = mix(vec3(2.2, 0.58, 0.04), vec3(3.4, 2.7, 1.3), core * 0.88 + h2 * 0.12);
      col += sparkCol * alpha * mix(0.65, 1.25, lv);
    }
  }
  return col;
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float asp = uRes.x / max(uRes.y, 1.0);
  float lv = clamp((uStage - 1.0) / 4.0, 0.0, 1.0);
  float hp = clamp(uHasPortrait, 0.0, 1.0);
  bool hero = uHeroMode > 0.5;
  bool isMatch = abs(uMatchSide) > 0.5;

  // Mirror horizontally for away match side so flames surge toward the center VS clash.
  float fx = uMatchSide > 0.5 ? (1.0 - uv.x) : uv.x;
  float y = uv.y;

  // When a portrait sits behind the fire (anchored around fx = 0.74), carve a clear framing pocket
  // over the character's chest/face so the flames cradle the base and flanks instead of washing them out.
  float overPortrait = hp * exp(-pow((fx - 0.74) / 0.21, 2.0));

  // Keep flame tongues tall, slender, and crisp across phone rows, desktop rows, and hero banners.
  float xScale = hero
    ? clamp(asp * 1.55, 2.4, 5.4)
    : isMatch
      ? clamp(asp * 1.20, 2.8, 6.4)
      : clamp(asp * 0.92, 3.2, 11.0);

  // Spatial envelope: flames engulf the banner while keeping a cooler, slightly lower bed under
  // left-aligned player names and roaring tall across the center-right/right.
  float leftFloor = hero
    ? mix(0.28, 0.72, lv)
    : isMatch
      ? mix(0.26, 0.72, lv)
      : mix(0.38, 0.80, lv);
  float rightPeak = smoothstep(0.04, mix(0.60, 0.28, lv), fx);
  float edgeTaper = isMatch ? smoothstep(1.0, 0.86, fx) : 1.0;
  float horizMask = mix(leftFloor, 1.0, rightPeak) * edgeTaper;

  // Multi-peak roaring profile on higher stages so flames surge in distinct towering plumes.
  float wavePeaks = 1.0 + 0.16 * lv * sin(fx * 7.2 - 0.8);
  horizMask = clamp(horizMask * wavePeaks, 0.0, 1.12);
  // Gently bow the flame crest lower across the portrait silhouette so armor, weapons & eyes stay sharp.
  horizMask *= 1.0 - overPortrait * (hero ? 0.42 : 0.38);

  // Flame reach per stage & layout (slightly tighter overall when layered over portrait art).
  float reach = hero
    ? mix(0.42, 0.84, lv) * mix(1.0, 0.82, hp)
    : isMatch
      ? mix(0.56, 0.96, lv) * mix(1.0, 0.84, hp)
      : mix(0.62, 1.06, lv) * mix(1.0, 0.84, hp);

  // Upward roar speed and wind lean increase with streak stage.
  float spd = mix(1.50, 2.55, lv);
  float lean = isMatch ? 0.34 : (hero ? 0.16 : 0.24);
  float yStretch = hero ? 1.62 : 1.38;

  vec2 p = vec2(fx * xScale, y);

  // --- Layer 1: Primary roaring turbulent flame curtain ---
  vec2 fp = vec2(p.x - y * lean, y * yStretch);
  float w1 = fbm(fp * vec2(1.08, 0.76) - vec2(0.0, uTime * spd * 0.94));
  float w2 = fbm(fp * vec2(2.15, 1.44) + vec2(4.3, -uTime * spd * 1.52));

  float whip = smoothstep(0.0, 0.60, y);
  vec2 warped = fp + vec2((w1 - 0.48) * (1.02 + 0.32 * lv) * whip, (w2 - 0.48) * 0.48);

  float body = fbm(warped * vec2(1.28, 0.90) - vec2(0.0, uTime * spd * 1.22));
  float tongues = ridgedFbm(warped * vec2(2.25, 1.38) - vec2(w1 * 0.58, uTime * spd * 1.78));

  // Traveling roar waves whip flame crests taller organically without lulls.
  float surge1 = 0.5 + 0.5 * sin(p.x * 1.40 - uTime * (1.85 + lv * 1.15) + w1 * 2.8);
  float surge2 = 0.5 + 0.5 * sin(p.x * 2.65 + uTime * (2.35 + lv * 1.35) + w2 * 2.4);
  float localReach = max(0.10, reach * horizMask * (0.76 + 0.24 * surge1 + 0.14 * surge2));

  float ny = y / localReach;
  // Carve dramatic dark turbulent pockets inside the flame mass so it never turns into a flat sheet.
  float clefts = smoothstep(0.24, 0.76, body);
  float primaryShape = (1.0 - ny)
    + (body - 0.47) * 0.98
    + (tongues - 0.42) * (0.66 + 0.22 * lv) * smoothstep(0.03, 0.72, ny);

  float primaryHeat = smoothstep(0.08, 1.08, primaryShape) * mix(0.68, 0.96, lv) * mix(0.72, 1.08, clefts);

  // Sharp glowing plasma ridges licking upward inside the flame volume.
  float ridgeVeins = pow(clamp(tongues, 0.0, 1.0), 2.8) * smoothstep(0.06, 0.52, primaryShape);
  primaryHeat += ridgeVeins * mix(0.26, 0.48, lv);

  // --- Layer 2: Counter-drifting foreground licking tongues ---
  vec2 fp2 = vec2(p.x * 1.42 + y * (lean * 0.52 + 0.14), y * yStretch * 1.10);
  float w3 = fbm(fp2 * vec2(1.40, 0.95) - vec2(2.7, uTime * spd * 1.42));
  vec2 warped2 = fp2 + vec2((w3 - 0.49) * 0.92 * whip, -uTime * spd * 0.18);
  float fgTongues = ridgedFbm(warped2 * vec2(2.05, 1.32) - vec2(0.0, uTime * spd * 2.02));

  float fgReach = localReach * mix(0.56, 0.78, lv);
  float fgNy = y / max(fgReach, 0.08);
  float fgShape = (1.0 - fgNy) + (fgTongues - 0.44) * 0.92;
  float fgHeat = smoothstep(0.16, 1.05, fgShape) * mix(0.42, 0.82, lv);

  // --- Layer 3: Sculpted molten ember bed at the very bottom (textured, never flat white) ---
  float baseTurbulence = ridgedFbm(vec2(p.x * 2.6 - uTime * 0.55, y * 4.5 - uTime * spd * 1.35));
  float baseBand = exp(-y * mix(13.0, 8.2, lv)) * horizMask * (0.48 + 0.62 * baseTurbulence);
  float pulse = 0.88 + 0.12 * sin(uTime * (4.8 + lv * 2.0) + p.x * 1.2);
  float coreHeat = baseBand * mix(0.42, 0.78, lv) * pulse * mix(1.0, 0.48, hp);

  // Keep left side under white player names hotter in crimson/orange rather than white-out,
  // and temper heat directly over bright portrait art so screen-blending never washes it out.
  float textCalm = hero
    ? mix(0.76, 1.0, smoothstep(0.05, 0.52, fx))
    : isMatch
      ? mix(0.74, 1.0, smoothstep(0.05, 0.48, fx))
      : mix(0.72, 1.0, smoothstep(0.04, 0.48, fx));
  float portraitCalm = mix(1.0, 0.82, hp) * (1.0 - overPortrait * 0.24);

  // Calibrated heat sum: keeps rich fiery crimson/orange texture across the body while
  // letting colliding turbulent ridges and the molten bottom edge flash golden-white!
  float combinedHeat = (max(primaryHeat, fgHeat * 0.88) + min(primaryHeat, fgHeat) * 0.24 + coreHeat * 0.42) * textCalm * portraitCalm;
  vec3 col = blackbodyFire(combinedHeat);

  // Razor-bright incandescent yellow-gold filaments strictly where hot ridges collide.
  float hotFilaments = pow(clamp(primaryHeat * fgHeat * ridgeVeins * 2.2, 0.0, 1.0), 1.45) * textCalm * portraitCalm;
  col += vec3(2.8, 1.95, 0.55) * hotFilaments * (0.55 + 0.55 * lv) * mix(1.0, 0.65, hp);

  // --- Layer 4: Warm atmospheric furnace glow radiating into the banner ---
  float bloomFalloff = exp(-y * mix(3.6, 2.0, lv));
  float bloomPulse = 0.88 + 0.12 * sin(uTime * 3.8 + fx * 3.5);
  vec3 furnaceGlow = mix(vec3(0.85, 0.15, 0.015), vec3(1.18, 0.30, 0.03), lv);
  col += furnaceGlow * bloomFalloff * horizMask * mix(0.18, 0.38, lv) * bloomPulse * textCalm * mix(1.0, 0.42, hp);

  // --- Layer 5: Crisp glowing sparks rising across the full height ---
  col += renderEmbers(vec2(fx, y), asp, uTime, lv, mix(horizMask, 1.0, hp * 0.45)) * mix(1.0, 0.90, hp);

  // Subtle top-edge feather so tall Stage 5 licks never hard-clip at the card border.
  float topSoft = smoothstep(1.0, 0.90, y);
  col *= mix(1.0, topSoft, 0.55);

  // Saturation-preserving filmic tone-map (per-channel soft shoulder keeps orange fiery, not milky).
  float exposure = mix(0.78, 0.96, lv);
  vec3 x = col * exposure;
  col = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14);

  // Clean dark cutoff so empty areas fall to pure black for mix-blend-screen.
  col = max(col - 0.014, 0.0) / 0.986;

  // Valid premultiplied alpha: 0 in empty black, 1 in blazing fire.
  float alpha = clamp(max(col.r, max(col.g, col.b)), 0.0, 1.0);
  gl_FragColor = vec4(col, alpha);
}
`
