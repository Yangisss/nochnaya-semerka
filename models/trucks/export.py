"""Грузовик -> car/truck_<имя>.bin для игры: облегчённая сетка, один материал на всё, цвет выбирается по номеру из палитры, в запасном байте затенение щелей.
blender -b <папка>/<имя>.blend -P models/trucks/export.py -- <папка игры>"""
import bpy, sys, os, json, struct, math, numpy as np
from mathutils.bvhtree import BVHTree
from mathutils import Vector
D = bpy.data; K = os.path.basename(D.filepath)[:-6]; OUT = sys.argv[-1]; M = json.loads(bpy.context.scene['meta'])
PAINT = {'kamaz': (.62, .13, .02), 'fura': (.035, .09, .26), 'gazel': (.62, .62, .58)}[K]
# цвет, шероховатость, металл, свет: 0 нет, 1 фара, 2 красный фонарь, 3 жёлтый огонёк, 4 краска (её цвет меняет игра)
C = dict(Paint=(PAINT, .22, 0, 4), Bump=((.55, .55, .52), .35, 0, 0), Tent=((.085, .115, .095), .75, 0, 0), Curtain=((.045, .13, .34), .5, 0, 0), Livery=((.78, .80, .80), .5, 0, 0), Box=((.72, .73, .73), .4, 0, 0), Rope=((.45, .42, .34), .9, 0, 0), PlasticG=((.10, .10, .105), .55, 0, 0), MirrorG=((.3, .32, .35), .08, 1, 0), LampW=((.9, .9, .85), .2, 0, 1), Glass=((.012, .014, .016), .05, 0, 0), Gloss=((.008, .008, .009), .15, 0, 0), Chrome=((.78, .79, .80), .1, 1, 0), Alu=((.62, .63, .65), .3, 1, 0), Rim=((.50, .50, .48), .4, .3, 0), LampReflector=((.9, .9, .92), .12, 1, 1), Bulb=((1, 1, 1), .3, 0, 1), Plastic=((.022, .022, .023), .5, 0, 0), Rubber=((.012, .012, .012), .65, 0, 0), Tire=((.018, .018, .019), .8, 0, 0), Under=((.004, .004, .004), .95, 0, 0), SteelDark=((.03, .03, .033), .55, .3, 0), LensAmber=((.62, .17, .02), .16, 0, 3), LensRed=((.42, .008, .006), .1, 0, 2), LensClear=((.6, .6, .62), .1, 0, 0), Lens=((.75, .78, .80), .05, 0, 1), White=((.85, .85, .85), .4, 0, 0))
if K == 'gazel': C['Livery'] = ((.06, .14, .40), .4, 0, 0)
N = list(C); G = {}
for o in [o for o in D.objects if o.type == 'MESH']:
    n = sum(len(p.vertices) - 2 for p in o.data.polygons)
    if n > 260:
        m = o.modifiers.new('d', 'DECIMATE'); mats = {q.name for q in o.data.materials if q}; m.ratio = .24 if mats & {'Tent', 'Curtain'} else .55 if 'Glass' in mats or 'Livery' in mats else .34 if 'Tire' in mats else .42; m.use_collapse_triangulate = True
bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get()
for o in [o for o in D.objects if o.type == 'MESH']:
    me = D.meshes.new_from_object(o.evaluated_get(dg)); me.transform(o.matrix_world); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.set_sharp_from_angle(angle=math.radians(o['ang'])); me.calc_loop_triangles()
    nt = len(me.loop_triangles)
    if not nt: continue
    co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); vi = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', vi); no = np.empty(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get('vector', no); no = no.reshape(-1, 3)
    lt = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('loops', lt); mi = np.empty(nt, np.int32); me.loop_triangles.foreach_get('material_index', mi); names = np.array([N.index(q.name) if q and q.name in C else N.index('Under') for q in me.materials] or [N.index('Under')])
    G.setdefault(o['g'], []).append((co[vi[lt]], no[lt], np.repeat(names[mi], 3)))
