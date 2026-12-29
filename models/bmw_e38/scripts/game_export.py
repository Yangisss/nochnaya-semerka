"""BMW E38 -> car/bmw.bin для игры: облегчённая сетка, нормали с исходной модели, части по группам, свет в салоне.
Модель с салоном лежит в репозитории github.com/Yangisss/bmw-e38-fly464. Запуск из корня игры, путь к .blend в конце:
  blender -b --factory-startup -P models/bmw_e38/scripts/game_export.py -- ../bmw-e38-fly464/BMW_E38_FLY464.blend
(или python с пакетом bpy 5.3). Если поправить модель и не менять имена объектов, хватит запустить ещё раз: незнакомые материалы берут цвет из Principled BSDF."""
import bpy, os, sys, json, struct, time, multiprocessing, numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.normpath(os.path.join(HERE, '..', '..', '..')); T0 = time.time()
bpy.ops.wm.open_mainfile(filepath=os.path.abspath(sys.argv[-1]), load_ui=False, use_scripts=False)
D = bpy.data; HINGE = D.objects['ШАРНИР багажника (вращать Y)']; HINGE.rotation_euler = (0, 0, 0); bpy.context.view_layer.update()
G = np.array([[0, -1, 0], [0, 0, 1], [-1, 0, 0]], float); O = np.array([0, 0, 1.465])   # модель: x назад от передней оси, y вправо, z вверх; игра: x влево, y вверх, z вперёд от середины базы
MAT = {'Краска чёрная': 'Paint', 'Тёмные полости': 'Under', 'Чёрный глянец': 'Gloss', 'Диск серебро': 'Rim', 'Колпачок': 'Alu', 'Логотип колпачка': 'Blue', 'Шина': 'Tire', 'Резина': 'Rubber', 'Кожа': 'Hide', 'Хром': 'Chrome',
       'Ангельские глазки': 'Halo', 'Отражатель': 'LampReflector', 'Чаша': 'Bowl', 'Линза': 'Bulb', 'Поворотник': 'LensAmber', 'Лампа поворотника': 'LensAmber', 'Кончик': 'Alu', 'Туманка': 'Fog', 'Фонарь': 'Tail', 'Номер чёрный': 'Gloss',
       'Номер белый': 'White', 'Номер синий': 'Blue', 'Сталь': 'Alu', 'Суппорт': 'SteelDark', 'Стекло тонированное': 'Glass', 'Стекло лобовое': 'Glass', 'Стекло фар': 'Lens',
       'Кожа серая': 'HideGrey', 'Кожа руля': 'HideWheel', 'Кожа чёрная': 'HideBlack', 'Торпедо антрацит': 'DashAnth', 'Ступица': 'DashHub', 'Пластик чёрный': 'Plastic', 'Пластик серый': 'PlasticGrey', 'Панель глянец': 'Gloss', 'Дерево корень': 'Wood',
       'Щели': 'Slot', 'Ковролин': 'Carpet', 'Обивка потолка': 'Ceil', 'Подпись': 'Label', 'Шкала': 'Scale', 'Экран меню': 'Menu', 'ЖК': 'Lcd', 'Циферблат': 'Dial', 'Накладка селектора': 'SelPlate'}
