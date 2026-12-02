"""Scenery and gameplay props for the sky-kitchen."""
import math
import random

from mathutils import Matrix

from kit import Model, TAU


def island(name, lod, seed=1, tall=1.0):
    m, rng = Model(name, lod), random.Random(seed)
    m.lathe([(0, -11 * tall), (1.6, -8.5 * tall), (3.2, -6 * tall), (4.6, -4 * tall), (6.4, -2.2), (7.6, -.9),
             (8, -.2)], 'rock', seg=18, jag=.11, seed=seed, angle=5)
    m.lathe([(0, -9 * tall), (2, -6.6 * tall), (3.3, -5 * tall), (5.2, -3.6)], 'rock2', (1.3, 0, .8), 12,
            jag=.14, seed=seed + 1, angle=5)
    m.lathe([(8.2, -.7), (8.35, -.1), (7.4, .35), (4, .6), (0, .7)], 'leaf', seg=20, jag=.04, seed=seed, angle=30)
    for i in range(11):
        a, r = i / 11 * TAU + rng.random() * .3, rng.uniform(5.2, 7.3)
        s = rng.uniform(.5, 1.1)
        m.ball((math.cos(a) * r, .45, math.sin(a) * r), (s, s * .8, s), 'leaf2' if i % 3 else 'leaf', seg=9, rings=5)
    return m


def island_b(name, lod):
    return island(name, lod, 7, 1.7)


def cup(m, at, r, h, outer, inner='porcelain'):
    m.lathe([(0, 0), (r * .5, 0), (r * .56, h * .08), (r * .84, h * .35), (r * .98, h * .72), (r * 1.04, h),
             (r * .97, h * 1.02), (r * .9, h * .95)], outer, at, 28, smooth=2)
    m.lathe([(r * .9, h * .95), (r * .86, h * .9), (r * .84, h * .88)], inner, at, 28)
    m.lathe([(r * .86, h * .88), (0, h * .89)], 'tea', at, 28)
    x, y, z = at
    m.tube([(x + r * .85, y + h * .8, z), (x + r * 1.45, y + h * .86, z), (x + r * 1.5, y + h * .42, z),
            (x + r * .75, y + h * .28, z)], r * .1, outer, seg=8, steps=4)


def cup_tower(name, lod):
    m, y = Model(name, lod), 0.0
    for i, (r, h, c) in enumerate(((3.1, 3.4, 'cobalt'), (2.7, 3.0, 'porcelain'), (2.3, 2.7, 'teal'),
                                   (1.9, 2.2, 'red'))):
        m.lathe([(0, 0), (r * .7, 0), (r * 1.25, .3), (r * 1.28, .4), (0, .38)], 'porcelain', (0, y, 0), 28)
        x = math.sin(i * 2.3) * .25
        cup(m, (x, y + .35, 0), r, h, c)
        m.ring((x, y + .35 + h * .62, 0), r * .955, .07, 'brass', seg=28, side=5)
        y += h + .2
    return m


def mug(name, lod):
    m = Model(name, lod)
    cup(m, (0, .25, 0), 2.2, 3.2, 'mint')
    m.lathe([(0, 0), (2.2, 0), (2.9, .3), (0, .28)], 'porcelain', seg=26)
    m.tube([(-.4, 3, 0), (-.8, 4.2, .3), (-1.0, 4.9, .2)], .12, 'brass', seg=7)
    return m


def kettle_house(name, lod):
    m = Model(name, lod)
    m.lathe([(0, 0), (3.2, 0), (3.6, .5), (3.7, 2.4), (3.2, 4.3), (2.2, 5.2), (0, 5.2)], 'teal', seg=28, smooth=3)
    m.lathe([(2.5, 5.0), (2.4, 5.5), (1.5, 6.2), (.5, 6.6), (.4, 7.0), (.7, 7.3), (0, 7.7)], 'copper', seg=28)
    m.ring((0, .55, 0), 3.62, .14, 'brass', seg=28)
    m.ring((0, 5.0, 0), 2.6, .14, 'brass', seg=28)
    m.tube([(2.7, 2, 0), (4.5, 2.8, 0), (5.3, 4.9, 0), (6.1, 5.6, 0)], [.8, .55, .4, .32], 'teal', seg=14)
    m.tube([(-2.8, 4.6, 0), (-4.7, 4.9, 0), (-5, 2.7, 0), (-3.4, 1.5, 0)], .32, 'wood', seg=10)
    m.box((0, 1.1, -3.55), (1.3, 2.2, .4), 'wood2', .12)
    m.ball((.4, 1.1, -3.8), .12, 'brass', seg=8, rings=5)
    for a in (-.75, .75, 2.4, 3.8):
        d = (math.sin(a), 0, -math.cos(a))
        at = (d[0] * 3.5, 3.1, d[2] * 3.5)
        m.ring(at, .58, .12, 'brass', d, seg=16)
        m.ball(at, (.5, .5, .5), 'glow', seg=12, rings=6)
    return m