SC = 32000; parts = {}; blob = b''; scale = 9.0 / SC; dirs = [Vector((math.cos(i * 2.39996) * math.sqrt(1 - z * z), math.sin(i * 2.39996) * math.sqrt(1 - z * z), z)) for i in range(26) for z in [1 - (i + .5) / 13]]
P = {g: [np.concatenate([q[k] for q in L]) for k in range(3)] for g, L in G.items()}
cen = {'trailer': M['kp'] - 5.4} if K == 'fura' else {}
# соседи для затенения: кузов и колёса на своих местах
TV, TF = [], []
def put(p): b = sum(len(q) for q in TV); TV.append(p); TF.append(np.arange(len(p)).reshape(-1, 3) + b)
for g, (p, n, m) in P.items():
    if g in ('body', 'trailer'): put(p)
    else:
        for y in ([M['FA']] if g == 'wheel' else M['RA'] if g == 'wheelr' else M['ta']):
            for s in (1, -1): put(p * (s, s, 1) + (s * (M['TF'] if g == 'wheel' else M['TR'] if g == 'wheelr' else M['tt']), y, M['WR']))
T = BVHTree.FromPolygons(np.concatenate(TV).tolist(), np.concatenate(TF).tolist()); T0 = {}
for g, (p, n, m) in P.items():
    q = np.concatenate([np.round(p / scale / 2), np.round(n * 60), m[:, None]], 1).astype(np.int32); u, ix, inv = np.unique(q, axis=0, return_index=True, return_inverse=True); p, n, m = p[ix], n[ix], m[ix]; inv = inv.reshape(-1); ao = np.ones(len(p))
    if g in ('body', 'trailer'):
        for i in range(len(p)):
            a, b = Vector(p[i]), Vector(n[i]); h = 0; k = 0
            for d in dirs:
                c = d.dot(b)
                if c < .12: continue
                k += c; r = T.ray_cast(a + b * .012, d, .9)
                if r[0] is not None: h += c * (1 - r[3] / .9) ** .5
                elif d.z < -.05 and a.z < 1.1: h += c * .55 * (1 - a.z / 1.1)
            ao[i] = max(1 - h / max(k, .01), {'Box': .85, 'Livery': .85, 'Curtain': .6}.get(N[m[i]], 0)) # у больших гладких стенок точки только по краям, под накладками: иначе темнеет вся стенка
    p = p - (0, cen.get(g, 0), 0); p = np.stack([-p[:, 0], p[:, 2], p[:, 1]], 1); n = np.stack([-n[:, 0], n[:, 2], n[:, 1]], 1)
    a = np.empty((len(p), 4), np.int16); a[:, :3] = np.clip(np.round(p / scale), -32767, 32767); a[:, 3] = m; b = np.empty((len(p), 4), np.int8); b[:, :3] = np.round(n * 126); b[:, 3] = np.round(np.clip(ao, 0, 1) * 126); f = inv.reshape(-1, 3); f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    w = len(p) > 65535; e = dict(n=len(p), p=len(blob)); blob += a.tobytes(); e['nn'] = len(blob); blob += b.tobytes(); e['ix'] = len(blob); e['i'] = f.size; e['w'] = int(w); blob += f.astype(np.uint32 if w else np.uint16).tobytes(); blob += b'\0' * (-len(blob) % 4); parts[g] = e
h = json.dumps(dict(meta=M, scale=scale, mats=[[list(C[k][0]), *C[k][1:]] for k in N], parts=parts, cen=cen), separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4)
open(f'{OUT}/car/truck_{K}.bin', 'wb').write(struct.pack('<I', len(h)) + h + blob); print('ГОТОВО', K, {g: (e['n'], e['i'] // 3) for g, e in parts.items()}, len(blob) // 1024, 'КБ', [round(float(v), 2) for v in (P['body'][0][:, 1].min(), P['body'][0][:, 1].max(), P['body'][0][:, 2].max())], [round(float(v), 2) for v in (P['trailer'][0][:, 1].min(), P['trailer'][0][:, 1].max())] if 'trailer' in P else '')
