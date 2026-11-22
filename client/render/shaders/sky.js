// The sky and the sea of cloud under the course, drawn behind everything from one baked noise texture.
import { FRAME, ROTATE, ATMOSPHERE, OUTPUT } from './common.js';

export const screenVS = `
out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 1.0, 1.0);
}`;

export const skyFS = `
${FRAME}
${ROTATE}
${ATMOSPHERE}
${OUTPUT}
uniform mat4 uInvViewProj;
uniform sampler2D uNoise;
in vec2 vUv;
out vec4 outColor;

void main() {
  vec4 far = uInvViewProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec3 d = normalize(far.xyz / far.w - uEye);
  vec3 c = skyGradient(d);
  float s = max(dot(d, uSunDir), 0.0);
  c += uSunColor * (smoothstep(0.9988, 0.9994, s) * 5.0 + pow(s, 90.0) * 0.45);

  if (d.y > 0.02) {
    vec2 q = d.xz / (d.y + 0.22);
    float w = texture(uNoise, q * vec2(0.14, 0.3) + uTime * 0.0025).r;
#ifndef LOW
    w = w * 0.7 + 0.3 * texture(uNoise, rot(0.7) * q * 0.55 + uTime * 0.004).r;
#endif
    float cloud = smoothstep(0.52, 0.8, w) * smoothstep(0.02, 0.2, d.y);
    c = mix(c, uHorizon * 1.05 + uSunColor * (0.12 + 0.3 * s * s * s), cloud * 0.7);
  }

  float drop = uEye.y - uSeaY;
  if (d.y < 0.0 && drop > 0.0) {
    float t = drop / -d.y;
    vec2 q = (uEye.xz + d.xz * t) * 0.008 + vec2(uTime * 0.004, uTime * 0.002);
    float h = texture(uNoise, q).r;
#ifdef LOW
    vec3 sea = uSea * (0.65 + 0.6 * h);
#else
    h = h * 0.72 + 0.28 * texture(uNoise, q * 4.1 - uTime * 0.006).r;
    vec2 toward = uSunDir.xz * 0.012;
    float lit = h - (texture(uNoise, q + toward).r * 0.72 + 0.28 * texture(uNoise, q * 4.1 - uTime * 0.006 + toward * 2.0).r);
    vec3 sea = uSea * (0.6 + 0.55 * h) + uSunColor * (max(lit, 0.0) * 1.1 + 0.05 * h * h);
#endif
    c = mix(sea, c, 1.0 - exp(-t * 0.0026));
  }
  outColor = outputColor(c);
}`;
