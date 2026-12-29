"""BMW E38 FLY 464: x назад от передней оси, y вправо, z вверх, метры."""
import sys, os, time, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from e38lib import *
T0 = time.time(); log = lambda *a: print(f'[{time.time()-T0:6.1f}s]', *a, flush=True)
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
bpy.ops.wm.read_factory_settings(use_empty=True)
DR = os.environ.get('DRAFT') == '1'  # черновик: сетка кузова в 4 раза легче
WB = 2.93; ZW = .335
# ---------- материалы
paint = mat('Краска чёрная', (.0022,.0022,.0026), .5, 0, 1, spec=.08)
dark = mat('Тёмные полости', (.006,.006,.006), .8, spec=.2)
trim = mat('Чёрный глянец', (.006,.006,.007), .16)
rubber = mat('Резина', (.012,.012,.012), .62, spec=.3)
glass = mat('Стекло лобовое', (.80,.88,.86), 0, trans=1, ior=1.95)
tint = mat('Стекло тонированное', (.10,.11,.11), 0, trans=1, ior=1.45)
clear = mat('Стекло фар', (.97,1,.97), 0, trans=1, ior=1.5)
silver = mat('Диск серебро', (.78,.79,.80), .30, .75, .4)
chrome = mat('Хром', (.85,.86,.88), .06, 1)
halo = mat('Ангельские глазки', (1,1,.9), .4, emis=(.93,1,.74), es=3.2)
lampin = mat('Отражатель', (.60,.66,.54), .22, .7, emis=(.75,.9,.55), es=.07)
orange = mat('Поворотник', (1,.10,.005), .12, coat=1, emis=(1,.10,.005), es=.42)
bulb = mat('Лампа поворотника', (1,.4,.05), .2, emis=(1,.35,.04), es=2.5)
red = mat('Фонарь красный', (.16,.002,.003), .10, coat=1)
white = mat('Фонарь белый', (.42,.36,.35), .18, coat=1)
leather = mat('Кожа', (.02,.019,.018), .5)
pw = mat('Номер белый', (.72,.73,.75), .4); pk = mat('Номер чёрный', (.01,.01,.01), .5); pb = mat('Номер синий', (.004,.055,.34), .4)
yel = mat('Флаг жёлтый', (.9,.6,.02), .5); rd = mat('Флаг красный', (.7,.02,.03), .5); steel = mat('Сталь', (.35,.35,.36), .35, 1)
TEX = os.path.join(ROOT,'textures'); os.makedirs(TEX, exist_ok=True)
def img(name, a):
    h, w = a.shape[:2]; o = np.ones((h,w,4), np.float32); o[...,:3] = a if a.ndim == 3 else a[...,None]; i = bpy.data.images.new(name, w, h); i.colorspace_settings.name = 'Non-Color'; i.pixels.foreach_set(o.ravel()); i.filepath_raw = os.path.join(TEX, name+'.png'); i.file_format = 'PNG'; i.save(); i.pack(); return i
def bump(m, im, st, dist, scale=None):
    nt = m.node_tree; b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'); t = nt.nodes.new('ShaderNodeTexImage'); t.image = im; tc = nt.nodes.new('ShaderNodeTexCoord'); bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = st; bp.inputs['Distance'].default_value = dist
    if scale: mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = scale; t.projection = 'BOX'; t.projection_blend = .2; nt.links.new(tc.outputs['Object'], mp.inputs[0]); nt.links.new(mp.outputs[0], t.inputs[0])
    else: nt.links.new(tc.outputs['UV'], t.inputs[0])
    nt.links.new(t.outputs[0], bp.inputs['Height']); nt.links.new(bp.outputs[0], b.inputs['Normal'])
u, v = np.meshgrid(np.arange(4096)/4096, np.arange(512)/512); tread = (v > .27)&(v < .73); ph = (u*72+np.abs(v-.5)*5)%1; ty_ = np.where(tread, np.clip(np.abs(ph-.5)*2/.18,0,1), .8)
sw = np.minimum(v, 1-v); ty_ = np.where((sw > .035)&(sw < .075), .8+.2*((u*360)%1 > .5), ty_); ty_ = np.where((sw > .13)&(sw < .137), 1., ty_)
bump(rubber := mat('Шина', (.013,.013,.013), .68, spec=.3), img('tire_height', ty_.astype(np.float32)), .7, .004); rubber = MATS['Резина']; tyre_m = MATS['Шина']
rn = np.random.default_rng(1); q_ = rn.random((512,512)); fx = np.fft.fft2(q_); k_ = np.hypot(*np.meshgrid(np.fft.fftfreq(512),np.fft.fftfreq(512))); le = np.real(np.fft.ifft2(fx*np.exp(-((k_-.07)/.03)**2))); le = (le-le.min())/(le.max()-le.min()); bump(leather, img('leather_height', le.astype(np.float32)), .5, .001, (9,9,9))
gx, gy = np.meshgrid(np.arange(512), np.arange(512)); lens_ = .5+.25*np.cos(gx*2*np.pi/16)+.25*np.cos(gy*2*np.pi/16); LI = img('lens_height', lens_.astype(np.float32))
for m_ in (orange,): bump(m_, LI, .22, .002, (4,4,4))
BM = [paint, dark]
# ---------- кузов
W = F((-.45,.888),(-.1,.918),(.3,.928),(.8,.931),(1.5,.932),(2.5,.932),(3,.928),(3.4,.912),(3.75,.885))
kz = lambda z: (lambda x: z+0*np.asarray(x, float)); wy = lambda k: (lambda x: W(x)*k)
sh = F((-.45,.672),(-.06,.722),(.26,.752),(.6,.782),(1.2,.818),(1.7,.838),(2.5,.858),(3.2,.878),(3.75,.884))
ez = F((-.45,.712),(-.2,.757),(.1,.796),(.4,.828),(.7,.862),(1.2,.888),(1.7,.904),(2.5,.924),(3.2,.945),(3.75,.952))
ey = F((-.45,.800),(-.1,.812),(.3,.818),(.8,.828),(1.5,.836),(2.5,.832),(3.2,.80),(3.75,.765))
LV = [(kz(.205),wy(.90),.25,-.75,.46,.240,3.98,.72),(kz(.205),wy(.955),.250,-.860,.54,.245,4.055,.72),(kz(.222),wy(.968),.262,-.872,.54,.262,4.085,.70),
 (kz(.332),wy(.978),.322,-.872,.54,.318,4.100,.68),(kz(.345),wy(.988),.338,-.826,.52,.334,4.078,.66),(kz(.45),wy(.996),.46,-.838,.52,.470,4.128,.56),
 (kz(.552),wy(1),.553,-.846,.52,.592,4.138,.52),(kz(.566),wy(.9995),.572,-.838,.52,.618,4.125,.52),(kz(.580),wy(.998),.580,-.760,.45,.628,4.082,.54),
 (kz(.67),wy(.996),.645,-.742,.43,.76,4.072,.54),(sh,wy(.986),.692,-.734,.42,.90,4.055,.49),
 (lambda x: sh(x)+.55*(ez(x)-sh(x)),lambda x: ey(x)+.66*(W(x)*.986-ey(x)),.709,-.728,.41,.953,4.043,.43),(ez,ey,.721,-.726,.41,.972,4.022,.41)]
