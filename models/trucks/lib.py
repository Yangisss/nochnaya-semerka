"""Инструменты для грузовиков: кабина из горизонтальных сечений, вырезы по поверхности, колёса, мелочи. Оси: x вправо, y вперёд, z вверх, метры."""
import bpy, bmesh, math, numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
D = bpy.data; COL = [None]; MATS = {}
def reset(name): COL[0] = D.collections.new(name); bpy.context.scene.collection.children.link(COL[0]); return COL[0]
def mat(n):
    if n not in MATS: MATS[n] = D.materials.new(n)
    return MATS[n]
def obj(name, v, f, mats, mi=None, g='body', ang=32, fix=True):
    me = D.meshes.new(name); me.from_pydata([tuple(map(float, p)) for p in v], [], [tuple(map(int, q)) for q in f]); [me.materials.append(mat(m)) for m in mats]
    if mi is not None: me.polygons.foreach_set('material_index', np.array(mi, np.int32))
    o = D.objects.new(name, me); COL[0].objects.link(o); o['g'] = g; o['ang'] = ang
    if fix: bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    return o
def pchip(x, y, q):
    x, y, q = [np.asarray(a, float) for a in (x, y, q)]; h = np.diff(x)[:, None]; d = np.diff(y, axis=0) / h; m = np.zeros_like(y); w1 = 2 * h[1:] + h[:-1]; w2 = h[1:] + 2 * h[:-1]
    with np.errstate(all='ignore'): t = (w1 + w2) / (w1 / d[:-1] + w2 / d[1:])
    m[1:-1] = np.where(d[1:] * d[:-1] > 0, t, 0); m[0] = d[0]; m[-1] = d[-1]; k = np.clip(np.searchsorted(x, q) - 1, 0, len(x) - 2); hk = h[k]; s = ((q - x[k]) / h[k, 0])[:, None]
    return (2 * s ** 3 - 3 * s * s + 1) * y[k] + (s ** 3 - 2 * s * s + s) * hk * m[k] + (3 * s * s - 2 * s ** 3) * y[k + 1] + (s ** 3 - s * s) * hk * m[k + 1]
def ring(yf, yb, hw, rf, rb, bow):
    """Контур сечения: сзади против часовой, перёд слегка выпуклый."""
    P = []; fy = lambda x: yf - bow * (x / hw) ** 2
    for t in np.linspace(-1, 1, 11)[:-1]: P.append((t * (hw - rb), yb))
    for a in np.linspace(-90, 0, 9)[:-1]: P.append((hw - rb + rb * math.cos(a * math.pi / 180), yb + rb + rb * math.sin(a * math.pi / 180)))
    for t in np.linspace(0, 1, 27)[:-1]: P.append((hw, yb + rb + t * (yf - bow - rf - yb - rb)))
    for a in np.linspace(0, 90, 13)[:-1]: x = hw - rf + rf * math.cos(a * math.pi / 180); P.append((x, yf - bow - rf + rf * math.sin(a * math.pi / 180) + (fy(x) - (yf - bow)) * math.sin(a * math.pi / 180)))
    for t in np.linspace(1, -1, 33)[:-1]: x = t * (hw - rf); P.append((x, fy(x)))
    n = len(P); 
    for a in np.linspace(90, 0, 13)[:-1]: x = hw - rf + rf * math.cos(a * math.pi / 180); P.append((-x, yf - bow - rf + rf * math.sin(a * math.pi / 180) + (fy(x) - (yf - bow)) * math.sin(a * math.pi / 180)))
    for t in np.linspace(1, 0, 27)[:-1]: P.append((-hw, yb + rb + t * (yf - bow - rf - yb - rb)))
    for a in np.linspace(0, -90, 9)[:-1]: P.append((-(hw - rb + rb * math.cos(a * math.pi / 180)), yb + rb + rb * math.sin(a * math.pi / 180)))
    return P
