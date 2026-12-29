import bpy
M=[o for o in bpy.data.collections['BMW E38'].all_objects if o.type=='MESH']
print('CHK объектов', len(M), 'полигонов авто', sum(len(o.data.polygons) for o in M))
print('CHK пустые', [o.name for o in M if not len(o.data.polygons)], 'без материала', [o.name for o in M if not o.data.materials or None in list(o.data.materials)])
print('CHK картинки', [(i.name, bool(i.packed_file)) for i in bpy.data.images if i.type=='IMAGE'], 'библиотеки', len(bpy.data.libraries))
b=bpy.data.objects['Кузов']; print('CHK кузов', [round(v,3) for v in b.dimensions], 'номера', [o.name for o in M if 'Номер' in o.name], 'колёса', [o.name for o in M if 'Колесо' in o.name])