zc = F((-.73,.722),(-.66,.757),(-.56,.786),(-.35,.828),(0,.876),(.35,.914),(.65,.938),(1.1,.95),(2.9,.965),(3.25,.988),(3.6,1.0),(3.85,.998),(3.96,.990),(4.022,.972))
yb = F((-.72,.335),(-.60,.47),(-.4,.555),(0,.62),(.5,.67),(.7,.68))
def body_deform(G):
    G = G.copy(); x, y, z = G[...,0].copy(), G[...,1].copy(), G[...,2].copy()
    k = (1-sm(.318-.03*sm(.69,.74,z),.372+.13*sm(.69,.74,z),y))*sm(.578,.60,z)*(1-sm(-.70,-.52,x))*(x < 0); G[...,0] -= .058*k          # выступ вокруг ноздрей
    h = sm(-.012,.016,yb(x)-y)*sm(-.735,-.62,x)*(1-sm(.45,.70,x))*(z > .70); G[...,2] += .011*h               # рёбра капота
    G[...,2] -= .028*sm(-.25,-.72,x)*np.clip((z-.1)/.15,0,1)                                                  # клюв вниз (по фото)
    for cx in (0, WB):                                                                                        # отбортовка арок
        d = np.hypot(x-cx, z-ZW-.01); G[...,1] += .009*np.exp(-((d-.372)/.060)**2)*sm(.22,.34,z)*sm(.70,.84,y)
    return G
body = solid('Кузов', LV, zc, kz(.205), BM, deform=body_deform, nf=35 if DR else 70, ns=230 if DR else 460, dv=.022 if DR else .011)
ref = Surf(body); log('кузов', len(body.data.polygons), [round(v, 3) for v in body.dimensions])
# ---------- кабина
def gh(off=0, name='Кабина'):
    G = [(.80,.838,.36,3.44),(.90,.822,.505,3.395),(.96,.796,.590,3.33),(1.08,.747,.765,3.13),(1.20,.697,.945,2.905),(1.28,.660,1.068,2.745),(1.32,.630,1.133,2.66),(1.343,.588,1.185,2.60),(1.355,.530,1.245,2.53)]
    L = []
    for z, y, a, b in G:
        z2 = z-off*(.0 if z < 1.25 else (z-1.25)/.105); s = off
        yy = F((.7,y-.022),(1.2,y-.003),(1.75,y),(2.3,y-.004),(2.75,y-.026),(3.05,y-.05))
        zz = F((.7,z2-.006),(1.3,z2-.002),(1.8,z2+.004),(2.4,z2-.002),(3.0,z2-.012)) if z > 1.25 else kz(z2)
        L.append((zz,(lambda f: lambda x: f(x)-s)(yy),z2,a+s*1.6,.42,z2,b-s*1.6,.42))
    r = F((1.24,1.357-off),(1.45,1.383-off),(1.8,1.399-off),(2.15,1.392-off),(2.54,1.357-off))
    return solid(name, L, r, kz(.80), BM, nf=26 if DR else 50, ns=100 if DR else 200, dv=.024 if DR else .012)
cab = gh(); cref = Surf(cab); inner = gh(.028, 'inner'); inner.data.transform(Matrix.Translation((0,0,-.004)))
xs = lambda P: P
WIN = dict(пер=rounded([(.835,.912),(1.255,1.270),(1.345,1.308),(1.735,1.320),(1.690,.922)],[.02,.09,.09,.02,.02]),
           зад=rounded([(1.782,.925),(1.808,1.320),(2.26,1.314),(2.430,1.298),(2.430,.938)],[.02,.02,.06,.02,.02]),
           форт=rounded([(2.462,.940),(2.462,1.286),(2.555,1.228),(2.805,1.045),(2.76,.945)],[.01,.02,.06,.045,.03]))
WS = rounded([(-.725,.945),(-.572,1.312),(-.3,1.338),(.3,1.338),(.572,1.312),(.725,.945),(.4,.925),(-.4,.925)],[.05,.07,.1,.1,.07,.05,.1,.1])
RS = rounded([(-.655,1.015),(-.53,1.285),(-.3,1.315),(.3,1.315),(.53,1.285),(.655,1.015),(.3,1.0),(-.3,1.0)],[.05,.07,.1,.1,.07,.05,.1,.1])
cuts = []
for k, p in WIN.items():
    for s in (1,-1): cuts.append((f'Стекло {k} '+('П' if s > 0 else 'Л'), prism('c', p, 1, .35*s, 1.1*s, BM, 1), tint))
