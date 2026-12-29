"""Камера фото 4 (740iL, база 3.07; задняя ось в x=2.93) и замеры кормы."""
import numpy as np, json
W,H=2000,1264
def c(o,p): return (o[0]+p[0]/2,o[1]+p[1]/2)
la=(1240,700);bu=(1040,860);si=(380,540);ro=(900,520)
S={'screen top':((2.50,.53,1.30),(.08,.05,.03),c(ro,(250,108)),c(ro,(905,118))),'screen bot':((3.13,.66,1.02),(.08,.06,.03),c(ro,(495,385)),c(ro,(1320,362))),
 'lamp in bot':((4.06,.42,.71),(.02,.10,.04),c(la,(425,318)),c(la,(1003,292))),'lamp in top':((4.04,.48,.87),(.02,.10,.04),c(la,(372,150)),c(la,(1050,132))),
 'seam top':((3.98,.62,.97),(.04,.08,.03),c(la,(240,60)),c(la,(1095,50))),'pipe out':((4.08,.56,.27),(.04,.10,.05),c(bu,(750,398)),c(bu,(1492,340))),'pipe in':((4.08,.47,.27),(.04,.10,.05),c(bu,(824,396)),c(bu,(1450,347))),
 'logo':((4.03,0,.90),(.02,.001,.05),c(la,(740,110)),None)}
r=.245; y=-.895; z=.32
Wh=[((2.93,y,z),(976,1015),2),((2.93,y,z+r),(973,900),1.5),((2.93,y,z-r),(976,1128),1.5),((-.14,y,z),(262,953),2),((-.14,y,z+r),(262,865),1.5),((-.14,y,z-r),(258,1042),1.5)]
def rot(r):
    t=np.linalg.norm(r)+1e-12;k=r/t;K=np.array([[0,-k[2],k[1]],[k[2],0,-k[0]],[-k[1],k[0],0]]);return np.eye(3)+np.sin(t)*K+(1-np.cos(t))*K@K
def look(C,T):
    f=T-C;f/=np.linalg.norm(f);q=np.cross(f,[0,0,1]);q/=np.linalg.norm(q);return np.array([q,np.cross(f,q),f])
N=list(S);best=None
for f0 in(2000,3200):
  for az in(35,50,60):
    d=f0*.49/228;a=np.radians(az);C=np.array([2.93+d*np.cos(a),-.9-d*np.sin(a),1.2]);R0=look(C,np.array([2.3,0,.6]))
    pr=lambda p,X:(lambda q:np.array([W/2+p[0]*q[0]/q[2],H/2+p[0]*q[1]/q[2]]))(rot(p[1:4])@R0@(np.array(X)-p[4:7]))
    def res(p):
        o=[]
        for i,n in enumerate(N):
            X0,sg,l,r_=S[n];X=p[7+3*i:10+3*i];o+=list((X-X0)/np.array(sg));o+=list((pr(p,X*[1,-1,1])-l)/3)
            if r_:o+=list((pr(p,X)-r_)/3)
        for X,u,w in Wh:o+=list((pr(p,X)-u)*w/3)
        return np.array(o)
    p=np.r_[f0,0,0,0,C,np.concatenate([S[n][0] for n in N])];sc=np.ones(len(p));sc[0]=1000;lam=1e-2;e=res(p)
    for it in range(150):
        J=np.array([(res(p+np.eye(len(p))[i]*sc[i]*1e-6)-e)/1e-6 for i in range(len(p))]).T;A=J.T@J;q=p+np.linalg.solve(A+lam*np.diag(np.diag(A)),-J.T@e)*sc;e2=res(q)
        if e2@e2<e@e:p,e,lam=q,e2,lam*.4
        else:lam*=4
        if lam>1e10:break
    if best is None or e@e<best[0]:best=(e@e,p,R0)
