"""blender -b файл.blend -P render.py -- вид[,вид] масштаб сэмплы"""
import bpy, sys, math, os
a = sys.argv[sys.argv.index('--')+1:]; sc = bpy.context.scene; k = float(a[1]) if len(a) > 1 else 1; sc.cycles.samples = int(a[2]) if len(a) > 2 else 192
p = bpy.context.preferences.addons['cycles'].preferences
for t in ('OPTIX','CUDA'):
    try:
        p.compute_device_type = t; p.get_devices()
        if any(d.type == t for d in p.devices):
            for d in p.devices: d.use = d.type == t
            sc.cycles.device = 'GPU'; print('GPU', t); break
    except Exception as e: print(e)
V = {'rear_photo4':('Камера фото 4',(2000,1264),2,0),'rear_detail':('Деталь зад',(1600,1000),2,0),'photo':('Камера фото 1',(958,1280),1,1),'front':('Спереди',(1600,900),0,0),'side':('Справа',(1920,900),0,0),'rear34':('Сзади 3-4',(1600,1000),0,0),'front34':('Спереди 3-4 слева',(1600,1000),0,0),'rear':('Сзади',(1600,900),0,0),'top':('Сверху',(1600,800),0,0),'detail':('Деталь перед',(1600,1000),1,0),'wheel':('Диск',(1200,1000),1,0)}
piv = next(o for o in bpy.data.objects if o.name.startswith('ШАРНИР')); op = piv.rotation_euler[1]; tray = bpy.data.objects['Лоток инструмента']
for v in (V if a[0] == 'all' else a[0].split(',')):
    c, (w, h), yard, lid = V[v]; sc.camera = bpy.data.objects[c]; sc.render.resolution_x, sc.render.resolution_y = w, h; sc.render.resolution_percentage = int(100*k)
    for i, n in ((1,'Двор (фон фото)'),(0,'Студия'),(2,'Ворота (фон фото 4)')): bpy.data.collections[n].hide_render = yard != i
    sc.world = bpy.data.worlds[('Студия','Сумерки','Пасмурно')[yard]]
    piv.rotation_euler[1] = op if lid else 0; tray.hide_render = not lid
    sc.render.filepath = os.path.join(os.path.dirname(bpy.data.filepath), 'renders', v+'.png'); bpy.ops.render.render(write_still=True)
