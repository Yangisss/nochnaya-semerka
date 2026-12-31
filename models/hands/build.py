"""Сборка кисти: blender -b --factory-startup -P models/hands/build.py -- <куда>. Пишет low.blend, текстуры и числа для игры."""
import bpy, sys, os, json, time, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import shape as S, openvdb
OUT = os.path.abspath(sys.argv[-1]); os.makedirs(OUT, exist_ok=True); T = time.time(); log = lambda *a: print(f'[{time.time() - T:.1f}]', *a, flush=True)
D = bpy.data
for o in list(D.objects): D.objects.remove(o)
lo, hi, h = np.array([-.066, -.084, -.095]), np.array([.092, .205, .042]), .0012; n = np.ceil((hi - lo) / h).astype(int); ax = [lo[i] + np.arange(n[i]) * h for i in range(3)]; G = np.empty(n, np.float32); yz = np.stack(np.meshgrid(ax[1], ax[2], indexing='ij'), -1).reshape(-1, 2)
for i in range(0, n[0], 8): X = ax[0][i:i + 8]; p = np.concatenate([np.repeat(X, len(yz))[:, None], np.tile(yz, (len(X), 1))], 1); G[i:i + 8] = S.field(p).reshape(len(X), n[1], n[2])
log('поле', n); g = openvdb.FloatGrid(background=1.); g.copyFromArray(G); P, Q = g.convertToQuads(isovalue=0.); P = P * h + lo; me = D.meshes.new('raw'); me.from_pydata(P.tolist(), [], Q.tolist()); me.update(); raw = D.objects.new('raw', me); C = bpy.context.scene.collection; C.objects.link(raw)
# нормали наружу
v = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('normal', v); pp = np.empty(len(v)); me.vertices.foreach_get('co', pp); s = (v.reshape(-1, 3) * S.grad(pp.reshape(-1, 3))[0]).sum(1).mean(); log('знак нормали', s)
if s < 0: me.clear_geometry(); me.from_pydata(P.tolist(), [], Q[:, ::-1].tolist()); me.update()
import bmesh; bm = bmesh.new(); bm.from_mesh(me); log('дыры', sum(not e.is_manifold for e in bm.edges), 'точки', sum(not v.is_manifold for v in bm.verts), 'разнобой', sum(not e.is_contiguous for e in bm.edges)); bm.free()
from mathutils import Matrix; me.transform(Matrix.Scale(100, 4)); me.update() # мельче QuadriFlow считает рёбра нулевыми
bpy.context.view_layer.objects.active = raw; raw.select_set(True); r = bpy.ops.object.quadriflow_remesh(target_faces=6200, use_preserve_sharp=False, use_preserve_boundary=False, seed=3); log('сетка', r, len(me.vertices), len(raw.data.polygons)); assert len(raw.data.polygons) < 20000
if 'mesh' in sys.argv: sys.exit()
me = raw.data; me.transform(Matrix.Scale(.01, 4)); raw.name = 'hand'; p = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', p); p = S.project(p.reshape(-1, 3), 5); me.vertices.foreach_set('co', p.ravel()); me.update(); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
# подробная сетка
hm = raw.modifiers.new('s', 'SUBSURF'); hm.levels = hm.render_levels = 4; dg = bpy.context.evaluated_depsgraph_get(); H = D.meshes.new_from_object(raw.evaluated_get(dg)); raw.modifiers.clear(); q = np.empty(len(H.vertices) * 3); H.vertices.foreach_get('co', q); q = q.reshape(-1, 3); log('подробная', len(q))
from concurrent.futures import ThreadPoolExecutor as TP
def job(a): a = S.project(a, 2); nn, _ = S.grad(a); return (a, nn) + S.detail(a, nn)
with TP(8) as ex: R = list(ex.map(job, np.array_split(q, 48)))
q, nn, dH, col, nail, rough = [np.concatenate([r[i] for r in R]) for i in range(6)]; H.vertices.foreach_set('co', (q + nn * dH[:, None]).ravel()); H.polygons.foreach_set('use_smooth', [True] * len(H.polygons)); log('рельеф', dH.min(), dH.max())
ca = H.color_attributes.new('col', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', np.c_[col, np.ones(len(q))].astype(np.float32).ravel()); cb = H.color_attributes.new('msk', 'FLOAT_COLOR', 'POINT'); cb.data.foreach_set('color', np.c_[rough, nail, np.zeros(len(q)), np.ones(len(q))].astype(np.float32).ravel()); H.update(); high = D.objects.new('high', H); C.objects.link(high)
# развёртка
bpy.ops.object.select_all(action='DESELECT'); raw.select_set(True); bpy.context.view_layer.objects.active = raw; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.25, island_margin=.004, area_weight=.5); bpy.ops.object.mode_set(mode='OBJECT'); log('развёртка')
W = S.weights(p); nb = [[] for _ in range(len(p))]
for e in me.edges: a, b = e.vertices; nb[a].append(b); nb[b].append(a)
for _ in range(3): W = .5 * W + .5 * np.stack([W[k].mean(0) for k in nb])
bpy.ops.wm.save_as_mainfile(filepath=OUT + '/hand.blend'); np.savez_compressed(OUT + '/w.npz', W=W)
# запекание
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 1
try:
    pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices(); [setattr(d, 'use', d.type != 'CPU') for d in pr.devices]; sc.cycles.device = 'GPU'
except Exception as e: log('без видеокарты', e)
mat = D.materials.new('low'); mat.use_nodes = True; me.materials.clear(); me.materials.append(mat); N = 2048
hmat = D.materials.new('high'); hmat.use_nodes = True; H.materials.clear(); H.materials.append(hmat); nt = hmat.node_tree; nt.nodes.clear(); o_ = nt.nodes.new('ShaderNodeOutputMaterial'); em = nt.nodes.new('ShaderNodeEmission'); at = nt.nodes.new('ShaderNodeAttribute'); nt.links.new(at.outputs['Color'], em.inputs['Color']); nt.links.new(em.outputs[0], o_.inputs[0])
bpy.ops.object.select_all(action='DESELECT'); high.select_set(True); raw.select_set(True); bpy.context.view_layer.objects.active = raw; b = sc.render.bake; b.use_selected_to_active = True; b.cage_extrusion = .0016; b.max_ray_distance = .004; b.margin = 24; b.margin_type = 'EXTEND'; b.normal_space = 'OBJECT'
def bake(kind, name, attr=None, spp=1):
    im = D.images.new(name, N, N, float_buffer=True, alpha=False); im.colorspace_settings.name = 'Non-Color'; t = mat.node_tree.nodes.new('ShaderNodeTexImage'); t.image = im; mat.node_tree.nodes.active = t; sc.cycles.samples = spp
    if attr: at.attribute_name = attr
    bpy.ops.object.bake(type=kind); a = np.empty(N * N * 4, np.float32); im.pixels.foreach_get(a); log('запечено', name); return a.reshape(N, N, 4)[::-1, :, :3]
np.savez(OUT + '/bake.npz', col=bake('EMIT', 'col', 'col').astype(np.float16), nor=bake('NORMAL', 'nor').astype(np.float16), msk=bake('EMIT', 'msk', 'msk').astype(np.float16), ao=bake('AO', 'ao', spp=48).astype(np.float16)); log('готово')
