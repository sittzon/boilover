// The level's own surfaces: rounded primitives stretched without distorting their bevels, with procedural finishes.
import { FRAME, ATMOSPHERE, LIGHTING, OUTPUT } from './common.js';
import { STYLE } from '../../../shared/levels/builder.js';

const IS = Object.entries(STYLE).map(([name, n]) => `#define ${name} ${n}`).join('\n');

// aSign: which way this vertex sits from the centre; aNormal: its direction on the bevel
export const deckVS = `
${FRAME}
layout(location=0) in vec3 aSign;
layout(location=1) in vec3 aNormal;
layout(location=4) in vec4 iRow0;
layout(location=5) in vec4 iRow1;
layout(location=6) in vec4 iRow2;
layout(location=7) in vec4 iSize;    // half extents, bevel
layout(location=8) in vec4 iColA;    // rgb, style
layout(location=9) in vec4 iColB;    // rgb, state
out vec3 vWorld, vLocal, vNormal, vLocalNormal;
flat out vec4 vSize, vColA, vColB;

void main() {
  vec3 local = aSign * (iSize.xyz - iSize.w) + aNormal * iSize.w;
  vec4 p = vec4(local, 1.0);
  vWorld = vec3(dot(iRow0, p), dot(iRow1, p), dot(iRow2, p));
  vNormal = vec3(dot(iRow0.xyz, aNormal), dot(iRow1.xyz, aNormal), dot(iRow2.xyz, aNormal));
  vLocal = local;
  vLocalNormal = aNormal;
  vSize = iSize; vColA = iColA; vColB = iColB;
  gl_Position = uViewProj * vec4(vWorld, 1.0);
}`;

