"""Геометрические инструменты: сплайны, кузовная поверхность, булевы операции, профили по поверхности."""
import bpy, bmesh, math, numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

MATS = {}
def mat(name, color=(.8,.8,.8), rough=.5, metal=0, coat=0, trans=0, emis=None, es=0, ior=1.5, spec=.5, alpha=1):
    if name in MATS: return MATS[name]
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    s = lambda k, v: b.inputs[k].__setattr__('default_value', v)
    s('Base Color', (*color, 1)); s('Roughness', rough); s('Metallic', metal); s('Coat Weight', coat); s('Coat Roughness', .015)
    s('Transmission Weight', trans); s('IOR', ior); s('Specular IOR Level', spec); s('Alpha', alpha)
    if emis: s('Emission Color', (*emis, 1)); s('Emission Strength', es)
    m.diffuse_color = (*color, 1); MATS[name] = m; return m

def cs(x, y, q):
    "натуральный кубический сплайн; y может быть (n,k)"
    x = np.asarray(x, float); y = np.asarray(y, float); q = np.asarray(q, float); one = y.ndim == 1
    if one: y = y[:, None]
    n = len(x); h = np.diff(x); A = np.eye(n); r = np.zeros_like(y)
    for i in range(1, n-1):
        A[i, i-1:i+2] = h[i-1], 2*(h[i-1]+h[i]), h[i]
        r[i] = 6*((y[i+1]-y[i])/h[i]-(y[i]-y[i-1])/h[i-1])
    M = np.linalg.solve(A, r); k = np.clip(np.searchsorted(x, q)-1, 0, n-2)
    a = ((x[k+1]-q)/h[k])[..., None]; b = 1-a; hh = (h[k]**2)[..., None]
    o = a*y[k]+b*y[k+1]+((a**3-a)*M[k]+(b**3-b)*M[k+1])*hh/6
    return o[..., 0] if one else o

def pchip(x, y, q):
    "монотонный сплайн вдоль оси 0"
    x = np.asarray(x, float); y = np.asarray(y, float); q = np.asarray(q, float)
    h = np.diff(x).reshape((-1,)+(1,)*(y.ndim-1)); d = np.diff(y, axis=0)/h; m = np.zeros_like(y)
    w1 = 2*h[1:]+h[:-1]; w2 = h[1:]+2*h[:-1]; ok = d[1:]*d[:-1] > 0
    with np.errstate(all='ignore'): t = (w1+w2)/(w1/d[:-1]+w2/d[1:])
    m[1:-1] = np.where(ok, t, 0); m[0] = d[0]; m[-1] = d[-1]
    k = np.clip(np.searchsorted(x, q)-1, 0, len(x)-2); sh = (-1,)+(1,)*(y.ndim-1)
    hk = (x[k+1]-x[k]).reshape(sh); s = ((q-x[k]).reshape(sh))/hk
    return (2*s**3-3*s**2+1)*y[k]+(s**3-2*s**2+s)*hk*m[k]+(-2*s**3+3*s**2)*y[k+1]+(s**3-s**2)*hk*m[k+1]

def F(*p):
    x, y = zip(*p)
    return lambda q: cs(x, y, np.clip(q, x[0], x[-1]))
def sm(e0, e1, x):
    t = np.clip((x-e0)/(e1-e0), 0, 1); return t*t*(3-2*t)

def link(o, col=None):
    (col or bpy.context.scene.collection).objects.link(o); return o
def mesh(name, v, f, mats=(), smooth=35, mi=None, col=None):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(map(float, p)) for p in v], [], [tuple(map(int, q)) for q in f])
    for m in mats: me.materials.append(m)
    if mi is not None: me.polygons.foreach_set('material_index', np.asarray(mi, dtype=np.int32))
    o = link(bpy.data.objects.new(name, me), col); clean(o, smooth); return o
def clean(o, smooth=35, weld=1e-5, normals=True):
    bm = bmesh.new(); bm.from_mesh(o.data)
    if weld: bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=weld)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-7)
    if normals: bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data); bm.free(); shade(o, smooth)
