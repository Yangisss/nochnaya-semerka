import numpy as np, json, sys
W,H=479,640
# x назад от передней оси, y вправо (сторона, видимая на фото), z вверх; метры
R=0.267; zc=0.335
pts=[ # xyz, uv, weight
((0,.895,zc),(240.3,472.4),2),((0,.895,zc+R),(238.5,430.4),1.5),((0,.895,zc-R),(243,514.5),1.5),
((2.93,.895,zc),(55.2,412),2),((2.93,.895,zc+R),(54.5,383),1.5),((2.93,.895,zc-R),(57,440.8),1.5),
((-.835,.26,.505),(406.9,459.7),1),((-.835,-.26,.505),(459.3,445.7),1),((-.835,-.26,.393),(459.3,462.9),1),((-.835,.26,.393),(407.4,477.9),1),
((-.66,.655,.63),(338.6,443.1),.7),((-.70,.475,.63),(361.4,439.6),.7),((-.70,-.475,.63),(457.4,414.3),.7),((-.66,-.655,.63),(467,410),.7),
((.80,.70,.94),(196.4,375.5),.3),((.80,-.70,.94),(333.6,352.7),.3),((1.38,.56,1.31),(173.6,315.5),.3),((1.38,-.56,1.31),(277.3,305.5),.3)]
X=np.array([p[0] for p in pts],float);U=np.array([p[1] for p in pts],float);w=np.array([p[2] for p in pts])
def rot(r):
    t=np.linalg.norm(r)+1e-12;k=r/t;K=np.array([[0,-k[2],k[1]],[k[2],0,-k[0]],[-k[1],k[0],0]])
    return np.eye(3)+np.sin(t)*K+(1-np.cos(t))*K@K
def look(C,T):
    f=T-C;f/=np.linalg.norm(f);r=np.cross(f,[0,0,1]);r/=np.linalg.norm(r);d=np.cross(f,r);return np.array([r,d,f])
def proj(p,X):
    Rm=rot(p[1:4])@R0;c=(X-p[4:7])@Rm.T
    return np.c_[W/2+p[0]*c[:,0]/c[:,2],H/2+p[0]*c[:,1]/c[:,2]]
def res(p):return ((proj(p,X)-U)*w[:,None]).ravel()
best=None
for f in(500,700,1000):
  for az in(25,35,45,55):
    d=f*.53/84*1.15;a=np.radians(az)
    C=np.array([1-d*np.cos(a),d*np.sin(a),1.6]);R0=look(C,np.array([1.,0,.8]))
    p=np.r_[f,0,0,0,C];lam=1e-2;r=res(p)
    sc=np.r_[100,1,1,1,1,1,1]
    for it in range(300):
        J=np.array([(res(p+np.eye(7)[i]*sc[i]*1e-5)-r)/1e-5 for i in range(7)]).T
        A=J.T@J;dp=np.linalg.solve(A+lam*np.diag(np.diag(A)),-J.T@r)*sc
        try: r2=res(p+dp)
        except: break
        if r2@r2<r@r: p=p+dp;r=r2;lam*=.4
        else: lam*=4
        if lam>1e12:break
    if best is None or r@r<best[0]: best=(r@r,p,R0)
e,p,R0=best;Rm=rot(p[1:4])@R0
print('err',e,'f',p[0],'C',p[4:7]);
for q,u,v in zip(X,U,proj(p,X)):print(q,u,v.round(1),(v-u).round(1))
json.dump(dict(f=p[0],C=list(p[4:7]),R=Rm.tolist(),W=W,H=H),open(sys.argv[1],'w'))
