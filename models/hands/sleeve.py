"""Рукав куртки: ткань собирается складками сама (расчёт ткани Blender), внизу вязаная манжета. blender -b --factory-startup -P models/hands/sleeve.py -- <car>. Плечо y=0, локоть .30, запястье .575."""
import bpy, sys, math, json, struct, numpy as np
from mathutils import Vector; from mathutils.bvhtree import BVHTree
OUT = sys.argv[-1]; D = bpy.data; sc = bpy.context.scene
for o in list(D.objects): D.objects.remove(o)
EL, WR, END = .300, .575, .530; ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); arm = lambda y: np.interp(y, [-.05, 0, .12, .27, .33, .40, .52, .60], [.060, .058, .054, .044, .045, .043, .031, .029])
def tube(name, ys, rf, nu):
    v = [(rf(y, a) * math.cos(a), y, rf(y, a) * math.sin(a)) for y in ys for a in np.linspace(0, 2 * math.pi, nu + 1)[:-1]]; f = [(j * nu + i, (j + 1) * nu + i, (j + 1) * nu + (i + 1) % nu, j * nu + (i + 1) % nu) for j in range(len(ys) - 1) for i in range(nu)]; m = D.meshes.new(name); m.from_pydata(v, [], f); m.polygons.foreach_set('use_smooth', [True] * len(f)); o = D.objects.new(name, m); sc.collection.objects.link(o); return o