def windmill(name, lod):
    m = Model(name, lod)
    m.lathe([(0, 0), (2.2, 0), (2.1, .6), (1.5, 6.5), (0, 6.5)], 'cream', seg=16)
    m.lathe([(1.8, 6.4), (1.9, 6.6), (.8, 7.9), (0, 8.5)], 'red', seg=16)
    m.cyl((0, 5.9, -1.2), (0, 5.9, -2.2), .4, 'brass', seg=12, bevel=.06)
    m.box((0, 1, -2.0), (1, 2, .3), 'wood2', .08)
    return m


def windmill_blades(name, lod):
    m = Model(name, lod)
    for i in range(4):
        r = Matrix.Rotation(i * TAU / 4, 3, 'Z')
        m.box(r @ _v(0, 2.2, 0), (.22, 4.4, .2), 'wood2', .03, r)
        m.box(r @ _v(.55, 2.7, 0), (1.0, 3.1, .08), 'cream', .02, r)
    m.ball((0, 0, -.15), .42, 'brass', seg=12, rings=6)
    return m


def _v(*p):
    from mathutils import Vector
    return Vector(p)


def balloon(name, lod):
    m = Model(name, lod)
    m.lathe([(.7, 3.2), (1.7, 4.4), (3.0, 6.4), (3.4, 8.4), (2.7, 10.3), (1.3, 11.3), (0, 11.5)], 'tint', seg=24,
            smooth=3)
    m.ring((0, 8.4, 0), 3.4, .16, 'tint2', seg=24)
    m.ring((0, 6.4, 0), 3.02, .12, 'cream', seg=24)
    cup(m, (0, 0, 0), 1.2, 1.5, 'porcelain')
    for a in (0.8, 2.4, 3.9, 5.5):
        c, s = math.cos(a), math.sin(a)
        m.cyl((c * 1.1, 1.45, s * 1.1), (c * .8, 3.4, s * .8), .05, 'wood2', seg=4)
    return m


def topiary(name, lod):
    m = Model(name, lod)
    m.lathe([(0, 0), (.55, 0), (.72, .85), (.85, .9), (.85, 1.02), (0, 1.02)], 'copper', seg=16)
    m.cyl((0, 1, 0), (0, 2.1, 0), .12, 'wood2', seg=8)
    for i, (x, y, z, r) in enumerate(((0, 2.5, 0, .9), (.5, 2.2, .3, .6), (-.5, 2.3, -.2, .62), (.1, 3.2, -.1, .6))):
        m.ball((x, y, z), r, 'leaf' if i % 2 else 'leaf2', seg=11, rings=6, jag=.1, seed=i)
    return m


def lamp(name, lod):
    m = Model(name, lod)
    m.lathe([(0, 0), (.32, 0), (.3, .15), (.12, .3), (.09, 2.8), (0, 2.8)], 'iron', seg=12)
    m.ring((0, .28, 0), .14, .04, 'brass', seg=12, side=5)
    m.tube([(0, 2.7, 0), (0, 3.3, 0), (0, 3.45, -.35), (0, 3.25, -.6)], .06, 'brass', seg=7)
    m.lathe([(.4, 2.95), (.36, 3.1), (.12, 3.3), (0, 3.32)], 'teal', (0, 0, -.6), 14)
    m.ball((0, 2.96, -.6), .23, 'glow', seg=12, rings=6)
    return m


def arch(name, lod):
    """Start / finish gate, 10 wide between the posts (the level scales it)."""
    m = Model(name, lod)
    for s in (-1, 1):
        x = s * 5
        m.lathe([(0, 0), (.9, 0), (.85, .5), (.5, .7), (.45, 5.2), (.7, 5.4), (.7, 5.7), (0, 5.7)], 'copper',
                (x, 0, 0), 18)
        for y in (1.2, 2.6, 4.0):
            m.ring((x, y, 0), .5, .09, 'brass', seg=18, side=6)
        m.ball((x, 6.1, 0), .55, 'glow', seg=12, rings=6)
    m.tube([(-5, 5.2, 0), (-3, 6.7, 0), (0, 7.2, 0), (3, 6.7, 0), (5, 5.2, 0)], .36, 'teal', seg=12)
    m.lathe([(0, 0), (1.15, 0), (1.15, .4), (1.0, .55), (0, .55)], 'brass', (0, 7.2, .28), 24, (0, 0, -1))
    m.lathe([(0, .56), (.92, .57), (0, .6)], 'porcelain', (0, 7.2, .28), 24, (0, 0, -1))
    m.tube([(0, 7.2, -.35), (.5, 7.65, -.35)], [.11, .03], 'red', seg=6, steps=1)
    return m


