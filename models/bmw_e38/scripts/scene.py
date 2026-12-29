# Сцена: камера фото 1, двор, небо, студия
sc = bpy.context.scene; cj = json.load(open(os.path.join(ROOT,'cam.json')))
R_ = np.array(cj['R']); C_ = np.array(cj['C'])
def ground(u, v):
    d = R_.T@np.array([(u-cj['W']/2)/cj['f'], (v-cj['H']/2)/cj['f'], 1.]); return C_-d*C_[2]/d[2]
ENV = bpy.data.collections.new('Двор (фон фото)'); sc.collection.children.link(ENV); STU = bpy.data.collections.new('Студия'); sc.collection.children.link(STU)
def node_mat(name, fn, rough=.8):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Roughness'].default_value = rough; fn(nt, b); return m
def nd(nt, t, **k):
    n = nt.nodes.new(t)
    for a, v in k.items():
        if a in n.inputs: n.inputs[a].default_value = v
        else: setattr(n, a, v)
    return n
def paver(nt, b):
    tc = nd(nt,'ShaderNodeTexCoord'); mp = nd(nt,'ShaderNodeMapping'); mp.inputs['Rotation'].default_value = (0,0,math.radians(20))
    br = nd(nt,'ShaderNodeTexBrick', Scale=1.0); br.inputs['Color1'].default_value=(.085,.088,.10,1); br.inputs['Color2'].default_value=(.13,.133,.145,1); br.inputs['Mortar'].default_value=(.24,.24,.25,1)
    br.inputs['Brick Width'].default_value=.20; br.inputs['Row Height'].default_value=.10; br.inputs['Mortar Size'].default_value=.004
    no = nd(nt,'ShaderNodeTexNoise', Scale=1.3, Detail=6.); mx = nd(nt,'ShaderNodeMix'); mx.data_type='RGBA'; mx.blend_type='MULTIPLY'; mx.inputs[0].default_value=.6
    bp = nd(nt,'ShaderNodeBump', Strength=.4, Distance=.004); bp.invert = True
    L = nt.links.new; L(tc.outputs['Object'], mp.inputs[0]); L(mp.outputs[0], br.inputs[0]); L(tc.outputs['Object'], no.inputs[0]); L(br.outputs[0], mx.inputs[6]); L(no.outputs[0], mx.inputs[7]); L(mx.outputs[2], b.inputs[0]); L(br.outputs[1], bp.inputs['Height']); L(bp.outputs[0], b.inputs['Normal'])
def noisy(c1, c2, s):
    def f(nt, b):
        tc = nd(nt,'ShaderNodeTexCoord'); no = nd(nt,'ShaderNodeTexNoise', Scale=s, Detail=9., Roughness=.7); r = nd(nt,'ShaderNodeValToRGB'); r.color_ramp.elements[0].position=.35; r.color_ramp.elements[1].position=.68
        r.color_ramp.elements[0].color=(*c1,1); r.color_ramp.elements[1].color=(*c2,1); nt.links.new(tc.outputs['Object'], no.inputs[0]); nt.links.new(no.outputs[0], r.inputs[0]); nt.links.new(r.outputs[0], b.inputs[0])
    return f
def put(o, col):
    for c in list(o.users_collection): c.objects.unlink(o)
    col.objects.link(o); return o
def pavers():                                              # геометрическая ёлочка 200x100 мм
    N = 190; w = .08; g_ = .0045; X, Y = np.meshgrid(np.arange(-N,N), np.arange(-N,N), indexing='ij'); k = (X-Y)%4; Q = []
    for r, dx, dy in ((0,2,1),(3,1,2)):
        x, y = X[k==r]*w, Y[k==r]*w; Q.append(np.stack([np.c_[x+g_,y+g_],np.c_[x+dx*w-g_,y+g_],np.c_[x+dx*w-g_,y+dy*w-g_],np.c_[x+g_,y+dy*w-g_]],1))
    Q = np.concatenate(Q); t = math.radians(PAV); Q = Q@np.array([[math.cos(t),math.sin(t)],[-math.sin(t),math.cos(t)]]); Q = Q[np.hypot(*(Q.mean(1)-[0,0]).T)<14.5]
    V = np.concatenate([Q.reshape(-1,2), np.zeros((len(Q)*4,1))],1); me = bpy.data.meshes.new('Брусчатка'); me.from_pydata(V.tolist(),[],np.arange(len(V)).reshape(-1,4).tolist()); return me
