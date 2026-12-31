"""hand.blend + запечённые картинки -> car/hands.bin и car/hand_*.webp. blender -b <папка>/hand.blend -P models/hands/pack.py -- <папка> <car>"""
import bpy, sys, os, json, struct, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import shape as S
SRC, OUT = sys.argv[-2:]; me = bpy.data.objects['hand'].data; me.calc_loop_triangles(); W = np.load(SRC + '/w.npz')['W']; nv = len(me.vertices); P = np.empty(nv * 3); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3); Nn = np.empty(nv * 3); me.vertices.foreach_get('normal', Nn); Nn = Nn.reshape(-1, 3)
uv = np.empty(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); lv = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', lv); t = np.empty(len(me.loop_triangles) * 3, int); me.loop_triangles.foreach_get('loops', t)
key = np.c_[lv, np.round(uv * 65535)].astype(np.int64); u, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel(); vi = u[:, 0]; I = inv[t].astype(np.uint16); assert len(u) < 65536
idx = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, idx, 1); w /= w.sum(1, keepdims=True); wb = np.floor(w * 255 + .5).astype(int); wb[:, 0] += 255 - wb.sum(1)
sc = np.abs(P).max() / 32000; blob = b''; H = dict(n=len(u), i=len(I), scale=sc, names=S.NAMES, par=S.PAR, rest=[[*S.B[n][0].T.ravel().round(6).tolist(), *S.B[n][1].round(6).tolist(), S.B[n][2]] for n in S.NAMES], ang=S.REST, rad={k: list(v) for k, v in S.RR.items()})
def put(k, a):
    global blob; blob += b'\0' * (-len(blob) % 4); H[k] = len(blob); blob += a.tobytes()
put('p', np.c_[np.round(P[vi] / sc), np.zeros(len(vi))].astype(np.int16)); put('nn', np.c_[np.round(Nn[vi] * 126), np.zeros(len(vi))].astype(np.int8)); put('uv', u[:, 1:].astype(np.uint16)); put('bi', idx[vi].astype(np.uint8)); put('bw', wb[vi].astype(np.uint8)); put('ix', I)
h = json.dumps(H, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); open(OUT + '/hands.bin', 'wb').write(struct.pack('<I', len(h)) + h + blob); print('hands.bin', len(blob) + len(h), 'вершин', len(u), 'треугольников', len(I) // 3)
# картинки: цвет, нормали в осях модели, маски (затенение, шероховатость, ноготь)
b = np.load(SRC + '/bake.npz'); col, nor, msk, ao = [b[k].astype(np.float32) for k in ('col', 'nor', 'msk', 'ao')]
def save(n, a, size, q):
    im = bpy.data.images.new(n, 2048, 2048, alpha=False); im.colorspace_settings.name = 'Non-Color'; im.pixels.foreach_set(np.concatenate([np.clip(a, 0, 1), np.ones((2048, 2048, 1), np.float32)], 2)[::-1].astype(np.float32).ravel()); im.scale(size, size); im.file_format = 'WEBP'; im.filepath_raw = f'{OUT}/hand_{n}.webp'; im.save(quality=q); print(n, os.path.getsize(im.filepath_raw))
srgb = np.where(col < .0031308, col * 12.92, 1.055 * np.maximum(col, 1e-6) ** (1 / 2.4) - .055); save('c', srgb, 1024, 90); save('n', nor, 2048, 92); save('m', np.stack([ao[..., 0], msk[..., 0], msk[..., 1]], 2), 1024, 88)
