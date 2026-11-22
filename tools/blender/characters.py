"""The kettle folk: round, soft toy kettles with a smile painted on the belly, and the hats they wear.

What keeps them friendly, learnt the hard way:
  - no brows, and no marks above the eyes: at any angle but one they turn into a frown
  - no panel, visor or frame round the face: the enamel is the face. It is friendlier, and it is our own look
  - nothing crosses under the mouth: it reads as a clenched jaw
  - the face is paint (paint() below): no baked shade, so no scowl across the nose in any light
  - no fists, no dark limbs, no dark holes on the back, and no pair of marks either side of the handle: a face
  - ours alone: round amber eyes and flowers for cheeks, not the tall shiny eyes and oval blush everybody has
"""
import math

from mathutils import Vector

from kit import Model, TAU, catmull

# Pivots the vertex shader rotates the bones about. Keep in step with client/render/shaders/model.js.
PIVOT = {'lid': (0, 1.06, 0), 'arm': (0.45, 0.66, 0), 'leg': (0.2, 0.36, 0), 'eye': (0.135, 0.8),
         'happy_eye': (0.135, 0.8), 'mouth': (0, 0.655)}

BELLY = [(0, .24), (.21, .247), (.35, .295), (.445, .41), (.488, .58), (.478, .76), (.415, .93), (.325, 1.045),
         (0, 1.05)]
CURVE = [(p.x, p.y) for p in catmull([(r, h, 0) for r, h in BELLY], 8)]


def belly_radius(y):
    for (r0, h0), (r1, h1) in zip(CURVE, CURVE[1:]):
        if h0 <= y <= h1 and h1 > h0:
            return r0 + (r1 - r0) * (y - h0) / (h1 - h0)
    return .3


def paint(m, outline, centre, mat, layer, bone='body', around=0.0):
    """A shape painted on the belly: an x/y outline, star-shaped about its centre, wrapped on the curved surface.

    layer stacks paint on paint; around turns the shape about the kettle (0: the front).
    """
    lift, step = ((.012, .007), (.02, .009), (.034, .013))[m.lod]  # the coarser the body, the further off it
    offset, rings = lift + step * layer, (4, 3, 2)[m.lod]
    cx, cy = centre
    flat = [(cx, cy)]
    for i in range(1, rings + 1):
        flat += [(cx + (x - cx) * i / rings, cy + (y - cy) * i / rings) for x, y in outline]
    verts = []
    for x, y in flat:
        r = belly_radius(y) + offset
        a = math.asin(max(-1, min(1, x / r))) + around
        verts.append(Vector((math.sin(a) * r, y, -math.cos(a) * r)))
    n, faces = len(outline), []
    for i in range(n):
        j = (i + 1) % n
        faces.append((0, 1 + i, 1 + j))
        for ring in range(rings - 1):
            a, b = 1 + ring * n, 1 + (ring + 1) * n
            faces += [(a + i, b + i, b + j), (a + i, b + j, a + j)]
    out = []
    for f in faces:
        a, b, c = (verts[i] for i in f)
        normal, middle = (b - a).cross(c - a), (a + b + c) / 3
        out.append(f if normal.x * middle.x + normal.z * middle.z > 0 else f[::-1])
    m.add(verts, out, mat, bone, angle=80, wound=True)


def oval(m, centre, rx, ry, seg=20, power=2.0):
    n, k = m.seg(seg, 8), 2 / power
    out = []
    for i in range(n):
        c, s = math.cos(i / n * TAU), math.sin(i / n * TAU)
        out.append((centre[0] + math.copysign(abs(c) ** k, c) * rx, centre[1] + math.copysign(abs(s) ** k, s) * ry))
    return out


def dot(m, centre, rx, ry, mat, layer, bone='body', seg=20, power=2.0, around=0.0):
    paint(m, oval(m, centre, rx, ry, seg, power), centre, mat, layer, bone, around)


def arch(m, x, y, half_width, height, thick):
    """An upturned-u eye, closed in delight."""
    n, top, under = m.seg(12, 6), [], []
    for i in range(n + 1):
        u = i / n * 2 - 1
        rise = height * (1 - u * u)
        top.append((x + u * half_width, y + rise + thick / 2))
        under.append((x + u * half_width * .86, y + rise - thick / 2))
    return top + under[::-1]


def smile(m):
    """A wide, round-bottomed smile with the corners turned well up, and a lot of tongue."""
    n = m.seg(16, 7)
    top, bottom = [], []
    for i in range(n + 1):
        u = i / n * 2 - 1
        top.append((u * .125, .63 + .04 * u * u))
    for i in range(1, n):
        a = math.pi * i / n
        bottom.append((math.cos(a) * .125, .67 - math.sin(a) ** .72 * .135))
    paint(m, top + bottom, (0, .595), 'mouth', 2, 'mouth')
    dot(m, (0, .568), .068, .028, 'tongue', 3, 'mouth', seg=16)