OWN = {'HideGrey', 'HideWheel', 'HideBlack', 'DashAnth', 'DashHub', 'PlasticGrey', 'Slot', 'Label', 'Scale', 'Menu', 'Lcd', 'Dial', 'SelPlate'}   # цвет этих берётся из файла
S_ = 'Салон: '
KEEP = {S_ + 'Подушка сиденья': 13000, S_ + 'Спинка сиденья': 14000, S_ + 'Подголовник задний': 2600, S_ + 'Подголовник': 3400, S_ + 'Подлокотник двери П': 900, S_ + 'Подлокотник двери': 2600, S_ + 'Подлокотник задний': 900, S_ + 'Подлокотник': 2200, S_ + 'Торпедо': 11000, S_ + 'Обод руля': 3600, S_ + 'Нижняя панель': 2600,
        S_ + 'Кнопка': 6000, S_ + 'Вставка дерево': 1800, S_ + 'Кант хром': 1500, S_ + 'Ламель': 2600, 'Кузов': 95000, 'Кабина': 30000, 'Крышка багажника': 14000, 'Обшивка крышки': 2500, 'Колесо': 13000, 'Зеркало': 1600, 'Стекло лобовое': 1800, 'Стекло заднее': 1600, 'Стекло пер': 1000, 'Стекло зад': 1000, 'Стекло форт': 500, 'Стекло фары': 1600,
        'Окантовка': 1500, 'Рамка ноздри': 1400, 'Чаша фары': 1800, 'Уплотнитель': 2200, 'Молдинг': 700, 'Кант ручки': 700, 'Выхлоп': 700, 'Кольцо фары': 700}   # треугольников на объект, остальные без изменений
SKIP = ('Нить', 'Номер FLY', S_ + 'Экран', S_ + 'Выделение', S_ + 'Строка состояния', S_ + 'Дисплей радио', S_ + 'надписи Экран текст', S_ + 'Стрелка', S_ + 'Стекло зеркала салона')    # обогрев не виден; номера, экран, стрелки и отражение рисует игра
WHEEL = ('Обод руля', 'Ступица руля', 'Подушка руля', 'Линия подушки', 'Шов подушки', 'Блок кнопок руля', 'Кнопка руля', 'Ободок эмблемы', 'Эмблема руля'); STICK = ('Чехол селектора', 'Рукоятка селектора', 'Кольцо селектора')
WC, WN = np.array([.406, .885, .349]), np.array([0, -.5446, .8387]); EYE = np.array([.406, 1.15, -.25])    # центр и ось руля, глаза водителя
def group(o):
    n = o.name
    if n == S_ + 'Рамка экрана': return 'cabin'
    if n.startswith(SKIP): return None
    if n.startswith('Колесо'): return 'wheel' if n == 'Колесо перед Л' else None    # правые игра отражает сама
    if n.startswith('Тормоз'): return 'hub' if np.allclose(np.array(o.matrix_world.translation)[:2], [0, -.897], atol=.05) else None
    for k in ('Поводок', 'Щётка'):
        if n.startswith(k): return 'wiper1' if n.endswith('.001') else 'wiper0'
    if n.startswith(S_): q = n[len(S_):]; return 'steer' if q.startswith(WHEEL) and q != 'Шов подушки пассажира' else 'stick' if q.startswith(STICK) else 'cabin'
    if o.parent is HINGE: return 'lid'
    return 'body'
extra = {}
def matname(m):
    if m is None: return 'Under'
    if m.name in MAT and MAT[m.name] not in OWN: return MAT[m.name]
    if m.name not in extra:
        b = next((q for q in m.node_tree.nodes if q.type == 'BSDF_PRINCIPLED'), None) if m.node_tree else None; I = b.inputs if b else None
        em = [c * I['Emission Strength'].default_value for c in I['Emission Color'].default_value[:3]] if b else [0, 0, 0]
        extra[m.name] = (MAT.get(m.name, 'X%d' % len(extra)), [[round(c, 4) for c in I['Base Color'].default_value[:3]] if b else [.1] * 3, round(I['Roughness'].default_value, 3) if b else .5, round(I['Metallic'].default_value, 3) if b else 0], [round(min(c, 4), 3) for c in em])
    return extra[m.name][0]