cuts.append(('Стекло лобовое', prism('c', WS, 0, .2, 1.36, BM, 1), glass)); cuts.append(('Стекло заднее', prism('c', RS, 0, 2.40, 3.6, BM, 1), tint))
# тонкая оболочка стекла = кабина минус кабина, сдвинутая внутрь
g_out = gh(.004,'gо'); g_in = gh(.008,'gi'); gl = boolean(g_out, g_in); car = [cab]
for n, c, m in cuts:
    g = dup(gl, n); boolean(g, c, 'INTERSECT', keep=True); g.data.materials.clear(); g.data.materials.append(m); g.data.polygons.foreach_set('material_index', np.zeros(len(g.data.polygons), np.int32)); car.append(g)
drop(gl); boolean(cab, inner); [boolean(cab, c) for _, c, _ in cuts]; log('кабина')
# ---------- инструмент «щель»
def strip(name, S, pts, axis, sign, w, h, m, off=-.002, rnd=.6, closed=False, smooth=True, step=.012):
    P, N = S.line(pts, axis, sign, step, closed, smooth); o = sweep(name, P, N, w, off, h, [m], closed, 0, rnd); car.append(o); return o
B0 = dup(body, 'B0')
# ---------- крышка багажника
def groove(S, pts, axis, sign, w=.0045, depth=.012, closed=False, smooth=True):
    P, N = S.line(pts, axis, sign, .012, closed, smooth); return sweep('щ', P, N, w, -depth, .006, BM, closed, 1)
hx = 3.335; TV = rounded([(hx,-.675),(hx-.045,-.35),(hx-.055,0),(hx-.045,.35),(hx,.675),(3.98,.675),(4.3,.675),(4.3,-.675)],[.04,.2,.2,.2,.04,.05,.01,.01])
tv = lambda e, n: prism(n, [(x+(-e if x < 3.7 else 0), y+math.copysign(e, y) if abs(y) > .6 else y) for x, y in TV], 2, .660-e, 1.3, BM, 1)
def tv2(e, n):
    a = prism(n, [(x+(-e if x < 3.7 else 0), y+math.copysign(e, y) if abs(y) > .6 else y) for x, y in TV], 2, .692-e, 1.3, BM, 1)
    return boolean(a, prism('n', [(3.6,-.466-e),(3.6,.466+e),(4.4,.466+e),(4.4,-.466-e)], 2, .655-e, 1.25, BM, 1), 'UNION')
lid = boolean(dup(B0,'Крышка багажника'), tv2(0,'t'), 'INTERSECT')
PK = [(-.300,.838),(-.284,.668),(.284,.668),(.300,.838)]; boolean(lid, prism('pk', rounded(PK,.012), 0, 4.046, 4.4, BM, 0))                # ниша номера
for s in (1,-1): boolean(lid, groove(Surf(B0), [(.310*s,.836),(.532*s,.836)], 0, 1, .004, .006))
bi = dup(B0,'bi'); bi.data.transform(Matrix.Translation((-.030,0,-.028))); lid2 = boolean(lid, bi)
boolean(body, tv2(.004,'t2')); boolean(body, box('tb', (3.66,0,.66), (.62,1.22,.58), BM, mi=1)); log('багажник')
# ---------- фары: линза - тонкая кожа исходного кузова
def arc(c, r, a0, a1, n=10): return [(c[0]+r*math.cos(math.radians(a)), c[1]+r*math.sin(math.radians(a))) for a in np.linspace(a0, a1, n)]
RI, RO, ZL = .482, .645, .6175
lampP = [(.375,.668),(.60,.677),(.77,.679)]+[(.815,.672),(.842,.654),(.845,.632),(.828,.606),(.80,.590),(.725,.581)]+arc((RO,ZL),.0605,-35,-145)+arc((RI,ZL),.0605,-35,-150)+[(.395,.614)]
def skin(name, cutter, vec, m, keep=False):
    a = boolean(dup(B0, name), cutter, 'INTERSECT', keep=True); b = dup(B0,'b'); b.data.transform(Matrix.Translation(vec)); boolean(a, b)
    if not keep: drop(cutter)
    a.data.materials.clear(); a.data.materials.append(m); a.data.polygons.foreach_set('material_index', np.zeros(len(a.data.polygons), np.int32)); shade(a, 30); return a
for s in (1,-1):
    P = [(y*s, z) for y, z in lampP]; n = 'П' if s > 0 else 'Л'
    c = prism('lp', P, 0, -1.0, -.47, BM, 1); L = skin('Стекло фары '+n, c, (.004,0,0), clear, True); car.append(L)
    boolean(body, c)
    for i, (y, x) in enumerate(((RI,-.728),(RO,-.692))):
        q = [cyl('r', (x+.055,y*s,ZL), .053,.004,0,[lampin])]
        cone = revolve('Отражатель фары', [(.052,0),(.047,.022),(.030,.040),(.012,.046),(.012,.050),(.056,.050),(.056,0)], [lampin], 48); xf(cone, Matrix.Translation((x,y*s,ZL)) @ Matrix.Rotation(-math.pi/2, 4, 'Z')); drop(q[0]); car.append(cone)
        lens = cyl('Линза фары', (x+.032,y*s,ZL), .030,.012,0,[mat('Линза',(.75,.82,.70),.05,coat=1,emis=(.85,1,.6),es=.35 if i else .55)]); car.append(lens)
        ring = revolve('Кольцо фары', [(.0455+.0048*math.cos(a),.0048*math.sin(a)) for a in np.linspace(0,2*math.pi,13)[:-1]], [halo], 64); xf(ring, Matrix.Translation((x-.003,y*s,ZL)) @ Matrix.Rotation(-math.pi/2, 4, 'Z')); car.append(ring)
    rp = skin('Чаша фары '+n, prism('rp', rounded([(.415*s,.672),(.712*s,.674),(.712*s,.572),(.60*s,.560),(.415*s,.572)],.03), 0, -1, -.50, BM, 1), (.004,0,0), mat('Чаша',(.34,.37,.31),.3,.6,emis=(.7,.9,.5),es=.05)); xf(rp, Matrix.Translation((.034,0,0))); car.append(rp)
    gt = skin('Кончик поворотника '+n, prism('gt', rounded([(.798*s,.668),(.829*s,.650),(.831*s,.632),(.812*s,.604),(.798*s,.600)],.006), 0, -1, -.50, BM, 1), (.012,0,0), mat('Кончик',(.42,.42,.42),.2,.5)); xf(gt, Matrix.Translation((.012,-.003*s,0))); car.append(gt)
    ib = skin('Поворотник '+n, prism('ip', rounded([(.716*s,.668),(.796*s,.668),(.796*s,.600),(.716*s,.592)],.005), 0, -1, -.515, BM, 1), (.012,0,0), orange)
    xf(ib, Matrix.Translation((.012,-.003*s,0))); car.append(ib); bb = box('Лампа', (-.585,.765*s,.630), (.012,.022,.022), [bulb], .008); car.append(bb)
    car.append(box('Корпус фары '+n, (-.56,.575*s,.625), (.03,.42,.11), [trim]))