E,p,R0=best;R=rot(p[1:4])@R0;C=p[4:7];f=p[0];pr=lambda X:(lambda q:np.array([W/2+f*q[0]/q[2],H/2+f*q[1]/q[2]]))(R@(np.array(X)-C))
print('cost',E.round(1),'f',f.round(),'C',C.round(2))
for i,n in enumerate(N):print(n,p[7+3*i:10+3*i].round(3),(pr(p[7+3*i:10+3*i]*[1,-1,1])-S[n][2]).round(1))
for X,u,w in Wh:print('wheel',(pr(X)-u).round(1))
json.dump(dict(f=f,C=list(C),R=R.tolist(),W=W,H=H),open('cam_rear.json','w'))
def on(o,ps,ax,val):
    out=[]
    for q in ps:
        u,v=c(o,q);d=R.T@np.array([(u-W/2)/f,(v-H/2)/f,1.]);t=(val-C[ax])/d[ax];X=C+t*d;out.append(tuple(float(round(X[k],3)) for k in range(3) if k!=ax))
    return out
P=lambda n,v:print(f'{n:24s}',*v)
P('lamp L on y=-.80 xz',on(la,[(55,285),(60,240),(100,170),(150,138),(75,318)],1,-.83))
P('lamp L rear face yz',on(la,[(262,130),(320,132),(370,155),(390,185),(425,318),(262,322)],0,4.04))
P('lamp divide clear/red',on(la,[(262,185),(385,182)],0,4.04)); P('lamp divide mid',on(la,[(262,258),(410,255)],0,4.05))
P('lamp R',on(la,[(1055,130),(1130,116),(1138,175),(1138,232),(1138,290),(1003,292)],0,4.0))
P('lid lines: recess',on(la,[(395,186),(605,180),(640,325),(440,352),(985,330),(1015,290),(870,172),(830,320),(1035,168)],0,4.05))
P('lid top edge',on(la,[(240,60),(700,32),(1090,48)],0,4.0)); P('plate',on(la,[(618,185),(805,183),(825,305),(640,318)],0,4.05)); P('badge/lock',on(la,[(900,125),(1035,128),(955,215)],0,4.05))
P('chrome-ish strip',on(la,[(140,375),(985,338),(1000,350)],0,4.08)); 
P('bumper lines y-.92',on(bu,[(30,90),(500,95),(65,152),(180,432),(120,300),(400,155)],1,-.92))
P('bumper lines rear',on(bu,[(660,105),(1610,60),(1605,100),(1000,145),(1520,290),(860,375),(1430,330),(860,350),(700,305),(800,305)],0,4.13))
P('swage line',on(si,[(0,545),(450,528),(900,518),(1360,508)],1,-.925)); P('molding top/bot',on(si,[(0,690),(445,700),(930,715),(0,732),(930,757)],1,-.93))
P('rear handle',on(si,[(915,495),(1020,495),(965,480),(965,548)],1,-.92)); P('front handle',on(si,[(368,520),(452,520),(410,495),(410,556)],1,-.92))
P('window sill',on(si,[(150,430),(540,405),(1170,375)],1,-.80)); P('quarter',on(si,[(1165,372),(1222,240),(1120,70),(1040,45),(985,378),(1095,98)],1,-.74))
P('rear door edge',on(si,[(1165,385),(1075,500),(1000,600),(940,715)],1,-.92)); P('antenna',on(ro,[(590,75),(595,28),(620,36),(620,80)],1,0))
P('rear arch',on(si,[(965,725),(1050,640),(1160,630),(1290,690)],1,-.93)); P('rocker',on((340,960),[(0,40),(540,70),(1020,115),(1030,200),(40,145)],1,-.93)); P('mirror',on(si,[(20,365),(80,316),(140,320),(135,425),(40,410)],1,-1.0))
c1=json.load(open('cam.json'));R1=np.array(c1['R'])
for X in((2.5,0,1.37),(2.5,0,1.42)):
    q=R1@(np.array(X)-c1['C']);print('антенна на фото 1, px',(c1['W']/2+c1['f']*q[0]/q[2]).round(1),(c1['H']/2+c1['f']*q[1]/q[2]).round(1))
