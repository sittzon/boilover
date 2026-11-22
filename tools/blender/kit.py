"""Modelling kit for Boilover's assets.

Everything is authored in GAME coordinates (x right, y up, -z forward) and converted at the last moment, so the
numbers here are the numbers in the game. A Model is a pile of parts; each part has a palette material and a bone.
"""
import math
import random

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

TAU = math.tau

# name: (sRGB hex, metal, roughness, emissive). The order is the material id in the mesh pack.
PALETTE = [
    ('tint', 'e2553f', 0.15, 0.22, 0), ('tint2', 'f2c14e', 0.10, 0.28, 0), ('brass', 'efb54a', 0.9, 0.24, 0),
    ('copper', 'd9774a', 0.9, 0.26, 0), ('iron', '34424a', 0.6, 0.42, 0), ('porcelain', 'f4f8f2', 0.0, 0.12, 0),
    ('ink', '10202b', 0.0, 0.06, 0), ('glow', 'fff0b8', 0.0, 0.4, 3.0), ('wood', 'b9794a', 0.0, 0.7, 0),
    ('wood2', '7a4a35', 0.0, 0.75, 0), ('teal', '1f8a8c', 0.1, 0.25, 0), ('red', 'c8443c', 0.05, 0.3, 0),
    ('mint', '9fd8bf', 0.0, 0.3, 0), ('leaf', '4e9a55', 0.0, 0.8, 0), ('rock', '9a7f86', 0.0, 0.9, 0),
    ('rock2', '65566b', 0.0, 0.9, 0), ('cobalt', '2c5bb0', 0.05, 0.16, 0), ('hot', 'ff6a26', 0.0, 0.5, 2.6),
    ('rubber', '263039', 0.0, 0.85, 0), ('straw', 'efd58a', 0.0, 0.8, 0), ('tea', 'c9762b', 0.0, 0.05, 0.15),
    ('cream', 'f1dfbf', 0.0, 0.55, 0), ('leaf2', '93c45a', 0.0, 0.8, 0), ('cloth', 'f08a5d', 0.0, 0.9, 0),
    ('eyeball', 'fffdf6', 0.0, 0.97, 0.3), ('eye', '3a2019', 0.0, 0.97, 0), ('blush', 'ff9fb0', 0.0, 0.9, 0.3),
    ('mouth', '6e1f2b', 0.0, 0.97, 0.05), ('iris', '95562a', 0.0, 0.97, 0.12), ('tongue', 'ff8e94', 0.0, 0.9, 0.25),
    ('shine', 'ffffff', 0.0, 0.9, 0.6),
]
MAT = {row[0]: i for i, row in enumerate(PALETTE)}
BONE = {'body': 0, 'lid': 1, 'arm_l': 2, 'arm_r': 3, 'leg_l': 4, 'leg_r': 5, 'eye': 6, 'mouth': 7, 'happy_eye': 8}
FOLDED = {BONE['happy_eye']}   # bones out of sight at rest: no part of a still, and they cast no baked shadow


def to_bl(p):
    return Vector((p[0], -p[2], p[1]))


def to_game(v):
    return (v.x, v.z, -v.y)


def lin(h):
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return tuple(out)


def catmull(points, steps):
    if len(points) < 3 or steps < 2:
        return [Vector(p) for p in points]
    p = [Vector(x) for x in points]
    p = [p[0] * 2 - p[1]] + p + [p[-1] * 2 - p[-2]]
    out = []
    for i in range(1, len(p) - 2):
        a, b, c, d = p[i - 1:i + 3]
        for s in range(steps):
            t = s / steps
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t
                              + (3 * b - 3 * c + d - a) * t * t * t))
    out.append(p[-2])
    return out


