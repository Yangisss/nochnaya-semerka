"""Форма кисти: кости, поле расстояний, мелкий рельеф и цвет кожи. Левая кисть: +X большой палец, +Y к пальцам, +Z тыльная сторона, метры, начало в запястье."""
import numpy as np
RAD = np.pi / 180
def rx(a): c, s = np.cos(a), np.sin(a); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
def ry(a): c, s = np.cos(a), np.sin(a); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
def rz(a): c, s = np.cos(a), np.sin(a); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
def nrm(v): return v / np.linalg.norm(v)
# палец: основание, веер, крен, длины фаланг, радиусы (основание, 1-й сустав, 2-й сустав, кончик)
F = {'index': ((.0262, .0905, .0035), -4, 9, (.0475, .0280, .0245), (.0105, .0094, .0082, .0071)),
     'middle': ((.0048, .0945, .0062), 0, 2, (.0525, .0322, .0255), (.0107, .0096, .0084, .0074)),
     'ring': ((-.0160, .0885, .0044), 4, -6, (.0485, .0302, .0255), (.0101, .0091, .0079, .0070)),
     'pinky': ((-.0342, .0775, -.0012), 11, -16, (.0385, .0220, .0230), (.0090, .0078, .0068, .0060))}
REST = {'index': (20, 32, 20), 'middle': (22, 35, 22), 'ring': (24, 36, 22), 'pinky': (26, 34, 22), 'thumb': (0, 12, 14)}
TH = dict(p=(.0205, .0200, -.0070), d=(.56, .78, -.30), n=(.60, -.18, .78), L=(.0450, .0345, .0285), r=(.0125, .0117, .0107, .0089))
NAMES = ['fore', 'hand'] + [f'{f}{i}' for f in ('index', 'middle', 'ring', 'pinky', 'thumb') for i in range(3)]
PAR = [-1, 0] + [1 if i == 0 else 2 + 3 * k + i - 1 for k in range(5) for i in range(3)]
def frames(rest=REST):
    B = {'fore': (np.eye(3), np.zeros(3), .07), 'hand': (np.eye(3), np.zeros(3), .09)}
    for f, (p, fan, roll, L, r) in F.items():
        R = rz(fan * RAD) @ ry(roll * RAD); q = np.array(p, float)
        for i in range(3): R = R @ rx(-rest[f][i] * RAD); B[f'{f}{i}'] = (R, q, L[i]); q = q + R[:, 1] * L[i]
    y = nrm(np.array(TH['d'])); z = np.array(TH['n']); z = nrm(z - y * (z @ y)); R = np.stack([np.cross(y, z), y, z], 1); q = np.array(TH['p'], float)
    for i in range(3): R = R @ rx(-rest['thumb'][i] * RAD); B[f'thumb{i}'] = (R, q, TH['L'][i]); q = q + R[:, 1] * TH['L'][i]
    return B