PAV = 28
def pave(nt, b):
    L = nt.links.new; ge = nd(nt,'ShaderNodeNewGeometry'); r = nd(nt,'ShaderNodeValToRGB'); L(ge.outputs['Random Per Island'], r.inputs[0]); r.color_ramp.elements[0].color=(.042,.042,.045,1); r.color_ramp.elements[1].color=(.070,.070,.074,1)
    tc = nd(nt,'ShaderNodeTexCoord'); no = nd(nt,'ShaderNodeTexNoise', Scale=1.1, Detail=8.); L(tc.outputs['Object'], no.inputs[0]); mx = nd(nt,'ShaderNodeMix'); mx.data_type='RGBA'; mx.blend_type='MULTIPLY'; mx.inputs[0].default_value=.7
    mr = nd(nt,'ShaderNodeMapRange'); mr.inputs[1].default_value=.3; mr.inputs[2].default_value=.65; mr.inputs[3].default_value=.45; mr.inputs[4].default_value=1.15; L(no.outputs[0], mr.inputs[0]); L(r.outputs[0], mx.inputs[6]); L(mr.outputs[0], mx.inputs[7]); L(mx.outputs[2], b.inputs[0])
me = pavers(); me.materials.append(node_mat('Брусчатка', pave, .62)); ENV.objects.link(bpy.data.objects.new('Брусчатка', me))
g = put(mesh('Швы', [(-60,-60,-.002),(60,-60,-.002),(60,60,-.002),(-60,60,-.002)], [(0,1,2,3)], [mat('Шов',(.15,.15,.15),.9)]), ENV)
a, b = ground(0,401), ground(385,331); d = (b-a)/np.linalg.norm(b-a); nn = np.array([-d[1], d[0], 0]); nn *= np.sign(np.dot(C_-a, nn))
def slab(name, s0, s1, z0, z1, off, th, m):
    P = [a+d*s for s in (s0, s1)]; V = [(*(p-nn*o)[:2], z) for z in (z0, z1) for o in (off, off+th) for p in P]
    return put(mesh(name, V, [(0,1,3,2),(4,5,7,6),(0,1,5,4),(2,3,7,6),(0,2,6,4),(1,3,7,5)], [m]), ENV)
wm_ = node_mat('Стена белая', noisy((.30,.29,.27),(.64,.63,.61), 1.2)); cm_ = node_mat('Бетон', noisy((.16,.16,.16),(.36,.36,.35), 2.5)); tm_ = node_mat('Черепица', noisy((.07,.02,.02),(.16,.05,.04), 8.)); hm_ = node_mat('Склон', noisy((.012,.012,.006),(.085,.055,.032), 1.5)); fm_ = node_mat('Листва', noisy((.012,.032,.006),(.11,.21,.045), 3.))
slab('Цоколь', -25, 45, 0, .85, 0, .5, cm_); slab('Стена', -25, 45, .85, 2.25, .12, .5, wm_); slab('Черепица', -25, 45, 2.25, 2.40, -.10, .9, tm_)
for i in range(-9, 18): slab('Пилон', i*2.4, i*2.4+.28, .85, 2.25, .02, .3, wm_)
hl = [a+d*s-nn*o for s, o in ((-40,.8),(60,.8),(60,16),(-40,16))]; put(mesh('Склон', [(*p[:2], z) for p, z in zip(hl, (2.3,2.3,10.5,10.5))], [(0,1,2,3)], [hm_]), ENV)
rng = np.random.default_rng(4)
def crown(k, n=9000):
    u = rng.normal(size=(n,3)); u /= np.linalg.norm(u,axis=1)[:,None]; q = rng.uniform(0,9,3); r = (.55+.45*rng.random(n)**.5)*(1+.28*np.sin(5*u[:,0]+q[0])*np.sin(6*u[:,1]+q[1])+.2*np.sin(12*u[:,2]+q[2])*np.sin(9*u[:,0]))
    c = u*r[:,None]*[1,1,.8]; e1 = rng.normal(size=(n,3)); e1 /= np.linalg.norm(e1,axis=1)[:,None]; e2 = np.cross(e1,u); e2 /= np.linalg.norm(e2,axis=1)[:,None]; w = rng.uniform(.02,.055,n)[:,None]
    V = np.stack([c-e1*w,c-e2*w*.6,c+e1*w,c+e2*w*.6],1).reshape(-1,3); me = bpy.data.meshes.new('Крона'); me.from_pydata(V.tolist(),[],np.arange(4*n).reshape(-1,4).tolist()); me.materials.append(fm_); return me