class Model:
    def __init__(self, name, lod=0):
        self.name, self.lod = name, lod
        self.ao = 1.0  # how much of the baked shade shows
        self.parts = []  # (verts in game coords, faces, material, bone, sharp angle in degrees, already wound outward)

    def seg(self, n, least=4):
        return max(least, round(n * (1.0, 0.55, 0.3)[self.lod]))

    def add(self, verts, faces, mat, bone='body', angle=48, wound=False):
        self.parts.append(([tuple(v) for v in verts], faces, MAT[mat], BONE[bone], angle, wound))

    # -- primitives -------------------------------------------------------------------------------------------------

    def lathe(self, profile, mat, at=(0, 0, 0), seg=24, axis=(0, 1, 0), bone='body', squash=(1, 1), angle=48,
              smooth=0, jag=0.0, seed=0):
        """Revolve (radius, height) pairs about `axis` at `at`."""
        if smooth and self.lod < 2:
            pts = catmull([(r, h, 0) for r, h in profile], smooth if self.lod == 0 else 2)
            profile = [(max(0.0, p.x), p.y) for p in pts]
        n, rot = self.seg(seg), Vector((0, 1, 0)).rotation_difference(Vector(axis).normalized()).to_matrix()
        rng, verts, rings, faces = random.Random(seed), [], [], []
        for r, h in profile:
            if r < 1e-5:
                rings.append([len(verts)])
                verts.append(Vector((0, h, 0)))
                continue
            ring = []
            for i in range(n):
                a, k = i / n * TAU, 1 + (rng.uniform(-jag, jag) if jag else 0)
                ring.append(len(verts))
                verts.append(Vector((math.cos(a) * r * k * squash[0], h + (rng.uniform(-jag, jag) * r if jag else 0),
                                     -math.sin(a) * r * k * squash[1])))
            rings.append(ring)
        for a, b in zip(rings, rings[1:]):
            for i in range(n):
                j = (i + 1) % n
                if len(a) == 1 and len(b) == 1:
                    break
                if len(a) == 1:
                    faces.append((a[0], b[j], b[i]))
                elif len(b) == 1:
                    faces.append((a[i], a[j], b[0]))
                else:
                    faces.append((a[i], a[j], b[j], b[i]))
        base = Vector(at)
        self.add([rot @ v + base for v in verts], faces, mat, bone, angle)

    def cyl(self, a, b, r, mat, r2=None, seg=16, bevel=0.0, bone='body'):
        a, b = Vector(a), Vector(b)
        length, r2 = (b - a).length, r if r2 is None else r2
        if bevel and self.lod < 2:
            k = bevel
            prof = [(0, 0), (r - k, 0), (r - k * .3, k * .3), (r, k), (r2, length - k),
                    (r2 - k * .3, length - k * .3), (r2 - k, length), (0, length)]
        else:
            prof = [(0, 0), (r, 0), (r2, length), (0, length)]
        self.lathe(prof, mat, a, seg, b - a, bone)

    def ball(self, at, radius, mat, seg=16, rings=10, bone='body', jag=0.0, seed=0):
        rx, ry, rz = (radius,) * 3 if isinstance(radius, (int, float)) else radius
        n = self.seg(rings, 3)
        prof = [(math.sin(i / n * math.pi), -math.cos(i / n * math.pi) * ry) for i in range(n + 1)]
        prof[0], prof[-1] = (0, -ry), (0, ry)
        self.lathe(prof, mat, at, seg, bone=bone, squash=(rx, rz), angle=80 if not jag else 5, jag=jag, seed=seed)

    def tube(self, points, radius, mat, seg=10, steps=6, bone='body', closed=False, caps=True):
        steps = max(1, round(steps * (1, .6, .34)[self.lod]))
        pts = [Vector(p) for p in points] if closed else catmull(points, steps)
        n, count = self.seg(seg, 3), len(pts)
        radii = radius if isinstance(radius, (list, tuple)) else [radius, radius]
        verts, faces, normal = [], [], None
        for i, p in enumerate(pts):
            if closed:
                d = pts[(i + 1) % count] - pts[i - 1]
            else:
                d = pts[min(i + 1, count - 1)] - pts[max(i - 1, 0)]
            d.normalize()
            normal = d.orthogonal().normalized() if normal is None else (normal - d * normal.dot(d)).normalized()
            side, f = d.cross(normal), i / max(1, count - 1) * (len(radii) - 1)
            j = min(int(f), len(radii) - 2)
            r = radii[j] + (radii[j + 1] - radii[j]) * (f - j)
            for k in range(n):
                a = k / n * TAU
                verts.append(p + (normal * math.cos(a) + side * math.sin(a)) * r)
        for i in range(count if closed else count - 1):
            for k in range(n):
                a, b, c, d = i * n, ((i + 1) % count) * n, k, (k + 1) % n
                faces.append((a + c, a + d, b + d, b + c))
        if caps and not closed:
            faces.append(tuple(reversed(range(n))))
            faces.append(tuple(range((count - 1) * n, count * n)))
        self.add(verts, faces, mat, bone)

    def ring(self, at, major, minor, mat, axis=(0, 1, 0), seg=24, side=8, bone='body'):
        rot = Vector((0, 1, 0)).rotation_difference(Vector(axis).normalized()).to_matrix()
        n = self.seg(seg, 6)
        pts = [Vector(at) + rot @ Vector((math.cos(i / n * TAU) * major, 0, -math.sin(i / n * TAU) * major))
               for i in range(n)]
        self.tube(pts, minor, mat, side, bone=bone, closed=True)

    def box(self, at, size, mat, bevel=0.03, rot=None, bone='body'):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        for v in bm.verts:
            v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
        if bevel and self.lod < 2:
            bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=2 if self.lod == 0 else 1,
                            profile=0.5, affect='EDGES')
        bm.verts.index_update()
        r = rot or Matrix.Identity(3)
        self.add([r @ v.co + Vector(at) for v in bm.verts], [tuple(v.index for v in f.verts) for f in bm.faces],
                 mat, bone)
        bm.free()

    def plate(self, outline, depth, mat, at=(0, 0, 0), bone='body'):
        """Extrude an x/y outline along z."""
        n, o = len(outline), Vector(at)
        verts = [o + Vector((x, y, z)) for z in (depth / 2, -depth / 2) for x, y in outline]
        faces = [tuple(range(n)), tuple(reversed(range(n, 2 * n)))]
        for i in range(n):
            j = (i + 1) % n
            faces.append((i, n + i, n + j, j))
        self.add(verts, faces, mat, bone, 35)

    def gear(self, at, radius, depth, teeth, mat):
        outline = []
        for i in range(teeth):
            for f, r in ((0, .88), (.18, 1), (.5, 1), (.68, .88)):
                a = (i + f) / teeth * TAU
                outline.append((math.cos(a) * radius * r, math.sin(a) * radius * r))
        o = Vector(at)
        n = len(outline)
        verts = [o + Vector((x, y, -z)) for y in (-depth / 2, depth / 2) for x, z in outline]
        faces = [tuple(reversed(range(n))), tuple(range(n, 2 * n))]
        for i in range(n):
            j = (i + 1) % n
            faces.append((i, j, n + j, n + i))
        self.add(verts, faces, mat, angle=30)

    # -- build ------------------------------------------------------------------------------------------------------

    def meshes(self):
        out = []
        for verts, faces, mat, bone, angle, wound in self.parts:
            me = bpy.data.meshes.new(self.name)
            me.from_pydata([to_bl(v) for v in verts], [], faces)
            me.update()
            bm = bmesh.new()
            bm.from_mesh(me)
            if not wound:  # an open sheet has no inside to point away from
                bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
            bmesh.ops.triangulate(bm, faces=list(bm.faces))
            bm.to_mesh(me)
            bm.free()
            me.shade_smooth()
            me.set_sharp_from_angle(angle=math.radians(angle))
            out.append((me, mat, bone, wound))
        return out

    def bake(self, rays=32, ground=False):
        """Triangles with smoothed normals and ray-cast ambient occlusion, as interleaved vertices and indices.

        The seventh float packs three values: bone * 32 + material + ao * 0.96.
        """
        meshes = self.meshes()
        bv, bt = [], []
        for me, mat, bone, painted in meshes:
            # paint casts no shade and takes none: baked shade on a face turns into frowns and eye bags
            if bone in FOLDED or painted:
                continue
            o = len(bv)
            bv += [v.co.copy() for v in me.vertices]
            bt += [tuple(o + i for i in p.vertices) for p in me.polygons]
        lo = Vector([min(v[i] for v in bv) for i in range(3)])
        hi = Vector([max(v[i] for v in bv) for i in range(3)])
        size = (hi - lo).length
        tree, reach, eps = BVHTree.FromPolygons(bv, bt), size * 0.16, size * 0.002
        dirs = []
        for i in range(rays):
            r, a = math.sqrt((i + 0.5) / rays), i * 2.399963
            dirs.append((r * math.cos(a), r * math.sin(a), math.sqrt(1 - r * r)))
        ao_cache, index, verts, idx = {}, {}, [], []

        def occlusion(co, n):
            key = (*(round(c, 4) for c in co), *(round(c, 2) for c in n))
            if key in ao_cache:
                return ao_cache[key]
            t = n.orthogonal().normalized()
            b, start, hit = n.cross(t), co + n * eps, 0.0
            for x, y, z in dirs:
                d = t * x + b * y + n * z
                h = tree.ray_cast(start, d, reach)
                if h[0] is not None:
                    hit += 1 - 0.5 * h[3] / reach
                elif ground and d.z < -0.05 and (start.z - lo.z) / -d.z < reach:
                    hit += 0.6
            ao_cache[key] = v = max(0.12, 1 - hit / rays)
            return v

        for me, mat, bone, painted in meshes:
            for p in me.polygons:
                for li in p.loop_indices:
                    co = me.vertices[me.loops[li].vertex_index].co
                    n = me.corner_normals[li].vector
                    n = n.normalized() if n.length > 1e-6 else p.normal.copy()
                    key = (*(round(c, 5) for c in co), *(round(c, 3) for c in n), mat, bone)
                    at = index.get(key)
                    if at is None:
                        at = index[key] = len(index)
                        shade = 1.0 if painted else 1 - self.ao * (1 - occlusion(co, n))
                        verts += [*to_game(co), *to_game(n), bone * 32 + mat + shade * 0.96]
                    idx.append(at)
            bpy.data.meshes.remove(me)
        if len(index) > 65535:
            raise ValueError(f'{self.name}: {len(index)} vertices do not fit u16 indices')
        a, b = to_game(lo), to_game(hi)
        return verts, idx, [min(x, y) for x, y in zip(a, b)], [max(x, y) for x, y in zip(a, b)]