def shade(o, ang=35):
    o.data.polygons.foreach_set('use_smooth', np.ones(len(o.data.polygons), bool))
    o.data.set_sharp_from_angle(angle=math.radians(ang)); o.data.update()

FY = [0, .30, .55, .75, .88, .955, 1.0]; FS = [0, .018, .07, .17, .34, .58, 1.0]
def solid(name, L, deckz, bottomz, mats, nf=70, ns=420, dv=.012, deform=None, nside=13):
    """Тело из горизонтальных сечений. L: (z_бок(x), y_бок(x), z_перед, x_перед, D_перед, z_зад, x_зад, D_зад)"""
    rows = []
    for zs, ys, zf, xf, Df, zr, xr, Dr in L:
        P = []; xa, xb = xf+Df, xr-Dr
        for a, s in zip(FY, FS): P.append((xf+s*Df, a*float(ys(xa)), zf+(float(zs(xa))-zf)*s))
        for x in np.linspace(xa, xb, nside)[1:-1]: P.append((x, float(ys(x)), float(zs(x))))
        for a, s in list(zip(FY, FS))[::-1]: P.append((xr-s*Dr, a*float(ys(xb)), zr+(float(zs(xb))-zr)*s))
        rows.append(P)
    R = np.array(rows); mid = R[len(R)//2]
    t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(mid[:, :2], axis=0), axis=1))]
    ic = 4; N = len(t); tq = np.r_[np.linspace(0, t[ic], nf+1), np.linspace(t[ic], t[N-1-ic], ns+1)[1:], np.linspace(t[N-1-ic], t[-1], nf+1)[1:]]
    D = np.array([cs(t, r, tq) for r in R])
    D[:, 0, 1] = 0; D[:, -1, 1] = 0
    d = np.linalg.norm(np.diff(R, axis=0), axis=2).max(axis=1); v = np.r_[0, np.cumsum(np.maximum(d, .004))]
    vq = np.concatenate([np.linspace(v[i], v[i+1], max(3, int(math.ceil(d[i]/dv))), endpoint=False) for i in range(len(v)-1)]+[[v[-1]]])
    S = pchip(v, D, vq)
    def coons(E, zc):
        Fr = E[:nf+1][::-1]; Sd = E[nf:nf+ns+1]; Re = E[nf+ns:]
        r = np.linspace(0, 1, ns+1); s = np.linspace(0, 1, nf+1)
        x0, x1 = Fr[-1, 0], Re[-1, 0]; rx = (Sd[:, 0]-Sd[0, 0])/(Sd[-1, 0]-Sd[0, 0]); cx = x0+(x1-x0)*rx
        C = np.c_[cx, 0*cx, zc(cx)]; C[0] = Fr[-1]; C[-1] = Re[-1]
        r_ = r[:, None, None]; s_ = s[None, :, None]
        A = (1-r_)*Fr[None]+r_*Re[None]+(1-s_)*Sd[:, None]+s_*C[:, None]
        B = (1-r_)*((1-s_)*Fr[0]+s_*Fr[-1])+r_*((1-s_)*Re[0]+s_*Re[-1])
        P = A-B; g = 1-(1-s)**2.3; gz = (1-g)[None]*Sd[:, 2:3]+g[None]*C[:, 2:3]
        P[..., 2] = gz+((1-rx)**14)[:, None]*(Fr[:, 2]-gz[0])[None]+(rx**14)[:, None]*(Re[:, 2]-gz[-1])[None]
        return P
    top = coons(S[-1], deckz); bot = coons(S[0], bottomz)
    if deform is not None: S = deform(S); top = deform(top); bot = deform(bot)
    V = []; Fc = []
    def grid(G):
        b = len(V); n, m = G.shape[:2]; V.extend(G.reshape(-1, 3)); i, j = np.meshgrid(np.arange(n-1), np.arange(m-1), indexing='ij'); q = b+i*m+j
        Fc.extend(np.stack([q, q+1, q+m+1, q+m], -1).reshape(-1, 4))
    for G in (S, top, bot):
        G = G.copy(); G[..., 1] = np.maximum(G[..., 1], 0); grid(G); M = G.copy(); M[..., 1] *= -1; grid(M)
    return mesh(name, V, Fc, mats, 30)