def arrays(me, M):
    """Треугольники сетки: точки, номера точек, нормали углов, материал, uv."""
    me.calc_loop_triangles(); nv, nt = len(me.vertices), len(me.loop_triangles); v = np.empty(nv * 3); me.vertices.foreach_get('co', v); v = (v.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]) @ G.T + O
    t = np.empty(nt * 3, int); me.loop_triangles.foreach_get('vertices', t); l = np.empty(nt * 3, int); me.loop_triangles.foreach_get('loops', l); mi = np.empty(nt, int); me.loop_triangles.foreach_get('material_index', mi)
    n = np.empty(len(me.loops) * 3); me.corner_normals.foreach_get('vector', n); R = np.linalg.inv(M[:3, :3]).T; n = (n.reshape(-1, 3) @ R.T) @ G.T; n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    uv = None
    if me.uv_layers: uv = np.empty(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)[l].reshape(-1, 3, 2)
    return v, t.reshape(-1, 3), n[l].reshape(-1, 3, 3), mi, uv
def transfer(v, t, sv, st, sn):
    """Нормали облегчённой сетки берём с исходной поверхности, чтобы блики остались гладкими."""
    p = v[t]; c = p.mean(1, keepdims=True); q = (p * .88 + c * .12).reshape(-1, 3); fn = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]); fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12)
    tree = BVHTree.FromPolygons(sv.tolist(), st.tolist(), all_triangles=True); hit = [tree.find_nearest(Vector(a)) for a in q]; i = np.array([h[2] for h in hit]); x = np.array([h[0] for h in hit])
    a, b, d = sv[st[i, 0]], sv[st[i, 1]], sv[st[i, 2]]; e0, e1, e2 = b - a, d - a, x - a; d00, d01, d11, d20, d21 = [(m * k).sum(1) for m, k in ((e0, e0), (e0, e1), (e1, e1), (e2, e0), (e2, e1))]
    den = np.maximum(d00 * d11 - d01 ** 2, 1e-18); w1 = np.clip((d11 * d20 - d01 * d21) / den, 0, 1); w2 = np.clip((d00 * d21 - d01 * d20) / den, 0, 1); w0 = np.clip(1 - w1 - w2, 0, 1)
    n = sn[i, 0] * w0[:, None] + sn[i, 1] * w1[:, None] + sn[i, 2] * w2[:, None]; n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9); f = np.repeat(fn, 3, 0); bad = (n * f).sum(1) < .25; n[bad] = f[bad]
    return n.reshape(-1, 3, 3)
def weld(v, t, n, uv):
    """Углы одной точки с близкими нормалями сливаются в одну вершину."""
    by = {}; P, N, U, I = [], [], [], np.empty(t.size, int); n = n.reshape(-1, 3); uv = None if uv is None else uv.reshape(-1, 2)
    for k, a in enumerate(t.ravel()):
        L = by.setdefault(int(a), []); m = n[k]
        for j in L:
            s = N[j]; q = s / (s @ s) ** .5
            if q @ m > .965 and (uv is None or abs(U[j] - uv[k]).max() < 1e-4): N[j] = s + m; I[k] = j; break
        else: I[k] = len(P); L.append(len(P)); P.append(v[a]); N.append(m.copy()); U.append(None if uv is None else uv[k])
    N = np.array(N); N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9); return np.array(P), N, None if uv is None else np.array(U), I.reshape(-1, 3)

OUT = {}; solid = []; stat = {}
def put(g, m, P, N, U, I):
    o = OUT.setdefault((g, m), dict(P=[], N=[], U=[], I=[], n=0)); o['P'].append(P); o['N'].append(N); o['I'].append(I + o['n']); o['n'] += len(P)
    if U is not None: o['U'].append(U)
