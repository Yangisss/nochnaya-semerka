// «Семёрка»: модель из Blender (car/semerka.*), её освещение, салон, приборы, руки. Вперёд = +z, влево = +x, вверх = +y, метры.
'use strict';
const FA = 1.212, RA = -1.212, WR = .286, TR = .690;
const UC = { uAmb: { value: new THREE.Vector3() }, uCarC: { value: new THREE.Vector3() }, uCock: { value: 1 }, uEnv: { value: null }, uEnvO: { value: 0 }, uDash: { value: 1 }, uDay: { value: 0 }, uDn: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0, 0)) }, uDd: { value: Array.from({ length: 6 }, () => new THREE.Vector3()) }, uDk: { value: 0 }, uSnB: { value: new THREE.Vector4(0, 0, 0, 0) }, uTint: { value: new THREE.Vector3(1, 1, 1) } }; // uDn, uDd: вмятины (место, глубина, куда вдавлено); uSnB: налипший снег спереди, слева, справа, сверху; uTint: цвет кузова
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
// чем одна машина отличается от другой: размеры, окна для света, где стоят руль, зеркала и номера. Бумер описан в bmw.js
const SEM = { kind: 0, FA, RA, WR, TR, XC: 0, HW: .085, hw: .80, hl: 2.02, lamp: [0, .64, 1.95], tail: [0, .65, -2.3], pipe: [.42, .26, 2.12], ribs: 1, eye: [.36, 1.130, -.30], col: [.36, .700, .165], wp: [.40, -.17], wAxis: [0, .555, .83], wAmp: [1.72, 1.72], sweep: [[-.40, -.026, .10, 1.98], [.17, -.026, .10, 1.98]], swR: .47,
  plates: [[0, .352, 1.999, .06, 1], [0, .642, -2.074, 0, -1]], nav: [.045, .958, .40], pine: [-.01, 1.232, .322], arm: [.36, .925, -.40], grab: [[.006, .690, .006], [-.045, .548, .012]],
  mirs: [[.228, .052, [-.0045, 1.262, .3170], [.255, 0, -1]], [.186, .098, [.890, .982, .4340], [.12, 0, -1]], [.186, .098, [-.890, .982, .4340], [-.12, 0, -1]]],
  fn: { // свет через окна: наклон боковых стёкол, плоскости лобового и заднего, проёмы
    side: '.9475-.218*p.y', sk: '.218', wn: '.555,.83', wp: '.906,.715', rn: '.70,-.715', rp: '.890,-1.41', roof: '1.375',
    win: 'bar(.93,1.195,q.y,.012)*smoothstep(.71,.68,abs(q.x)+(q.y-.906)*.2)+.22*bar(1.195,1.325,q.y,.01)*smoothstep(.66,.63,abs(q.x))', rear: '.4*bar(.93,1.29,q.y,.02)*smoothstep(.66,.62,abs(q.x))',
    door: 'float y=bar(.935,1.318,q.y,.012), f=.60-(q.y-.93)*.76, r=-1.09+(q.y-.93)*.58; return y*(bar(-.235,f,q.z,.014)+.45*bar(r,-.312,q.z,.014));',
    gv: '.36,.88,.30', gc: '.70,.92,.62', rv: '0.,.735,.25', rc: '1.,.25,.55', strip: 'lp.y>1.30&&lp.y<1.345&&lp.z>.33&&lp.z<.44&&abs(lp.x)<.72', trim: 'lp.y>.55&&lp.y<1.42&&abs(lp.z+.38)<1.1&&dot(ln,vec3(lp.x,(lp.y-1.)*.8,(lp.z+.36)*.55))<0.&&abs(lp.x)<.80', trimC: '.055,.05,.046',
    arch: ['.72', '1.72'], back: '-1.95,-2.08', snow: ['1.2,2.05', '.62,.80'] },
  lamps(M, lens, h, brake, rev) { M.LampReflector.uniforms.uEm.value.set(1.5 * h, 1.35 * h, 1.1 * h); M.Bulb.uniforms.uEm.value.set(26 * h, 23 * h, 18 * h); lens.uniforms.uOn.value = .55 * h; const r = .15 * h + 2.4 * brake; M.LensRed.uniforms.uEm.value.set(r, r * .02, r * .012); M.LensClear.uniforms.uEm.value.setScalar(1.4 * rev); } };
const CAMB = [-15, 5]; // пределы развала в градусах: минус — колёса домиком, верх внутрь
function camberSet(wheels, f, r, q = SEM) { // развал: колесо наклоняется вокруг точки у дороги и встаёт на край шины, а не тонет в снегу. Порядок колёс как в buildCar
  wheels.forEach(({ st }, i) => { const sx = i % 2 ? -1 : 1, a = -(i < 2 ? f : r) * Math.PI / 180; st.rotation.z = sx * a; st.position.x = sx * (q.TR - .6 * q.WR * Math.sin(a)); st.position.y = q.WR + q.HW * Math.abs(Math.sin(a)) - q.XC * Math.sin(a) - q.WR * (1 - Math.cos(a)); }); }
// лобовое стекло: x поперёк, t снизу вверх, o наружу (как в blender/car.py)
const WS = (x, t, o = 0) => [x, lerp(.906, 1.342, t) + .016 * (1 - (x / .652) ** 2) * t + o * .555, lerp(.674, .385, t) + .080 * (1 - Math.min(1, Math.abs(x) / .752) ** 2.2) * (1 - .25 * t) + o * .83];

const CAR_VS = /* glsl */`attribute vec2 bk; varying vec3 vP,vN,vO,vM; varying vec2 vT,vB; uniform vec4 uDn[6]; uniform vec3 uDd[6]; uniform float uDk;
void main(){ vec3 pos=position,nrm=normal; if(uDk>.5) for(int i=0;i<6;i++){ if(uDn[i].w<.004) continue; vec3 q=position-uDn[i].xyz; float k=smoothstep(.80,.0,length(q*vec3(1.,.8,1.))); if(k<=0.) continue; float cr=sin(position.x*31.+position.y*19.)*sin(position.y*27.-position.z*23.+position.x*9.); pos+=uDd[i]*uDn[i].w*k*(1.+.35*cr); nrm+=k*min(uDn[i].w*7.,.8)*vec3(cos(position.x*31.+position.y*19.),.8*cr,cos(position.z*23.-position.y*27.)); }
  vO=position; vM=normal; vB=bk.x+bk.y<.001?vec2(.12,1.):bk; vec4 w=modelMatrix*vec4(pos,1.); vP=w.xyz; vN=mat3(modelMatrix)*normalize(nrm); vT=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,1.); }`; // не через мировые координаты: далеко от старта им не хватает точности, и изнанка кузова лезет сквозь краску
