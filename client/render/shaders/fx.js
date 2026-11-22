// Everything see-through: particles, shadow blobs, beacons over hobs and lightning, and name tags.
import { FRAME, ROTATE, OUTPUT } from './common.js';

// output is premultiplied, so alpha 0 is additive and both kinds share one draw
const PREMULTIPLIED = `
vec4 premultiplied(vec3 c, float alpha, float opacity) {
#ifdef DIRECT
  c = pow(max(tonemap(c), 0.0), vec3(1.0 / 2.2));
#endif
  return vec4(c * alpha, alpha * opacity);
}
`;

export const particleVS = `
${FRAME}
${ROTATE}
uniform vec3 uRight, uUp;
layout(location=4) in vec4 iPos;    // centre, size
layout(location=5) in vec4 iColor;
layout(location=6) in vec4 iShape;  // kind, rotation, age 0..1
out vec2 vP;
out vec4 vColor;
flat out vec4 vShape;

void main() {
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  vP = c; vColor = iColor; vShape = iShape;
  vec2 r = rot(iShape.y) * c;
  vec3 offset;
  if (iShape.x > 2.5) offset = vec3(c.x, 0.0, c.y);              // flat ring on the ground
  else {
    if (iShape.x > 1.5) r.x *= abs(sin(iShape.z * 19.0 + iShape.y));   // confetti tumbles
    offset = uRight * r.x + uUp * r.y;
  }
  gl_Position = uViewProj * vec4(iPos.xyz + offset * iPos.w, 1.0);
}`;

export const particleFS = `
${OUTPUT}
${PREMULTIPLIED}
in vec2 vP;
in vec4 vColor;
flat in vec4 vShape;
out vec4 outColor;

void main() {
  float d = length(vP), alpha, opacity = 1.0;
  vec3 c = vColor.rgb;
  if (vShape.x < 0.5) {              // puff
    alpha = (1.0 - smoothstep(0.35, 1.0, d + 0.12 * sin(atan(vP.y, vP.x) * 5.0 + vShape.y * 7.0)));
    c *= 0.86 + 0.14 * vP.y;
  } else if (vShape.x < 1.5) {       // spark
    alpha = max(0.0, 1.0 - d); alpha *= alpha; opacity = 0.0;
  } else if (vShape.x < 2.5) {       // confetti
    alpha = step(abs(vP.y), 0.55);
  } else {                           // ring
    alpha = (1.0 - smoothstep(0.0, 0.22, abs(d - 0.78))); opacity = 0.3;
  }
  alpha *= vColor.a;
  if (alpha < 0.004) discard;
  outColor = premultiplied(c, alpha, opacity);
}`;

export const blobVS = `
${FRAME}
layout(location=4) in vec4 iPos;     // centre, radius
layout(location=5) in vec4 iNormal;  // normal, strength
out vec2 vP;
out float vStrength;

void main() {
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  vec3 n = iNormal.xyz, t = normalize(vec3(n.y, -n.x, 0.0)), b = cross(t, n);
  vP = c; vStrength = iNormal.w;
  gl_Position = uViewProj * vec4(iPos.xyz + n * 0.04 + (t * c.x + b * c.y) * iPos.w, 1.0);
}`;

export const blobFS = `
in vec2 vP;
in float vStrength;
out vec4 outColor;
void main() {
  outColor = vec4(0.02, 0.03, 0.06, 1.0) * (1.0 - smoothstep(0.3, 1.0, length(vP))) * vStrength;
}`;

export const beamVS = `
${FRAME}
layout(location=4) in vec4 iBase;   // foot, radius
layout(location=5) in vec4 iColor;  // rgb, strength
layout(location=6) in vec4 iShape;  // height, kind (0 heat, 1 lightning)
out vec2 vP;
out vec4 vColor;
flat out vec4 vShape;

void main() {
  vec2 c = vec2(float(gl_VertexID & 1) * 2.0 - 1.0, gl_VertexID >> 1);
  vec3 side = normalize(vec3(-(uEye.z - iBase.z), 0.0, uEye.x - iBase.x));
  vP = c; vColor = iColor; vShape = iShape;
  gl_Position = uViewProj * vec4(iBase.xyz + side * c.x * iBase.w + vec3(0.0, c.y * iShape.x, 0.0), 1.0);
}`;

export const beamFS = `
uniform float uTime;
${OUTPUT}
${PREMULTIPLIED}
in vec2 vP;
in vec4 vColor;
flat in vec4 vShape;
out vec4 outColor;

void main() {
  float a;
  if (vShape.y < 0.5) {
    float wave = 0.65 + 0.35 * sin(vP.y * 20.0 - uTime * 6.0 + vP.x * 3.0);
    a = (1.0 - vP.x * vP.x) * (1.0 - vP.y) * (1.0 - vP.y) * wave;
  } else {
    float y = vP.y * 26.0, seed = floor(uTime * 24.0);
    float j0 = fract(sin(floor(y) * 12.9 + seed) * 437.5) - 0.5, j1 = fract(sin(floor(y + 1.0) * 12.9 + seed) * 437.5) - 0.5;
    float d = abs(vP.x - mix(j0, j1, fract(y)) * 0.8);
    a = (1.0 - smoothstep(0.0, 0.1, d)) + 0.3 * (1.0 - smoothstep(0.0, 0.6, d));
  }
  outColor = premultiplied(vColor.rgb, a * vColor.a, 0.0);
}`;

export const labelVS = `
${FRAME}
uniform vec2 uLabelSize;
layout(location=4) in vec4 iPos;    // world, atlas cell
layout(location=5) in vec4 iStyle;  // rgb, alpha
out vec2 vUv;
out vec4 vStyle;

void main() {
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec2 cell = vec2(mod(iPos.w, 4.0), floor(iPos.w / 4.0));
  vUv = (cell + vec2(c.x, 1.0 - c.y)) / vec2(4.0, 16.0);
  vStyle = iStyle;
  vec4 p = uViewProj * vec4(iPos.xyz, 1.0);
  p.xy += (c - vec2(0.5, 0.0)) * uLabelSize * p.w;
  gl_Position = p;
}`;

export const labelFS = `
uniform sampler2D uAtlas;
in vec2 vUv;
in vec4 vStyle;
out vec4 outColor;
void main() {
  vec4 t = texture(uAtlas, vUv);   // red: the letters; alpha: letters and their outline
  outColor = vec4(mix(vec3(0.01, 0.05, 0.07), vStyle.rgb, t.r), 1.0) * t.a * vStyle.a;
}`;
