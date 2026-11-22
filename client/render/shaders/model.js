// The Blender meshes: props by matrix, and the kettle folk, whose bones are posed here from a few numbers each,
// so 64 of them are a handful of draw calls and no per-bone work on the CPU.
import { FRAME, ROTATE, ATMOSPHERE, LIGHTING, OUTPUT } from './common.js';
import { PALETTE } from '../palette.js';

const TONGUE = PALETTE.length - 2;   // the last two in tools/blender/kit.py: tongue, shine
const n = (v) => (Number.isInteger(v) ? `${v}.0` : `${v}`);
const MATERIALS = `
const vec3 MAT_COLOR[${PALETTE.length}] = vec3[](${PALETTE.map((m) => `vec3(${n(m[0])},${n(m[1])},${n(m[2])})`).join(',')});
const vec3 MAT_PROPS[${PALETTE.length}] = vec3[](${PALETTE.map((m) => `vec3(${n(m[3])},${n(m[4])},${n(m[5])})`).join(',')});
`;

const MODEL_OUT = `
${MATERIALS}
out vec3 vWorld, vNormal;
out float vAO;
flat out vec3 vColor, vProps;
flat out float vFade;

void material(float code, vec3 tint, vec3 tint2) {
  float m = mod(code, 32.0);
  int id = int(m);
  vAO = fract(m) / 0.96;
  vColor = id == 0 ? tint : id == 1 ? tint2 : MAT_COLOR[id];
  vProps = MAT_PROPS[id];
}
`;

export const propVS = `
${FRAME}
${MODEL_OUT}
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=2) in float aPacked;
layout(location=4) in vec4 iRow0;
layout(location=5) in vec4 iRow1;
layout(location=6) in vec4 iRow2;
layout(location=7) in vec4 iTint;
layout(location=8) in vec4 iTint2;

void main() {
  vec4 p = vec4(aPos, 1.0);
  vWorld = vec3(dot(iRow0, p), dot(iRow1, p), dot(iRow2, p));
  vNormal = vec3(dot(iRow0.xyz, aNormal), dot(iRow1.xyz, aNormal), dot(iRow2.xyz, aNormal));
  material(aPacked, iTint.rgb, iTint2.rgb);
  vFade = 0.0;
  gl_Position = uViewProj * vec4(vWorld, 1.0);
}`;