const carFn = q => /* glsl */`
varying vec3 vO,vM; varying vec2 vB; uniform mat4 uCarInv; uniform vec4 uSnB; uniform vec3 uAmb,uCarC; uniform float uCock,uDash; uniform sampler2D uNoise,uSnow; uniform samplerCube uEnv; uniform float uEnvO; uniform vec3 uTint;
// фактуры обивки: узор в осях детали, гаснет, когда мельче пикселя
float h2(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*7.13); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
vec2 flatuv(){ vec3 a=abs(vM); return a.x>a.y&&a.x>a.z?vO.zy:a.y>a.z?vO.xz:vO.xy; }
float fade(float per){ vec3 d=fwidth(vO); return clamp(1.6-3.2*max(d.x,max(d.y,d.z))/per,0.,1.); }
float leather(vec2 p){ float a=vn(p),b=vn(p*2.1+7.); return .65*abs(a-.5)*2.+.35*abs(b-.5)*2.; }
// сколько света фонаря проходит в салон через окна: луч из точки до стёкол
float bar(float a,float b,float v,float s){ return smoothstep(a-s,a+s,v)*smoothstep(b+s,b-s,v); }
float through(vec3 p,vec3 l){
  float s=sign(l.x), dS=l.x+s*${q.sk}*l.y, tS=dS*s>.0001?(s*(${q.side})-p.x)/dS:99.;
  const vec2 wn=vec2(${q.wn}),rn=vec2(${q.rn}); float dW=dot(wn,l.yz), tW=dW>.0001?dot(wn,vec2(${q.wp})-p.yz)/dW:99.;
  float dR=dot(rn,l.yz), tR=dR>.0001?dot(rn,vec2(${q.rp})-p.yz)/dR:99.;
  float tT=l.y>.0001?(${q.roof}-p.y)/l.y:99.;
  tS=tS<-.02?99.:tS; tW=tW<-.02?99.:tW; tR=tR<-.02?99.:tR; float t=min(min(tS,tW),min(tR,tT)); vec3 q=p+l*max(t,0.);
  if(t>90.||t==tT) return 0.;
  if(t==tW) return ${q.win};
  if(t==tR) return ${q.rear};
  ${q.door}
}
// грубое отражение ночного леса: снег внизу, тёмные ели, небо
vec3 env0(vec3 r,vec3 lp){ float h=textureLod(uNoise,vec2(atan(r.x,r.z)*.9+vP.z*.01,.3),0.).r;
  vec3 g=uAmb*vec3(.80,.85,.93)*.42+AMB*.6, tr=uAmb*.05+AMB*.1, sk=uAmb*.10+AMB*1.2;
  return mix(mix(g,tr,smoothstep(-.10,.05,r.y)),sk,smoothstep(.12+.35*h,.34+.45*h,r.y)); }
vec3 env(vec3 r,vec3 lp,float ro){ if(uEnvO<.5) return env0(r,lp); vec3 q=r+(vP-(uCarC+vec3(0.,1.,0.)))*.10; return min(textureLod(uEnv,q,ro*6.5).rgb,12.); } // небольшой сдвиг: отражение ползёт по кузову
// на саму машину падает только тень леса: своя тень от кузова уже в наклоне граней
float sunC(vec3 p){ if(uSO.x<.5) return 1.; vec3 u=(uSVP*vec4(p,1.)).xyz*.5+.5; if(abs(u.x-.5)>.49||abs(u.y-.5)>.49) return uSO.z; return pcf(uSH,u.xy,uSO.y,u.z-.002); }
vec3 shade(vec3 base,float rough,float metal,vec3 n,vec3 V,vec3 lp,float inside){
  vec3 f0=mix(vec3(.05),base,metal), dc=base*(1.-metal), c=vec3(0.); float gl=mix(420.,6.,sqrt(rough)), ns=(gl+8.)*.04;
  for(int i=0;i<${NL};i++){ vec3 L=uLP[i].xyz-vP; float d2=dot(L,L); if(uLP[i].w<.01||d2>14000.) continue; vec3 l=L*inversesqrt(d2);
    float nl=dot(n,l); if(nl<=0.) continue; float s=1.; if(inside>.5) s=through(lp,normalize(mat3(uCarInv)*l)); if(s<.004) continue;
    float nh=max(dot(n,normalize(l+V)),0.); c+=uLC[i]*uLP[i].w*s*nl/(d2+10.)*(dc+f0*pow(nh,gl)*ns)*(inside>.5?mix(.35,1.,vB.y):1.); }
  { float nl=dot(n,uSunD); if(nl>0.&&uSunC.g>1e-4){ float s=inside>.5?through(lp,normalize(mat3(uCarInv)*uSunD)):1.; if(s>.004){ s*=sunC(vP); c+=uSunC*s*nl*(dc+f0*min(pow(max(dot(n,normalize(uSunD+V)),0.),gl)*ns,24.))*(inside>.5?mix(.35,1.,vB.y):1.); } } }
  float F=pow(1.-max(dot(n,V),0.),5.); float up=.5+.5*n.y;
  if(inside>.5){
    vec3 wl=uAmb*1.7+AMI*8.+vec3(.050,.045,.035); c+=dc*(wl*vB.x*1.5+(uAmb*.12+AMI*1.8+.010)*vB.y);
    c+=(f0+(1.-rough)*F*.3)*wl*vB.x*(1.-rough*.8)*1.2;
    vec3 gv=vec3(${q.gv})-lp; float g2=dot(gv,gv); c+=dc*vB.y*vec3(${q.gc})*uDash*.0050*max(dot(mat3(uCarInv)*n,normalize(gv))+.35,0.)/(g2+.03);
    vec3 rv=vec3(${q.rv})-lp; c+=dc*vB.y*vec3(${q.rc})*uDash*.0016*max(dot(mat3(uCarInv)*n,normalize(rv))+.3,0.)/(dot(rv,rv)+.02);
    c+=(f0+(1.-rough)*F*.2)*uAmb*.03*(1.-rough);
  } else {
    float ao=mix(.35,1.,smoothstep(.05,.55,lp.y)); float side=.5+.5*dot(n,normalize(vec3(uHF.x,.25,uHF.z))); c+=dc*(uAmb*mix(.17,.085,up)*mix(.62,1.30,side)+AMB)*ao;
    c+=(f0+(1.-f0)*F*(1.-rough))*env(reflect(-V,n),lp,rough)*(1.-rough*.55)*ao*1.45;
    #ifdef GHOST
    c+=(dc+f0*(1.-rough)*.6)*(head(vP,n,.15)+tail(vP)); // чужую машину освещают наши фары
    #endif
  }
  return c;
}
`, CAR_FN = carFn(SEM.fn);
const CMAT = { // базовые цвета и свойства — те же, что в Blender
  Paint: [[.66, .65, .625], .11, 0], SideL: [0, .11, 0, 1], SideR: [0, .11, 0, 1], HoodArt: [0, .11, 0, 2], RoofArt: [0, .11, 0, 3], Badge: [0, .3, 0, 4],
  Chrome: [[.78, .79, .80], .1, 1], Alu: [[.62, .63, .65], .3, 1], Reflector: [[.9, .9, .9], .08, 1], LampReflector: [[.9, .9, .92], .12, 1], Plastic: [[.022, .022, .023], .45, 0], Gloss: [[.008, .008, .009], .18, 0],
  Rubber: [[.012, .012, .012], .62, 0], Tire: [[.018, .018, .019], .75, 0], Under: [[.006, .006, .006], .95, 0], LensAmber: [[.42, .10, .02], .16, 0], LensRed: [[.42, .008, .006], .1, 0], LensClear: [[.6, .6, .62], .1, 0], Bulb: [[1, 1, 1], .3, 0],
  Burgundy: [[.17, .012, .055], .4, 0], Sticker: [[.03, .55, .38], .4, 0], Strip: [[.84, .85, .86], .35, 0], Steel: [[.60, .59, .56], .38, .35], Rim: [[.60, .59, .56], .38, .35], SteelDark: [[.05, .05, .055], .5, .8],
  Dash: [[.040, .038, .038], .55, 0], Vinyl: [[.105, .058, .046], .55, 0], Carpet: [[.030, .027, .026], .98, 0], Cloth: [[.125, .066, .056], .95, 0], Head: [[.17, .155, .135], .95, 0], Trim: [[.05, .042, .038], .8, 0], Sleeve: [[.030, .036, .050], .85, 0], White: [[.9, .9, .9], .4, 0],
  Hide: [[.020, .019, .019], .46, 0], Wood: [0, .20, 0, 6], Halo: [[.5, .5, .5], .3, 0], Bowl: [[.03, .03, .032], .25, .6], Fog: [[.55, .55, .57], .10, .4], Tail: [0, .12, 0, 5], Ceil: [[.12, .12, .125], .9, 0], Blue: [[.012, .07, .30], .25, 0], // бумер
};
function carMat(name, inside = 0, o = {}, q = SEM.fn, fn = CAR_FN) {
  const c = CMAT[name], art = c[3] || 0, kit = name === 'Paint' && !inside && q.kit; // kit: краска одним куском, фото раскладывает шейдер (бумер)
  return mat(CAR_VS, 'varying vec3 vP,vN; varying vec2 vT;' + fn + /* glsl */`
    uniform vec3 uBase,uEm; uniform float uRough,uMetal; ${art ? 'uniform sampler2D uMap;' : ''} ${art && art < 4 ? 'uniform sampler2D uPh;' : ''} ${kit ? 'uniform sampler2D uPhL,uPhR,uPhH,uPhT;' : ''}
    void main(){ vec3 lp=(uCarInv*vec4(vP,1.)).xyz, V=normalize(cameraPosition-vP), n=normalize(vN)*(gl_FrontFacing?1.:-1.); vec3 base=uBase; float ins=${inside.toFixed(1)}, rough=uRough;
      ${art === 1 ? 'vec2 au=vec2((lp.z+2.2)/4.1,(lp.y-.15)/.8); base=texture2D(uMap,au).rgb;' : art === 2 ? 'vec2 au=vec2((lp.x+.72)/1.44,1.-(lp.z-.75)/1.15); base=texture2D(uMap,au).rgb;' : art === 3 ? 'vec2 au=vec2((lp.x+.6)/1.2,(lp.z+.75)/1.25); base=texture2D(uMap,au).rgb;' : art === 4 ? 'base=texture2D(uMap,vT).rgb;' : art === 5 ? 'vec3 tl=texture2D(uMap,vT).rgb; base=tl*.55;' : art === 6 ? 'base=texture2D(uMap,flatuv()*2.2).rgb;' : ''}
      ${art && art < 4 ? 'base*=.84;' : ''} ${art && art < 4 || name === 'Paint' ? 'base*=uTint;' : ''} ${art && art < 4 ? 'vec4 ph=texture2D(uPh,au); base=base*(1.-ph.a)+ph.rgb*.84;' : ''} ${kit ? q.kit + 'base=base*(1.-ph.a)+ph.rgb*.84;' : ''} ${inside && name === 'Strip' ? 'base*=.26;' : ''}
      ${inside ? '' : /* glsl */`
      // внутренняя сторона стоек, рамок и дверей видна из салона: обшивка вместо краски
      vec3 ln=mat3(uCarInv)*n; if(uCock>.5&&${q.strip}){ ins=1.; base=min(base,vec3(.03)); rough=.95; } else if(uCock>.5&&${q.trim}){ ins=1.; base=min(base,vec3(${q.trimC})); rough=.9; }`}
      ${inside && /^(Dash|Vinyl|Plastic|Rubber|Hide|HideGrey|HideWheel|DashAnth|DashHub)$/.test(name) ? `{ float k=fade(.0032); if(k>0.){ vec2 p=flatuv()*${name === 'Plastic' ? '900.' : '520.'},e=vec2(.35,0.); float a=leather(p); vec2 g=vec2(leather(p+e)-a,leather(p+e.yx)-a)*k*${name === 'Plastic' ? '.25' : '.38'}; vec3 t=normalize(cross(n,vec3(.31,.8,.52))),b=cross(n,t); n=normalize(n-t*g.x-b*g.y); base*=mix(1.,.72+.5*a,k); } }` : ''}
      ${inside && name === 'Sleeve' ? '{ float k=fade(.0016); vec2 p=vec2(atan(vO.z,vO.x)*.048,vO.y)*1300.; float w=.5+.5*sin(p.x+p.y)*sin(p.x-p.y); base*=mix(1.,.55+.9*w,k)*(.85+.3*vn(flatuv()*90.)); }' : ''}
      ${inside && name === 'Cloth' ? `{ vec2 p=flatuv(); float k=fade(.0055),k2=fade(.0022),mid=abs(vO.z+.55)<.5?smoothstep(.140,.134,abs(abs(vO.x)-.36)):smoothstep(.60,.59,abs(vO.x)); float rib=.5+.5*sin(p.x*1142.),w=vn(p*vec2(620.,900.)); base*=mix(1.,mix(1.,.62+.76*rib,k),mid)*mix(1.,.75+.5*w,k2)*mix(.80,1.18,mid); base+=vec3(.05,.03,.026)*mid*k*step(.72,h2(floor(p*vec2(181.8,90.))))*step(.4,rib); }` : ''}
      ${inside && name === 'Carpet' ? '{ float k=fade(.003); base*=mix(1.,.45+1.1*vn(flatuv()*700.),k); }' : ''}
      ${inside && name === 'Head' ? '{ float k=fade(.006); vec2 q=fract(flatuv()*165.)-.5; base*=mix(1.,.74+.3*smoothstep(.12,.2,length(q)),k); }' : ''}
      ${/^Lens/.test(name) ? 'float rb=.5+.5*sin(lp.y*330.); vec3 em=uEm*(.35+.9*rb*rb)*(.55+.45*sin(lp.x*46.+1.2));' : art === 5 ? 'float wh=smoothstep(.35,.7,tl.g/max(tl.r,.01)); vec3 em=mix(vec3(1.,.035,.02)*tl.r*uEm.x,vec3(tl.g)*uEm.y,wh);' : 'vec3 em=uEm;'} ${art && art < 4 || kit ? 'em+=ph.rgb*.10*(1.-ins);' : ''}
      ${inside || !/^(Paint|SideL|SideR|Plastic|Chrome|Gloss|Tire|Steel|Rim)$/.test(name) ? '' : `
      // зимняя грязь: брызги по низу и за колёсами, соль на корме
      if(ins<.5){ vec2 q=abs(vM.x)>.6?lp.zy:abs(vM.z)>.6?lp.xy+3.:lp.xz; float n1=texture2D(uNoise,q*vec2(.9,.55)).r,n2=texture2D(uSnow,mat2(.8,.6,-.6,.8)*q*1.3+.4).r,n3=smoothstep(.25,.75,texture2D(uSnow,mat2(.45,-.89,.89,.45)*q*3.7).r);
        float arch=max(exp(-pow((lp.z-${q.arch[0]})*2.6,2.)),exp(-pow((lp.z+${q.arch[1]})*2.6,2.)))*step(.5,abs(lp.x)), back=smoothstep(${q.back},lp.z), top=.40+.20*arch+.30*back+(n1-.5)*.34+(n2-.5)*.20;
        float dk=smoothstep(top+.13,top-.24,lp.y)*(.55+.55*n3)*.62; dk=max(dk,smoothstep(.80,.95,n3)*smoothstep(top+.34,top-.05,lp.y)*.38); base=mix(base,vec3(.200,.182,.165),clamp(dk,0.,.72)); rough=mix(rough,.85,clamp(dk*1.3,0.,1.)); }
      ${name === 'Tire' ? '' : `if(ins<.5&&dot(uSnB,uSnB)>.0004){ vec2 q=abs(vM.y)>.6?lp.xz:abs(vM.x)>.6?lp.zy:lp.xy+5.; vec4 t1=texture2D(uSnow,q*.55),t2=texture2D(uSnow,mat2(.8,.6,-.6,.8)*q*2.1); float m=t1.r*.65+t2.r*.35;
        float am=max(max(uSnB.x*smoothstep(${q.snow[0]},lp.z)*smoothstep(1.05,.45,lp.y),uSnB.y*smoothstep(${q.snow[1]},lp.x)*smoothstep(1.0,.35,lp.y)),max(uSnB.z*smoothstep(${q.snow[1]},-lp.x)*smoothstep(1.0,.35,lp.y),uSnB.w*smoothstep(.72,.93,ln.y)*smoothstep(.45,.75,lp.y)));
        float k=smoothstep(1.-am,1.-am+.16,m*.62+.19); if(k>0.){ base=mix(base,vec3(.80,.85,.93)*(.62+.5*t2.r),k); rough=mix(rough,.95,k); n=normalize(n+mat3(inverse(uCarInv))*vec3(t2.g-.5,0.,t2.b-.5)*k*.8); } }`}`}
      gl_FragColor=vec4(shade(base,rough,uMetal,n,V,lp,ins)+em,1.); }`,
    { uBase: { value: v3(...(c[0] || [1, 1, 1])) }, uEm: { value: v3() }, uRough: { value: c[1] }, uMetal: { value: c[2] }, uMap: { value: null }, ...(art && art < 4 ? { uPh: { value: null } } : {}), ...(kit ? { uPhL: { value: null }, uPhR: { value: null }, uPhH: { value: null }, uPhT: { value: null } } : {}), ...UC }, { side: THREE.DoubleSide, ...o });
}