log('фары')
# ---------- ноздри
for s in (1,-1):
    K = rounded([(.022*s,.682),(.270*s,.686),(.304*s,.664),(.298*s,.580),(.270*s,.555),(.050*s,.551),(.024*s,.570)],[.016,.03,.03,.03,.03,.03,.02])
    boolean(body, prism('k', K, 0, -1, -.70, BM, 1))
    strip('Рамка ноздри', Surf(B0), K, 0, -1, .017, .013, trim, -.012, .7, True, False, .006)
    for i in range(13):
        y = .041+i*.0198; car.append(box('Ламель', (-.785,y*s,.619), (.032,.0055,.128), [trim], .002, 2))
# ---------- бампер: воздухозаборник, туманки
IN = rounded([(-.60,.322),(-.60,.392),(.60,.392),(.60,.322)],.012); boolean(body, prism('in', IN, 0, -1, -.70, BM, 1))
for i in range(4): car.append(box('Рёбра воздухозаборника', (-.795,0,.330+i*.018), (.02,1.2,.004), [trim]))
for s in (1,-1):
    for i in range(6): car.append(box('Ребро', (-.775,(.50+i*.018)*s,.357), (.03,.004,.07), [trim]))
    FG = rounded([(.645*s,.340),(.645*s,.402),(.775*s,.408),(.795*s,.396),(.795*s,.355),(.772*s,.343)],.012); fc = prism('f', FG, 0, -1, -.50, BM, 1)
    boolean(body, fc, keep=True); fl = skin('Туманка', fc, (.006,0,0), mat('Туманка',(.10,.105,.11),.10,.5,coat=1)); xf(fl, Matrix.Translation((.010,0,0))); car.append(fl); bump(MATS['Туманка'], LI, .3, .002, (3,3,3)) if s > 0 else None
    boolean(body, prism('sl', rounded([(.62*s,.282),(.62*s,.312),(.86*s,.312),(.88*s,.295),(.86*s,.282)],.008), 0, -1, -.60, BM, 1)) if False else None
# ---------- задние фонари
TLn = []
def tail_tex():
    h, w = 512, 1536; r = np.random.default_rng(7); u, v = np.meshgrid(np.arange(w)/w, np.arange(h)/h)
    def nz(sx, sy):
        q = r.random((sy+2, sx+2)); X = u*sx; Y = v*sy; i = X.astype(int); j = Y.astype(int); a = X-i; b = Y-j; return (q[j,i]*(1-a)+q[j,i+1]*a)*(1-b)+(q[j+1,i]*(1-a)+q[j+1,i+1]*a)*b
    def cells(nx, ny, seed):                                  # прямоугольные призмы отражателя
        q = np.random.default_rng(seed).random((ny, nx)); return q[np.minimum((v*ny).astype(int), ny-1), np.minimum((u*nx).astype(int), nx-1)]
    px, py = u*w, v*h; fl = .5+.5*np.cos(px*2*np.pi/16); hl = .5+.5*np.cos(py*2*np.pi/22); big = nz(6,5); D1 = (.840-.693)/.204; D2 = (.762-.693)/.204
    pr_ = .45*cells(48,22,1)+.35*cells(96,11,2)+.20*cells(24,44,3); bowl = lambda a, b, c, d: np.exp(-(((u-a)/b)**2+((v-c)/d)**2)*1.6)
    lit = .22+.55*bowl(.17,.13,.52,.16)+.55*bowl(.55,.15,.52,.16)+.40*bowl(.17,.13,.16,.14)+.45*bowl(.60,.12,.16,.14)
    br = np.clip((.26+lit)*(.62+.85*pr_)*(.86+.22*fl), .30, 1.25); br = np.where(u > .74, .55+.45*hl, br); blk = (u > .31)&(u < .46)&(v < D2); br = np.where(blk, .85+.30*fl*hl, br)
    red_ = np.stack([.80*br, .010*br**2, .012*br**2], -1); cl = np.clip((.62+.55*bowl(.25,.22,.86,.10)+.45*bowl(.58,.14,.86,.10))*(.62+.62*pr_)*(.80+.30*fl), .30, 1)[...,None]*np.array([.92,.91,.86])
    o = np.where((v > D1)[...,None], cl, red_); 
    for d_, t_ in ((D1,.006),(D2,.005)): o = np.where((np.abs(v-d_) < t_)[...,None], o*.25, o)
    return o.astype(np.float32)
ti = img('tail_light', tail_tex()); ti.colorspace_settings.name = 'sRGB'; tm = mat('Фонарь', (.4,.01,.01), .12, coat=1); nt_ = tm.node_tree; b_ = next(n for n in nt_.nodes if n.type == 'BSDF_PRINCIPLED'); tx_ = nt_.nodes.new('ShaderNodeTexImage'); tx_.image = ti; nt_.links.new(tx_.outputs[0], b_.inputs['Base Color']); nt_.links.new(tx_.outputs[0], b_.inputs['Emission Color']); b_.inputs['Emission Strength'].default_value = .16
def lampvol(s, e=0):
    side = rounded([(4.4,.693-e),(3.878-e,.693-e),(3.838-e,.722),(3.838-e,.775),(3.872-e,.838),(3.93-e,.880),(4.00,.897+e),(4.4,.897+e)],[.001,.03,.03,.04,.04,.04,.03,.001]); a = prism('lv', side, 1, .30*s, 1.1*s, BM, 1)
    return boolean(a, prism('li', rounded([(.474*s-e*s,.60),(.474*s-e*s,.693),(.531*s-e*s,.838),(.566*s-e*s,.880),(.625*s,.897+e),(.625*s,.99),(1.2*s,.99),(1.2*s,.60)],[.001,.012,.03,.04,.03,.001,.001,.001]), 0, 3.5, 4.5, BM, 1), 'INTERSECT')