def dup(o, name=None):
    n = o.copy(); n.data = o.data.copy(); n.name = name or o.name+'_c'; return link(n)
def drop(*os):
    for o in os:
        if o: bpy.data.objects.remove(o, do_unlink=True)
def boolean(o, cutters, op='DIFFERENCE', keep=False, ang=30):
    for c in (cutters if isinstance(cutters, (list, tuple)) else [cutters]):
        n0 = len(o.data.polygons); res = None
        for solver in ('MANIFOLD', 'EXACT'):
            m = o.modifiers.new('b', 'BOOLEAN'); m.object = c; m.operation = op; m.solver = solver
            bpy.context.view_layer.update(); ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
            me = bpy.data.meshes.new_from_object(ev); o.modifiers.remove(m)
            same = len(me.polygons) == n0 and len(me.vertices) == len(o.data.vertices)
            if len(me.polygons) and not same: res = me; break
        if res is None: print('!! boolean без эффекта', o.name, c.name); res = me
        old = o.data; o.data = res; bpy.data.meshes.remove(old)
        if not keep: drop(c)
    shade(o, ang); return o

def rounded(poly, r=.02, n=6):
    "скругление углов 2D-многоугольника; r - число или список"
    P = [np.array(p, float) for p in poly]; o = []; N = len(P); rr = r if isinstance(r, (list, tuple)) else [r]*N
    for i in range(N):
        a, b, c = P[i-1], P[i], P[(i+1) % N]; u = a-b; w = c-b; lu, lw = np.linalg.norm(u), np.linalg.norm(w)
        k = min(rr[i], lu*.48, lw*.48); p0 = b+u/lu*k; p1 = b+w/lw*k
        for t in np.linspace(0, 1, n+1): o.append((1-t)**2*p0+2*t*(1-t)*b+t*t*p1)
    return [tuple(p) for p in o]
def prism(name, poly, axis, a, b, mats=(), mi=0, smooth=30):
    "призма: poly - 2D в плоскости двух остальных осей (по порядку xyz)"
    def P(u, h):
        q = list(u); q.insert(axis, h); return q
    n = len(poly); V = [P(p, a) for p in poly]+[P(p, b) for p in poly]
    Fc = [tuple(range(n)), tuple(range(2*n-1, n-1, -1))]+[(i, (i+1) % n, n+(i+1) % n, n+i) for i in range(n)]
    return mesh(name, V, Fc, mats, smooth, [mi]*len(Fc))
def box(name, c, s, mats=(), r=0, seg=3, rot=None, mi=0):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=s, verts=bm.verts)
    if r: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=r, segments=seg, profile=.5, affect='EDGES')
    if rot: bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Matrix.Rotation(rot[0], 3, rot[1]), verts=bm.verts)
    bmesh.ops.translate(bm, vec=c, verts=bm.verts); me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for m in mats: me.materials.append(m)
    me.polygons.foreach_set('material_index', np.full(len(me.polygons), mi, np.int32))
    o = link(bpy.data.objects.new(name, me)); shade(o, 40); return o
def revolve(name, prof, mats, n=96, axis=1, closed=True, smooth=35, mi=0):
    "prof: (r, h) вдоль оси y"
    m = len(prof); V = []; Fc = []
    for i in range(n):
        a = 2*math.pi*i/n
        for r, h in prof: V.append((r*math.cos(a), h, r*math.sin(a)))
    for i in range(n):
        for j in range(m if closed else m-1):
            k = (j+1) % m; Fc.append((i*m+j, ((i+1) % n)*m+j, ((i+1) % n)*m+k, i*m+k))
    return mesh(name, V, Fc, mats, smooth, [mi]*len(Fc))
def cyl(name, c, r, h, axis, mats, n=48, mi=0, r2=None):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=h)
    if axis != 2: bmesh.ops.rotate(bm, matrix=Matrix.Rotation(math.pi/2, 3, 'Y' if axis == 0 else 'X'), verts=bm.verts)
    bmesh.ops.translate(bm, vec=c, verts=bm.verts); me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for m in mats: me.materials.append(m)
    me.polygons.foreach_set('material_index', np.full(len(me.polygons), mi, np.int32))
    o = link(bpy.data.objects.new(name, me)); shade(o, 35); return o