def whistle(name, lod):
    """The Golden Whistle: what the whole show is for."""
    m = Model(name, lod)
    m.lathe([(0, 0), (1.0, 0), (1.05, .2), (.75, .35), (.45, .6), (0, .6)], 'teal', seg=28)
    m.lathe([(.5, .55), (.55, .7), (.3, .9), (.35, 1.2), (.62, 1.4), (.7, 1.6), (.7, 2.6), (.8, 2.7), (.6, 2.9),
             (0, 2.95)], 'brass', seg=28)
    m.box((0, 2.25, -.7), (.8, .22, .25), 'ink', .06)
    m.lathe([(.4, 2.9), (.36, 3.2), (.15, 3.35), (.15, 3.6), (.28, 3.75), (0, 3.95)], 'brass', seg=22)
    m.tube([(.65, 1.7, 0), (1.3, 1.9, 0), (1.35, 2.6, 0), (.7, 2.65, 0)], .1, 'brass', seg=10)
    m.tube([(-.65, 1.7, 0), (-1.3, 1.9, 0), (-1.35, 2.6, 0), (-.7, 2.65, 0)], .1, 'brass', seg=10)
    return m


def gear(name, lod):
    """Unit cogwheel, hung under the spinning decks."""
    m = Model(name, lod)
    m.gear((0, -.07, 0), 1.0, .14, 18, 'brass')
    m.gear((0, -.2, 0), .55, .14, 11, 'copper')
    m.cyl((0, -.5, 0), (0, -.1, 0), .16, 'iron', seg=12)
    return m


def whisk(name, lod):
    m = Model(name, lod)
    m.cyl((0, 1.5, 0), (0, 2.6, 0), .28, 'wood', r2=.34, seg=14, bevel=.06)
    for i in range(4):
        a = i / 4 * math.pi
        c, s = math.cos(a), math.sin(a)
        m.tube([(c * .2, 1.55, s * .2), (c * .75, .9, s * .75), (c * .55, .2, s * .55), (0, 0, 0),
                (-c * .55, .2, -s * .55), (-c * .75, .9, -s * .75), (-c * .2, 1.55, -s * .2)], .05, 'brass', seg=6,
               steps=4)
    return m


def ladle(name, lod):
    """Pendulum: pivot at the origin, bowl centred 7 m below."""
    m = Model(name, lod)
    m.cyl((-.8, 0, 0), (.8, 0, 0), .25, 'iron', seg=12)
    m.tube([(0, 0, 0), (0, -3, 0), (0, -5.4, 0), (0, -6, 0)], [.16, .12, .2], 'brass', seg=10, steps=1)
    m.lathe([(0, -8.2), (.8, -8.05), (1.22, -7.5), (1.36, -6.6), (1.2, -6.0), (.75, -5.75), (0, -5.75)], 'copper',
            seg=24, smooth=2)
    m.ring((0, -6.5, 0), 1.35, .1, 'brass', seg=24)
    return m


def vent(name, lod):
    """Launch vent, radius 1."""
    m = Model(name, lod)
    m.lathe([(1.0, -.1), (1.05, .1), (.9, .18), (.78, .1), (.78, .02)], 'brass', seg=24)
    m.lathe([(.78, .02), (0, .02)], 'iron', seg=24)
    for i in range(5):
        x = (i - 2) * .3
        half = math.sqrt(.75 * .75 - x * x)
        m.cyl((x, .07, -half), (x, .07, half), .05, 'hot', seg=6)
    return m


def burner(name, lod):
    """Hob ring, radius 1 (the hot coil is drawn by the deck shader)."""
    m = Model(name, lod)
    m.ring((0, 0, 0), 1.0, .07, 'brass', seg=30)
    for i in range(6):
        a = i / 6 * TAU
        c, s = math.cos(a), math.sin(a)
        m.ball((c, .02, s), .12, 'iron', seg=8, rings=5)
    return m


def crate(name, lod):
    """Unit crate, -0.5..0.5."""
    m = Model(name, lod)
    m.box((0, 0, 0), (.92, .92, .92), 'straw', .03)
    for a in (-.44, .44):
        for b in (-.44, .44):
            m.box((a, b, 0), (.12, .12, 1), 'wood', .02)
            m.box((a, 0, b), (.12, 1, .12), 'wood', .02)
            m.box((0, a, b), (1, .12, .12), 'wood', .02)
    return m