def loft(name, keys, step=.03, mats=('Paint',), g='body', ang=40):
    """keys: (z, yf, yb, hw, rf, rb, bow) снизу вверх."""
    K = np.array(keys, float); z = K[:, 0]; q = np.unique(np.concatenate([np.linspace(a, b, max(2, int(math.ceil((b - a) / step)) + 1)) for a, b in zip(z, z[1:])])); V = pchip(z, K[:, 1:], q); v, f = [], []
    for zz, r in zip(q, V): v += [(x, y, zz) for x, y in ring(*r)]
    n = len(v) // len(q)
    for j in range(len(q) - 1):
        for i in range(n): a, b = j * n + i, j * n + (i + 1) % n; f.append((a, b, b + n, a + n))
    f.append(tuple(range(n))[::-1]); base = (len(q) - 1) * n; cx, cy = np.mean(v[base:], 0)[:2]; pr = base; top = q[-1] # крыша чуть выпуклая
    for t, dz in ((.8, .008), (.5, .016), (.2, .020)):
        s = len(v); v += [(cx + (x - cx) * t, cy + (y - cy) * t, top + dz) for x, y, _ in v[base:base + n]]; f += [(pr + i, pr + (i + 1) % n, s + (i + 1) % n, s + i) for i in range(n)]; pr = s
    f.append(tuple(range(pr, pr + n))); return obj(name, v, f, mats, g=g, ang=ang)
AX = {'f': (Vector((0, -1, 0)), lambda a, b: Vector((a, 20, b))), 'b': (Vector((0, 1, 0)), lambda a, b: Vector((a, -20, b))), 'r': (Vector((-1, 0, 0)), lambda a, b: Vector((20, a, b))), 'l': (Vector((1, 0, 0)), lambda a, b: Vector((-20, a, b))), 't': (Vector((0, 0, -1)), lambda a, b: Vector((a, b, 20)))}
def tree(o): me = o.data; return BVHTree.FromPolygons([v.co[:] for v in me.vertices], [p.vertices[:] for p in me.polygons])
def cast(T, ax, a, b): d, s = AX[ax]; h = T.ray_cast(s(a, b), d); return (h[0], h[1]) if h[0] is not None else (None, None)
def rpoly(P, r, n=6):
    """Многоугольник со скруглёнными углами; r — одно число или по углам."""
    P = [Vector(p) for p in P]; R = r if isinstance(r, (list, tuple)) else [r] * len(P); o = []
    for i, p in enumerate(P):
        a, b = (P[i - 1] - p), (P[(i + 1) % len(P)] - p); la, lb = a.length, b.length; a.normalize(); b.normalize(); th = math.acos(max(-1, min(1, a.dot(b)))); t = min(R[i] / math.tan(th / 2), la * .48, lb * .48)
        if t < 1e-5: o.append(p); continue
        q0, q1 = p + a * t, p + b * t
        for k in range(n + 1): s = k / n; o.append(q0 * (1 - s) ** 2 + p * 2 * s * (1 - s) + q1 * s * s)
    return o
def dens(P, st, closed=True):
    P = [Vector(p) for p in P]; o = []; n = len(P)
    for i in range(n if closed else n - 1): a, b = P[i], P[(i + 1) % n]; k = max(1, int(math.ceil((b - a).length / st))); o += [a.lerp(b, j / k) for j in range(k)]
    return o if closed else o + [P[-1]]
def boolean(o, c, op='DIFFERENCE'):
    m = o.modifiers.new('b', 'BOOLEAN'); m.object = c; m.operation = op; m.solver = 'EXACT'; m.material_mode = 'TRANSFER'; bpy.context.view_layer.update(); me = D.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); old = o.data; o.modifiers.clear(); n0 = len(old.polygons); o.data = me; D.objects.remove(c)
    if len(me.polygons) < n0 * .5: print('!! вырез испортил сетку', o.name, n0, len(me.polygons))