def setmat(o, m): o.data.materials.clear(); o.data.materials.append(m); o.data.polygons.foreach_set('material_index', np.zeros(len(o.data.polygons), np.int32))
for s in (1,-1):
    n = 'П' if s > 0 else 'Л'; rim_ = skin('Кант фонаря '+n, lampvol(s, .006), (-.012,0,0), trim); xf(rim_, Matrix.Translation((.0012,.0012*s,0))); tl = skin('Фонарь '+n, lampvol(s), (-.02,0,0), tm); xf(tl, Matrix.Translation((.004,.002*s,0)))
    uvl = tl.data.uv_layers.new(name='UV')
    for l in tl.data.loops: c_ = tl.data.vertices[l.vertex_index].co; uvl.data[l.index].uv = ((abs(c_.y)-.47+max(0,4.05-c_.x))/.62, (c_.z-.693)/.204)
    for o in (rim_, tl):
        m = o.data.materials[0]; a = dup(o, o.name+' (крышка)'); boolean(a, prism('q', [(3,-.6715),(3,.6715),(4.4,.6715),(4.4,-.6715)], 2, .5, 1.2), 'INTERSECT'); TLn.append(a)
        boolean(o, prism('q', [(3,-.6755),(3,.6755),(4.4,.6755),(4.4,-.6755)], 2, .5, 1.2)); car.append(o); setmat(a, m); setmat(o, m)
log('свет')
# ---------- щели и линии
G = []
for s in (1,-1):
    G += [groove(ref, [(.612,.30),(.612,.50),(.600,.68),(.605,.80),(.655,.872)], 1, s), groove(ref, [(1.705,.345),(1.705,.56),(1.690,.74),(1.680,.84),(1.690,.897)], 1, s),
          groove(ref, [(2.395,.345),(2.44,.47),(2.52,.62),(2.61,.72),(2.71,.80),(2.755,.87),(2.77,.925)], 1, s), groove(ref, [(.612,.350),(1.5,.350),(2.395,.350)], 1, s, .004, .010),
          groove(ref, [(-.655,.715*s),(-.56,.748*s),(-.40,.772*s),(-.1,.788*s),(.3,.796*s),(.70,.806*s)], 2, 1),
          groove(ref, [(.345*s,.690),(.50*s,.688),(.66*s,.690)], 0, -1, .004), groove(ref, [(.338*s,.689),(.340*s,.62),(.338*s,.562)], 0, -1, .005)]
for s in (1,-1):
    G += [groove(ref, [(.36,.745),(.62,.758),(1.53,.793),(2.47,.822),(3.2,.840),(3.848,.847)], 1, s, .0075, .009), groove(ref, [(3.31,.512),(3.6,.525),(3.97,.538)], 1, s, .004, .007), groove(ref, [(.40,.505),(.612,.507),(1.5,.507),(2.40,.507)], 1, s, .003, .004)]
G.append(groove(ref, [(-.80,.539),(0,.539),(.80,.539)], 0, 1, .004, .007))
G.append(groove(ref, rounded([(3.17,.755),(3.17,.885),(3.33,.885),(3.33,.755)],.03), 1, 1, .003, .008, True))
boolean(body, G)
for s in (1,-1): boolean(body, prism('ex', rounded([(.432*s,.10),(.432*s,.325),(.640*s,.325),(.640*s,.10)],[.01,.05,.05,.01]), 0, 3.82, 4.4, BM, 1))
for s in (1,-1): boolean(cab, [groove(cref, [(1.735,.86),(1.738,.93),(1.773,1.33)], 1, s)])
for cx in (0, WB):                                                       # арки
    for s in (1,-1): boolean(body, cyl('a', (cx,.80*s,ZW+.012), .372,.52,1,BM,96,1))
boolean(body, prism('cav', [(.74,-.735),(.74,.735),(2.95,.735),(2.95,-.735)], 2, .30, 1.2, BM, 1)); log('щели, арки, салон')
for s in (1,-1):
    strip('Молдинг', ref, [(.40,.545),(.606,.545)], 1, s, .034, .007, paint); strip('Молдинг', ref, [(.618,.545),(1.699,.545)], 1, s, .034, .007, paint)
    strip('Молдинг', ref, [(1.711,.545),(2.455,.545)], 1, s, .034, .007, paint)
    strip('Окантовка низ', cref, [(.80,.908),(1.7,.918),(2.80,.935)], 1, s, .016, .007, trim); 
    strip('Окантовка верх', cref, [(.80,.895),(1.05,1.105),(1.262,1.282),(1.345,1.320),(1.8,1.332),(2.30,1.326),(2.47,1.308),(2.57,1.243),(2.818,1.060),(2.81,.98),(2.77,.935)], 1, s, .012, .006, trim, smooth=False)
    strip('Стойка B', cref, [(1.736,.92),(1.772,1.322)], 1, s, .078, .002, trim, rnd=.2)
    strip('Перемычка', cref, [(2.446,.935),(2.446,1.30)], 1, s, .024, .003, trim)