B = frames(); RR = {**{f: v[4] for f, v in F.items()}, 'thumb': TH['r']}
def smin(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def loc(p, b): R, o, _ = B[b]; return (p - o) @ R
def cone(p, a, b, r0, r1, sq=1.):
    a, b = np.array(a, float), np.array(b, float); d = b - a; t = np.clip(((p - a) @ d) / (d @ d), 0, 1); return np.linalg.norm(p - a - t[:, None] * d, axis=1) - (r0 + (r1 - r0) * t)
def ell(p, c, r, R=np.eye(3)):
    q = (p - np.array(c)) @ R; r = np.array(r); k0 = np.linalg.norm(q / r, axis=1); k1 = np.linalg.norm(q / (r * r), axis=1); return k0 * (k0 - 1) / np.maximum(k1, 1e-9)
def finger(p, f):
    r = RR[f]; out = None; th = f == 'thumb'
    for i in range(3):
        L = B[f'{f}{i}'][2]; q = loc(p, f'{f}{i}'); r0, r1 = r[i], r[i + 1]; Lc = L - (r1 * .82 if i == 2 else 0)
        t = np.clip(q[:, 1] / Lc, 0, 1); y = q[:, 1] - t * Lc; x, z = q[:, 0], q[:, 2]; bone = np.sin(np.pi * t)
        rad = r0 + (r1 - r0) * t - bone * (.0003 if i < 2 else 0) # сустав шире середины фаланги
        pal = np.clip(-z / np.maximum(np.sqrt(x * x + z * z + y * y), 1e-6), -1, 1); rad = rad + np.where(pal > 0, pal * bone * (.0016 if i < 2 else .0013), 0) # мякоть снизу
        wx, wz = 1., 1.
        if i == 2: k = ss(.15, .8, t); wx = 1 - (.13 if th else .05) * k; wz = np.where(z > 0, 1 + (.42 if th else .30) * k, 1 + .06 * k) # кончик сверху плоский под ноготь
        if th and i == 0: wx = .95
        d = np.sqrt((x * wx) ** 2 + (z * wz) ** 2 + y * y) - rad; out = d if out is None else smin(out, d, .0028)
    return out
CARP = {'index': (.0135, .012, .004), 'middle': (.0035, .012, .006), 'ring': (-.0070, .012, .005), 'pinky': (-.0165, .012, .001)}
def palm(p):
    d = None
    for f in CARP:
        m = np.array(F[f][0]); m = m + np.array([0, -.002, -.0012]); q = cone(p, CARP[f], m, .0125, .0112 if f != 'pinky' else .0102); d = q if d is None else smin(d, q, .010)
    Rt = B['thumb0'][0]; d = smin(d, ell(p, (.0265, .0385, -.0115), (.0150, .0300, .0150), Rt), .012); d = smin(d, ell(p, (-.0235, .0360, -.0085), (.0135, .0340, .0145), rz(6 * RAD)), .012)
    d = smin(d, ell(p, (-.003, .074, -.0075), (.034, .014, .0100)), .010) # подушка под пальцами
    y = p[:, 1]; t = np.clip(-y / .075, -.35, 1); u = ss(-.004, .046, y); ax = .0272 + .0065 * np.maximum(t, 0) - .012 * u; az = .0192 + .0065 * np.maximum(t, 0) - .015 * u; yy = np.maximum(y - .026, 0); k = np.sqrt((p[:, 0] / ax) ** 2 + (p[:, 2] / az) ** 2 + (yy / .020) ** 2); w = np.maximum((k - 1) * az, -.078 - y); d = smin(d, w, .016)
    d = smin(d, np.linalg.norm(p - np.array([-.0205, -.008, .0110]), axis=1) - .0078, .008) # косточка на запястье
    a, b, c = np.array(TH['p']) + [0, .012, 0], B['thumb1'][1] * .94 + np.array([-.003, 0, 0]), np.array([.0245, .072, -.003]); n = nrm(np.cross(b - a, c - a)); h = (p - a) @ n; q = p - h[:, None] * n # перепонка у большого пальца
    s = np.full(len(p), -1.)
    for u, v in ((a, b), (b, c), (c, a)): e = nrm(v - u); o = np.cross(e, n); s = np.maximum(s, (q - u) @ (o if (a + b + c) @ o / 3 < u @ o else -o))
    return smin(d, np.sqrt(np.maximum(s, 0) ** 2 + h * h) - .0060, .012)
FN = ('index', 'middle', 'ring', 'pinky', 'thumb')
def field(p, parts=False):
    pm = palm(p); fs = [finger(p, f) for f in FN]; d = None
    for f, q in zip(FN, fs): e = smin(pm, q, .0095 if f != 'thumb' else .012); d = e if d is None else smin(d, e, .0016)
    return (d, pm, fs) if parts else d
def grad(p, fn=field, h=2e-4):
    g = np.stack([fn(p + e) - fn(p - e) for e in np.eye(3) * h], 1) / (2 * h); l = np.linalg.norm(g, axis=1, keepdims=True); return g / np.maximum(l, 1e-9), l[:, 0]
def project(p, it=4):
    for _ in range(it): g, l = grad(p); p = p - g * (field(p) / np.maximum(l, .3))[:, None]
    return p
def noise(p, s, seed=0):
    q = p * s + seed * 17.31; i = np.floor(q).astype(np.int64); f = q - i; f = f * f * (3 - 2 * f); o = 0
    for c in range(8):
        k = np.array([c & 1, c >> 1 & 1, c >> 2 & 1]); a = i + k; h = (a[:, 0] * 73856093 ^ a[:, 1] * 19349663 ^ a[:, 2] * 83492791 ^ seed * 2654435) & 0x7fffffff; h = (h * 1103515245 + 12345) & 0x7fffffff; h = h ^ (h >> 13); v = (h % 65536) / 65535.
        o = o + v * np.prod(np.where(k == 1, f, 1 - f), axis=1)
    return o
def near(p, *P):
    """Расстояние до ломаной и место на ней."""
    P = np.array(P, float); d = np.full(len(p), 9.); s = np.zeros(len(p)); n = len(P) - 1
    for i in range(n): e = P[i + 1] - P[i]; t = np.clip(((p - P[i]) @ e) / (e @ e), 0, 1); q = np.linalg.norm(p - P[i] - t[:, None] * e, axis=1); m = q < d; d = np.where(m, q, d); s = np.where(m, (i + t) / n, s)
    return d, s
def detail(p, n):
    """Рельеф (метры по нормали), цвет (линейный), маска ногтя, шероховатость."""
    _, pm, fs = field(p, True); fs = np.array(fs); own = fs.argmin(0); H = np.zeros(len(p)); col = np.tile(np.array([.475, .262, .178]), (len(p), 1)); nail = np.zeros(len(p)); rough = np.full(len(p), .50); red = np.zeros(len(p)); dark = np.zeros(len(p)); w1 = noise(p, 900, 1) - .5; w2 = noise(p, 260, 2) - .5
    dors = ss(-.15, .55, n[:, 2]); pal = ss(.05, -.55, n[:, 2])
    for k, f in enumerate(FN):
        r = RR[f]; m = (own == k) & (fs[k] < pm + .006); th = f == 'thumb'
        for i in range(1, 3): # суставы
            R, o, L = B[f'{f}{i}']; Rp = B[f'{f}{i - 1}'][0]; Rm = R @ rx(REST[f][i] * RAD / 2); q = (p - o) @ Rm; ln = n @ Rm; ro = r[i]; up = ss(.05, .75, ln[:, 2]) * m; lo = ss(.10, .8, -ln[:, 2]) * m; x, y = q[:, 0], q[:, 1]
            A, W, P = ((.00034, .0062, .00205) if i == 1 else (.00020, .0036, .00150)); s = y + (np.abs(y) / W) * np.sign(y) * -x * x * 26 + w2 * .0011 + w1 * .0003; g = np.exp(-(y / W) ** 2 * 1.3) * np.exp(-(x / (ro * .85)) ** 2) * up
            H -= A * g * (1 - np.abs(np.sin(np.pi * s / P))) ** 2.2; H += .00045 * g; dark += .55 * g * (1 - np.abs(np.sin(np.pi * s / P))) ** 2.2; red += .85 * np.exp(-(y / (W * 1.6)) ** 2) * up * np.exp(-(x / (ro * 1.1)) ** 2)
            for c, a in ((-.0008, 1.), (.0014, .55 if i == 1 else 0)): e = np.exp(-((y - c + w2 * .0009) / .00055) ** 2) * lo * a; H -= .00055 * e; dark += .8 * e
        if not th: R, o, L = B[f'{f}0']; q = (p - o) @ R; e = np.exp(-((q[:, 1] - .0215 + w2 * .001) / .0007) ** 2) * ss(.1, .8, -(n @ R)[:, 2]) * m; H -= .0005 * e; dark += .7 * e
        # ноготь
        R, o, L = B[f'{f}2']; q = (p - o) @ R; x, y, z = q.T; w = r[3] * (.86 if th else .80); y0, y1 = L * (.44 if th else .47), L * .965; yc = (y0 + y1) / 2; hl = (y1 - y0) / 2; u = np.abs(x) / w; v = (y - yc) / hl; back = np.where(v < 0, (u ** 2.6 + np.abs(v) ** 2.4), (u ** 4 + np.abs(v) ** 5)); e = (np.maximum(back, 1e-9) ** .36 - 1) * w; topm = m * (z > 0) * ss(.0, .35, (n @ R)[:, 2])
        N = ss(.00022, -.00022, e) * topm; H += topm * (np.exp(-((e - .0007) / .0007) ** 2) * .00030 * ss(.5, -.3, v) - np.exp(-(e / .00024) ** 2) * .00042) + N * (.00010 + .00022 * ss(.5, 1., v)); nail = np.maximum(nail, N)
        c = np.array([.53, .290, .225]) * (1 + .10 * (noise(p * np.array([1, 1, 1]), 420, 5) - .5))[:, None]; lun = N * ss(.0003, -.0004, np.sqrt((x / .85) ** 2 + (y - y0 + .0006) ** 2) - w * .50) * (.85 if th or f in ('index', 'middle') else .4); c = c + (np.array([.62, .42, .35]) - c) * .7 * lun[:, None]; ed = N * ss(.86, .92, v + u * u * -.05); c = c + (np.array([.60, .46, .37]) - c) * ed[:, None]
        col = col * (1 - N[:, None]) + c * N[:, None]; rough = rough + (.24 - rough) * N; red += .55 * m * ss(L * .35, L * .95, y) * (1 - N); red += .35 * topm * np.exp(-(e / .0014) ** 2) * (1 - N)
    # тыл ладони: сухожилия, вены, костяшки
    S = np.maximum(dors, 0) * ss(.115, .092, p[:, 1]) * ss(-.045, -.005, p[:, 1])
    for f, a in (('index', .8), ('middle', 1.), ('ring', .9), ('pinky', .7)):
        m = np.array(F[f][0]); d, s = near(p * [1, 1, 0], (m[0] * .22, .004, 0), (m[0] * .62, .045, 0), (m[0], m[1] - .004, 0)); H += S * a * .00075 * np.exp(-(d / .0021) ** 2) * ss(.18, .55, s) * ss(1.02, .90, s)
        d = np.linalg.norm((p - m - [0, .001, .0095]) * [1, .8, .7], axis=1); k = np.exp(-(d / .0072) ** 2) * dors; H += .0011 * k; red += .75 * k; s = p[:, 1] + w2 * .0016; H -= .00016 * k * (1 - np.abs(np.sin(np.pi * s / .0024))) ** 2
    vein = np.zeros(len(p)); lw = np.stack([noise(p, 70, 21), noise(p, 70, 22), np.zeros(len(p))], 1)
    for V in (((.030, .010, 0), (.0215, .038, 0), (.0150, .060, 0), (.0155, .082, 0)), ((-.014, .000, 0), (-.0085, .028, 0), (-.0060, .052, 0), (-.0060, .084, 0)), ((-.0085, .028, 0), (-.0220, .050, 0), (-.0250, .076, 0)), ((.0215, .038, 0), (.0040, .046, 0), (-.0060, .052, 0)), ((-.014, .000, 0), (-.010, -.035, 0), (.004, -.075, 0))):
        d, s = near((p + ((lw - .5) * .009)) * [1, 1, 0], *V); vein = np.maximum(vein, np.exp(-(d / .00190) ** 2) * (.35 + .9 * noise(p, 60, 7)) * ss(0, .12, s) * ss(1, .85, s))
    vein *= dors * (1 - nail) * (p[:, 1] < .09); H += .00036 * vein
    # линии ладони
    for V, a in ((((.030, .080, 0), (.012, .070, 0), (-.012, .058, 0), (-.036, .056, 0)), 1.), (((.034, .072, 0), (.016, .062, 0), (.004, .040, 0), (.004, .012, 0)), 1.1), (((-.040, .068, 0), (-.018, .072, 0), (.006, .084, 0)), .9)): d, s = near((p + ((lw - .5) * .008)) * [1, 1, 0], *V); e = np.exp(-(d / .0011) ** 2) * pal * a * ss(0, .2, s) * ss(1, .75, s); H -= .0006 * e; dark += .42 * e
    H += (noise(p, 1500, 3) - .5) * .00007 * (1 - nail) + (noise(p, 420, 4) - .5) * .00011 * (1 - nail) + w2 * .00018 * (1 - nail)
    H *= 1 + .5 * (1 - nail) # в салоне темно, рельеф чуть сильнее настоящего
    K = 1 - nail; mott = noise(p, 150, 8) * .6 + noise(p, 420, 9) * .4 - .5; tone = 1 + .24 * mott + .10 * (noise(p, 55, 10) - .5); col *= (1 + (tone - 1) * K)[:, None]
    red = np.clip(red + .45 * pal * K + .5 * np.maximum(mott, 0) * K, 0, 1.1) * K; col += (col * np.array([1.04, .66, .63]) - col) * red[:, None]; v = np.clip(vein * .55, 0, .6)[:, None]; col += (col * np.array([.80, .93, 1.05]) - col) * v; col *= (1 - .55 * np.clip(dark, 0, 1) * K)[:, None]
    fr = ss(.80, .90, noise(p, 380, 12)) * dors * K * .09; col *= 1 - fr[:, None] * np.array([.5, .8, 1.])
    rough += (.42 - rough) * .4 * pal * K + .10 * (noise(p, 700, 6) - .5) * K; return H, np.clip(col, 0, 1), nail, rough
def weights(p):
    """Веса костей: вдоль пальца плавно через сустав, между пальцами по близости."""
    _, pm, fs = field(p, True); fs = np.array(fs); W = np.zeros((len(p), 17)); e = np.exp(-(fs - fs.min(0)) / .0016); e /= e.sum(0); hand = np.ones(len(p))
    for k, f in enumerate(FN):
        r = RR[f]; j = 2 + 3 * k; th = f == 'thumb'; a = []
        for i in range(3): R, o, L = B[f'{f}{i}']; Rm = R @ rx(REST[f][i] * RAD / 2) if i or not th else R; y = ((p - o) @ Rm)[:, 1]; w = (.018 if th else .011) if i == 0 else r[i] * .80; a.append(ss(-w * (.6 if i == 0 and not th else 1), w * (1.25 if i == 0 else 1), y))
        base = a[0] * e[k] * (ss(.012, .002, fs[k] - np.minimum(pm, fs[k]) - .001) if th else 1); W[:, j] = base * (1 - a[1]); W[:, j + 1] = base * a[1] * (1 - a[2]); W[:, j + 2] = base * a[1] * a[2]; hand -= base
    f = ss(.012, -.022, p[:, 1]); W[:, 0] = np.clip(hand, 0, 1) * f; W[:, 1] = np.clip(hand, 0, 1) * (1 - f); return W / W.sum(1, keepdims=True)