CR = [crown(i) for i in range(3)]
for i in range(84):
    s_, o_, z, r = rng.uniform(-20,42), rng.uniform(3,13), rng.uniform(6.8,13.5), rng.uniform(1.5,3.0); p = a+d*s_-nn*o_
    t = bpy.data.objects.new('Крона', CR[i%3]); ENV.objects.link(t); t.location = (p[0],p[1],z); t.scale = (r,)*3; t.rotation_euler[2] = rng.uniform(0,6)
    put(cyl('Ствол', (p[0],p[1],z/2+.3), .10, z, 2, [hm_], 12), ENV)
br_ = node_mat('Кирпич', lambda nt, b: (lambda t, x: (t.inputs['Color1'].__setattr__('default_value',(.22,.21,.19,1)), t.inputs['Color2'].__setattr__('default_value',(.33,.32,.30,1)), t.inputs['Mortar'].__setattr__('default_value',(.10,.10,.09,1)), nt.links.new(x.outputs['UV'], t.inputs[0]), nt.links.new(t.outputs[0], b.inputs[0])))(nd(nt,'ShaderNodeTexBrick',Scale=1.6), nd(nt,'ShaderNodeTexCoord')))
def shed(s0, s1, o0, o1, z0, z1):
    P = [a+d*s_-nn*o_ for s_, o_ in ((s0,o0),(s1,o0),(s1,o1),(s0,o1))]; V = [(*p[:2], z) for z in (z0,z1) for p in P]
    o = mesh('Сарай', V, [(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7),(4,5,6,7)], [br_]); put(o, ENV); uv = o.data.uv_layers.new()
    for f in o.data.polygons:
        for li in f.loop_indices: v = Vector(V[0])*0+o.data.vertices[o.data.loops[li].vertex_index].co; uv.data[li].uv = ((v.x*d[0]+v.y*d[1]) if abs(f.normal.dot(Vector(nn))) > .5 else (v.x*nn[0]+v.y*nn[1]), v.z)
shed(10.5,22,1.6,7,2.3,6.2)
# --- небо: сумерки, облака, силуэты деревьев по горизонту
def world(name, build):
    w = bpy.data.worlds.new(name); w.use_nodes = True; nt = w.node_tree; build(nt, next(n for n in nt.nodes if n.type == 'BACKGROUND')); w.use_fake_user = True; return w