strip('Уплотнитель лобового', cref, WS, 0, -1, .016, .003, trim, closed=True, smooth=False); strip('Уплотнитель заднего', cref, RS, 0, 1, .016, .003, trim, closed=True, smooth=False)
BL = [(-.80,.541),(-.5,.535),(0,.534),(.5,.535),(.80,.541)]
strip('Молдинг переднего бампера', ref, BL, 0, -1, .022, .006, trim); strip('Молдинг заднего бампера', ref, [(y,.594) for y, _ in BL], 0, 1, .022, .006, trim)
for s in (1,-1):
    strip('Молдинг бампера бок', ref, [(-.60,.542),(-.385,.556)], 1, s, .022, .006, trim); strip('Молдинг бампера бок', ref, [(3.31,.572),(3.6,.585),(3.97,.594)], 1, s, .022, .006, trim)
# ---------- ручки, зеркала, дворники
for s in (1,-1):
    for hxx, hz in ((1.535,.794), (2.462,.822)):
        ov = lambda w, h, dz=0, r=.5: rounded([(hxx-w/2,hz+dz-h/2),(hxx+w/2,hz+dz-h/2),(hxx+w/2,hz+dz+h/2),(hxx-w/2,hz+dz+h/2)], min(w,h)*r, 8)
        yb_ = ref.hit((hxx,hz), 1, 1)[0][1]; fp = skin('Ручка двери', prism('hh', ov(.150,.043,.015,.42), 1, .7*s, 1.1*s, BM, 1), (0,-.010*s,0), paint); xf(fp, Matrix.Translation((0,.0035*s,0))); car.append(fp)
        boolean(body, prism('hn', ov(.156,.074,0,.46), 1, (yb_-.030)*s, 1.2*s, BM, 1)); P, N = ref.line(ov(.170,.088,0,.48), 1, s, .006, True); car.append(sweep('Кант ручки', P, N, .012, -.004, .003, [paint], True, 0, .8))
        if hxx < 2: car.append(cyl('Личинка', (hxx+.060,(yb_+.001)*s,hz-.020), .0085, .012, 1, [chrome], 24))
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=64, v_segments=40, radius=1)
    for v in bm.verts:
        p = v.co; e = lambda a, k: math.copysign(abs(a)**k, a); x, y, z = e(p.x,.75)*.100, e(p.y,.62)*.100, e(p.z,.62)*.078
        if x > .045: x = .045
        x += .05*(y/.100)**2*(1 if y < 0 else .55)*.7; z *= 1-.12*(y/.100); v.co = (.845+x, (.928+y)*s, .968+z)
    me = bpy.data.meshes.new('Зеркало'); bm.to_mesh(me); bm.free(); me.materials.append(paint); o = link(bpy.data.objects.new('Зеркало', me)); clean(o, 40); car.append(o)
    car.append(box('Стекло зеркала', (.8925,.920*s,.966), (.004,.145,.115), [chrome], .0015)); car.append(box('Ножка зеркала', (.850,.835*s,.925), (.085,.09,.030), [paint], .012)); 