def cut(o, T, ax, P, depth=.012, floor='Glass', side='Rubber', out=.06, rings=7, flat=None):
    """Углубление по форме P; дно повторяет поверхность (или плоское на глубине flat)."""
    P = dens(P, .06); c = sum(P, Vector((0, 0))) / len(P); d = AX[ax][0]; n = len(P); lo, hi, f, mi = [], [], [], []; R = [k / rings for k in range(rings, 0, -1)]
    last = next(h for q in [c] + P for h in [cast(T, ax, q.x, q.y)[0]] if h is not None)
    for s in R:
        for p in P:
            q = c + (p - c) * s; h, _ = cast(T, ax, q.x, q.y)
            if h is None: h = last
            last = h; lo.append(h + d * depth if flat is None else AX[ax][1](q.x, q.y) + d * flat); hi.append(h - d * out)
    h = cast(T, ax, c.x, c.y)[0] or last; lo.append(h + d * depth if flat is None else AX[ax][1](c.x, c.y) + d * flat); hi.append(h - d * out); m = len(lo); v = lo + hi
    for k in range(rings):
        for i in range(n):
            a, b = k * n + i, k * n + (i + 1) % n
            for s in (0, m): f.append((a + s, b + s, b + s + n, a + s + n) if k < rings - 1 else (a + s, b + s, m - 1 + s)); mi.append(0)
    for i in range(n): a, b = i, (i + 1) % n; f.append((a, b, b + m, a + m)); mi.append(1)
    boolean(o, obj('c', v, f, (floor, side), mi)); return o
def path3(T, ax, P):
    o = []
    for p in P:
        h, n = cast(T, ax, p[0], p[1])
        if h is not None: o.append((h, n if n.dot(AX[ax][0]) < 0 else -n))
    return o
def sweep(P, w, h, closed, prof=None, lift=0):
    """Протянуть сечение вдоль пути [(точка, нормаль)]: w поперёк, h вглубь."""
    n = len(P); v, f = [], []; pr = prof or [(-w / 2, -h), (w / 2, -h), (w / 2, h), (-w / 2, h)]; m = len(pr)
    for i, (p, nn) in enumerate(P): a = P[i - 1][0] if i or closed else p; b = P[(i + 1) % n][0] if i < n - 1 or closed else p; t = (b - a).normalized(); s = t.cross(nn).normalized(); u = s.cross(t); v += [p + s * x + u * (y + lift) for x, y in pr]
    for i in range(n if closed else n - 1):
        for k in range(m): a, b = i * m + k, i * m + (k + 1) % m; c, e = ((i + 1) % n) * m + (k + 1) % m, ((i + 1) % n) * m + k; f.append((a, b, c, e))
    if not closed: f += [tuple(range(m)), tuple(range((n - 1) * m, n * m))]
    return v, f
def seam(o, T, ax, P, closed=True, w=.007, d=.008, m='Under'):
    v, f = sweep(path3(T, ax, dens(P, .05, closed)), w, d, closed); boolean(o, obj('c', v, f, (m,)))
def bead(T, ax, P, m='Rubber', w=.018, h=.008, closed=True, g='body', lift=0):
    pr = [(w / 2 * math.cos(a), h * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 9)[:-1]]; v, f = sweep(path3(T, ax, dens(P, .05, closed)), w, h, closed, pr, lift); return obj('Кант', v, f, (m,), g=g, ang=60)
def box(c, s, m='Plastic', b=.01, g='body', seg=2, rot=None, taper=None):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); 
    for v in bm.verts: v.co = Vector((v.co.x * s[0], v.co.y * s[1], v.co.z * s[2])); v.co = taper(v.co) if taper else v.co
    if b: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(b, min(s) * .45), segments=seg, affect='EDGES', profile=.5)
    if rot: bmesh.ops.rotate(bm, verts=bm.verts, matrix=Matrix.Rotation(rot[1] * math.pi / 180, 3, rot[0]))
    bmesh.ops.translate(bm, verts=bm.verts, vec=c); me = D.meshes.new('Короб'); bm.to_mesh(me); bm.free(); me.materials.append(mat(m)); o = D.objects.new('Короб', me); COL[0].objects.link(o); o['g'] = g; o['ang'] = 40; return o