let HAND = null; // кисть одна на обе машины
function carGeo(p, buf, scale, o = 0) { // одна часть модели из упакованных чисел
  const g = new THREE.BufferGeometry(), a = new Int16Array(buf, o + p.p, p.n * 4), f = new Float32Array(p.n * 3), bk = new Float32Array(p.n * 2), b = new Int8Array(buf, o + p.nn, p.n * 4), q = new Float32Array(p.n * 3);
  for (let i = 0; i < p.n; i++) { bk[i * 2] = a[i * 4 + 3] / 32000; bk[i * 2 + 1] = Math.max(.004, b[i * 4 + 3] / 126); for (let k = 0; k < 3; k++) { f[i * 3 + k] = a[i * 4 + k] * scale; q[i * 3 + k] = b[i * 4 + k] / 126; } }
  g.setAttribute('bk', new THREE.BufferAttribute(bk, 2)); g.setAttribute('position', new THREE.BufferAttribute(f, 3)); g.setAttribute('normal', new THREE.BufferAttribute(q, 3));
  if (p.uv !== undefined) g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(buf, o + p.uv, p.n * 2), 2, true));
  g.setIndex(new THREE.BufferAttribute(p.w ? new Uint32Array(buf, o + p.ix, p.i) : new Uint16Array(buf, o + p.ix, p.i), 1)); return g;
}
async function loadCar(progress) {
  const get = async (u, t) => { const r = await fetch(u); if (!r.ok) throw Error(u + ' ' + r.status); return r[t](); };
  const j = await get('car/semerka.json', 'json'), r = await fetch('car/semerka.js'); if (!r.ok) throw Error('semerka.js ' + r.status);
  const last = j.parts[j.parts.length - 1], size = (last.ix + last.i * (last.w ? 4 : 2)) * 4 / 3, out = []; let n = 0;
  if (r.body) for (const rd = r.body.getReader(); ;) { const { done, value } = await rd.read(); if (done) break; out.push(value); n += value.length; progress(Math.min(.8, n / size * .8)); } else out.push(new Uint8Array(await r.arrayBuffer()));
  const txt = await new Blob(out).text(), raw = atob(txt.slice(txt.indexOf('"') + 1, txt.lastIndexOf('"'))), u8 = new Uint8Array(raw.length); for (let i = 0; i < u8.length; i++) u8[i] = raw.charCodeAt(i);
  const buf = u8.buffer, tl = new THREE.TextureLoader(), tex = {};
  await Promise.all(['left', 'right', 'hood', 'roof', 'plate', 'badge'].map(async k => { const t = tex[k] = await tl.loadAsync(`car/t_${k}.png`); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; }));
  progress(.9);
  for (const p of j.parts) p.geo = carGeo(p, buf, j.scale);
  const ht = await get('car/hand.js', 'text'), H = JSON.parse(ht.slice(ht.indexOf('{'), ht.lastIndexOf('}') + 1)), dec = b => Uint8Array.from(atob(b), c => c.charCodeAt(0)).buffer, hp = new Int16Array(dec(H.p)), hn = new Int8Array(dec(H.nn)), hc = new Uint8Array(dec(H.c)), P = new Float32Array(H.n * 3), Q = new Float32Array(H.n * 3), bk = new Float32Array(H.n * 2);
  for (let i = 0; i < H.n; i++) { for (let k = 0; k < 3; k++) { P[i * 3 + k] = hp[i * 4 + k] * H.scale; Q[i * 3 + k] = hn[i * 4 + k] / 126; } bk[i * 2] = .16; bk[i * 2 + 1] = hn[i * 4 + 3] / 126; }
  const hand = new THREE.BufferGeometry(); hand.setAttribute('position', new THREE.BufferAttribute(P, 3)); hand.setAttribute('normal', new THREE.BufferAttribute(Q, 3)); hand.setAttribute('bk', new THREE.BufferAttribute(bk, 2)); hand.setAttribute('col', new THREE.BufferAttribute(hc, 4, true)); hand.setIndex(new THREE.BufferAttribute(new Uint16Array(dec(H.ix)), 1));
  HAND = hand; return { parts: j.parts, tex, hand };
}

