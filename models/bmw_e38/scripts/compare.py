"""Сравнение рендера photo.png с фото 1: рядом, 50/50 наложение, контуры. blender -b -P compare.py"""
import bpy, numpy as np, os
r = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def L(p, w=None):
    i = bpy.data.images.load(os.path.join(r, p)); 
    if w: i.scale(*w)
    a = np.empty(i.size[0]*i.size[1]*4, np.float32); i.pixels.foreach_get(a); return a.reshape(i.size[1], i.size[0], 4)[..., :3]
W = (958,1280); A = L('ref/photo1_FLY464.png', W); B = L('renders/photo.png', W)
def edge(a): g = a.mean(2)**.6; g = (g+np.roll(g,1,0)+np.roll(g,1,1)+np.roll(g,-1,0)+np.roll(g,-1,1))/5; return np.clip((np.hypot(g-np.roll(g,2,0), g-np.roll(g,2,1))-.015)*9, 0, 1)
ea, eb = edge(A), edge(B); C = np.stack([ea, eb, eb], -1)       # фото - красный, рендер - голубой
def S(n, a):
    h, w = a.shape[:2]; o = np.ones((h, w, 4), np.float32); o[..., :3] = a; i = bpy.data.images.new(n, w, h); i.pixels.foreach_set(o.ravel()); i.filepath_raw = os.path.join(r, 'renders', n+'.png'); i.file_format = 'PNG'; i.save()
S('compare_side_by_side', np.concatenate([A, B], 1)); cr = lambda a: a[200:800]; S('compare_edges', cr(C)); S('compare_blend', cr((A+B)/2))

if os.path.exists(os.path.join(r,'renders/rear_photo4.png')): W4 = (1200,758); S('compare_rear', np.concatenate([L('ref/photo4_rear_740iL.png', W4), L('renders/rear_photo4.png', W4)], 0)[::1])