def dusk(nt, bg):
    L = nt.links.new; tc = nd(nt,'ShaderNodeTexCoord'); se = nd(nt,'ShaderNodeSeparateXYZ'); L(tc.outputs['Generated'], se.inputs[0])
    cl = nd(nt,'ShaderNodeTexNoise', Scale=2.6, Detail=7.); L(tc.outputs['Generated'], cl.inputs[0]); r = nd(nt,'ShaderNodeValToRGB'); L(cl.outputs[0], r.inputs[0])
    e = r.color_ramp.elements; e[0].position=.36; e[0].color=(.25,.31,.34,1); e[1].position=.66; e[1].color=(.50,.64,.68,1); p = e.new(.60); p.color=(.62,.54,.52,1)
    tr = nd(nt,'ShaderNodeTexNoise', Scale=7., Detail=10., Roughness=.72); L(tc.outputs['Generated'], tr.inputs[0]); m1 = nd(nt,'ShaderNodeMath', operation='MULTIPLY'); L(tr.outputs[0], m1.inputs[0]); m1.inputs[1].default_value = .34
    lt = nd(nt,'ShaderNodeMath', operation='SUBTRACT'); L(se.outputs[2], lt.inputs[0]); L(m1.outputs[0], lt.inputs[1]); up = nd(nt,'ShaderNodeMapRange'); L(se.outputs[2], up.inputs[0]); up.inputs[1].default_value=.35; up.inputs[2].default_value=.85; up.inputs[3].default_value=1.4; up.inputs[4].default_value=3.6; L(up.outputs[0], bg.inputs[1]); mr = nd(nt,'ShaderNodeMapRange'); L(lt.outputs[0], mr.inputs[0]); mr.inputs[1].default_value=-.02; mr.inputs[2].default_value=.03
    mx = nd(nt,'ShaderNodeMix'); mx.data_type='RGBA'; L(mr.outputs[0], mx.inputs[0]); mx.inputs[6].default_value=(.010,.016,.009,1); L(r.outputs[0], mx.inputs[7]); L(mx.outputs[2], bg.inputs[0]); bg.inputs[1].default_value = 2.1
