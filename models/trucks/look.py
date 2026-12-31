"""Рендер грузовика: blender -b <имя>.blend -P models/trucks/look.py -- <папка> [ракурсы]"""
import bpy, sys, math, json; from mathutils import Vector, Matrix; import os
a = sys.argv[sys.argv.index('--') + 1:]; OUT = a[0]; VW = a[1:] or ['front', 'rear', 'side']; D = bpy.data; sc = bpy.context.scene; M = json.loads(sc['meta']); K = os.path.basename(D.filepath)[:-6]
PAINT = {'kamaz': (.62, .13, .02), 'fura': (.035, .09, .26), 'gazel': (.62, .62, .58)}[K]
C = dict(Paint=(PAINT, .22, 0), Bump=((.55, .55, .52), .35, 0), Tent=((.085, .115, .095), .75, 0), Curtain=((.045, .13, .34), .5, 0), Livery=((.78, .80, .80), .5, 0), Box=((.72, .73, .73), .4, 0), Rope=((.45, .42, .34), .9, 0), PlasticG=((.10, .10, .105), .55, 0), MirrorG=((.7, .75, .8), .05, 1), LampW=((.9, .9, .85), .2, 0), Glass=((.012, .014, .016), .05, 0), Gloss=((.008, .008, .009), .15, 0), Chrome=((.78, .79, .80), .1, 1), Alu=((.62, .63, .65), .3, 1), Rim=((.50, .50, .48), .4, .3), LampReflector=((.9, .9, .92), .12, 1), Bulb=((1, 1, 1), .3, 0), Plastic=((.022, .022, .023), .5, 0), Rubber=((.012, .012, .012), .65, 0), Tire=((.018, .018, .019), .8, 0), Under=((.004, .004, .004), .95, 0), SteelDark=((.03, .03, .033), .55, .3), LensAmber=((.62, .17, .02), .16, 0), LensRed=((.42, .008, .006), .1, 0), LensClear=((.6, .6, .62), .1, 0), Lens=((.75, .78, .80), .05, 0), White=((.85, .85, .85), .4, 0))
if K == 'gazel': C['Livery'] = ((.06, .14, .40), .4, 0)
for m in D.materials:
    c, r, mt = C.get(m.name, ((1, 0, 1), .5, 0)); m.use_nodes = True; b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = r; b.inputs['Metallic'].default_value = mt
    if m.name == 'Paint': b.inputs['Coat Weight'].default_value = .8
    if m.name == 'Lens': b.inputs['Transmission Weight'].default_value = .85
    if m.name not in C: print('!! материал без цвета', m.name)
for o in list(D.objects):
    if o.type != 'MESH': continue
    me = o.data; me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.set_sharp_from_angle(angle=math.radians(o['ang'])); g = o['g']; pl = {'wheel': [(M['TF'], M['FA'])], 'wheelr': [(M['TR'], y) for y in M['RA']], 'twheel': [(M.get('tt', 1), y) for y in M.get('ta', [])]}.get(g)
    if pl:
        for x, y in pl:
            for s in (1, -1): q = o.copy(); q.data = me; q.matrix_world = Matrix.Translation((s * x, y, M['WR'])) @ (Matrix.Identity(4) if s > 0 else Matrix.Rotation(math.pi, 4, 'Z')); sc.collection.objects.link(q)
        o.hide_render = True
g = D.meshes.new('g'); g.from_pydata([(-60, -60, 0), (60, -60, 0), (60, 60, 0), (-60, 60, 0)], [], [(0, 1, 2, 3)]); go = D.objects.new('g', g); sc.collection.objects.link(go); gm = D.materials.new('g'); gm.use_nodes = True; gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.32, .34, .37, 1); g.materials.append(gm)
w = D.worlds.new('w'); sc.world = w; w.use_nodes = True; nt = w.node_tree; bg = nt.nodes['Background']; sk = nt.nodes.new('ShaderNodeTexGradient'); tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value = (0, math.radians(90), 0); cr = nt.nodes.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].color = (.75, .80, .88, 1); cr.color_ramp.elements[0].position = .35; cr.color_ramp.elements[1].color = (.20, .30, .48, 1); nt.links.new(tc.outputs['Generated'], mp.inputs[0]); nt.links.new(mp.outputs[0], sk.inputs[0]); nt.links.new(sk.outputs[0], cr.inputs[0]); nt.links.new(cr.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = .8
su = D.lights.new('s', 'SUN'); su.energy = 3.2; su.angle = .06; so = D.objects.new('s', su); so.rotation_euler = (math.radians(48), 0, math.radians(148)); sc.collection.objects.link(so)
L, z = (M['hl'], 1.55 if M['hw'] > 1.1 else 1.25); y0 = M['y']; V = {'front': ((L * 1.15 + 4.2, y0 + L * 1.35 + 5, 2.3), (0, y0 + L * .12, z), 48), 'rear': ((-L * 1.1 - 4, y0 - L * 1.3 - 5, 2.6), (0, y0 - L * .1, z), 48), 'side': ((L * 3 + 6, y0, 1.9), (0, y0, z), 62), 'cab': ((3.6, M['FA'] + 5.6, 1.9), (.1, M['FA'] + .2, z), 50), 'low': ((-3.4, M['FA'] + 6.2, 1.2), (0, M['FA'] - .6, z - .1), 45)}
c = D.cameras.new('c'); co = D.objects.new('c', c); sc.collection.objects.link(co); sc.camera = co; sc.render.engine = 'CYCLES'; sc.cycles.samples = 48; sc.cycles.use_denoising = True; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices(); [setattr(d, 'use', d.type != 'CPU') for d in pr.devices]; sc.cycles.device = 'GPU'; sc.render.resolution_x = 1280; sc.render.resolution_y = 720
for n in VW: p, t, f = V[n]; co.location = p; c.lens = f; co.rotation_euler = (Vector(t) - Vector(p)).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = f'{OUT}/{K}_{n}.png'; bpy.ops.render.render(write_still=True)