function navDraw(g, bg, dir, dist, sp, sharp) { // стрелка поворота и метры до него, 384 на 216
  g.fillStyle = bg; g.fillRect(0, 0, 384, 216); g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = 19; g.lineJoin = 'round';
      g.save(); g.translate(92, 112); if (dir < 0) g.scale(-1, 1); if (!dir) { g.beginPath(); g.moveTo(0, 64); g.lineTo(0, -28); g.stroke(); g.beginPath(); g.moveTo(-32, -20); g.lineTo(0, -72); g.lineTo(32, -20); g.fill(); } else { const k = clamp(sharp, .4, 1.6); g.beginPath(); g.moveTo(26, 64); g.lineTo(26, 14); g.quadraticCurveTo(26, -24 + k * 9, -16, -28 + k * 18); g.stroke(); g.translate(-18, -28 + k * 18); g.rotate(.65 - k * .5); g.beginPath(); g.moveTo(-42, 0); g.lineTo(8, -31); g.lineTo(8, 31); g.fill(); } g.restore();
      g.textAlign = 'left'; g.font = '700 68px "Sofia Sans",Arial'; const s = String(dist); g.fillText(s, 176, 106); const w = g.measureText(s).width; g.font = '500 36px "Sofia Sans",Arial'; g.fillStyle = '#a9bccd'; g.fillText('м', 184 + w, 106); g.fillText(sp ? `≈ ${sp} км/ч` : 'прямо', 176, 162); }