for o in sorted(D.collections['BMW E38'].all_objects, key=lambda o: o.name):
    if o.type != 'MESH' or o.hide_render: continue
    g = group(o)
    if g is None: continue
    M = np.array(o.matrix_world)
    if g == 'wheel': r = o.rotation_euler.copy(); o.rotation_euler = (0, 0, 0); bpy.context.view_layer.update(); M = np.array(o.matrix_world); o.rotation_euler = r
    sv, st, sn, sm, suv = arrays(o.data, M); names = [matname(s.material) for s in o.material_slots] or ['Under']; v, t, n, mi, uv = sv, st, sn, sm, suv
    want = next((k for q, k in KEEP.items() if o.name.startswith(q)), len(st) if len(st) < 9000 else 6000)
    if len(st) > want * 1.15:
        d = o.modifiers.new('d', 'DECIMATE'); d.ratio = want / len(st); bpy.context.view_layer.update(); e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data; v, t, _, mi, uv = arrays(e, M); n = transfer(v, t, sv, st, sn); o.modifiers.remove(d)
    txt = o.name.startswith(S_ + 'надписи')
    if txt:    # от букв нужна только сторона к водителю; надписи на экране и на магнитоле игра пишет сама
        p = v[t]; f = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]); f /= np.linalg.norm(f, axis=1, keepdims=True) + 1e-12; c = p.mean(1); e = EYE - c; e /= np.linalg.norm(e, axis=1, keepdims=True); x, y, z = c.T
        ok = ((f * e).sum(1) > .3) & ~((x > -.115) & (x < .004) & (y > .762) & (y < .865) & (z < .31)) & ~((x > .05) & (x < .12) & (y > .804) & (y < .8185)); t, n, mi = t[ok], n[ok], mi[ok]; uv = None; c = c[ok]
        d = c - WC; a = d @ WN; on = (np.linalg.norm(d - a[:, None] * WN, axis=1) < .17) & (a < .02)
        for q, k in (('steer', on), ('cabin', ~on)):
            if k.any(): P, N, U, I = weld(v, t[k], n[k], None); put(q, names[0], P, N, U, I); stat[o.name] = stat.get(o.name, 0) + int(k.sum())
        continue
    if g in ('wheel', 'hub'): v = v - ((np.array(o.matrix_world.translation) * [1, 1, 1]) @ G.T + O)     # свои оси, центр в ступице
    if g not in ('wheel', 'hub', 'steer', 'stick') and not any(q in ('Glass', 'Lens') for q in names): solid.append((v, t))
    for k in np.unique(mi):
        s = mi == k; m = names[min(k, len(names) - 1)]; P, N, U, I = weld(v, t[s], n[s], uv[s] if m == 'Tail' and uv is not None else None); put('glass' if m == 'Glass' else 'cabin' if m == 'Ceil' else g, m, P, N, U, I); stat[o.name] = stat.get(o.name, 0) + int(s.sum())
print('части %.1f c' % (time.time() - T0), sorted(stat.items(), key=lambda q: -q[1])[:12], 'всего', sum(stat.values()), flush=True)

# --- свет в салоне: сколько неба видно через стёкла и насколько точка зажата соседними деталями
b = 0; V, F = [], []
for v, t in solid: V.append(v); F.append(t + b); b += len(v)
tree = BVHTree.FromPolygons(np.vstack(V).tolist(), np.vstack(F).tolist(), all_triangles=True); rn = np.random.default_rng(1); RAY = rn.normal(size=(40, 3)); RAY /= np.linalg.norm(RAY, axis=1, keepdims=True)
def bake(q):
    P, N = q; A = np.empty((len(P), 2))
    for i, (p, n) in enumerate(zip(P, N)):
        d = RAY + n * 1.001; d /= np.linalg.norm(d, axis=1, keepdims=True); o = Vector(p + n * .004); h = [tree.ray_cast(o, Vector(q))[3] for q in d]; A[i] = np.mean([q is None for q in h]) * .38, np.mean([1 if q is None or q > .45 else q / .45 for q in h])
    return A