class Surf:
    "проецирование линий на поверхность"
    def __init__(s, o): s.t = BVHTree.FromPolygons([v.co.copy() for v in o.data.vertices], [tuple(p.vertices) for p in o.data.polygons])
    def hit(s, p2, axis, sign):
        q = list(p2); q.insert(axis, sign*6.0); d = [0, 0, 0]; d[axis] = -sign
        P, N, _, _ = s.t.ray_cast(Vector(q), Vector(d))
        if P is None: return None
        if N[axis]*sign < 0: N = -N
        return np.array(P), np.array(N)
    def line(s, pts, axis, sign, step=.012, closed=False, smooth=True):
        P = np.array(list(pts)+([pts[0]] if closed else []), float); t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
        q = np.linspace(0, t[-1], max(3, int(t[-1]/step)+1)); 
        Q = cs(t, P, q) if smooth and len(P) > 2 and not closed else np.c_[[np.interp(q, t, P[:, i]) for i in (0, 1)]].T
        if closed: Q = Q[:-1]
        H = [h for h in (s.hit(p, axis, sign) for p in Q) if h]
        return np.array([h[0] for h in H]), np.array([h[1] for h in H])
def sweep(name, P, N, w, h0, h1, mats, closed=False, mi=0, rnd=0, smooth=35):
    "лента прямоугольного/скруглённого профиля: ширина w, от h0 до h1 по нормали"
    n = len(P); T = np.roll(P, -1, 0)-np.roll(P, 1, 0)
    if not closed: T[0] = P[1]-P[0]; T[-1] = P[-1]-P[-2]
    N2 = N.copy()
    for _ in range(3):
        A = np.roll(N2, 1, 0); B = np.roll(N2, -1, 0)
        if not closed: A[0] = N2[0]; B[-1] = N2[-1]
        N2 = (A+2*N2+B)/4
    T /= np.linalg.norm(T, axis=1)[:, None]; B = np.cross(T, N2); B /= np.linalg.norm(B, axis=1)[:, None]; NN = np.cross(B, T)
    if rnd:
        a = np.linspace(0, math.pi, 9); pr = [(-w/2, h0)]+[(-w/2*math.cos(t), h0+(h1-h0)*(1-rnd)+(h1-h0)*rnd*math.sin(t)) for t in a]+[(w/2, h0)]
    else: pr = [(-w/2, h0), (-w/2, h1), (w/2, h1), (w/2, h0)]
    m = len(pr); V = [P[i]+B[i]*b+NN[i]*h for i in range(n) for b, h in pr]; Fc = []
    for i in range(n if closed else n-1):
        i2 = (i+1) % n
        for j in range(m): k = (j+1) % m; Fc.append((i*m+j, i*m+k, i2*m+k, i2*m+j))
    if not closed: Fc += [tuple(range(m)), tuple(range((n-1)*m, n*m))]
    return mesh(name, V, Fc, mats, smooth, [mi]*len(Fc))
def text(name, s, size, font, mats, ext=.001, align='CENTER'):
    c = bpy.data.curves.new(name, 'FONT'); c.body = s; c.size = size; c.extrude = ext; c.align_x = align; c.align_y = 'CENTER'
    if font: c.font = font
    o = link(bpy.data.objects.new(name, c)); bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); drop(o)
    me.materials.clear(); [me.materials.append(m) for m in mats]; return link(bpy.data.objects.new(name, me))
def join(name, os):
    os = [o for o in os if o]; 
    for o in bpy.context.view_layer.objects: o.select_set(False)
    for o in os: o.select_set(True)
    bpy.context.view_layer.objects.active = os[0]
    if len(os) > 1: bpy.ops.object.join()
    os[0].name = name; os[0].data.name = name; return os[0]
def xf(o, M): o.data.transform(M); o.data.update(); return o
def mirror(o, name=None):
    n = dup(o, name); n.data.transform(Matrix.Diagonal((1, -1, 1, 1))); n.data.flip_normals(); return n
