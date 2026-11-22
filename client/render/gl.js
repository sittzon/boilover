// Small WebGL2 helpers: instanced batches, textures and render targets.
export const LOC_INSTANCE = 4;   // per-instance attributes start here

export function staticMesh(gl, { verts, idx, sizes }) {
  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
  let ibo = null;
  if (idx) {
    // an element buffer binds into the current VAO: none, while it is filled
    gl.bindVertexArray(null);
    ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
  }
  return {
    vbo, ibo, sizes, count: idx ? idx.length : 0,
    dispose() { gl.deleteBuffer(vbo); if (ibo) gl.deleteBuffer(ibo); },
  };
}

// One mesh (or a bare quad: mesh null) drawn n times from a float array of vec4s.
export class Batch {
  constructor(gl, mesh, vec4s, capacity = 16) {
    this.gl = gl;
    this.mesh = mesh;
    this.stride = vec4s * 4;
    this.data = new Float32Array(capacity * this.stride);
    this.n = 0;
    this.buffer = gl.createBuffer();
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    if (mesh) {
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vbo);
      const stride = mesh.sizes.reduce((a, b) => a + b, 0) * 4;
      let at = 0;
      mesh.sizes.forEach((size, i) => {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, size, gl.FLOAT, false, stride, at);
        at += size * 4;
      });
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.ibo);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    for (let i = 0; i < vec4s; i++) {
      gl.enableVertexAttribArray(LOC_INSTANCE + i);
      gl.vertexAttribPointer(LOC_INSTANCE + i, 4, gl.FLOAT, false, vec4s * 16, i * 16);
      gl.vertexAttribDivisor(LOC_INSTANCE + i, 1);
    }
    gl.bindVertexArray(null);
  }

  clear() { this.n = 0; }

  // room for one more: its offset in `data`
  next() {
    const at = this.n++ * this.stride;
    if (at + this.stride > this.data.length) {
      const bigger = new Float32Array(this.data.length * 2 + this.stride);
      bigger.set(this.data);
      this.data = bigger;
    }
    return at;
  }

  upload() {
    if (!this.n) return;
    const { gl } = this;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.subarray(0, this.n * this.stride), gl.DYNAMIC_DRAW);
  }

  draw() {
    if (!this.n) return 0;
    const { gl, mesh } = this;
    gl.bindVertexArray(this.vao);
    if (mesh) gl.drawElementsInstanced(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0, this.n);
    else gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.n);
    return mesh ? (mesh.count / 3) * this.n : 2 * this.n;
  }

  dispose() {
    this.gl.deleteVertexArray(this.vao);
    this.gl.deleteBuffer(this.buffer);
  }
}

// A tileable fbm in a texture: the sky and cloud sea read it instead of computing noise per pixel.
export function noiseTexture(gl, size = 256) {
  const sum = new Float32Array(size * size);
  let amp = 1, total = 0, seed = 7;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let cells = 4; cells <= 128; cells *= 2) {
    const grid = Float32Array.from({ length: cells * cells }, random), k = cells / size;
    for (let y = 0; y < size; y++) {
      const fy = y * k, yi = Math.floor(fy), ty = fy - yi, sy = ty * ty * (3 - 2 * ty);
      const row0 = yi * cells, row1 = ((yi + 1) % cells) * cells;
      for (let x = 0; x < size; x++) {
        const fx = x * k, xi = Math.floor(fx), tx = fx - xi, sx = tx * tx * (3 - 2 * tx), xj = (xi + 1) % cells;
        const top = grid[row0 + xi] + (grid[row0 + xj] - grid[row0 + xi]) * sx;
        const bottom = grid[row1 + xi] + (grid[row1 + xj] - grid[row1 + xi]) * sx;
        sum[y * size + x] += (top + (bottom - top) * sy) * amp;
      }
    }
    total += amp;
    amp *= 0.55;
  }
  const bytes = new Uint8Array(size * size);
  for (let i = 0; i < bytes.length; i++) bytes[i] = Math.max(0, Math.min(255, ((sum[i] / total - 0.5) * 2 + 0.5) * 255));
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, size, size, 0, gl.RED, gl.UNSIGNED_BYTE, bytes);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  return texture;
}

export function colorTarget(gl, w, h, format) {
  const texture = gl.createTexture(), fbo = gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texStorage2D(gl.TEXTURE_2D, 1, format, w, h);
  for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR);
  for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  return { fbo, texture, w, h, dispose() { gl.deleteFramebuffer(fbo); gl.deleteTexture(texture); } };
}

export function sceneTarget(gl, w, h, format, samples) {
  const fbo = gl.createFramebuffer(), color = gl.createRenderbuffer(), depth = gl.createRenderbuffer();
  gl.bindRenderbuffer(gl.RENDERBUFFER, color);
  gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, w, h);
  gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
  gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, color);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
  return {
    fbo, w, h, samples, complete: gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE,
    dispose() { gl.deleteFramebuffer(fbo); gl.deleteRenderbuffer(color); gl.deleteRenderbuffer(depth); },
  };
}

export function shadowTarget(gl, size) {
  const texture = gl.createTexture(), fbo = gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, size, size);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR);
  for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, texture, 0);
  gl.drawBuffers([gl.NONE]);
  gl.readBuffer(gl.NONE);
  return { fbo, texture, size, dispose() { gl.deleteFramebuffer(fbo); gl.deleteTexture(texture); } };
}

const hexCache = new Map();
// 0xrrggbb -> linear [r, g, b]
export function linear(hex) {
  let c = hexCache.get(hex);
  if (!c) {
    c = [16, 8, 0].map((shift) => {
      const v = ((hex >> shift) & 255) / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    hexCache.set(hex, c);
  }
  return c;
}