// The pivots match tools/blender/characters.py.
export const kettleVS = `
${FRAME}
${ROTATE}
${MODEL_OUT}
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=2) in float aPacked;
layout(location=4) in vec4 iPlace;   // position, yaw
layout(location=5) in vec4 iGait;    // stride phase, run 0..1, air 0..1, squash
layout(location=6) in vec4 iPose;    // pitch, roll, blink 0..1, flail 0..1
layout(location=7) in vec4 iTint;    // rgb, pressure 0..1
layout(location=8) in vec4 iTint2;   // rgb, scale
layout(location=9) in vec4 iMood;    // lid rattle, wave, see-through 0..1, joy 0..1

void main() {
  int bone = int(aPacked / 32.0);
  vec3 p = aPos, n = aNormal;
  float phase = iGait.x, run = iGait.y, air = iGait.z, flail = iPose.w, swing = sin(phase);
  float joy = iMood.w * (1.0 - flail), wave = iMood.y;
  float idle = (1.0 - run) * (1.0 - air) * (1.0 - flail);
  float grin = max(smoothstep(0.45, 0.8, joy), iPose.z);   // delight, and a blink, close the eyes into arches

  if (bone == 1) {          // lid, and the hat on it
    float rattle = iMood.x;
    p -= vec3(0.0, 1.06, 0.0);
    mat2 r = rot(sin(uTime * 37.0 + phase) * 0.12 * rattle + swing * 0.04 * run + sin(uTime * 3.1 + phase) * 0.035 * idle + joy * sin(uTime * 19.0) * 0.07);
    p.xy = r * p.xy; n.xy = r * n.xy;
    p += vec3(0.0, 1.06 + rattle * 0.12 * abs(sin(uTime * 23.0 + phase)) + run * 0.03 * max(0.0, cos(phase * 2.0)) + joy * 0.035 * abs(sin(uTime * 12.0)), 0.0);
  } else if (bone == 2 || bone == 3) {   // arms
    float side = bone == 3 ? 1.0 : -1.0;
    vec3 pivot = vec3(side * 0.45, 0.66, 0.0);
    float fore = -swing * side * 0.95 * run * (1.0 - air) + flail * sin(uTime * 21.0 + side * 1.7) * 1.4;
    float lift = 0.5 + air * 1.05 + flail * 1.2 + 0.1 * sin(uTime * 3.1 + phase + side) * idle;
    lift += joy * (1.0 - air) * (1.0 - wave) * (1.05 + 0.25 * sin(uTime * 11.0 + side));
    if (side < 0.0) lift += wave * (2.3 + 0.4 * sin(uTime * 14.0));
    p -= pivot;
    mat2 rx = rot(fore), rz = rot(side * lift);
    p.yz = rx * p.yz; n.yz = rx * n.yz;
    p.xy = rz * p.xy; n.xy = rz * n.xy;
    p += pivot;
  } else if (bone == 4 || bone == 5) {   // legs
    float side = bone == 5 ? 1.0 : -1.0;
    vec3 pivot = vec3(side * 0.2, 0.36, 0.0);
    float fore = swing * side * 1.05 * run * (1.0 - air) + air * (side * 0.45 - 0.2) + flail * sin(uTime * 17.0 + side) * 0.8;
    p -= pivot;
    mat2 rx = rot(fore);
    p.yz = rx * p.yz; n.yz = rx * n.yz;
    p += pivot;
    p.y += max(0.0, cos(phase) * side) * 0.12 * run * (1.0 - air);
  } else if (bone == 6 || bone == 8) {   // eyes, and the happy arches that replace them
    vec2 centre = vec2(p.x < 0.0 ? -0.135 : 0.135, 0.8);
    float wasX = p.x;
    vec2 size;
    if (bone == 6) {
      float glance = sin(uTime * 0.9 + phase) * sin(uTime * 0.37 + phase * 2.0) * 0.008 * idle;
      size = vec2(1.0 + 0.14 * flail, 1.0 + 0.1 * air + 0.2 * flail) * (1.0 - grin);
      p.xy = centre + vec2(glance, 0.0) + (p.xy - centre) * size;
    } else {
      size = vec2(grin);
      p.xy = centre + (p.xy - centre) * size;
    }
    p.z += (p.x * p.x - wasX * wasX) / 0.96;   // paint keeps to the belly's curve as it moves
    if (size.x < 0.02) p.z = 0.0;              // folded away: back inside the kettle, not a speck on the face
  } else if (bone == 7) {   // the mouth: a smile, wider running, widest for joy, an "o" when knocked over
    vec2 top = vec2(0.0, 0.655);
    float wasX = p.x;
    float happy = max(joy, 0.35 * run);
    vec2 size = mix(vec2(1.0 + 0.16 * happy, 1.0 + 0.2 * happy + 0.08 * air), vec2(0.86, 1.15), flail);
    p.xy = top + (p.xy - top) * size;
    p.z += (p.x * p.x - wasX * wasX) / 0.96;
  }

  float s = iGait.w;
  vec3 squash = vec3(1.0 + (1.0 - s) * 0.6, s, 1.0 + (1.0 - s) * 0.6);
  p *= squash; n /= squash;

  // standing still, they sway to the band
  mat2 tilt = rot(iPose.x), roll = rot(iPose.y + sin(uTime * 3.1 + phase) * 0.065 * idle);
  p.y -= 0.6;
  p.yz = tilt * p.yz; n.yz = tilt * n.yz;
  p.xy = roll * p.xy; n.xy = roll * n.xy;
  p.y += 0.6 + abs(swing) * 0.09 * run * (1.0 - air) + abs(sin(uTime * 3.1 + phase)) * 0.035 * idle * float(bone != 4 && bone != 5);

  float c = cos(iPlace.w), z = sin(iPlace.w);
  p = vec3(c * p.x + z * p.z, p.y, c * p.z - z * p.x) * iTint2.a;
  n = vec3(c * n.x + z * n.z, n.y, c * n.z - z * n.x);
  vWorld = p + iPlace.xyz;
  vNormal = n;
  vFade = iMood.z;
  material(aPacked, iTint.rgb, iTint2.rgb);
  // painted on the enamel, so on the dark enamels the closed eyes are light and the smile brighter
  float darkEnamel = 1.0 - step(0.13, dot(iTint.rgb, vec3(0.2126, 0.7152, 0.0722)));
  if (bone == 8) vColor = mix(vColor, vec3(1.0, 0.93, 0.78), darkEnamel);
  if (bone == 7 && int(mod(aPacked, 32.0)) != ${TONGUE}) vColor = mix(vColor, vec3(0.6, 0.07, 0.1), darkEnamel);
  gl_Position = uViewProj * vec4(vWorld, 1.0);
}`;

const modelFragment = (seeThrough) => `
${FRAME}
${ATMOSPHERE}
${LIGHTING}
${OUTPUT}
in vec3 vWorld, vNormal;
in float vAO;
flat in vec3 vColor, vProps;
flat in float vFade;
out vec4 outColor;

void main() {
${seeThrough}  float ao = clamp(vAO, 0.0, 1.0);
  Surface m = Surface(vColor * mix(0.7, 1.0, ao), vProps.x, vProps.y, vColor * vProps.z, ao);
  outColor = outputColor(shade(m, normalize(vNormal), vWorld));
}`;

// props never discard, which keeps early depth rejection for them
export const modelFS = modelFragment('');
// a kettle in the way of the camera is screen-doored
export const kettleFS = modelFragment(`  if (vFade > 0.0) {
    float threshold = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
    if (threshold < vFade) discard;
  }
`);

export const depthFS = 'void main() {}';
