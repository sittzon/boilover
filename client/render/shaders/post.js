// The HDR path of the high presets: bloom, light shafts and the final grade.
import { OUTPUT } from './common.js';

export const downFS = `
uniform sampler2D uSource;
uniform vec2 uTexel;
uniform float uThreshold;
in vec2 vUv;
out vec4 outColor;
void main() {
  vec3 c = (texture(uSource, vUv + uTexel * vec2(-1.0, -1.0)).rgb + texture(uSource, vUv + uTexel * vec2(1.0, -1.0)).rgb
          + texture(uSource, vUv + uTexel * vec2(-1.0, 1.0)).rgb + texture(uSource, vUv + uTexel * vec2(1.0, 1.0)).rgb) * 0.25;
  if (uThreshold > 0.0) {
    c = min(c, vec3(8.0));
    float b = max(c.r, max(c.g, c.b));
    c *= max(b - uThreshold, 0.0) / max(b, 1e-3);
  }
  outColor = vec4(c, 1.0);
}`;

export const upFS = `
uniform sampler2D uSource;
uniform vec2 uTexel;
in vec2 vUv;
out vec4 outColor;
void main() {
  vec3 c = texture(uSource, vUv).rgb * 4.0;
  for (int i = 0; i < 4; i++) {
    vec2 o = i == 0 ? vec2(-1.0, 0.0) : i == 1 ? vec2(1.0, 0.0) : i == 2 ? vec2(0.0, -1.0) : vec2(0.0, 1.0);
    c += texture(uSource, vUv + o * uTexel * 1.6).rgb;
  }
  outColor = vec4(c * 0.1, 1.0);
}`;

export const gradeFS = `
${OUTPUT}
uniform sampler2D uScene, uBloom;
uniform float uBloomAmount, uRays, uTime, uSpeed;
uniform vec2 uSunScreen;
uniform vec3 uRayColor;
in vec2 vUv;
out vec4 outColor;

void main() {
  vec2 centred = vUv - 0.5;
  vec3 c = texture(uScene, vUv).rgb;
  float edge = dot(centred, centred);
  if (uSpeed > 0.0 && edge > 0.06) {   // a radial smear at the rim while blasting
    vec3 smear = c;
    for (int i = 1; i < 5; i++) smear += texture(uScene, vUv - centred * float(i) * 0.006 * uSpeed).rgb;
    c = mix(c, smear / 5.0, smoothstep(0.06, 0.25, edge));
  }
  if (uBloomAmount > 0.0) {
    c += texture(uBloom, vUv).rgb * uBloomAmount;
    if (uRays > 0.0) {
      vec2 stepTo = (uSunScreen - vUv) / 12.0, q = vUv;
      float weight = 1.0;
      vec3 rays = vec3(0.0);
      for (int i = 0; i < 12; i++) { q += stepTo; rays += texture(uBloom, q).rgb * weight; weight *= 0.9; }
      c += rays * uRayColor * uRays * 0.022;
    }
  }
  c *= 1.0 - edge * 0.38;
  c = pow(max(tonemap(c), 0.0), vec3(1.0 / 2.2));
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.16);
  c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)) + uTime) * 43758.5453) - 0.5) / 255.0;
  outColor = vec4(c, 1.0);
}`;
