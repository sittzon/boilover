// What every Boilover shader shares: the frame's uniforms, lighting, fog and output.
export const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler2DShadow;
`;

export const FRAME = `
uniform mat4 uViewProj;
uniform vec3 uEye;
uniform float uTime;
`;

export const ROTATE = `
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
`;

export const OUTPUT = `
vec3 tonemap(vec3 c) {   // Khronos PBR neutral: keeps enamel colours saturated
  const float start = 0.76, desat = 0.15;
  float x = min(c.r, min(c.g, c.b));
  c -= x < 0.08 ? x - 6.25 * x * x : 0.04;
  float peak = max(c.r, max(c.g, c.b));
  if (peak < start) return c;
  float d = 1.0 - start, next = 1.0 - d * d / (peak + d - start);
  c *= next / peak;
  float g = 1.0 - 1.0 / (desat * (peak - next) + 1.0);
  return mix(c, vec3(next), g);
}
vec4 outputColor(vec3 c) {
#ifdef DIRECT
  return vec4(pow(max(tonemap(c), 0.0), vec3(1.0 / 2.2)), 1.0);
#else
  return vec4(c, 1.0);
#endif
}
`;

export const ATMOSPHERE = `
uniform vec3 uSunDir, uSunColor, uZenith, uHorizon, uBounce, uSea;
uniform float uSeaY, uFogDensity, uFlash;

vec3 skyGradient(vec3 d) {
  float up = clamp(d.y, 0.0, 1.0), s = max(dot(d, uSunDir), 0.0);
  vec3 c = mix(uHorizon, uZenith, 1.0 - (1.0 - up) * (1.0 - up) * (1.0 - up));
  c = mix(c, uBounce, (1.0 - smoothstep(-0.55, 0.0, d.y)));
  return c + uSunColor * (0.10 * s * s * s + uFlash * 0.35);
}
vec3 applyFog(vec3 color, vec3 world) {
  vec3 v = world - uEye;
  float d = length(v), far = 1.0 - exp(-max(d - 22.0, 0.0) * uFogDensity);
  float s = max(dot(v / max(d, 1e-3), uSunDir), 0.0);
  color = mix(color, uHorizon + uSunColor * 0.16 * s * s * s, far * 0.85);
  return mix(color, uSea, (1.0 - smoothstep(uSeaY + 1.0, uSeaY + 13.0, world.y)) * 0.96);   // down into the cloud sea
}
`;

export const LIGHTING = `
#ifdef SHADOWS
uniform sampler2DShadow uShadow;
uniform mat4 uShadowMat;
uniform float uShadowTexel;

float shadowAt(vec3 world, vec3 n) {
  vec4 sp = uShadowMat * vec4(world + n * 0.05, 1.0);
  vec3 p = sp.xyz * 0.5 + 0.5;
  vec2 edge = abs(p.xy - 0.5);
  float outside = smoothstep(0.42, 0.5, max(edge.x, edge.y));
  if (outside >= 1.0 || p.z > 1.0) return 1.0;
  float z = p.z - 0.0012, t = uShadowTexel;
#ifdef LOW
  float s = texture(uShadow, vec3(p.xy, z));
#else
  float s = (texture(uShadow, vec3(p.xy + vec2(-1.2, -0.4) * t, z)) + texture(uShadow, vec3(p.xy + vec2(0.4, -1.2) * t, z))
           + texture(uShadow, vec3(p.xy + vec2(1.2, 0.4) * t, z)) + texture(uShadow, vec3(p.xy + vec2(-0.4, 1.2) * t, z))) * 0.25;
#endif
  return mix(s, 1.0, outside);
}
#else
float shadowAt(vec3 world, vec3 n) { return 1.0; }
#endif

struct Surface {
  vec3 albedo;
  float metal;
  float rough;
  vec3 glow;
  float ao;
};

vec3 shade(Surface m, vec3 n, vec3 world) {
  vec3 v = normalize(uEye - world);
  float nl = dot(n, uSunDir), sun = max(nl, 0.0);
  if (sun > 0.0) sun *= shadowAt(world, n);
  vec3 sky = mix(uBounce, mix(uHorizon, uZenith, 0.55), n.y * 0.5 + 0.5);
  vec3 diffuse = m.albedo * (1.0 - m.metal * 0.85);
  vec3 c = diffuse * (uSunColor * sun + (sky + uFlash) * m.ao);
  float fres = 1.0 - max(dot(n, v), 0.0);
#ifdef LOW
  vec3 h = normalize(v + uSunDir);
  float k = max(dot(n, h), 0.0); k *= k; k *= k; k *= k; k *= k;
  c += mix(vec3(0.25), m.albedo, m.metal) * uSunColor * k * (1.0 - m.rough) * sun;
  c += mix(m.albedo * m.metal * 0.55, vec3(0.16), fres * fres * (1.0 - m.rough)) * sky * m.ao;
#else
  vec3 f0 = mix(vec3(0.045), m.albedo, m.metal);
  vec3 h = normalize(v + uSunDir);
  float nh = max(dot(n, h), 0.0), vh = max(dot(v, h), 0.0);
  float a = max(m.rough * m.rough, 0.02), a2 = a * a, den = nh * nh * (a2 - 1.0) + 1.0;
  float spec = a2 / (4.0 * den * den * max(vh * vh, 0.2) * (m.rough * 4.0 + 2.0));
  float f5 = 1.0 - vh; f5 *= f5 * f5 * f5 * f5;
  c += (f0 + (1.0 - f0) * f5) * uSunColor * min(spec, 9.0) * sun;

  // the kitchen reflected: sky, plus a long soft window that gives enamel and copper their sweep
  vec3 r = reflect(-v, n);
  vec3 env = mix(skyGradient(r), sky, m.rough);
  float window = (1.0 - smoothstep(0.0, 0.16, abs(r.y - 0.42))) * smoothstep(-0.2, 0.7, dot(r.xz, vec2(-0.6, 0.8)));
  env += (uHorizon + 0.25) * window * (1.0 - m.rough) * 0.8;
  float f = fres * fres; f *= f * fres;
  c += (f0 + (max(vec3(1.0 - m.rough), f0) - f0) * f) * env * m.ao;
  c += sky * fres * fres * fres * 0.14 * m.ao;   // rim
#endif
  return applyFog(c + m.glow, world);
}
`;
