// The presets, the ladder auto quality climbs down when frames run late, and the first guess for a device.
export const PRESETS = {
  low: {
    maxDpr: 1, scale: 0.72, scaleFloor: 0.36, simple: true, hdr: false, msaa: 0, shadow: 0, shadowSpan: 0,
    bloom: false, rays: false, smear: false, lod: [0, 10], scenery: 0.35, particles: 220, drawFar: 200, labels: 14,
  },
  medium: {
    maxDpr: 1.5, scale: 0.9, scaleFloor: 0.42, simple: false, hdr: false, msaa: 2, shadow: 1024, shadowSpan: 48,
    bloom: false, rays: false, smear: false, lod: [6, 22], scenery: 0.65, particles: 500, drawFar: 300, labels: 18,
  },
  high: {
    maxDpr: 2, scale: 1, scaleFloor: 0.5, simple: false, hdr: true, msaa: 4, shadow: 2048, shadowSpan: 64,
    bloom: true, rays: false, smear: true, lod: [14, 38], scenery: 1, particles: 1100, drawFar: 420, labels: 24,
  },
  ultra: {
    maxDpr: 2.5, scale: 1, scaleFloor: 0.55, simple: false, hdr: true, msaa: 4, shadow: 4096, shadowSpan: 76,
    bloom: true, rays: true, smear: true, lod: [26, 70], scenery: 1.5, particles: 1800, drawFar: 520, labels: 32,
  },
};

const LADDER = [
  (q) => { q.rays = false; q.smear = false; },
  (q) => { q.msaa = Math.min(q.msaa, 2); q.shadow = Math.min(q.shadow, 1536); },
  (q) => { q.bloom = false; q.lod = [Math.min(q.lod[0], 8), Math.min(q.lod[1], 22)]; },
  (q) => { q.msaa = 0; q.hdr = false; q.shadow = Math.min(q.shadow, 1024); },
  (q) => { q.scenery = Math.min(q.scenery, 0.5); q.particles = Math.min(q.particles, 300); },
  (q) => { q.shadow = 0; },
  (q) => { q.simple = true; q.lod = [0, 10]; },
  (q) => { q.scenery = Math.min(q.scenery, 0.2); q.drawFar = Math.min(q.drawFar, 160); q.lod = [0, 5]; q.labels = 8; },
];
export const RELIEF_LEVELS = LADDER.length;

export function effective(preset, relief) {
  const q = { ...PRESETS[preset], lod: [...PRESETS[preset].lod] };
  for (let i = 0; i < relief; i++) LADDER[i](q);
  return q;
}

export function detectPreset(gl, device) {
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  const cores = navigator.hardwareConcurrency || 4, memory = navigator.deviceMemory || 8;
  if (/swiftshader|llvmpipe|software|basic render/i.test(gpu)) return 'low';
  if (device !== 'desktop') {
    // WebKit hides the core count and the model, and every iPhone and iPad with WebGL 2 manages medium
    if (/apple/i.test(gpu)) return device === 'tablet' ? 'high' : 'medium';
    if (/adreno.*\b([89]\d\d|7[3-9]\d)\b|immortalis/i.test(gpu) && memory >= 6) return 'high';
  }
  if (device !== 'desktop') return cores <= 4 || memory <= 3 || /mali-[gt]?[1-5]\d\b|adreno.*\b[1-5]\d\d\b|powervr/i.test(gpu) ? 'low' : 'medium';
  if (cores <= 2 || memory <= 2) return 'low';
  if (/apple m\d+ (pro|max|ultra)|rtx|radeon rx [5-9]\d{3}/i.test(gpu)) return 'ultra';
  if (/intel/i.test(gpu) && !/arc/i.test(gpu)) return cores <= 4 ? 'low' : 'medium';
  if (cores <= 4 && !/apple|nvidia|geforce|radeon/i.test(gpu)) return 'medium';
  return 'high';
}