export const deckFS = `
${IS}
${FRAME}
${ATMOSPHERE}
${LIGHTING}
${OUTPUT}
in vec3 vWorld, vLocal, vNormal, vLocalNormal;
flat in vec4 vSize, vColA, vColB;
out vec4 outColor;

// a line every 'period', 'width' wide, filtered
float lines(float x, float period, float width) {
  float u = x / period, fw = max(fwidth(u), 1e-4), half_ = width / period * 0.5;
  float d = abs(fract(u + 0.5) - 0.5);
  float crisp = clamp((half_ - d) / fw + 0.5, 0.0, 1.0);
  return mix(crisp, half_ * 2.0, clamp(fw * 2.0 - 0.4, 0.0, 1.0));
}
float checker(vec2 p) {
  vec2 w = fwidth(p) + 0.001;
  vec2 i = 2.0 * (abs(fract((p - 0.5 * w) * 0.5) - 0.5) - abs(fract((p + 0.5 * w) * 0.5) - 0.5)) / w;
  return 0.5 - 0.5 * i.x * i.y;
}
float stripes(float x) {
  float w = fwidth(x) + 0.001;
  float i = 2.0 * (abs(fract((x - 0.5 * w) * 0.5) - 0.5) - abs(fract((x + 0.5 * w) * 0.5) - 0.5)) / w;
  return 0.5 - 0.5 * i;
}
float band(float x, float lo, float hi) {
  float w = fwidth(x) + 0.001;
  return smoothstep(lo - w, lo + w, x) - smoothstep(hi - w, hi + w, x);
}

void main() {
  int style = int(vColA.a + 0.5);
  vec3 a = vColA.rgb, b = vColB.rgb, albedo = a, glow = vec3(0.0);
  float state = vColB.a, metal = 0.0, rough = 0.3;
  vec3 n = normalize(vNormal), p = vLocal;
  float up = smoothstep(0.75, 0.95, normalize(vLocalNormal).y);
  float r = length(p.xz), ang = atan(p.z, p.x);

  if (style == TILE) {
    albedo = mix(a, mix(a, b, 0.75), checker(p.xz / 2.0));
#ifndef LOW
    float grout = max(lines(p.x, 2.0, 0.07), lines(p.z, 2.0, 0.07));
    albedo *= 1.0 - grout * 0.28;
    rough = mix(0.16, 0.8, grout);
#endif
    albedo = mix(b * 0.55, albedo, up);
  } else if (style == COG) {
    float rings = max(band(r, vSize.x - 0.75, vSize.x - 0.4), band(r, vSize.x * 0.42, vSize.x * 0.42 + 0.25));
    float spokes = lines(ang * 4.0 / 3.14159, 1.0, 0.16) * band(r, vSize.x * 0.42, vSize.x - 0.75);
    float trim = max(rings, spokes);
    albedo = mix(b, mix(a, b, trim), up);
    metal = mix(0.75, trim * 0.75, up);
    rough = 0.26;
  } else if (style == COPPER) {
    metal = 0.8; rough = 0.3;
#ifndef LOW
    float seam = max(lines(p.x, 2.4, 0.06), lines(p.z + p.y, 2.4, 0.06));
    float rivet = lines(p.x + 0.2, 2.4, 0.16) * lines(p.z + p.y, 0.6, 0.16);
    albedo = mix(a * (1.0 - seam * 0.4), a * 1.5, rivet);
#endif
  } else if (style == BRASS) {
    metal = 0.85; rough = 0.24;
    albedo = mix(a, a * 0.55, lines(p.z, 4.0, 0.3) * 0.6);
  } else if (style == STRIPE) {
    albedo = mix(a, b, stripes((p.x + p.y + p.z) * 1.25));
    rough = 0.22;
  } else if (style == WOOD) {
    float along = vSize.z > vSize.x ? p.z : p.x, plank = floor(along / 0.9);
    float tone = fract(sin(plank * 91.7) * 4375.5);
    albedo = mix(a, b, tone * 0.45 + 0.65 * lines(along, 0.9, 0.09));
    rough = 0.7;
  } else if (style == BELT) {
    float t = p.z - state * uTime, chevron = t + abs(fract(p.x / 2.4) - 0.5) * 1.6 * sign(state);
    albedo = mix(a * (1.0 - 0.35 * lines(t, 0.5, 0.08)), b, lines(chevron, 3.0, 0.45) * up * step(abs(p.x), vSize.x - 0.5));
    float edge = step(vSize.x - 0.42, abs(p.x));
    albedo = mix(albedo, b, edge); metal = edge * 0.8;
    rough = 0.6;
  } else if (style == GLAZE) {
    float chevron = p.z + abs(fract(p.x / 6.0) - 0.5) * 3.0 + uTime * 2.5;
    albedo = mix(a, b, lines(chevron, 7.0, 1.1) * up * 0.8);
    albedo *= 0.94 + 0.06 * sin(p.x * 0.9 + sin(p.z * 0.4) * 2.0);
    rough = 0.07;
  } else if (style == HOB) {
    float heat = clamp(state, 0.0, 1.0), coil = lines(r + ang * 0.0955, 0.6, 0.26) * band(r, 0.35, vSize.x - 0.35) * up;
    albedo = mix(a, vec3(0.16, 0.11, 0.1), coil);
    glow = b * coil * heat * (2.1 + 0.6 * sin(uTime * 9.0 + r * 3.0)) + b * heat * 0.14 * up;
    metal = 0.5; rough = 0.35;
  } else if (style == FINISH) {
    albedo = mix(a, b, checker(p.xz / 0.7));
  } else if (style == RUBBER) {
    rough = 0.9;
  }

  float ao = 1.0;
  if (style != BELT && style != HOB) {
    // sides darken toward the underside
    ao = mix(0.5 + 0.5 * smoothstep(-vSize.y, vSize.y, p.y), 1.0, up);
    ao *= smoothstep(-1.0, 0.3, normalize(vLocalNormal).y) * 0.5 + 0.5;
    if (state > 0.0) {   // about to fall
      float pulse = 0.5 + 0.5 * sin(uTime * (10.0 + 14.0 * state));
      vec3 danger = vec3(1.0, 0.2, 0.06);
      albedo = mix(albedo, danger, pulse * 0.75);
      glow = danger * pulse * state * 0.7;
    }
  }
  outColor = outputColor(shade(Surface(albedo * 0.84, metal, rough, glow, ao), n, vWorld));
}`;