def flower(m, centre, size, petal='porcelain', heart='brass', layer=1, around=0.0):
    """The glaze motif: on the cheeks and round the pot."""
    x, y = centre
    if m.lod == 2:  # one scalloped shape, so it is still a flower and not a spot
        outline = []
        for i in range(10):
            a, r = i / 10 * TAU + TAU / 4, size * (.62 if i % 2 else 1.12)
            outline.append((x + math.cos(a) * r, y + math.sin(a) * r))
        paint(m, outline, centre, petal, layer, around=around)
        return
    for i in range(5):
        a = i / 5 * TAU + TAU / 4
        dot(m, (x + math.cos(a) * size * .55, y + math.sin(a) * size * .55), size * .48, size * .48, petal, layer,
            seg=10, around=around)
    dot(m, centre, size * .36, size * .36, heart, layer + 1, seg=10, around=around)


def face(m):
    """Straight onto the enamel: round amber eyes looking a little up, flowers for cheeks, a big smile."""
    for s in (-1, 1):
        x, y = s * PIVOT['eye'][0], PIVOT['eye'][1]
        dot(m, (x, y), .093, .093, 'eyeball', 1, 'eye', seg=24)
        dot(m, (x - s * .006, y + .004), .079, .081, 'iris', 2, 'eye', seg=20)
        dot(m, (x - s * .006, y + .009), .06, .062, 'eye', 3, 'eye', seg=16)
        dot(m, (x + .017, y + .035), .024, .024, 'shine', 4, 'eye', seg=12)
        # closed in delight or in a blink: folded away until the shader swaps it for the eye
        shape = arch(m, x, y - .025, .076, .062, .038 if m.lod == 2 else .03)
        for i in range(len(shape) // 2 - 1):
            quad = [shape[i], shape[i + 1], shape[-2 - i], shape[-1 - i]]
            middle = (sum(v[0] for v in quad) / 4, sum(v[1] for v in quad) / 4)
            paint(m, quad, middle, 'eye', 2, 'happy_eye')
        flower(m, (s * .262, .65), .052, petal='blush', heart='straw')
    smile(m)


def kettle(name, lod):
    m = Model(name, lod)
    far = lod == 2
    m.ao = .3  # only a hint of baked shade: on a small round toy it reads as dirt
    m.lathe(BELLY, 'tint', seg=36, smooth=4, angle=80)
    m.lathe([(.30, .262), (.365, .292), (.405, .325), (.43, .36), (.41, .365)], 'tint2', seg=30, angle=80)  # the base

    # lid, with a round knob
    m.lathe([(.335, 1.035), (.335, 1.09), (.265, 1.17), (.12, 1.225), (0, 1.23)], 'tint2', seg=30, smooth=3,
            bone='lid', angle=80)
    if not far:
        m.ring((0, 1.04, 0), .332, .034, 'brass', seg=30)
    m.ball((0, 1.285, 0), .085, 'tint2', seg=16, rings=10, bone='lid')

    face(m)

    # flowers round the pot, and one big one off to the side, so the side you see most is the cheerful one
    if not far:
        for turn in (1.7, 2.3, 3.98, 4.58):
            flower(m, (0, .49), .08, petal='tint2', heart='straw', layer=0, around=turn)
        flower(m, (0, .78), .13, petal='tint2', heart='straw', layer=0, around=3.85)

    # the s-curved spout, up out of the arm's way
    m.tube([(.33, .80, .05), (.50, .85, .07), (.59, 1.02, .07), (.63, 1.16, .06), (.72, 1.23, .04)],
           [.14, .11, .08, .066, .07], 'tint', seg=14, steps=4)
    if not far:
        m.ring((.718, 1.228, .041), .063, .025, 'brass', axis=(.65, .76, 0), seg=14, side=6)

    # a chunky loop of a handle
    m.tube([(0, .96, .33), (0, 1.02, .52), (0, .88, .66), (0, .70, .64), (0, .62, .46)], .062, 'tint2', seg=12)

    for s, side in ((1, 'r'), (-1, 'l')):
        arm, leg = f'arm_{side}', f'leg_{side}'
        m.tube([(s * .43, .66, 0), (s * .53, .62, -.03), (s * .59, .55, -.08), (s * .61, .49, -.11)], [.07, .058],
               'tint', seg=10, steps=3, bone=arm)
        # an oven mitt in one piece: a soft paddle, the thumb growing out of it
        m.ball((s * .62, .44, -.125), (.1, .118, .078), 'tint2', seg=18, rings=10, bone=arm)
        m.tube([(s * .61, .43, -.15), (s * .56, .455, -.175), (s * .535, .495, -.175)], [.06, .05, .038], 'tint2',
               seg=10, steps=2, bone=arm)
        m.ball((s * .535, .495, -.175), .038, 'tint2', seg=10, rings=6, bone=arm)
        m.cyl((s * .20, .38, 0), (s * .205, .13, 0), .085, 'tint', seg=12, bone=leg)
        m.ball((s * .208, .115, -.055), (.14, .112, .188), 'tint2', seg=18, rings=10, bone=leg)
        m.ball((s * .208, .042, -.06), (.134, .04, .185), 'tint2', seg=18, rings=6, bone=leg)
    return m


def kettle_shadow(name, lod):
    """What casts a kettle's shadow: the coarse one without its paint, a little smaller, or it shades itself."""
    m = kettle(name, 2)
    m.parts = [([(x * .95, .65 + (y - .65) * .97, z * .95) for x, y, z in verts], *rest)
               for verts, *rest in m.parts if not rest[-1]]
    return m


def hat_chef(name, lod):
    m = Model(name, lod)
    m.cyl((0, 1.17, 0), (0, 1.43, 0), .245, 'porcelain', r2=.235, seg=24, bevel=.02, bone='lid')
    for i in range(6):
        a = i / 6 * TAU
        m.ball((math.cos(a) * .17, 1.5, math.sin(a) * .17), .16, 'porcelain', seg=14, rings=8, bone='lid')
    m.ball((0, 1.58, 0), .19, 'porcelain', seg=14, rings=8, bone='lid')
    return m


def hat_topper(name, lod):
    m = Model(name, lod)
    m.lathe([(0, 1.19), (.4, 1.19), (.41, 1.22), (.25, 1.235), (.235, 1.58), (.27, 1.61), (0, 1.62)], 'cobalt',
            seg=26, bone='lid')
    m.cyl((0, 1.25, 0), (0, 1.34, 0), .252, 'straw', seg=26, bone='lid')
    for i in range(5):
        a = i / 5 * TAU
        m.ball((math.cos(a) * .075, 1.34 + math.sin(a) * .075, -.268), (.055, .055, .02), 'porcelain', seg=10, rings=5,
               bone='lid')
    m.ball((0, 1.34, -.288), (.042, .042, .016), 'straw', seg=10, rings=5, bone='lid')
    return m


def hat_prop(name, lod):
    m = Model(name, lod)
    m.lathe([(.35, 1.10), (.34, 1.19), (.26, 1.29), (.12, 1.35), (0, 1.36)], 'cobalt', seg=22, bone='lid')
    m.ring((0, 1.12, 0), .345, .03, 'straw', seg=22, bone='lid')
    m.cyl((0, 1.34, 0), (0, 1.5, 0), .02, 'iron', seg=6, bone='lid')
    m.ball((.17, 1.5, 0), (.17, .02, .055), 'red', seg=12, rings=5, bone='lid')
    m.ball((-.17, 1.5, 0), (.17, .02, .055), 'straw', seg=12, rings=5, bone='lid')
    return m


def hat_cozy(name, lod):
    m = Model(name, lod)
    m.lathe([(.37, 1.08), (.36, 1.2), (.29, 1.36), (.14, 1.48), (0, 1.5)], 'cloth', seg=22, smooth=2, bone='lid')
    m.ring((0, 1.11, 0), .36, .06, 'cream', seg=22, bone='lid')
    m.ring((0, 1.31, 0), .315, .025, 'teal', seg=22, side=5, bone='lid')
    m.ball((0, 1.54, 0), .11, 'cream', seg=10, rings=6, bone='lid')
    return m


def hat_daisy(name, lod):
    m = Model(name, lod)
    m.tube([(0, 1.33, 0), (.02, 1.47, .02), (-.02, 1.6, 0), (0, 1.68, -.04)], .022, 'leaf', seg=6, bone='lid')
    m.ball((.09, 1.48, .01), (.1, .025, .05), 'leaf2', seg=8, rings=5, bone='lid')
    for i in range(7):
        a = i / 7 * TAU
        m.ball((math.cos(a) * .13, 1.70 + math.sin(a) * .13, -.06), (.07, .07, .025), 'porcelain', seg=10, rings=5,
               bone='lid')
    m.ball((0, 1.70, -.09), (.08, .08, .045), 'brass', seg=12, rings=6, bone='lid')
    return m


def hat_goggles(name, lod):
    m = Model(name, lod)
    m.ring((0, 1.11, 0), .345, .04, 'wood2', seg=22, bone='lid')
    for s in (-1, 1):
        axis = (s * .3, .5, -1)
        m.ring((s * .14, 1.17, -.31), .11, .035, 'brass', axis=axis, seg=16, bone='lid')
        m.ball((s * .14, 1.17, -.31), (.1, .095, .04), 'teal', seg=14, rings=7, bone='lid')
    return m


def hat_party(name, lod):
    m = Model(name, lod)
    cone = lambda h: .29 * (1.78 - h) / .64
    edges = [1.16, 1.3, 1.42, 1.54, 1.66, 1.775]
    for i, (a, b) in enumerate(zip(edges, edges[1:])):
        m.lathe([(cone(a), a), (cone(b), b)], 'cloth' if i % 2 else 'straw', seg=22, bone='lid', angle=80)
    m.ring((0, 1.16, 0), .29, .04, 'mint', seg=22, bone='lid')
    m.ball((0, 1.8, 0), .085, 'porcelain', seg=12, rings=7, bone='lid')
    return m


HATS = [('hat_chef', hat_chef), ('hat_topper', hat_topper), ('hat_prop', hat_prop), ('hat_cozy', hat_cozy),
        ('hat_daisy', hat_daisy), ('hat_goggles', hat_goggles), ('hat_party', hat_party)]