NU, NV, L0 = 64, 124, .655 # ткани больше, чем руки: лишнее уйдёт в складки
ys = np.linspace(0, L0, NV); rnd = np.random.default_rng(4); body = tube('рука', np.linspace(-.05, .72, 60), lambda y, a: float(arm(min(y, .60))), 40); c = body.modifiers.new('c', 'COLLISION'); body.collision.thickness_outer = .002; body.collision.cloth_friction = 14
wr = lambda y: float(np.interp(y / L0, [0, .3, .52, .7, .93, 1], [.079, .069, .062, .058, .048, .040])); ph = rnd.random(6) * 6.28
cl = tube('рукав', ys, lambda y, a: wr(y) + .0012 * math.sin(3 * a + 40 * y + ph[0]) + .0012 * math.sin(2 * a - 63 * y + ph[1]) + .0008 * math.sin(5 * a + 90 * y + ph[2]), NU); me = cl.data; n = len(me.vertices); co = np.empty(n * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
cl.shape_key_add(name='a'); k = cl.shape_key_add(name='b'); q = co.copy(); q[:, 1] = co[:, 1] * END / L0; k.data.foreach_set('co', q.ravel()); k.value = 0; k.keyframe_insert('value', frame=1); k.value = 1; k.keyframe_insert('value', frame=26)
g = cl.vertex_groups.new(name='pin'); g.add([i for i in range(n) if i < NU * 2 or i >= n - NU * 3], 1, 'REPLACE')
m = cl.modifiers.new('ткань', 'CLOTH'); s = m.settings; s.quality = 5; s.mass = .22; s.tension_stiffness = s.compression_stiffness = 22; s.shear_stiffness = 9; s.bending_stiffness = .35; s.tension_damping = 8; s.air_damping = 2; s.vertex_group_mass = 'pin'; m.collision_settings.use_self_collision = True; m.collision_settings.self_distance_min = .002; m.collision_settings.distance_min = .002; m.collision_settings.collision_quality = 2; s.effector_weights.gravity = .25; m.point_cache.frame_end = 36; sc.gravity = (0, 0, -9.8)
import time; T0 = time.time()
for f in range(1, 37):
    sc.frame_set(f)
    if f % 6 == 0: print(f, round(time.time() - T0, 1), flush=True)
e = cl.evaluated_get(bpy.context.evaluated_depsgraph_get()).data; P = np.empty(n * 3); e.vertices.foreach_get('co', P); P = P.reshape(NV, NU, 3); print('ткань', P[..., 1].min(), P[..., 1].max(), 'радиус', np.hypot(P[..., 0], P[..., 2]).min(), np.hypot(P[..., 0], P[..., 2]).max(), flush=True)
for _ in range(1): P[1:-1] = .6 * P[1:-1] + .1 * (P[2:] + P[:-2] + np.roll(P, 1, 1)[1:-1] + np.roll(P, -1, 1)[1:-1])
fin = D.meshes.new('f'); fc = [(j * NU + i, (j + 1) * NU + i, (j + 1) * NU + (i + 1) % NU, j * NU + (i + 1) % NU) for j in range(NV - 1) for i in range(NU)]; fin.from_pydata(P.reshape(-1, 3).tolist(), [], fc); fin.update(); N = np.empty(n * 3); fin.vertices.foreach_get('normal', N); N = N.reshape(-1, 3); ax = P.reshape(-1, 3) * [1, 0, 1]; N *= np.sign((N * ax).sum(1).mean()); P = P.reshape(-1, 3); I = np.array(fc)
# затенение в складках
T = BVHTree.FromPolygons(P.tolist(), fc); R = rnd.normal(size=(32, 3)); R /= np.linalg.norm(R, axis=1, keepdims=True); A = np.empty(n)
for i in range(n): d = R + N[i] * 1.001; A[i] = np.mean([(lambda h: 1 if h is None else min(1, h / .05))(T.ray_cast(Vector(P[i] + N[i] * .0012), Vector(u).normalized())[3]) for u in d])
# манжета: резинка с рубчиком, сплющена под запястье, край загнут внутрь
CU, prof = 176, [(END - .012, .0400), (END - .006, .0415), (END + .000, .0405), (END + .004, .0385), (END + .010, .0372), (END + .018, .0364), (END + .026, .0360), (END + .031, .0357), (END + .0335, .0345), (END + .033, .0330), (END + .028, .0322), (END + .015, .0322)]; cv, cf, ca = [], [], []
for j, (y, r) in enumerate(prof):
    for i in range(CU): a = i / CU * 2 * math.pi; w = .5 + .5 * math.cos(a * 44); k = r + .0011 * (w - .5) * (0 if j < 1 else 1); cv.append((k * math.cos(a), y, k * math.sin(a) * (1 - .16 * float(ss(END - .004, END + .020, y))))); ca.append((.55 + .45 * w) * (1 if j < 9 else .35) * (1 if j > 3 else .75))
cf = [(j * CU + i, (j + 1) * CU + i, (j + 1) * CU + (i + 1) % CU, j * CU + (i + 1) % CU) for j in range(len(prof) - 1) for i in range(CU)]; cm = D.meshes.new('c'); cm.from_pydata(cv, [], cf); cm.update(); CN = np.empty(len(cv) * 3); cm.vertices.foreach_get('normal', CN); CN = CN.reshape(-1, 3); o = np.array(cv)[:CU * 6] * [1, 0, 1]; CN *= np.sign((CN[:CU * 6] * o).sum())
V, NN, AO, F = np.vstack([P, cv]), np.vstack([N, CN]), np.r_[A, ca], np.vstack([I, np.array(cf) + n]); fl = ((np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]) * NN[F[:, 0]]).sum(1) < 0); F[fl] = F[fl][:, ::-1]; tri = np.vstack([F[:, [0, 1, 2]], F[:, [0, 2, 3]]])
y = V[:, 1]; a = ss(EL - .055, EL + .055, y); b = ss(WR - .16, WR - .035, y); W = np.c_[1 - a, a * (1 - b), a * b]; sl = np.abs(V).max() / 32000; blob = b''; H = dict(n=len(V), i=tri.size, scale=sl)
def put(k, x): global blob; blob += b'\0' * (-len(blob) % 4); H[k] = len(blob); blob += x.tobytes()
put('p', np.c_[np.round(V / sl), np.zeros(len(V))].astype(np.int16)); put('nn', np.c_[np.round(NN * 126), np.round(AO * 126)].astype(np.int8)); w = np.round(W * 255).astype(int); w[:, 1] += 255 - w.sum(1); put('bw', np.c_[w, np.zeros(len(V))].clip(0, 255).astype(np.uint8)); put('ix', tri.astype(np.uint16)); h = json.dumps(H).encode(); h += b' ' * (-len(h) % 4); open(OUT + '/sleeve.bin', 'wb').write(struct.pack('<I', len(h)) + h + blob); print('sleeve.bin', len(h) + len(blob), len(V), tri.size // 3)