def sugar(name, lod):
    m = Model(name, lod)
    for i, (x, y, z, a) in enumerate(((-.8, .7, 0, .2), (.8, .7, .2, -.3), (0, 2.05, .1, .5))):
        m.box((x, y, z), (1.35, 1.35, 1.35), 'porcelain', .2, Matrix.Rotation(a, 3, 'Y'))
    return m


def dumpling(name, lod):
    """The cannons' ammunition, radius 1."""
    m = Model(name, lod)
    m.ball((0, 0, 0), 1.0, 'cream', seg=22, rings=12)
    for i in range(8):
        a = i / 8 * TAU
        c, s = math.cos(a), math.sin(a)
        m.tube([(c * .85, .5, s * .85), (c * .5, .88, s * .5), (c * .1, 1.04, s * .1)], .07, 'straw', seg=6, steps=3)
    m.ball((0, 1.02, 0), .17, 'straw', seg=8, rings=5)
    return m


def cannon(name, lod):
    m = Model(name, lod)
    m.box((0, .5, 0), (2.4, 1, 2.2), 'wood', .12)
    m.cyl((0, 1.5, 1.1), (0, 2.1, -1.4), .95, 'copper', r2=1.1, seg=20, bevel=.1)
    m.cyl((0, 2.09, -1.38), (0, 2.115, -1.46), .85, 'rubber', seg=20)
    for s in (-1, 1):
        m.cyl((s * 1.15, .7, .3), (s * 1.45, .7, .3), .7, 'brass', seg=18, bevel=.06)
    return m


def pipes(name, lod):
    m = Model(name, lod)
    m.tube([(-2, -14, 0), (-2, -3, 0), (-2, 1.4, 0), (-.6, 2.8, 0), (1.4, 2.8, 0), (2.4, 1.6, 0), (2.4, -8, 0)], .55,
           'copper', seg=12, steps=4)
    m.tube([(-2.2, -12, 1.2), (-2.2, 1, 1.2), (-2.2, 3.4, 1.2), (-2.2, 4.8, 1.2)], .3, 'teal', seg=10)
    for at in ((-2, -1.5, 0), (2.4, -2, 0), (-2, -6, 0)):
        m.ring(at, .58, .14, 'brass', seg=14, side=6)
    m.ring((-2.2, 4.8, 1.2), .32, .1, 'brass', seg=12)
    return m


def cloud(name, lod):
    m = Model(name, lod)
    for i, (x, y, z, r) in enumerate(((0, .4, 0, 3), (2.8, -.2, .3, 2.1), (-2.9, -.2, -.2, 2.3), (1.2, -.3, 1.7, 1.8),
                                      (-1, -.4, -1.8, 1.9), (4.6, -.8, 0, 1.2), (-4.8, -.8, .3, 1.3))):
        m.ball((x, y, z), (r, r * .72, r), 'porcelain', seg=16, rings=8)
    return m


def pennant(name, lod):
    m = Model(name, lod)
    m.cyl((0, 0, 0), (0, 4, 0), .07, 'brass', seg=7)
    m.ball((0, 4.05, 0), .14, 'brass', seg=8, rings=5)
    m.plate([(.04, 3.9), (.04, 2.8), (1.7, 3.2), (1.25, 3.4), (1.7, 3.7)], .05, 'tint')
    return m


def rolling_pin(name, lod):
    """Rolls along x: barrel radius .9 from z -3 to 3, the handles beyond (the course turns it to lie across)."""
    m = Model(name, lod)
    m.cyl((0, 0, -3), (0, 0, 3), .9, 'wood', seg=24, bevel=.12)
    for s in (-1, 1):
        m.cyl((0, 0, s * 2.9), (0, 0, s * 3.5), .22, 'wood2', seg=12)
        m.cyl((0, 0, s * 3.45), (0, 0, s * 4.5), .34, 'wood2', r2=.3, seg=14, bevel=.1)
        m.ring((0, 0, s * 3.0), .3, .07, 'brass', (0, 0, 1), seg=14, side=5)
    for z in (-1.6, 0, 1.6):
        m.ring((0, 0, z), .9, .04, 'wood2', (0, 0, 1), seg=24, side=4)
    return m


