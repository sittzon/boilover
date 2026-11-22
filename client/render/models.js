// The Blender pack (fieldkit's mesh format), uploaded.
import { loadMeshes } from '../../engine/assets/meshes.js';
import { staticMesh } from './gl.js';

export async function loadModels(gl, base = '/models/') {
  const raw = await loadMeshes(base), meshes = {}, info = {};
  for (const [name, m] of Object.entries(raw)) {
    meshes[name] = staticMesh(gl, { verts: m.verts, idx: m.idx, sizes: [3, 3, 1] });
    info[name] = { min: m.min, max: m.max };
  }
  return { meshes, info };
}