function buildCar(data, mir, sp = SEM) {
  const fn = sp.kind ? carFn(sp.fn) : CAR_FN;
  const car = new THREE.Group(), body = new THREE.Group(); car.add(body);
  const M = {}, MI = {}, m = (n, ins) => { const S = ins ? MI : M; return S[n] || (S[n] = own(n, carMat(n, ins, {}, sp.fn, fn))); }, own = (n, q) => { const e = sp.kind && data.h.mats[n]; if (e) q.uniforms.uEm.value.fromArray(e[1]).multiplyScalar(.45); if (n === 'Wood') q.uniforms.uMap.value = data.tex.wood; return q; };
  const T = data.tex; for (const [k, t] of sp.kind ? [['Tail', T.tail]] : [['SideL', T.left], ['SideR', T.right], ['HoodArt', T.hood], ['RoofArt', T.roof], ['Badge', T.badge]]) m(k, 0).uniforms.uMap.value = t;
  const add = (g, mt, x = 0, y = 0, z = 0, p = body) => { const o = new THREE.Mesh(g, mt); o.position.set(x, y, z); p.add(o); return o; };
  const rod = (a, b, r, mt, p, r2 = r) => { const A = v3(...a), B = v3(...b), o = add(new THREE.CylinderGeometry(r2, r, A.distanceTo(B), 12), mt, 0, 0, 0, p); o.position.copy(A).add(B).multiplyScalar(.5); o.quaternion.setFromUnitVectors(v3(0, 1, 0), B.sub(A).normalize()); return o; };
  const face = (w, h, mt, pos, n, p = body) => { // плоскость лицом по n
    const o = add(new THREE.PlaneGeometry(w, h), mt, ...pos, p), z = v3(...n).normalize(), x = v3(0, 1, 0).cross(z).normalize(); o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, z.clone().cross(x), z)); return o; };

  // руль: своя ось и наклон
  const col = new THREE.Group(); col.position.set(...sp.col); col.rotation.x = sp.tilt || .42; body.add(col); col.updateMatrix(); const colInv = col.matrix.clone().invert(); const spin = new THREE.Group(); col.add(spin);
  const wp = sp.wp.map(x => { const g = new THREE.Group(); g.position.set(...(sp.kind ? x : WS(x, -.05, .02))); body.add(g); return g; }), wheelG = [];
  const glassM = mat(CAR_VS, 'varying vec3 vP,vN; varying vec2 vT;' + fn + /* glsl */`void main(){ vec3 lp=(uCarInv*vec4(vP,1.)).xyz,V=normalize(cameraPosition-vP),n=normalize(vN); if(dot(n,V)<0.) n=-n; float F=.04+.96*pow(1.-dot(n,V),5.);
      vec3 c=shade(vec3(0.),.04,0.,n,V,lp,0.); if(uCock>.5){ gl_FragColor=vec4(uAmb*.012*F+AMI*.02,.05+.10*F); return; } gl_FragColor=vec4(c+vec3(.0015,.002,.0025),.72+.28*F); }`, { ...UC }, { transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const stripM = mat(CAR_VS, 'varying vec3 vP,vN; varying vec2 vT;' + fn + /* glsl */`void main(){ vec3 lp=(uCarInv*vec4(vP,1.)).xyz,V=normalize(cameraPosition-vP),n=normalize(vN); if(uCock>.5){ vec3 l=lamps(vP,-V,.9); float k=smoothstep(1.19,1.33,lp.y); gl_FragColor=vec4(l*.07+uAmb*.02,.55*k*k); return; } gl_FragColor=vec4(shade(vec3(.84,.85,.86),.35,0.,n,V,lp,0.),1.); }`, { ...UC }, { transparent: true, side: THREE.DoubleSide });
  const lensM = mat(CAR_VS, 'varying vec3 vP,vN; varying vec2 vT;' + fn + /* glsl */`uniform float uOn; void main(){ vec3 lp=(uCarInv*vec4(vP,1.)).xyz,V=normalize(cameraPosition-vP),n=normalize(vN); float rib=${sp.ribs ? '.5+.5*sin(abs(lp.x)*520.)' : '.5'}; n=normalize(n+vec3((rib-.5)*.25,0.,0.)); if(dot(n,V)<0.) n=-n;
      vec3 c=shade(vec3(.02),.05,0.,n,V,lp,0.); gl_FragColor=vec4(c+vec3(1.,.93,.80)*uOn*(.6+.9*rib),.18+.25*rib*min(uOn,1.)${sp.ribs ? '' : '-.09'}); }`, { uOn: { value: 0 }, ...UC }, { transparent: true, depthWrite: false });
  const lid = new THREE.Group(), stick = new THREE.Group(), hub = []; if (sp.kind) { stick.position.set(...sp.stick); body.add(stick); lid.position.set(...data.h.hinge); body.add(lid); } // крышка багажника на петлях
  for (const p of data.parts) {
    if (p.g === 'body') { const o = add(p.geo, p.m === 'Lens' ? lensM : m(p.m, 0)); if (p.m === 'Lens') o.renderOrder = 3; }
    else if (p.g === 'cabin') add(p.geo, m(p.m, 1));
    else if (p.g === 'steer') add(p.geo.applyMatrix4(colInv).rotateZ(sp.spin0 || 0), m(p.m, 1), 0, 0, 0, spin); else if (p.g === 'stick') add(p.geo.translate(...sp.stick.map(v => -v)), m(p.m, 1), 0, 0, 0, stick);
    else if (p.g === 'glass') add(p.geo, glassM).renderOrder = 4;
    else if (p.g === 'lid') add(p.geo.translate(...data.h.hinge.map(v => -v)), m(p.m, 0), 0, 0, 0, lid); else if (p.g === 'hub') hub.push(p);
    else if (p.g === 'strip') add(p.geo, stripM).renderOrder = 5;
    else if (p.g === 'wiper0' || p.g === 'wiper1') { const g = wp[+p.g[5]]; add(p.geo.translate(-g.position.x, -g.position.y, -g.position.z), m(p.m, 0), 0, 0, 0, g); }
    else wheelG.push(p);
  }
  const wheels = [[1, sp.FA], [-1, sp.FA], [1, sp.RA], [-1, sp.RA]].map(([sx, z]) => { const st = new THREE.Group(), w = new THREE.Group(); st.position.set(sx * sp.TR, sp.WR, z); w.scale.x = sx; st.add(w); car.add(st); if (hub.length) { const q = new THREE.Group(); q.scale.x = sx; st.add(q); for (const p of hub) add(p.geo, m(p.m, 0), 0, 0, 0, q); } // суппорт наклоняется и поворачивает вместе с колесом, но не крутится
    for (const p of wheelG) add(p.geo, m(p.m === 'Steel' ? 'Rim' : p.m, 0), 0, 0, 0, w); return { st, w }; });
  // номера
  const plateM = carMat('Badge', 0, {}, sp.fn, fn); plateM.uniforms.uMap.value = T.plate; const [pf, pr] = sp.plates.map(([x, y, z, ny, nz], i) => { const L = i && sp.kind, h = L ? data.h.hinge : [0, 0, 0]; return face(.52, .112, plateM, [x - h[0], y - h[1], z - h[2]], [0, ny, nz], L ? lid : body); }); pf.material.uniforms.uRough.value = .4;

  // ---- Экраны и приборы (светятся сами) ----
  const glow = [], lit = (t, k, c) => { const q = new THREE.MeshBasicMaterial({ map: t || null, color: c || '#fff' }); glow.push([q, k, q.color.clone()]); return q; };
  const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return [c.getContext('2d'), t]; };
  const nav = new THREE.Group(); body.add(nav); const sg = [0, 0, 0, 0], dash = sp.dash || (() => {
  // щиток «семёрки»: слева тахометр, справа спидометр, между ними столбик ламп, по краям малые приборы
  const A0 = -2.2, SW = 4.0, CW = .450, CH = .124, CX = .367, CY = .868, PX = 2048 / CW, IV = '#e4f2df', px = x => (CX - x) * PX + 1024, py = y => (CY - y) * PX + CH * PX / 2, ND = v3(0, .22, -1).normalize();
  const D1 = .4475, D2 = .2865, DY = .870, SM = [[.5465, .8935], [.5465, .8405], [.1875, .8935], [.1875, .8405]];
  const cluster = canvas(2048, Math.round(CH * PX), (g, W, H) => {
    g.fillStyle = '#060707'; g.fillRect(0, 0, 2048, 600); g.textAlign = 'center'; g.textBaseline = 'middle';
    const dial = (x, max, step, sub, red, unit, font, div) => { g.save(); g.translate(px(x), py(DY)); const R = .0475 * PX, bg = g.createRadialGradient(0, 0, R * .2, 0, 0, R); bg.addColorStop(0, '#141a15'); bg.addColorStop(1, '#0a0d0b'); g.fillStyle = bg; g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill(); g.strokeStyle = '#3a3f3b'; g.lineWidth = 5; g.stroke();
      if (red) for (const [a, b, c] of red) { g.strokeStyle = c; g.lineWidth = 12; g.beginPath(); g.arc(0, 0, R - 20, A0 + a / max * SW - Math.PI / 2, A0 + b / max * SW - Math.PI / 2); g.stroke(); }
      const n = max / step * sub; for (let i = 0; i <= n; i++) { const v = i / sub * step, a = A0 + v / max * SW, big = i % sub === 0; g.save(); g.rotate(a); g.fillStyle = IV; g.fillRect(big ? -3.5 : -1.8, -R + 14, big ? 7 : 3.6, big ? 32 : 18); g.restore(); if (big && Math.round(v / step) % div === 0) { g.fillStyle = IV; g.font = `600 ${font}px "Sofia Sans",Arial`; g.fillText(Math.round(v), Math.sin(a) * R * .63, -Math.cos(a) * R * .63); } }
      g.fillStyle = '#a8b8a4'; g.font = '600 22px "Sofia Sans",Arial'; g.fillText(unit, 0, R * .66); g.restore(); };
    dial(D1, 80, 10, 5, [[50, 60, '#d8b21e'], [60, 80, '#d8281a']], 'об/мин ×100', 36, 1); dial(D2, 240, 40, 4, null, 'км/ч', 34, 1);
    g.fillStyle = '#020302'; g.strokeStyle = '#3a3f3b'; g.lineWidth = 2; g.fillRect(px(D2) - 62, py(DY) + 58, 124, 32); g.strokeRect(px(D2) - 62, py(DY) + 58, 124, 32); g.fillStyle = IV; g.font = '600 26px "Sofia Sans",Arial'; g.fillText('1 2 8 9 7', px(D2), py(DY) + 75);
    SM.forEach(([x, y], k) => { g.save(); g.translate(px(x), py(y)); const R = .0225 * PX; g.fillStyle = '#0b0e0c'; g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill(); g.strokeStyle = '#343935'; g.lineWidth = 4; g.stroke();
      const arc = (a, b, c) => { g.strokeStyle = c; g.lineWidth = 9; g.beginPath(); g.arc(0, 26, 66, -Math.PI / 2 + a, -Math.PI / 2 + b); g.stroke(); }; arc(-.95, .95, '#c9d8c4'); [() => arc(-.95, -.2, '#3fae4a'), () => { arc(-.95, -.6, '#d8281a'); arc(.7, .95, '#d8281a'); }, () => arc(-.95, -.65, '#d8281a'), () => arc(.6, .95, '#d8281a')][k]();
      g.fillStyle = IV; g.font = '600 21px "Sofia Sans",Arial'; g.fillText(['ЭКОН', 'ВОЛЬТ', 'БЕНЗИН', '°C'][k], 0, 62); g.restore(); });
    for (let k = 0; k < 7; k++) { g.fillStyle = '#0d1010'; g.strokeStyle = '#2b302c'; g.lineWidth = 3; const y = py(.912 - k * .0142); g.fillRect(px(CX) - 34, y - 25, 68, 50); g.strokeRect(px(CX) - 34, y - 25, 68, 50); }
  });
  face(CW, CH, lit(cluster, 1.0), [CX, CY, .3665], ND);
  const hand = (x, y, len, w, off = 0) => { const n = new THREE.Group(); n.position.set(x, y, .3638 + (y - CY) * .22); n.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(v3(-1, 0, 0), v3(0, ND.y, ND.z).cross(v3(-1, 0, 0)).normalize(), ND)); body.add(n); const q = new THREE.Group(); n.add(q); q.position.y = off;
    const b = new THREE.Mesh(new THREE.PlaneGeometry(w, len * 1.2), lit(null, 2.6, '#ff3b16')); b.position.y = len * .4; q.add(b); if (!off) { const c = new THREE.Mesh(new THREE.CylinderGeometry(.0062, .0070, .004, 24), m('Gloss', 1)); c.rotation.x = Math.PI / 2; q.add(c); } return q; };
  const small = SM.map(([x, y]) => hand(x, y, .0150, .0012, -.0055)), LAMPS = ['#18e04a', '#1f7dff', '#ff2416', '#ffb020', '#ff2416', '#18e04a', '#ff2416'], ICON = ['◄►', '≣D', '(P)', 'ϟ', '−+', '☼', '♨'];
  const lampQ = LAMPS.map((c, k) => { const t = canvas(68, 50, g => { g.fillStyle = c; g.fillRect(0, 0, 68, 50); g.fillStyle = '#050505'; g.font = '700 28px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ICON[k], 34, 27); }); const y = .912 - k * .0142, o = face(.0150, .0110, lit(t, 1.9), [CX, y, .3660 + (y - CY) * .22], ND); o.visible = false; return o; });
  const nRpm = hand(D1, DY, .0370, .0024), nSpd = hand(D2, DY, .0370, .0024);
  // часы на средней стойке показывают настоящее время
  const clock = face(.054, .054, lit(canvas(256, 256, g => { g.fillStyle = '#080a09'; g.beginPath(); g.arc(128, 128, 127, 0, 7); g.fill(); g.translate(128, 128); for (let i = 0; i < 12; i++) { g.save(); g.rotate(i * Math.PI / 6); g.fillStyle = IV; g.fillRect(-3, -116, 6, i % 3 ? 16 : 30); g.restore(); } }), .8), [0, .645, .2630], [0, 0, -1]); clock.geometry = new THREE.CircleGeometry(.027, 40);
  const ch = [[.014, .0022], [.021, .0014]].map(([l, w], i) => { const q = new THREE.Group(), b = new THREE.Mesh(new THREE.PlaneGeometry(w, l), lit(null, 1.2, IV)); b.position.y = l * .42; q.add(b); q.position.z = .0008 + i * .0004; clock.add(q); return q; });
  const [gR, tR] = cv(512, 140), radioMesh = face(.132, .0361, lit(tR, 1.0), [0, .735, .2785], [0, 0, -1]);
  return { radioMesh,
    gauges(v, rpm, o) { nSpd.rotation.z = -(A0 + clamp(v / 240, 0, 1) * SW); nRpm.rotation.z = -(A0 + clamp(rpm / 8000, 0, 1) * SW);
      [.8 - 1.5 * (1 - o.thr) * clamp(rpm / 3000, .3, 1), .12 + .25 * clamp(rpm / 3000, 0, 1), .62, .05].forEach((a, i) => { sg[i] += (a - sg[i]) * .08; small[i].rotation.z = -sg[i]; });
      [0, o.hi, o.hb > .2, 0, 0, 1, rpm < 500].forEach((on, i) => { lampQ[i].visible = !!on; });
      const d = new Date(), mm = d.getMinutes() + d.getSeconds() / 60; ch[0].rotation.z = -(d.getHours() % 12 + mm / 60) * Math.PI / 6; ch[1].rotation.z = -mm * Math.PI / 30; },
    drawRadio(name, sub, bars) { const g = gR; g.fillStyle = '#0a0508'; g.fillRect(0, 0, 512, 140); g.textAlign = 'left'; g.fillStyle = '#ff5fa8'; g.font = '700 50px "Sofia Sans",Arial'; g.fillText(name, 18, 62); g.fillStyle = '#d04a86'; g.font = '500 32px "Sofia Sans",Arial'; g.fillText(sub, 18, 114); for (let i = 0; i < 12; i++) { const h = 6 + bars[i] * 76; g.fillStyle = '#ff5fa8'; g.fillRect(352 + i * 12.5, 124 - h, 8, h); } tR.needsUpdate = true; } };
  }), D_ = dash({ body, add, m, rod, face, lit, cv, sg, nav, stick }), { radioMesh, gauges, drawRadio } = D_, [gN, tN] = cv(sp.nav ? 384 : 2, sp.nav ? 216 : 2);
  if (sp.nav) { nav.position.set(...sp.nav); { const z = v3(.30, .16, -.70).normalize(), x = v3(0, 1, 0).cross(z).normalize(); nav.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, z.clone().cross(x), z)); }
  add(new THREE.BoxGeometry(.158, .092, .012), m('Gloss', 1), 0, 0, -.007, nav); add(new THREE.PlaneGeometry(.148, .083), lit(tN, .62), 0, 0, .0005, nav); rod([0, -.04, -.01], [0, -.085, -.03], .008, m('Plastic', 1), nav); }

  // ---- Зеркала: изображение приходит из заднего вида ----
  const mirMat = t => new THREE.ShaderMaterial({ uniforms: { t: { value: t }, off: { value: 0 } }, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'uniform sampler2D t; uniform float off; varying vec2 v; void main(){ vec2 e=smoothstep(vec2(0.),vec2(.03,.08),v)*smoothstep(vec2(0.),vec2(.03,.08),1.-v); vec3 c=texture2D(t,vec2(1.-v.x,v.y)).rgb*vec3(.80,.86,.92); gl_FragColor=vec4(mix(c,vec3(.004,.005,.007),off)*(.3+.7*e.x*e.y),1.); }' });
  const mirs = sp.mirs.map(([w, h, p, n], i) => face(w, h, mirMat([mir.mid, mir.left, mir.right][i]), p, n));

  if (!sp.kind) add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([-.64, -.45, -.2, 0, .2, .45, .64].map(x => v3(...WS(x, 1.035, -.016)))), 32, .013, 8), m('Trim', 1)); // уплотнитель над лобовым

  // ---- Ёлочка-ароматизатор под зеркалом ----
  const pine = new THREE.Group(); pine.position.set(...sp.pine); body.add(pine); rod([0, 0, 0], [0, -.05, 0], .0009, m('Trim', 1), pine);
  { const s = new THREE.Shape(); s.moveTo(0, 0); for (const [x, y] of [[.013, -.022], [.007, -.021], [.021, -.044], [.011, -.043], [.029, -.070], [.006, -.069], [.006, -.082], [-.006, -.082], [-.006, -.069], [-.029, -.070], [-.011, -.043], [-.021, -.044], [-.007, -.021], [-.013, -.022]]) s.lineTo(x, y);
    const p = add(new THREE.ExtrudeGeometry(s, { depth: .0025, bevelEnabled: false }), carMat('Sleeve', 1, {}, sp.fn, fn), 0, -.045, 0, pine); p.material.uniforms.uBase.value.set(.02, .07, .035); }

  // ---- Руки: кисть вылеплена в Blender (blender/hand.py), рукав собирается здесь ----
  const RIM = .190, skinM = mat(CAR_VS.replace('attribute vec2 bk;', 'attribute vec2 bk; attribute vec4 col; varying vec4 vC;').replace('vO=position;', 'vO=position; vC=col;'), 'varying vec3 vP,vN; varying vec2 vT; varying vec4 vC;' + fn + /* glsl */`void main(){ vec3 lp=(uCarInv*vec4(vP,1.)).xyz,V=normalize(cameraPosition-vP),n=normalize(vN); vec3 base=vC.rgb*vC.rgb; float nail=vC.a;
      float k=fade(.0011)*(1.-nail); if(k>0.){ vec2 p=flatuv()*1500.,e=vec2(.35,0.); float a=leather(p); vec3 t=normalize(cross(n,vec3(.31,.8,.52))),b=cross(n,t); n=normalize(n-(t*(leather(p+e)-a)+b*(leather(p+e.yx)-a))*k*.55); base*=mix(1.,.86+.24*a,k); }
      base*=.93+.14*vn(flatuv()*140.); vec3 c=shade(base,mix(.52,.22,nail),0.,n,V,lp,1.); // кожа чуть просвечивает: мягкий тёплый край
      float rim=pow(1.-max(dot(n,V),0.),3.); c+=base*vec3(1.,.42,.28)*(uAmb*.10+AMI*.8+.004)*(.35+rim)*vB.y; gl_FragColor=vec4(c,1.); }`, { ...UC }), slv = m('Sleeve', 1);
  const tubeG = (r0, r1, fold, cuff, seed) => { // рукав: складки гуще у запястья и локтя, на краю вязаная манжета; ось y от 0 до 1
    const nu = 56, nv = 72, P = [], Q = [], I = [], hsh = rng(seed), W = Array.from({ length: 11 }, () => [hsh(), hsh() * 6.28, .035 + hsh() * .05, .35 + hsh() * .65, hsh() * 6.28]);
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const t = j / nv, a = i / nu * 6.2832, wrist = cuff ? smooth(.45, .86, t) : smooth(.5, 1, t), el = smooth(.4, 0, t); let f = 0; for (const [y, ph, w, am, tw] of W) { const c = y + .055 * Math.sin(a + ph) + .02 * Math.sin(2 * a + tw), d = (t - c) / w; f += am * Math.exp(-d * d * 4) * (.45 + .55 * Math.cos(a - ph)); }
      let R = lerp(r0, r1, t ** .9), ao = 1; const am = fold * (.35 + .65 * Math.max(wrist, el)); R += (f - .5) * am; ao = clamp(.55 + f * .6, .4, 1); if (cuff && t > .885) { const q = (t - .885) / .115; R = lerp(r1 * .97, r1 * .90, q) + .0011 * Math.cos(a * 28) + (q < .08 ? .003 : 0) - (q > .93 ? .004 : 0); ao = .62 + .38 * (.5 + .5 * Math.cos(a * 28)); }
      P.push(Math.cos(a) * R, t, Math.sin(a) * R); Q.push(.16, ao); if (i < nu && j < nv) { const p = j * (nu + 1) + i, q = p + nu + 1; I.push(p, q, p + 1, p + 1, q, q + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('bk', new THREE.Float32BufferAttribute(Q, 2)); g.setIndex(I); const LN = .29, p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * LN); g.computeVertexNormals(); return g; };
  const foreG = tubeG(.056, .0430, .0085, 1, 11), upG = tubeG(.070, .057, .011, 0, 23), WR0 = v3(.0470, -.021, -.100);
  const arms = [1, -1].map(sx => { const h = new THREE.Group(), q = new THREE.Mesh(data.hand, skinM); q.scale.x = sx; h.add(q); body.add(h); return { sx, h, a: add(foreG, slv), u: add(upG, slv), off: 0, tgt: 0, grip: 0, lift: 0, el: v3(), sh: v3(sp.arm[0] + sx * .195, sp.arm[1], sp.arm[2]), wl: v3(WR0.x * sx, WR0.y, WR0.z) }; });
  const a1 = v3(), a2 = v3(), a3 = v3(), a4 = v3(), a5 = v3(), UP = v3(0, 1, 0), qH = new THREE.Quaternion(), qI = new THREE.Quaternion(), YA = v3(0, 1, 0), limb = (o, a, b) => { o.position.copy(a); o.scale.y = a.distanceTo(b) / .29; o.quaternion.setFromUnitVectors(UP, a3.copy(b).sub(a).normalize()); };

  // ---- Снег на лобовом ----
  const wsM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uW: { value: 0 }, uL: { value: v3() }, uS: { value: new THREE.Vector3() } },
    vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: /* glsl */`varying vec2 v; uniform float uW; uniform vec3 uL,uS; // uS: снег на стекле там, где щётки не достают, под щётками, рисунок пятен
      float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); vec4 a=fract(sin(vec4(dot(i,vec2(127.1,311.7)),dot(i+vec2(1.,0.),vec2(127.1,311.7)),dot(i+vec2(0.,1.),vec2(127.1,311.7)),dot(i+1.,vec2(127.1,311.7))))*43758.5); return mix(mix(a.x,a.y,f.x),mix(a.z,a.w,f.x),f.y); } float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5); }
      float swept(vec2 p,vec2 c,vec2 e){ vec2 d=p-c; float r=length(d),a=atan(d.y,d.x); return smoothstep(.05,.07,r)*smoothstep(${(sp.swR + .015).toFixed(3)},${sp.swR.toFixed(3)},r)*smoothstep(e.x,e.x+.06,a)*smoothstep(e.y,e.y-.10,a); }
      void main(){ vec2 p=v; float s=max(${sp.sweep.map(([x, y, a, b]) => `swept(p,vec2(${x.toFixed(3)},${y.toFixed(3)}),vec2(${a.toFixed(3)},${b.toFixed(3)}))`).join()}); float o=0.;
        for(int k=0;k<2;k++){ float n=k==0?105.:58.; vec2 q=p*n,i=floor(q),f=fract(q)-.5; float r=h(i+float(k)*19.),born=h(i+7.+float(k)); vec2 j=vec2(h(i+3.),h(i+5.))-.5; float d=length(f-j*.6);
          float keep=mix(step(r,.13),step(r,.14)*smoothstep(born*7.,born*7.+.15,uW),s); o=max(o,keep*smoothstep(.17+.10*r,.02,d)); }
        float edge=(1.-s)*smoothstep(.075,0.,p.y)*.7; float am=mix(uS.x*.62,uS.y*.80,s),cl=0.,th=0.; if(am>.01){ vec2 q=p*vec2(8.,10.)+uS.z; float m=vn(q)*.40+vn(q*2.6)*.30+vn(q*7.)*.18+vn(q*19.)*.12; th=m-(1.-am)+.10*smoothstep(.40,.0,p.y); float gr=vn(p*150.)*.6+vn(p*340.)*.4; cl=smoothstep(.0,.20,th)*mix(smoothstep(.25,.75,gr+th*1.6),1.,smoothstep(.12,.40,th)); th=clamp(th*2.2,0.,1.)*(.55+.9*gr*vn(q*4.)+.35*vn(q*1.4)); } gl_FragColor=vec4(uL*mix(1.,.30+.75*th,cl),max(cl*.93,max(o*.5,edge*.55))); }` });
  { const ws = data.h && data.h.ws, nu = ws ? ws.nu : 28, nv = ws ? ws.nv : 10, P = [], Q = [], I = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const t = lerp(.05, .66, j / nv), x = lerp(-1, 1, i / nu) * lerp(.715, .625, t); if (ws) { const q = ws.P[j * (nu + 1) + i]; P.push(...q); Q.push(-q[0], (.03 + .94 * j / nv) * ws.h); } else { P.push(...WS(x, t, .006)); Q.push(-x, t * .523); } if (i < nu && j < nv) { const a = j * (nu + 1) + i, b = a + nu + 1; I.push(a, a + 1, b, a + 1, b + 1, b); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(Q, 2)); g.setIndex(I); add(g, wsM).renderOrder = 6; }
  car.traverse(o => { o.frustumCulled = false; });
  const wAxis = v3(...sp.wAxis).normalize(), rf = (g, c, px, f, x, y) => { g.fillStyle = c; g.font = `${f} ${px}px "Sofia Sans",Arial`; g.fillText(...x, ...y); };

  return {
    car, body, nav, pine, mirs, M, wsM, lensM, wheelG: wheels, ext: [glassM, stripM, lensM, plateM], plateM, eye: v3(...sp.eye), radioMesh, sp, lid, lamp: sp.lamp, tail: sp.tail, trunk: 0,
    dent(x, y, z, dx, dz, d) { const A = UC.uDn.value, D = UC.uDd.value; let i = A.findIndex(a => a.w > 0 && Math.hypot(a.x - x, a.z - z) < .45); if (i < 0) { i = A.findIndex(a => a.w <= 0); if (i < 0) i = A.reduce((b, a, k) => a.w < A[b].w ? k : b, 0); A[i].set(x, y, z, 0); D[i].set(dx, 0, dz); } A[i].w = Math.min(.24, Math.hypot(A[i].w, d)); UC.uDk.value = 1; this.plates(); },
    fix() { for (const a of UC.uDn.value) a.w = 0; UC.uDk.value = 0; UC.uSnB.value.set(0, 0, 0, .2); wsM.uniforms.uS.value.set(0, 0, 0); this.plates(); },
    plates() { for (const [o, [x, y, z]] of [[pf, sp.plates[0]], [pr, sp.plates[1]]]) { o.position.set(x, y, z); if (o.parent === lid) o.position.sub(lid.position); UC.uDn.value.forEach((a, i) => { if (a.w > 0) { const k = 1 - smooth(0, .8, Math.hypot(x - a.x, (y - a.y) * .8, z - a.z)); o.position.addScaledVector(UC.uDd.value[i], a.w * k); } }); } },
    view(cock) { if (this.ck !== cock) { this.ck = cock; const inn = new Set(Object.values(MI)), out = new Set(Object.values(M)); for (const q of wheels) q.w.visible = !cock; // сначала рисуем то, что ближе к глазу: из салона обивку, снаружи кузов; закрытое ими видеокарта пропустит
        car.traverse(o => { if (!o.isMesh || o.material.transparent) return; const near = o.material === skinM || o.material === slv; if (inn.has(o.material) || near) o.renderOrder = cock ? (near ? -2 : -1) : 2; else if (out.has(o.material)) o.renderOrder = cock ? 2 : 0; }); }
      UC.uCock.value = cock ? 1 : 0; UC.uDash.value = cock ? 1 : .5; for (const [q, k, c] of glow) q.color.copy(c).multiplyScalar(k * .55); },
    lights(on, brake, rev) { sp.lamps(M, lensM, on ? 1 : 0, brake, rev); },
    gauges,
    wipe(ph) { const k = Math.sin(ph * Math.PI) ** 2; wp.forEach((g, i) => { g.quaternion.setFromAxisAngle(wAxis, -sp.wAmp[i] * k); if (sp.lay) sp.lay(g, i, k, data.h.ws); }); },
    camber(f, r) { camberSet(wheels, f, r, sp); },
    wheels(steer, f, r) { wheels.forEach((w, i) => { if (i < 2) w.st.rotation.y = steer; w.w.rotation.x = (i < 2 ? f : r) * WR / sp.WR; }); },
    trunkTick(dt) { if (sp.kind) lid.rotation.x += (this.trunk * 1.35 - lid.rotation.x) * (1 - Math.exp(-dt * 4)); },
    drawNav: D_.drawNav || ((...a) => { navDraw(gN, '#0a1016', ...a); tN.needsUpdate = true; }),
    drawRadio,
    hands(ang, hb, shift, dt) { spin.rotation.z = -ang;
      for (const a of arms) { // руки перехватывают обод, правая ходит к рычагу и ручнику
        const home = a.sx > 0 ? .22 : Math.PI - .22, rel = -ang + a.off; if (Math.abs(rel) > 1.05) a.tgt = ang + Math.sign(rel) * -.55; const gap = a.tgt - a.off; a.off += clamp(gap * Math.min(1, dt * 12), -dt * 9, dt * 9);
        const th = home - ang + a.off; a.lift += (Math.min(1, Math.abs(gap) * 1.4) - a.lift) * Math.min(1, dt * 18); a1.set(Math.cos(th) * RIM, Math.sin(th) * RIM, 0); a1.addScaledVector(a2.set(Math.cos(th), Math.sin(th), 0), a.lift * .030); a1.z -= a.lift * .028; a1.applyMatrix4(col.matrix);
        a.h.quaternion.copy(col.quaternion).multiply(qH.setFromAxisAngle(a3.set(0, 0, 1), th - (a.sx > 0 ? 0 : Math.PI)));
        const want = a.sx < 0 ? Math.max(hb, shift > 0 ? 1 : 0) : 0; a.grip += (want - a.grip) * Math.min(1, dt * 12);
        if (a.grip > .002) { if (hb > 0) a.last = 1; else if (shift > 0) a.last = 0; const g = smooth(0, 1, a.grip); a2.set(...sp.grab[a.last ? 1 : 0]); a1.lerp(a2, g); a1.y += Math.sin(g * Math.PI) * .02; a.h.quaternion.slerp(a.last ? qH.setFromEuler(a.e1 || (a.e1 = new THREE.Euler(1.45, 0, 0))) : qH.setFromEuler(a.e2 || (a.e2 = new THREE.Euler(.55, .35, -.35))), g); }
        // кисть поворачивается вокруг обода так, чтобы запястье смотрело на локоть
        qI.copy(a.h.quaternion).invert(); a4.copy(a.el.lengthSq() ? a.el : a.sh).sub(a1).applyQuaternion(qI); let ph = Math.atan2(a4.x, a4.z) - Math.atan2(a.wl.x, a.wl.z); ph = clamp(Math.atan2(Math.sin(ph), Math.cos(ph)), -.75, .75); a.ph = (a.ph || 0) + (ph - (a.ph || 0)) * Math.min(1, dt * 14); a.h.quaternion.multiply(qH.setFromAxisAngle(YA, a.ph)); a.h.position.copy(a1);
        // локоть: плечо и предплечье постоянной длины
        const wr = a4.copy(a.wl).applyQuaternion(a.h.quaternion).add(a1), L1 = .30, L2 = .275, d = a5.copy(wr).sub(a.sh), D = clamp(d.length(), .08, L1 + L2 - .002); d.normalize(); const c = (L1 * L1 + D * D - L2 * L2) / (2 * D), hh = Math.sqrt(Math.max(0, L1 * L1 - c * c)); a3.set(a.sx * .55, -1, -.15); a3.addScaledVector(d, -a3.dot(d)).normalize(); a.el.copy(a.sh).addScaledVector(d, c).addScaledVector(a3, hh);
        a2.copy(wr).sub(a.el).setLength(.010).add(wr); limb(a.a, a.el, a2); limb(a.u, a.sh, a.el);
      } },
  };
}