def cookie(name, lod):
    """A turning deck's biscuit: radius 1, top at 0, 1 deep (the course stretches it to the deck)."""
    m = Model(name, lod)
    m.lathe([(0, -1), (.94, -1), (1.0, -.9), (1.0, -.12), (.95, -.02), (.88, 0), (0, 0)], 'straw', seg=36)
    rng = random.Random(4)
    for i in range(14):
        a, r = rng.random() * TAU, math.sqrt(rng.uniform(.04, .72))
        m.ball((math.cos(a) * r, -.015, math.sin(a) * r), (.08, .03, .08), 'wood2', seg=7, rings=3)
    return m


def citrus(name, lod):
    """A slice of lemon or orange in its tint: radius 1, top at 0, 1 deep."""
    m = Model(name, lod)
    m.lathe([(0, -1), (.96, -1), (1.0, -.9), (1.0, -.1), (.97, -.01), (.9, 0), (0, 0)], 'tint', seg=36)
    m.lathe([(.86, .004), (.84, .012), (0, .012)], 'cream', seg=36)
    for i in range(9):
        a, b = i / 9 * TAU + .07, (i + 1) / 9 * TAU - .07
        pts = [(math.cos(a + (b - a) * k / 6) * .76, math.sin(a + (b - a) * k / 6) * .76) for k in range(7)]
        outline = [(math.cos(a) * .1, math.sin(a) * .1)] + pts + [(math.cos(b) * .1, math.sin(b) * .1)]
        m.plate(outline, .03, 'tint2', (0, 0, 0))
        verts, faces, mat, bone, angle, wound = m.parts.pop()   # lay it flat on the slice
        m.parts.append(([(x, .027 + z, y) for x, y, z in verts], faces, mat, bone, angle, wound))
    return m


def gumdrop(name, lod):
    """A bumper's sweet: radius 1 at the foot, 1.3 tall."""
    m = Model(name, lod)
    m.lathe([(0, 0), (1.0, 0), (1.02, .25), (.95, .7), (.75, 1.05), (.42, 1.26), (0, 1.3)], 'tint', seg=24, smooth=2)
    rng = random.Random(9)
    for i in range(28 if lod == 0 else 10):
        a, h = rng.random() * TAU, rng.uniform(.15, 1.1)
        r = 1.0 - (h / 1.3) ** 2 * .66
        m.ball((math.cos(a) * r, h, math.sin(a) * r), .085, 'porcelain', seg=6, rings=3)
    return m


def lollipop(name, lod):
    """A swirl on a stick, 5.5 tall."""
    m = Model(name, lod)
    m.cyl((0, 0, 0), (0, 4, 0), .12, 'porcelain', seg=10)
    m.lathe([(0, -.22), (1.3, -.22), (1.4, 0), (1.3, .22), (0, .22)], 'tint', (0, 4.4, 0), 28, (0, 0, 1))
    steps = 30 if lod == 0 else 14
    swirl = [(math.cos(k / steps * TAU * 2.2) * 1.25 * k / steps, 4.4 + math.sin(k / steps * TAU * 2.2) * 1.25 * k / steps,
              -.2) for k in range(1, steps + 1)]
    m.tube(swirl, .11, 'tint2', seg=6, steps=1)
    return m


def candy_cane(name, lod):
    """Striped hook, 4.6 tall."""
    m = Model(name, lod)
    path = [(0, 0, 0), (0, 3.4, 0), (.15, 4.15, 0), (.7, 4.55, 0), (1.25, 4.2, 0), (1.35, 3.6, 0)]
    pts = catmull_pts(path, 6)
    for i in range(len(pts) - 1):
        m.tube([pts[i], pts[i + 1]], .2, 'red' if i % 2 else 'porcelain', seg=10, steps=1)
    return m


def gumball(name, lod):
    """Pendulum like the ladle: pivot at the origin, a gumball of radius 1.36 in its tint 7 m below."""
    m = Model(name, lod)
    m.cyl((-.8, 0, 0), (.8, 0, 0), .25, 'iron', seg=12)
    for i in range(6):
        m.cyl((0, -i * .95, 0), (0, -(i + 1) * .95, 0), .14, 'red' if i % 2 else 'porcelain', seg=10)
    m.ball((0, -7, 0), 1.36, 'tint', seg=24, rings=14)
    m.ball((-.45, -6.45, -.95), (.32, .22, .12), 'shine', seg=10, rings=5)
    return m


def catmull_pts(points, steps):
    from kit import catmull
    return [tuple(p) for p in catmull(points, steps)]


PROPS = [island, island_b, cup_tower, mug, kettle_house, windmill, windmill_blades, balloon, topiary, lamp, arch,
         whistle, gear, whisk, ladle, vent, burner, crate, sugar, dumpling, cannon, pipes, cloud, pennant,
         rolling_pin, cookie, citrus, gumdrop, lollipop, candy_cane, gumball]
