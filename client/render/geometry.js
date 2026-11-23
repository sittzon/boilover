// The rounded primitives the deck shader stretches. Each vertex is sign (3) + bevel normal (3):
//   position = sign * (halfExtents - bevel) + normal * bevel
// so any size keeps the same bevel.
const TAU = Math.PI * 2;

// triangles wound to face along their normals, whichever way they were generated
function finish(verts, idx, position) {
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = [idx[i], idx[i + 1], idx[i + 2]];
    const A = position(a), B = position(b), C = position(c);
    const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2];
    const vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    let facing = 0;
    for (const v of [a, b, c]) facing += nx * verts[v * 6 + 3] + ny * verts[v * 6 + 4] + nz * verts[v * 6 + 5];
    if (facing < 0) { idx[i + 1] = c; idx[i + 2] = b; }
  }
  return { verts: new Float32Array(verts), idx: new Uint16Array(idx), sizes: [3, 3] };
}

const stretched = (verts) => (i) => [0, 1, 2].map((k) => verts[i * 6 + k] * 2 + verts[i * 6 + 3 + k]);

function grid(idx, rows, cols, base = 0, wrap = false) {
  const across = wrap ? cols : cols - 1;
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < across; c++) {
      const a = base + r * cols + c, b = base + r * cols + ((c + 1) % cols), d = a + cols, e = b + cols;
      idx.push(a, b, d, b, e, d);
    }
  }
}

export function roundedBox(seg) {
  const line = [];
  for (let i = 0; i <= seg; i++) line.push([-1, -1 + i / seg]);
  for (let i = 0; i <= seg; i++) line.push([1, i / seg]);
  const verts = [], idx = [];
  for (let axis = 0; axis < 3; axis++) {
    for (const side of [-1, 1]) {
      const base = verts.length / 6;
      for (const [sv, tv] of line) {
        for (const [su, tu] of line) {
          const s = [0, 0, 0], d = [0, 0, 0], u = (axis + 1) % 3, v = (axis + 2) % 3;
          s[axis] = side; s[u] = su; s[v] = sv;
          d[axis] = side; d[u] = Math.tan((tu * Math.PI) / 4); d[v] = Math.tan((tv * Math.PI) / 4);
          const l = Math.hypot(...d);
          verts.push(...s, d[0] / l, d[1] / l, d[2] / l);
        }
      }
      grid(idx, line.length, line.length, base);
    }
  }
  return finish(verts, idx, stretched(verts));
}

export function roundedCylinder(around, seg) {
  const profile = [[0, -1, 0, -1]];
  for (let i = 0; i <= seg; i++) profile.push([1, -1, Math.sin((i / seg) * TAU / 4), -Math.cos((i / seg) * TAU / 4)]);
  for (let i = 0; i <= seg; i++) profile.push([1, 1, Math.cos((i / seg) * TAU / 4), Math.sin((i / seg) * TAU / 4)]);
  profile.push([0, 1, 0, 1]);
  const verts = [], idx = [];
  for (const [r, y, nr, ny] of profile) {
    for (let i = 0; i < around; i++) {
      const c = Math.cos((i / around) * TAU), s = Math.sin((i / around) * TAU);
      verts.push(c * r, y, s * r, c * nr, ny, s * nr);
    }
  }
  grid(idx, profile.length, around, 0, true);
  return finish(verts, idx, stretched(verts));
}

// A ball: every vertex sits on the centre and is all bevel, so drawn with a bevel of its radius it is a sphere.
export function ball(around, rings) {
  const verts = [], idx = [];
  for (let j = 0; j <= rings; j++) {
    const t = -TAU / 4 + (j / rings) * (TAU / 2), r = Math.cos(t), y = Math.sin(t);
    for (let i = 0; i < around; i++) verts.push(0, 0, 0, Math.cos((i / around) * TAU) * r, y, Math.sin((i / around) * TAU) * r);
  }
  grid(idx, rings + 1, around, 0, true);
  return finish(verts, idx, (i) => [verts[i * 6 + 3], verts[i * 6 + 4], verts[i * 6 + 5]]);
}

// A ring sector spanning `span` round +x, at its real size (drawn with a bevel of 0 and extents of 1).
export function ringSector(r0, r1, hy, span) {
  const b = Math.min(0.12, hy * 0.5), k = Math.SQRT1_2;
  const profile = [   // radius, y, normal r, normal y, all the way round
    [r0, hy - b, -1, 0], [r0 + b * 0.29, hy - b * 0.29, -k, k], [r0 + b, hy, 0, 1],
    [r1 - b, hy, 0, 1], [r1 - b * 0.29, hy - b * 0.29, k, k], [r1, hy - b, 1, 0],
    [r1, -hy + b, 1, 0], [r1 - b * 0.29, -hy + b * 0.29, k, -k], [r1 - b, -hy, 0, -1],
    [r0 + b, -hy, 0, -1], [r0 + b * 0.29, -hy + b * 0.29, -k, -k], [r0, -hy + b, -1, 0],
  ];
  const steps = Math.max(4, Math.ceil((span * r1) / 1.1)), verts = [], idx = [];
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps - 0.5) * span, c = Math.cos(a), s = Math.sin(a);
    for (const [r, y, nr, ny] of profile) verts.push(c * r, y, s * r, c * nr, ny, s * nr);
  }
  grid(idx, steps + 1, profile.length, 0, true);
  for (const side of [-1, 1]) {
    const a = (side * span) / 2, c = Math.cos(a), s = Math.sin(a), base = verts.length / 6;
    for (const [r, y] of profile) verts.push(c * r, y, s * r, -s * side, 0, c * side);
    for (let i = 1; i < profile.length - 1; i++) idx.push(base, base + i, base + i + 1);
  }
  return finish(verts, idx, (i) => [verts[i * 6], verts[i * 6 + 1], verts[i * 6 + 2]]);
}