def lathe(prof, seg=48, m=('Tire',), c=(0, 0, 0), axis='x', g='body', mi=None, mod=None, ang=35):
    """Тело вращения: prof (вдоль оси, радиус)."""
    v, f, mm = [], [], []; n = len(prof)
    for i in range(seg):
        a = i / seg * 2 * math.pi
        for k, (x, r) in enumerate(prof): r = mod(i, k, r) if mod else r; p = (x, r * math.cos(a), r * math.sin(a)); p = p if axis == 'x' else (p[1], x, p[2]) if axis == 'y' else (p[1], p[2], x); v.append((p[0] + c[0], p[1] + c[1], p[2] + c[2]))
    for i in range(seg):
        for k in range(n - 1): a, b = i * n + k, ((i + 1) % seg) * n + k; f.append((a, b, b + 1, a + 1)); mm.append(mi[k] if mi else 0)
    return obj('Круг', v, f, m, mm, g=g, ang=ang)
def pipe(P, r, m='Plastic', g='body', n=8, smooth=True):
    P = [Vector(p) for p in P]
    if smooth and len(P) > 2: # скруглить углы
        Q = [P[0]]
        for a, p, b in zip(P, P[1:], P[2:]): u, w = a - p, b - p; t = min(u.length * .45, w.length * .45, r * 4); u.normalize(); w.normalize(); Q += [(p + u * t) * (1 - s) ** 2 + p * 2 * s * (1 - s) + (p + w * t) * s * s for s in (0, .25, .5, .75, 1)]
        P = Q + [P[-1]]
    v, f = [], []; ref = None
    for i, p in enumerate(P):
        t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
        if ref is None: ref = t.orthogonal().normalized()
        ref = (ref - t * ref.dot(t)).normalized(); s = t.cross(ref); v += [p + (ref * math.cos(a) + s * math.sin(a)) * r for a in np.linspace(0, 2 * math.pi, n + 1)[:-1]]
    for i in range(len(P) - 1): f += [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for k in range(n)]
    f += [tuple(range(n)), tuple(range((len(P) - 1) * n, len(P) * n))]; return obj('Трубка', v, f, (m,), g=g, ang=50)
def text(s, c, size, ax='f', m='Chrome', d=.004, g='body', sp=1., bold=0):
    cu = D.curves.new('t', 'FONT'); cu.body = s; cu.size = size; cu.extrude = d; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.space_character = sp; cu.offset = bold; cu.resolution_u = 3; t = D.objects.new('t', cu); COL[0].objects.link(t); bpy.context.view_layer.update(); me = D.meshes.new_from_object(t.evaluated_get(bpy.context.evaluated_depsgraph_get())); D.objects.remove(t)
    R = {'f': Matrix(((-1, 0, 0), (0, 0, 1), (0, 1, 0))), 'b': Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0))), 'r': Matrix(((0, 0, 1), (1, 0, 0), (0, 1, 0))), 'l': Matrix(((0, 0, -1), (-1, 0, 0), (0, 1, 0)))}[ax]; me.transform(R.to_4x4()); me.transform(Matrix.Translation(c)); me.materials.clear(); me.materials.append(mat(m)); o = D.objects.new('Надпись', me); COL[0].objects.link(o); o['g'] = g; o['ang'] = 30; return o
def mirror(objs):
    for o in objs:
        q = o.copy(); q.data = o.data.copy(); q.data.transform(Matrix.Scale(-1, 4, (1, 0, 0))); q.data.flip_normals(); COL[0].objects.link(q)
def tire(r, w, rim, g, x=0, lug=30, gd=.011):
    h = w / 2; s = r - rim; P = [(-h * .74, rim - .004), (-h * .80, rim + .012), (-h * .97, rim + s * .38), (-h, rim + s * .55), (-h * .95, r - s * .16), (-h * .86, r - .010), (-h * .78, r - .001)]
    for c in (-.36, 0, .36): P += [(h * (c - .055), r), (h * (c - .035), r - gd), (h * (c + .035), r - gd), (h * (c + .055), r)]
    P += [(-a, b) for a, b in P[6::-1]]; n = len(P); P = [(a + x, b) for a, b in P]; sh = lambda i, k, q: q - (gd * .9 if (i % 3 == 0 and 4 < k < n - 5 and q > r - .004) else 0); return lathe(P, lug * 3, ('Tire',), g=g, mod=sh, ang=28)
def finish(keep=None):
    n = sum(len(p.vertices) - 2 for o in COL[0].objects for p in o.data.polygons); print('ТРЕУГОЛЬНИКОВ', COL[0].name, n); return n