IN = [(k, np.vstack(o['P']), np.vstack(o['N'])) for k, o in sorted(OUT.items()) if k[0] in ('cabin', 'steer', 'stick')]; jobs = [(k, P[i:i + 1500], N[i:i + 1500]) for k, P, N in IN for i in range(0, len(P), 1500)]
with multiprocessing.get_context('fork').Pool() as pool: BK = pool.map(bake, [j[1:] for j in jobs], 1)
LIT = {}
for (k, _, _), a in zip(jobs, BK): LIT.setdefault(k, []).append(a)
print('свет %.1f c' % (time.time() - T0), flush=True)

# --- форма лобового стекла: по ней ложится снег и ходят щётки
gl = D.objects['Стекло лобовое']; v, t, _, _, _ = arrays(gl.data, np.array(gl.matrix_world)); wt = BVHTree.FromPolygons(v.tolist(), t.tolist(), all_triangles=True); lo, hi = v[v[:, 1].argmin()], v[v[:, 1].argmax()]
up = np.array([0, hi[1] - lo[1], hi[2] - lo[2]]); H = float(np.linalg.norm(up)); up /= H; out = np.array([0, -up[2], up[1]]); NU, NV = 28, 12; mid = [0, .5 * (lo[1] + hi[1]), .5 * (lo[2] + hi[2])]; WSG = []
for j in range(NV + 1):
    for i in range(NU + 1):
        x = 1 - 2 * i / NU; s = (.03 + .94 * j / NV - .5) * H; w = .705 - .118 * (s / H + .5); q = None
        for k in range(12):
            q = wt.ray_cast(Vector(np.array(mid) + up * s + [x * w * (1 - k * .015), 0, 0] + out * .5), Vector(-out))[0]
            if q is not None: break
        WSG.append([round(float(a), 4) for a in (np.array(q) + out * .006 if q is not None else np.array(mid) + up * s + [x * w, 0, 0])])
head = dict(scale=9e-5, parts=[], mats={k: [c, e] for k, c, e in extra.values()}, hinge=[round(float(a), 4) for a in np.array(HINGE.matrix_world.translation) @ G.T + O], ws=dict(nu=NU, nv=NV, h=round(H, 4), up=up.round(4).tolist(), out=out.round(4).tolist(), P=WSG))
blob = bytearray()
def add(a):
    while len(blob) % 4: blob.append(0)
    p = len(blob); blob.extend(a.tobytes()); return p
for (g, m), o in sorted(OUT.items()):
    P, N, I = np.vstack(o['P']), np.vstack(o['N']), np.vstack(o['I']); A = np.vstack(LIT[g, m]) if (g, m) in LIT else np.tile([0, 1.], (len(P), 1)); w = len(P) > 65535
    d = dict(g=g, m=m, n=len(P), i=I.size, w=int(w)); d['p'] = add(np.hstack([np.round(P / head['scale']), np.round(A[:, :1] * 32000)]).clip(-32767, 32767).astype('<i2')); d['nn'] = add(np.hstack([np.round(N * 126), np.round(A[:, 1:] * 126)]).astype('i1')); d['ix'] = add(I.ravel().astype('<u4' if w else '<u2'))
    if o['U']: d['uv'] = add(np.round(np.vstack(o['U']).clip(0, 1) * 65535).astype('<u2'))
    head['parts'].append(d)
h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); f = os.path.join(ROOT, 'car', 'bmw.bin'); open(f, 'wb').write(struct.pack('<I', len(h)) + h + bytes(blob))
for q, w, h_, f_ in (('tail_light', 768, 256, 'bmw_tail'), ('burl_wood', 512, 256, 'bmw_wood')):
    im = D.images[q]; im.scale(w, h_); im.filepath_raw = os.path.join(ROOT, 'car', f_ + '.webp'); im.file_format = 'WEBP'; im.save()
print('готово %.1f c' % (time.time() - T0), os.path.getsize(f), 'байт;', [(d['g'], d['m'], d['n'], d['i'] // 3) for d in head['parts']], 'шарнир', head['hinge'], 'стекло', head['ws']['h'], head['ws']['out'], 'новые материалы', extra)