W1 = world('Сумерки', dusk)
def stu(nt, bg): bg.inputs[0].default_value=(.012,.013,.016,1); bg.inputs[1].default_value=1
W2 = world('Студия', stu)
put(mesh('Пол студии', [(-30,-30,0),(30,-30,0),(30,30,0),(-30,30,0)], [(0,1,2,3)], [mat('Пол студии',(.05,.052,.056),.28)]), STU)
def area(loc, tgt, sx, sy, e):
    l = bpy.data.lights.new('Софтбокс','AREA'); l.shape='RECTANGLE'; l.size=sx; l.size_y=sy; l.energy=e; o = bpy.data.objects.new('Софтбокс', l); STU.objects.link(o); o.location=loc; o.rotation_euler=(Vector(tgt)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
area((1.5,0,4.6),(1.5,0,0),5.5,1.6,420); area((1.5,6.5,2.2),(1.5,0,.7),7,1.0,330); area((1.5,-6.5,2.2),(1.5,0,.7),7,1.0,330); area((-6.5,0,2.4),(0,0,.6),3.5,.9,210); area((9.5,0,2.4),(3,0,.6),3.5,.9,210)
# --- фон фото 4: белые ворота, мокрый асфальт
R4C = bpy.data.collections.new('Ворота (фон фото 4)'); sc.collection.children.link(R4C); c4 = json.load(open(os.path.join(ROOT,'cam_rear.json'))); R4 = np.array(c4['R']); C4 = np.array(c4['C'])
def gr4(u, v): q = R4.T@np.array([(u-c4['W']/2)/c4['f'], (v-c4['H']/2)/c4['f'], 1.]); return C4-q*C4[2]/q[2]
A4, B4 = gr4(60,956), gr4(1900,944); D4 = (B4-A4)/np.linalg.norm(B4-A4); n4 = np.array([-D4[1],D4[0],0]); n4 *= np.sign(np.dot(C4-A4,n4)); gm = mat('Ворота',(.72,.71,.66),.5); gd = mat('Щель ворот',(.30,.30,.28),.7)
def q4(name, s0, s1, z0, z1, o, m): put(mesh(name, [(*(A4+D4*s_+n4*o)[:2], z) for s_, z in ((s0,z0),(s1,z0),(s1,z1),(s0,z1))], [(0,1,2,3)], [m]), R4C)
q4('Ворота', -14, 20, 0, 9, 0, gm)
for i in range(1, 60): q4('Щель', -14, 20, i*.15, i*.15+.006, .004, gd)
def wet(nt, b):
    tc = nd(nt,'ShaderNodeTexCoord'); n1 = nd(nt,'ShaderNodeTexNoise', Scale=1.2, Detail=6.); n2 = nd(nt,'ShaderNodeTexNoise', Scale=160., Detail=3.); L = nt.links.new; [L(tc.outputs['Object'], n.inputs[0]) for n in (n1,n2)]
    r = nd(nt,'ShaderNodeMapRange'); r.inputs[1].default_value=.42; r.inputs[2].default_value=.62; r.inputs[3].default_value=.24; r.inputs[4].default_value=.60; L(n1.outputs[0], r.inputs[0]); L(r.outputs[0], b.inputs['Roughness']); bp = nd(nt,'ShaderNodeBump', Strength=.5, Distance=.004); L(n2.outputs[0], bp.inputs['Height']); L(bp.outputs[0], b.inputs['Normal']); b.inputs['Base Color'].default_value=(.030,.028,.026,1)
put(mesh('Асфальт', [(-50,-50,0),(60,-50,0),(60,50,0),(-50,50,0)], [(0,1,2,3)], [node_mat('Асфальт мокрый', wet)]), R4C)
def cloudy(nt, bg):
    L = nt.links.new; tc = nd(nt,'ShaderNodeTexCoord'); se = nd(nt,'ShaderNodeSeparateXYZ'); L(tc.outputs['Generated'], se.inputs[0]); r = nd(nt,'ShaderNodeValToRGB'); L(se.outputs[2], r.inputs[0]); e = r.color_ramp.elements; e[0].position=.03; e[0].color=(.02,.022,.025,1); e[1].position=.75; e[1].color=(1.,1.,1.,1); q = e.new(.10); q.color=(.10,.115,.13,1); q = e.new(.30); q.color=(.34,.40,.47,1); L(r.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = 2.6
W3 = world('Пасмурно', cloudy); R4C.hide_render = True; R4C.hide_viewport = True
def cam(name, loc, tgt=None, lens=50, M=None):
    c = bpy.data.cameras.new(name); o = bpy.data.objects.new(name, c); sc.collection.objects.link(o); c.lens = lens
    if M is not None: o.matrix_world = M
    else: o.location = loc; o.rotation_euler = (Vector(tgt)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
    return o
M = Matrix.Identity(4)
for i in range(3): M[i][0], M[i][1], M[i][2], M[i][3] = R_[0,i], -R_[1,i], -R_[2,i], C_[i]
c1 = cam('Камера фото 1', None, M=M); c1.data.sensor_fit='VERTICAL'; c1.data.sensor_height=24; c1.data.lens = cj['f']/cj['H']*24
M4 = Matrix.Identity(4)
for i in range(3): M4[i][0], M4[i][1], M4[i][2], M4[i][3] = R4[0,i], -R4[1,i], -R4[2,i], C4[i]
c_4 = cam('Камера фото 4', None, M=M4); c_4.data.sensor_width = 36; c_4.data.lens = c4['f']/c4['W']*36; c_4.data.sensor_fit = 'HORIZONTAL'
cam('Деталь зад', (7.6,-2.7,1.15), (3.95,-.16,.63), 85); cam('Спереди', (-9.5,0,.95), (0,0,.68), 85); cam('Справа', (1.62,13.5,.95), (1.62,0,.70), 85); cam('Сзади 3-4', (9.0,4.6,1.9), (1.95,0,.66), 60); cam('Спереди 3-4 слева', (-5.2,-4.6,1.35), (1.05,0,.62), 48); cam('Сзади', (13,0,1.0), (3,0,.72), 85); cam('Сверху', (1.65,0.001,16), (1.65,0,0), 75); cam('Деталь перед', (-3.0,1.55,.95), (-.55,.22,.56), 60); cam('Диск', (-.75,3.1,.55), (0,.9,.335), 70)
sc.render.engine='CYCLES'; sc.cycles.samples=192; sc.cycles.use_denoising=True; sc.view_settings.view_transform='AgX'; sc.view_settings.look='AgX - Medium High Contrast'; sc.view_settings.exposure=.35; sc.world = W1; sc.camera = c1; STU.hide_render = True; STU.hide_viewport = True
sc.render.resolution_x, sc.render.resolution_y = 958, 1280
