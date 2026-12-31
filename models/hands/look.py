"""Картинки кисти для проверки: blender -b hand.blend -P look.py -- <куда>"""
import bpy, sys, math; from mathutils import Vector
OUT = sys.argv[-1]; D = bpy.data; sc = bpy.context.scene; hi = D.objects['high']; D.objects['hand'].hide_render = True
m = D.materials.new('skin'); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; a = nt.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'col'; k = nt.nodes.new('ShaderNodeAttribute'); k.attribute_name = 'msk'; s = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(a.outputs['Color'], b.inputs['Base Color']); nt.links.new(k.outputs['Color'], s.inputs[0]); nt.links.new(s.outputs[0], b.inputs['Roughness'])
b.inputs['Subsurface Weight'].default_value = .25; b.inputs['Subsurface Radius'].default_value = (1, .35, .2); b.inputs['Subsurface Scale'].default_value = .003; hi.data.materials.clear(); hi.data.materials.append(m)
w = D.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.35, .38, .45, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .5
def area(p, e, s): l = D.lights.new('a', 'AREA'); l.energy = e; l.size = s; o = D.objects.new('a', l); o.location = p; o.rotation_euler = (Vector((0, .06, 0)) - Vector(p)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(o)
area((.35, .35, .45), 7, .15); area((-.4, 0, .1), 2, .4); area((.2, .0, -.5), 5, .2)
c = D.cameras.new('c'); c.lens = 85; co = D.objects.new('c', c); sc.collection.objects.link(co); sc.camera = co; sc.render.engine = 'CYCLES'; sc.cycles.samples = 40; sc.cycles.use_denoising = True; sc.view_settings.view_transform = 'AgX'
pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices(); [setattr(d, 'use', d.type != 'CPU') for d in pr.devices]; sc.cycles.device = 'GPU'; sc.render.resolution_x = 800; sc.render.resolution_y = 1000
for n, p, t in (('back', (.03, .05, .75), (.008, .062, 0)), ('palm', (.03, .05, -.75), (.008, .062, 0)), ('side', (.62, -.12, .34), (.008, .062, -.01)), ('nails', (.06, .36, .26), (.01, .145, -.03))):
    co.location = p; co.rotation_euler = (Vector(t) - Vector(p)).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = f'{OUT}/look_{n}.png'; bpy.ops.render.render(write_still=True)