for y0, y1, z1 in ((-.66,-.02,.965),(-.05,.60,.972)):
    P, N = cref.line([(y0,.945),(y1,z1+.012)], 0, -1, .02); car.append(sweep('Щётка', P, N, .006, .003, .013, [rubber])); car.append(sweep('Поводок', P[:len(P)*3//5], N[:len(P)*3//5], .011, .013, .020, [trim]))
P, N = ref.line([(.50,-.70),(.44,-.4),(.425,0),(.44,.4),(.50,.70)], 2, 1); car.append(sweep('Жабо', P, N, .075, -.002, .004, [rubber]))
# ---------- эмблемы
def roundel(M, r):
    q = [cyl('e', (0,0,0), r, .004, 2, [chrome]), cyl('e', (0,0,.001), r*.94, .004, 2, [pk])]
    for i in range(4):
        a = [(0,0)]+[(r*.60*math.cos(t), r*.60*math.sin(t)) for t in np.linspace(i*math.pi/2,(i+1)*math.pi/2,10)]; q.append(prism('e', a, 2, .001, .0045, [pb if i%2 else pw]))
    o = join('Эмблема BMW', q); xf(o, M); return o
P, N = ref.hit((-.725,0), 2, 1); car.append(roundel(Matrix.Translation(P+N*.002) @ Vector((0,0,1)).rotation_difference(Vector(N)).to_matrix().to_4x4(), .039))
P, N = ref.hit((0,.905), 0, 1); eR = roundel(Matrix.Translation(P+N*.002) @ Vector((0,0,1)).rotation_difference(Vector(N)).to_matrix().to_4x4(), .036)
# ---------- номера
font = bpy.data.fonts.load(r'C:\Windows\Fonts\bahnschrift.ttf') if os.path.exists(r'C:\Windows\Fonts\bahnschrift.ttf') else None
def plate(M):
    q = [prism('n', rounded([(-.268,-.064),(.268,-.064),(.268,.064),(-.268,.064)],.008), 2, -.010, -.002, [trim]), prism('n', rounded([(-.260,-.056),(.260,-.056),(.260,.056),(-.260,.056)],.008), 2, -.004, 0, [pk]),
         prism('n', rounded([(-.257,-.053),(.257,-.053),(.257,.053),(-.257,.053)],.007), 2, -.003, .0006, [pw]), prism('n', rounded([(-.257,-.053),(-.213,-.053),(-.213,.053),(-.257,.053)],[.007,.001,.001,.007]), 2, 0, .0009, [pb])]
    for k_, m in ((0, yel), (1, mat('Флаг синий',(.0,.16,.62),.4))): q.append(prism('n', [(-.249,.012+k_*.0125),(-.221,.012+k_*.0125),(-.221,.0245+k_*.0125),(-.249,.0245+k_*.0125)], 2, .0005, .0012, [m]))
    def tx(s, h, x, y, m, sx=1):
        o = text('n', s, .1, font, [m], .0006); co = np.array([v.co[:] for v in o.data.vertices]); a, b = co.min(0), co.max(0); k = h/(b[1]-a[1])
        xf(o, Matrix.Translation((x,y,.0008)) @ Matrix.Diagonal((k*sx,k,1,1)) @ Matrix.Translation((-(a[0]+b[0])/2,-(a[1]+b[1])/2,0))); q.append(o); return o
    tx('UA',.022,-.235,-.028,pw); tx('FLY',.078,-.108,0,pk,1.04); tx('464',.078,.128,0,pk,1.04)
    o = join('Номер FLY 464', q); xf(o, M); return o
def frame(c, right, up): r = Vector(right).normalized(); u = Vector(up).normalized(); n = r.cross(u); return Matrix.Translation(c) @ Matrix((r,u,n)).transposed().to_4x4()
car.append(plate(frame((-.866,0,.413), (0,-1,0), (.03,0,1)))); pr = plate(frame((4.062,0,.754), (0,1,0), (-.03,0,1)))
# ---------- шильдик на крыле
P, N = ref.hit((.44,.516), 1, 1)
for s in (1,-1):
    o = text('Шильдик', 'ALPINA', .021, font, [chrome], .001); xf(o, frame((P[0],(P[1]+.001)*s,P[2]), (-s,0,0), (0,0,1))); car.append(o)
# ---------- выхлоп, днище, салон
for y in (-.584,-.488,.488,.584):
    o = revolve('Выхлоп', [(.0385,-.006),(.0400,0),(.0435,.001),(.0450,-.003),(.0445,-.010),(.0440,-.24),(.0385,-.24)], [chrome], 64); o2 = revolve('Выхлоп', [(.0384,-.012),(.0384,-.20),(.001,-.20),(.001,-.202),(.0386,-.202)], [dark], 48); o = join('Выхлоп', [o, o2]); xf(o, Matrix.Translation((4.062,y,.272)) @ Matrix.Rotation(-math.pi/2, 4, 'Z')); car.append(o)
P, N = cref.hit((2.485,0), 2, 1); zt = P[2]
q = [box('ант', (2.500,0,zt+.004), (.080,.022,.008), [trim], .003)]
for xa in (2.478, 2.522): o = cyl('ант', (0,0,.030), .0062, .058, 2, [trim], 20, r2=.0042); xf(o, Matrix.Translation((xa,0,zt+.004)) @ Matrix.Rotation(.16,4,'Y')); q.append(o)
car.append(join('Антенна', q))
thr = mat('Нити обогрева', (.38,.22,.13), .4)
for i in range(15):
    z = 1.045+i*.0175; w_ = np.interp(z, [1.0,1.30], [.60,.47]); P, N = cref.line([(-w_,z),(0,z+.004),(w_,z)], 0, 1, .03); car.append(sweep('Нить', P, N, .0014, -.0095, -.0088, [thr]))
car.append(box('Пол салона', (1.85,0,.34), (2.2,1.46,.04), [leather])); car.append(box('Полка задняя', (2.98,0,.90), (.42,1.25,.03), [leather], .01))
car.append(box('Торпедо', (.86,0,.80), (.42,1.46,.24), [leather], .07, 5)); car.append(box('Козырёк приборов', (1.0,-.37,.90), (.22,.40,.09), [leather], .035, 4)); car.append(box('Тоннель', (1.65,0,.47), (1.5,.24,.28), [leather], .05, 4))
for x, bk in ((1.45,0),(2.24,-.06)):
    for y in (-.38,.38):
        car.append(box('Подушка', (x,y,.54), (.50,.50,.17), [leather], .06, 5)); q = box('Спинка', (0,0,.30), (.15,.50,.62), [leather], .06, 5); xf(q, Matrix.Translation((x+.24,y,.56)) @ Matrix.Rotation(.30,4,'Y')); car.append(q)
        q = box('Подголовник', (0,0,.70), (.09,.27,.16), [leather], .04, 5); xf(q, Matrix.Translation((x+.24,y,.52+bk)) @ Matrix.Rotation(.26,4,'Y')); car.append(q)
o = revolve('Руль', [(.185+.014*math.cos(a),.014*math.sin(a)) for a in np.linspace(0,2*math.pi,11)[:-1]], [leather], 48); h = cyl('h',(0,0,0),.065,.05,1,[leather]); b = box('h',(0,0,0),(.36,.02,.04),[leather],.008)
o = join('Руль',[o,h,b]); xf(o, Matrix.Translation((1.17,-.38,.83)) @ Matrix.Rotation(math.pi/2-.42,4,'Y') @ Matrix.Rotation(math.pi/2,4,'X')); car.append(o)
for s in (1,-1): car.append(box('Омыватель фары', (-.800,.50*s,.560), (.030,.075,.014), [paint], .006))
log('навеска')
# ---------- колёса
def wheel(name, Ro=.336):
    K = .980
    q = [revolve('w', [(.258,.000),(.2655,.000),(.2675,-.004),(.2675,-.014),(.258,-.020),(.252,-.05),(.246,-.12),(.246,-.215),(.2675,-.228),(.2675,-.238),(.262,-.238),(.238,-.218),(.236,-.12),(.240,-.045),(.247,-.012),(.252,-.003)], [silver], 160)]
    n = 26; V = []; Fc = []; pr = [(-1,-1),(-1,-.25),(-.72,-.05),(0,0),(.72,-.05),(1,-.25),(1,-1)]; m = len(pr)
    for i in range(20):
        b0 = len(V)
        for j in range(n):
            s = j/(n-1); r = .046+.205*s; a = 2*math.pi*i/20+.30*s**1.7-.05*math.sin(math.pi*s); w = .0057-.0005*math.sin(math.pi*min(1,s*1.25))+.0062*s**4
            y = -.041+.019*sm(0,.35,np.float64(s))+.018*s**1.5; dp = .042-.012*s
            for t, h in pr:
                th = a+t*w/r; hh = y+(h*dp if h <= -.99 else h*.016); V.append((-r*math.cos(th), hh, r*math.sin(th)))
        for j in range(n-1):
            for k in range(m): k2 = (k+1)%m; Fc.append((b0+j*m+k,b0+(j+1)*m+k,b0+(j+1)*m+k2,b0+j*m+k2))
        Fc += [tuple(b0+k for k in range(m)), tuple(b0+(n-1)*m+k for k in range(m))]
    q.append(mesh('w', V, Fc, [silver], 40))
    q.append(revolve('w', [(0,-.024),(.030,-.024),(.052,-.029),(.070,-.033),(.076,-.044),(.076,-.10),(0,-.10)], [silver], 80, closed=False))
    q.append(revolve('w', [(0,-.016),(.028,-.0165),(.033,-.020),(.034,-.03)], [mat('Колпачок',(.30,.31,.33),.3,.7)], 64, closed=False)); q.append(revolve('w', [(.017,-.0155),(.021,-.0155),(.021,-.0145),(.017,-.0145)], [mat('Логотип колпачка',(.02,.05,.14),.3)], 48))
    q.append(cyl('w', (0,-.015,0), .010,.002,1,[trim],24))
    q.append(cyl('w', (.243,-.028,0), .004,.03,1,[rubber],12))
    for o in q: o.data.transform(Matrix.Diagonal((K,1,K,1)))
    ty = [(.258,-.006),(.264,.004),(.279,.0085),(.300,.0085),(.322,.004),(.333,-.006),(Ro-.001,-.022),(Ro,-.045)]
    for g in (.062,.098,.136,.172): ty += [(Ro,-g+.006),(Ro-.007,-g+.004),(Ro-.007,-g-.004),(Ro,-g-.006)]
    ty += [(Ro,-.190),(Ro-.001,-.214),(.333,-.232),(.300,-.246),(.275,-.244),(.258,-.232)]
    t_ = revolve('w', ty, [tyre_m], 160, smooth=28); uvl = t_.data.uv_layers.new(name='UV'); pl = np.r_[0, np.cumsum(np.hypot(*np.diff(np.array(ty), axis=0).T))]; pl /= pl[-1]
    pt = np.array(ty)
    for f in t_.data.polygons:
        a_ = [math.atan2(t_.data.vertices[t_.data.loops[l].vertex_index].co.z, t_.data.vertices[t_.data.loops[l].vertex_index].co.x)/(2*math.pi)%1 for l in f.loop_indices]; mx = max(a_)
        for l, a in zip(f.loop_indices, a_):
            c_ = t_.data.vertices[t_.data.loops[l].vertex_index].co; k = np.argmin(np.abs(pt[:,0]-math.hypot(c_.x,c_.z))+np.abs(pt[:,1]-c_.y)); uvl.data[l].uv = (a+1 if mx-a > .5 else a, pl[k])
    q[0].data.uv_layers.new(name='UV') if not q[0].data.uv_layers else None; q.append(t_)
    return join(name, q)
wh = []
for cx in (0, WB):
    for s in (1,-1):
        w = wheel('Колесо '+('перед ' if cx == 0 else 'зад ')+('П' if s > 0 else 'Л')); 
        if s < 0: w.data.transform(Matrix.Diagonal((1,-1,1,1))); w.data.flip_normals()
        w.location = (cx, .897*s, ZW); w.rotation_euler[2] = math.radians(3) if cx == 0 else 0; wh.append(w)
        d = join('Тормоз', [revolve('d', [(.05,-.10),(.165,-.10),(.165,-.128),(.05,-.128)], [steel], 80), box('d', (.135,-.115,.02), (.075,.085,.19), [mat('Суппорт',(.08,.08,.085),.4,.5)], .015)]); 
        if s < 0: d.data.transform(Matrix.Diagonal((1,-1,1,1))); d.data.flip_normals()
        d.location = (cx, .897*s, ZW); car.append(d)
        ln = revolve('Подкрылок', [(.373,.0),(.373,-.30),(.05,-.30),(.05,-.302),(.376,-.302),(.376,0)], [dark], 64); ln.data.transform(Matrix.Diagonal((1,s,1,1))); clean(ln); ln.location = (cx,.86*s,ZW+.012)
        boolean(ln, box('q',(0,0,-.55+0),(2,2,.86-.0)) ) if False else None; car.append(ln)
log('колёса')
# ---------- крышка: спойлер, номер, лоток инструмента, шарнир
lock = cyl('Замок крышки', (4.058,.365,.784), .012, .008, 0, [chrome], 32)
tray = box('Лоток инструмента', (0,0,0), (.42,1.36,.022), [dark], .008)
liner = boolean(dup(B0,'Обшивка крышки'), prism('t', [(3.38,-.60),(3.38,.60),(3.93,.60),(3.93,-.60)], 2, .962, 1.3, BM, 1), 'INTERSECT'); liner.data.transform(Matrix.Translation((0,0,-.034))); liner.data.materials.clear(); liner.data.materials.append(leather)
piv = link(bpy.data.objects.new('ШАРНИР багажника (вращать Y)', None)); piv.location = (3.36,0,.955); piv.empty_display_size = .15; bpy.context.view_layer.update()
LIDANG = -86; 
xf(tray, Matrix.Translation(piv.location) @ Matrix.Rotation(-math.radians(LIDANG),4,'Y') @ Matrix.Translation(-piv.location) @ Matrix.Translation((3.60,0,1.118)))
for o in [lid, lock, tray, liner, pr, eR]+TLn: o.parent = piv; o.matrix_parent_inverse = piv.matrix_world.inverted()
tray['подсказка'] = 'виден только при открытой крышке'
piv.rotation_euler[1] = math.radians(LIDANG)
root = link(bpy.data.objects.new('BMW E38 FLY 464', None)); root.empty_display_size = .5
for o in car+[body, piv]+wh:
    if o.name in bpy.data.objects and o.parent is None: o.parent = root
drop(B0)
for m in list(bpy.data.meshes):
    if m.users == 0: bpy.data.meshes.remove(m)
C = bpy.data.collections.new('BMW E38'); bpy.context.scene.collection.children.link(C)
for o in list(bpy.context.scene.collection.objects): C.objects.link(o); bpy.context.scene.collection.objects.unlink(o)
exec(open(os.path.join(ROOT,'scripts','scene.py'), encoding='utf8').read())
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT,'BMW_E38_FLY464.blend'), compress=True); log('сохранено', sum(len(o.data.polygons) for o in bpy.data.objects if o.type=='MESH'), 'полигонов')
