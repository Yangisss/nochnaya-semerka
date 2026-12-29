"""Уточнение камеры: симметричные пары точек кузова + сами координаты точек как неизвестные со слабым априори."""
import numpy as np, json
W,H=479,640; c0=json.load(open('cam.json')); R0=np.array(c0['R'])
def cr(o,p): return (o[0]+p[0]/o[2], o[1]+p[1]/o[2])
f_=(290,370,7); m_=(170,290,5.5); r_=(15,260,6)
# имя: (xyz априори, сигма, px правой стороны, px левой)
S={'inner ring':((-.742,.47,.645),(.03,.03,.02),cr(f_,(500,487)),cr(f_,(1172,310))),'outer ring':((-.715,.64,.645),(.03,.03,.02),cr(f_,(340,512)),cr(f_,(1240,280))),
 'kidney top':((-.80,.30,.71),(.03,.03,.02),cr(f_,(715,385)),cr(f_,(1140,290))),'kidney bot':((-.81,.30,.58),(.03,.03,.02),cr(f_,(735,525)),cr(f_,(1135,425))),
 'ws top':((1.25,.58,1.31),(.06,.04,.02),(173.6,315.5),(277.3,305.5)),'ws bot':((.80,.70,.945),(.08,.05,.03),(196.4,375.5),(333.6,352.7)),
 'mirror':((.80,.99,.97),(.04,.03,.03),cr(r_,(872,662)),cr(m_,(912,272))),'lid top':((3.55,.68,1.66),(.15,.05,.08),cr(r_,(190,100)),cr(r_,(862,70))),
 'plate top':((-.862,.257,.506),(.02,.002,.03),(406.9,459.7),(459.3,445.7)),'plate bot':((-.865,.257,.40),(.02,.002,.03),(407.4,477.9),(459.3,462.9)),'logo':((-.67,0,.755),(.03,.001,.02),cr(f_,(900,250)),None)}
R=.2675; Wh=[((0,.897,.338),(240.3,472.4),2),((0,.897,.338+R),(238.8,430.6),1),((0,.897,.338-R),(242,514.5),1),((2.93,.897,.338),(55.2,412),2),((2.93,.897,.338+R),(54.7,383),1),((2.93,.897,.338-R),(56.5,440.8),1)]
def rot(r):
    t=np.linalg.norm(r)+1e-12;k=r/t;K=np.array([[0,-k[2],k[1]],[k[2],0,-k[0]],[-k[1],k[0],0]]);return np.eye(3)+np.sin(t)*K+(1-np.cos(t))*K@K
def pr(p,X): c=rot(p[1:4])@R0@(np.array(X)-p[4:7]);return np.array([W/2+p[0]*c[0]/c[2],H/2+p[0]*c[1]/c[2]])
names=list(S)
def res(p):
    o=[]
    for i,n in enumerate(names):
        X0,sg,a,b=S[n];X=p[7+3*i:10+3*i];o+=list((X-X0)/np.array(sg));o+=list((pr(p,X)-a)/1.2)
        if b: o+=list((pr(p,X*[1,-1,1])-b)/1.2)
    for X,u,w in Wh:o+=list((pr(p,X)-u)*w/1.2)
    return np.array(o)
p=np.r_[c0['f'],0,0,0,c0['C'],np.concatenate([S[n][0] for n in names])];sc=np.ones(len(p));sc[0]=100;lam=1e-2;r=res(p)
for it in range(200):
    J=np.array([(res(p+np.eye(len(p))[i]*sc[i]*1e-6)-r)/1e-6 for i in range(len(p))]).T;A=J.T@J;q=p+np.linalg.solve(A+lam*np.diag(np.diag(A)),-J.T@r)*sc;r2=res(q)
    if r2@r2<r@r: p,r,lam=q,r2,lam*.4
    else: lam*=4
    if lam>1e10:break
print('f',p[0].round(1),'C',p[4:7].round(3),'cost',(r@r).round(1))
for i,n in enumerate(names):
    X=p[7+3*i:10+3*i];a,b=S[n][2:];print(f'{n:11s}',X.round(3),(pr(p,X)-a).round(1),(pr(p,X*[1,-1,1])-b).round(1) if b else '')
for X,u,w in Wh:print('wheel',X,(pr(p,X)-u).round(1))
json.dump(dict(f=p[0],C=list(p[4:7]),R=(rot(p[1:4])@R0).tolist(),W=W,H=H),open('cam2.json','w'))
