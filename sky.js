// Небо и время суток: солнце, луна, звёзды, облака, северное сияние, цвет дымки и тени от главного света.
// Всё выводится из одного числа S.sky.t (часы от 0 до 24): высота солнца выбирает цвета из таблицы SKEY, остальное — настройки игрока.
'use strict';
const SKY = { dirty: 1, el: -30, day: 0, c: null, at: null, sd: null, ver: '', hold: 0, live: 0, i: -1, dyn: null, bm: new THREE.Matrix4(), up: new THREE.Vector3(0, 1, 0) };
// высота солнца в градусах → цвета: zen верх неба, hor низ, glo сияние вокруг солнца, amb свет от неба, sun прямой свет, cl облака на свету, cd облака в тени
const SKEY = [
  [-14, { zen: [.0085, .0150, .0365], hor: [.0128, .0220, .0465], glo: [.010, .013, .018], amb: [.017, .027, .052], sun: [0, 0, 0], cl: [.030, .040, .062], cd: [.0105, .0155, .0290], nt: 1 }],
  [-7, { zen: [.016, .030, .078], hor: [.075, .070, .120], glo: [.16, .065, .055], amb: [.034, .046, .088], sun: [0, 0, 0], cl: [.095, .070, .100], cd: [.022, .028, .052], nt: 1 }],
  [-2, { zen: [.045, .085, .200], hor: [.300, .200, .220], glo: [.75, .27, .10], amb: [.090, .105, .165], sun: [.30, .10, .03], cl: [.60, .28, .22], cd: [.085, .085, .130], nt: .9 }],
  [3, { zen: [.090, .170, .370], hor: [.440, .340, .330], glo: [1.05, .46, .16], amb: [.170, .185, .250], sun: [1.75, .80, .30], cl: [1.05, .62, .42], cd: [.190, .180, .230], nt: .35 }],
  [10, { zen: [.115, .235, .520], hor: [.480, .540, .640], glo: [.60, .42, .24], amb: [.270, .325, .430], sun: [2.45, 1.75, 1.10], cl: [1.05, .95, .84], cd: [.330, .370, .460], nt: 0 }],
  [38, { zen: [.105, .245, .580], hor: [.500, .640, .820], glo: [.26, .24, .20], amb: [.330, .430, .590], sun: [2.70, 2.42, 2.02], cl: [1.12, 1.13, 1.14], cd: [.470, .540, .650], nt: 0 }],
];
const SKYS = [ // готовые небеса: кнопки в настройках и клавиша U
  ['Ночь', { t: 22, cl: 35, st: 100, au: 25, auc: 0, mo: 100, fog: 100, tint: 0 }], ['Рассвет', { t: 7.6, cl: 50, st: 100, au: 25, auc: 0, mo: 100, fog: 110, tint: 1 }], ['День', { t: 12, cl: 35, st: 100, au: 25, auc: 0, mo: 100, fog: 70, tint: 0 }],
  ['Закат', { t: 17.5, cl: 55, st: 100, au: 25, auc: 0, mo: 100, fog: 90, tint: 0 }], ['Сияние', { t: 0.5, cl: 8, st: 150, au: 170, auc: 0, mo: 70, fog: 60, tint: 0 }], ['Метель', { t: 14, cl: 100, st: 0, au: 0, auc: 0, mo: 100, fog: 230, tint: 0 }],
];
const STINT = [[1, 1, 1], [1.22, .88, 1.02], [1.08, .82, 1.30], [.78, 1.10, 1.10], [1.35, .80, .70]]; // оттенок неба: обычный, розовый, фиолетовый, бирюзовый, красный
const SAUR = [[[.05, .60, .30], [.30, .10, .55]], [[.70, .12, .42], [.35, .10, .70]], [[.08, .42, .75], [.10, .12, .70]], [[.75, .10, .08], [.75, .40, .06]]]; // сияние: низ и верх
Object.assign(U, { uZen: { value: new THREE.Vector3() }, uHor: { value: new THREE.Vector3() }, uGlo: { value: new THREE.Vector3() }, uCl: { value: new THREE.Vector3() }, uCd: { value: new THREE.Vector3() }, uSunP: { value: new THREE.Vector3(0, -1, 0) }, uMoon: { value: new THREE.Vector4(-.42, .40, .81, 1) }, uSk: { value: new THREE.Vector4(.4, 1, 1, 0) }, uAu1: { value: new THREE.Vector3() }, uAu2: { value: new THREE.Vector3() } }); // uSk: облака, звёзды, луна, ветер облаков

function skyMat() {
  return mat('varying vec3 vP; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=(projectionMatrix*viewMatrix*w).xyww; }', /* glsl */`
    varying vec3 vP; uniform sampler2D uNoise; uniform vec3 uZen,uHor,uGlo,uCl,uCd,uSunP,uAu1,uAu2; uniform vec4 uMoon,uSk; uniform float uCity;
    float h1(float x){ return fract(sin(x*91.345)*47453.53); }
    float h3(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
    float cld(vec2 q){ return textureLod(uNoise,q*.105+vec2(uSk.w,uSk.w*.4),0.).r*.62+textureLod(uNoise,q*.33-vec2(uSk.w*.7,-uSk.w),0.).r*.27+textureLod(uNoise,q*.97+uSk.w,0.).r*.11; }
    void main(){ vec3 d=normalize(vP-cameraPosition); float a=atan(d.x,d.z)/6.2832,y=max(d.y,0.),j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));
      float ms=max(dot(d,uSunP),0.),up=clamp(1.-exp(-y*3.4),0.,1.); vec3 hz=hzn(d);
      vec3 sky=mix(uHor,uZen,up)+uGlo*(pow(ms,5.)*.32*exp(-y*2.6)+pow(ms,48.)*.42); 
      // звёзды: по одной на ячейку, разной яркости и цвета, гуще вдоль Млечного Пути
      float cov=uSk.x,lo=mix(.70,.22,sqrt(cov)),cl=0.,lit=.5; vec2 q=d.xz/(y+.16);
      if(cov>.01&&d.y>.004){ float n=cld(q); cl=smoothstep(lo,lo+.15,n)*smoothstep(.006,.13,d.y); vec2 sd=normalize(uSunD.xz+1e-3)*.30; lit=clamp(.60+(n-cld(q+sd))*3.0+.12*(1.-cl),0.,1.); }
      if(uSk.y>.003&&d.y>.02&&cl<.97){ float mw=dot(d,normalize(vec3(.72,.42,-.55))),band=exp(-mw*mw*16.)*(.35+.9*textureLod(uNoise,d.xy*.9+d.z*.4,0.).r); sky+=vec3(.020,.024,.038)*band*uSk.y*smoothstep(.05,.4,d.y)*(1.-cl);
        for(int k=0;k<2;k++){ float sc=k==0?95.:190.; vec3 p=d*sc,c=floor(p),f=fract(p)-.5; float r=h3(c+float(k)*17.); if(r>(k==0?.945:.900)-band*.07){ vec3 o=(vec3(h3(c+3.1),h3(c+7.7),h3(c+11.3))-.5)*.5; float l=length(f-o),b=h3(c+5.5); b*=b*b; float tw=.75+.25*sin(uTime*(2.+4.*b)+r*900.); sky+=mix(vec3(1.,.80,.62),vec3(.70,.84,1.),h3(c+1.9))*smoothstep(k==0?.21:.30,.0,l)*(k==0?.35+2.6*b:.16+.45*b)*tw*uSk.y*smoothstep(.03,.25,d.y)*(1.-cl); } } }
      // северное сияние: лучи, набранные по высоте
      if(uAu1.g+uAu1.r>.002&&d.y>.04&&cl<.97){ vec3 s=vec3(0.); float N=uSO.w<.5?8.:16.; for(int i=0;i<16;i++){ if(float(i)>=N) break; float h=(float(i)+j)/N; vec2 p=d.xz/(d.y+.10)*(1.+h*.55); float w=textureLod(uNoise,p*.030+vec2(uTime*.0011,.3),0.).r,r=1.-abs(2.*textureLod(uNoise,p*.055+vec2(w*.5,uTime*.0017),0.).r-1.); r=pow(r,9.)*smoothstep(.30,.62,w); s+=mix(uAu1,uAu2,smoothstep(.05,.9,h))*r*exp(-h*2.2)*(.75+.5*textureLod(uNoise,p*.55,0.).r); } sky+=s*(1.386/N)*smoothstep(.04,.22,d.y)*(1.-cl*.85); }
      // луна: моря, тёмный край и ореол
      if(uMoon.w>.001&&uSk.z>.01){ float m=dot(d,uMoon.xyz),R=.0265*uSk.z,an=sqrt(max(2.*(1.-m),0.))/R; vec3 mc=vec3(.80,.88,1.); sky+=mc*uMoon.w*(.040*exp(-an*.10)+.014*exp(-an*.022))*(1.-cl*.3); if(an<1.04){ vec3 X=normalize(cross(uMoon.xyz,vec3(0.,1.,0.))),Y=cross(X,uMoon.xyz); vec2 u=vec2(dot(d,X),dot(d,Y))/R; float mr=min(an,1.),sea=textureLod(uNoise,u*.11+.37,0.).r*.7+textureLod(uNoise,u*.36,0.).r*.3; sky=mix(sky,mc*(.16+.62*smoothstep(.30,.66,sea))*(.45+.55*sqrt(1.-mr*mr))*uMoon.w+sky*.4,smoothstep(1.03,.97,an)*(1.-cl*.75)); } }
      // солнце
      if(uSunP.y>-.06){ float an=sqrt(max(2.*(1.-dot(d,uSunP)),0.)); sky+=(uSunC+uGlo)*(smoothstep(.026,.019,an)*7.+exp(-an*26.)*.55)*(1.-cl*.93); }
      vec3 cc=mix(uCd,uCl,lit*lit*(3.-2.*lit)); cc+=uGlo*pow(ms,7.)*(1.-cl*.55)*.9; sky=mix(sky,cc,cl*(.90-.25*(1.-up)));
      sky=mix(hz,sky,smoothstep(.0,.13,d.y));
      // дальний лес двумя грядами, тонет в дымке
      float r1=.045+.035*texture2D(uNoise,vec2(a*3.,.3)).r+.012*texture2D(uNoise,vec2(a*31.,.6)).r,r2=.075+.055*texture2D(uNoise,vec2(a*2.+.4,.8)).r+.010*texture2D(uNoise,vec2(a*19.,.1)).r,e=.0035;
      vec3 wd=uAmbC*vec3(.10,.13,.13); sky=mix(sky,mix(wd,hz,clamp(.80+.08*uFogK,0.,.97)),smoothstep(r2+e,r2-e,d.y)); if(uCity>.5){ for(int k=0;k<2;k++){ float N=k==0?150.:96.,x=(a+.5)*N+float(k)*.37,c=floor(x),f=fract(x),hh=(k==0?.050:.030)+.075*h1(c+float(k)*40.)*h1(c*1.7+3.)+(h1(c*3.1)>.93?.05:0.),in_=step(f,.90)*smoothstep(hh+.0015,hh-.0015,d.y); vec3 b=mix(wd*.6,hz,clamp((k==0?.72:.50)+.10*uFogK,0.,.95)); vec2 g=vec2(f*7.,d.y*210.),gi=floor(g),gf=fract(g); float r=h1(gi.x+gi.y*13.+c*7.); b+=(r>.9?vec3(.75,.85,1.):vec3(1.,.62,.28))*step(.62,r)*smoothstep(.5,.30,abs(gf.x-.5))*smoothstep(.5,.30,abs(gf.y-.5))*(k==0?.08:.13)*uNt*step(f,.86); sky=mix(sky,b,in_); } } // высотки на горизонте
      else sky=mix(sky,mix(wd,hz,clamp(.60+.14*uFogK,0.,.95)),smoothstep(r1+e,r1-e,d.y));
      gl_FragColor=vec4(uInline>.5?sky+halo(cameraPosition,d,400.):sky,1.); }`, {}, { side: THREE.BackSide, depthWrite: false });
}

function skyPal(e) { let i = 0; while (i < SKEY.length - 2 && e > SKEY[i + 1][0]) i++; const [a, A] = SKEY[i], [b, B] = SKEY[i + 1], k = smooth(0, 1, (e - a) / (b - a)), o = {}; for (const n in A) o[n] = Array.isArray(A[n]) ? A[n].map((v, j) => lerp(v, B[n][j], k)) : lerp(A[n], B[n], k); return o; }
const skyDir = (el, az, o) => o.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
function skySet() { // из настроек в uniform-ы
  const s = S.sky, t = ((s.t % 24) + 24) % 24, D = Math.PI / 180, el = t >= 7 && t <= 18 ? 38 * Math.sin((t - 7) / 11 * Math.PI) : -32 * Math.sin(((t < 7 ? t + 24 : t) - 18) / 13 * Math.PI), tn = t < 12 ? t + 24 : t; SKY.el = el;
  const p = skyPal(el), T = STINT[s.tint] || STINT[0], cl = s.cl / 100, gray = smooth(.62, 1, cl), day = smooth(-6, 8, el), f = s.fog / 100; SKY.day = day; const set = (n, c, k = 1) => U[n].value.set(c[0] * k, c[1] * k, c[2] * k), mixG = (c, k) => { const L = c[0] * .25 + c[1] * .65 + c[2] * .1; return c.map((v, i) => lerp(v, L * [.94, 1, 1.09][i], k)); };
  const zen = mixG(p.zen.map((v, i) => v * T[i]), gray * .85).map((v, i) => lerp(v, p.cd[i], gray * .7)), hor = mixG(p.hor.map((v, i) => v * T[i]), gray * .8), glo = p.glo.map((v, i) => v * lerp(1, T[i], .5) * (1 - gray * .9)); set('uZen', zen); set('uHor', hor); set('uGlo', glo); set('uCl', mixG(p.cl.map((v, i) => v * lerp(1, T[i], .6)), gray * .8), 1 - gray * .30); set('uCd', mixG(p.cd.map((v, i) => v * lerp(1, T[i], .6)), gray * .8), 1 + gray * .25);
  // дымка: ночью такая же, как была всегда, днём подхватывает цвет горизонта
  const nf = [.0085, .0145, .030].map((v, i) => v * T[i]); set('uFogC', nf.map((v, i) => lerp(v, hor[i] * .96, smooth(-13, -5, el)))); set('uFogG', glo, .55); U.uFogK.value = f * lerp(1, .82, day) * (1 + gray * .5); set('uAmbC', mixG(p.amb.map((v, i) => v * lerp(1, T[i], .5)), gray * .6), 1 + gray * .12);
  const N = [.017, .027, .052]; set('uAmbI', N.map((v, i) => v + U.uAmbC.value.getComponent(i) * .55 * day)); U.uNt.value = p.nt;
  // главный свет: солнце, а ночью луна
  skyDir(el * D, .35 + (17.5 - t) * .2618, U.uSunP.value); const mx = clamp((tn - 17) / 15, 0, 1), me = 10 + 16 * Math.sin(mx * Math.PI), mk = smooth(-5, -11, el); { const M = U.uMoon.value, q = skyDir(me * D, -.478 + (22 - tn) * .10, v3()); M.set(q.x, q.y, q.z, mk); }
  if (el > -4) { U.uSunD.value.copy(U.uSunP.value); if (U.uSunD.value.y < .07) { U.uSunD.value.y = .07; U.uSunD.value.normalize(); } set('uSunC', p.sun, (1 - gray * .97) * (1 - cl * .22)); } else { const M = U.uMoon.value; U.uSunD.value.set(M.x, M.y, M.z).normalize(); set('uSunC', [.030, .040, .062], mk * Math.min(1.4, s.mo / 100) * (1 - cl * .55)); }
  U.uSk.value.x = cl; U.uSk.value.y = s.st / 100 * smooth(-3, -11, el); U.uSk.value.z = s.mo / 100; const A = SAUR[s.auc] || SAUR[0], ak = s.au / 100 * smooth(-5, -12, el); set('uAu1', A[0], ak); set('uAu2', A[1], ak);
  const lum = c => c.x * .25 + c.y * .65 + c.z * .10; SKY.lum = lum(U.uSunC.value) * Math.max(.18, U.uSunD.value.y) * .62 + Math.max(0, lum(U.uAmbC.value) - .029) * 1.25; UC.uDay.value = day;
}
function skyTick(dt) {
  const s = S.sky; if (s.run === 9) { const d = new Date(), t = d.getHours() + d.getMinutes() / 60; if (Math.abs(t - s.t) > .01) { s.t = t; SKY.dirty = 1; } } else if (s.run > 0 && dt > 0) { s.t = (s.t + dt / 60 * 24 / s.run) % 24; SKY.dirty = 1; }
  U.uSk.value.w = U.uTime.value * .00045; if (SKY.dirty) { SKY.dirty = 0; skySet(); document.body.classList.toggle('day', SKY.day > .5); }
}
function skyNext() { const s = S.sky; let i = SKYS.findIndex(q => Object.keys(q[1]).every(k => s[k] === q[1][k])); if (i < 0) i = SKY.i; skyPick((i + 1) % SKYS.length); toast(`Небо: ${SKYS[SKY.i][0].toLowerCase()}`); }
function skyPick(i) { SKY.i = i; Object.assign(S.sky, SKYS[i][1], { run: 0 }); SKY.dirty = 1; G.cut = 1; save(); if (tab === 'sky' && $('panel').classList.contains('on')) draw(); }
const skyClock = t => { const m = Math.round(t * 60) % 1440; return `${m / 60 | 0}:${String(m % 60).padStart(2, '0')}`; };

// ---------- Тени от солнца и луны ----------
// Лес почти не двигается, поэтому его карта теней снимается заново, только когда камера отъехала, свет повернулся или подгрузился лес.
const SHW = 62; // половина стороны карты леса в метрах
function skyShadowInit() {
  const mk = n => new THREE.WebGLRenderTarget(n, n, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: new THREE.DepthTexture(n, n, THREE.UnsignedIntType) }); SKY.mk = mk; SKY.sc = new THREE.Scene(); SKY.cam = new THREE.OrthographicCamera(-SHW, SHW, SHW, -SHW, 1, 260); SKY.dc = new THREE.OrthographicCamera(-9, 9, 9, -9, 1, 60); SKY.at = v3(1e9, 0, 0); SKY.sd = v3();
  for (const c of world.chunks) SKY.sc.add(c.sb); SKY.pg = new THREE.Group(); for (const p of world.poles) { const m = new THREE.Mesh(p.children[0].geometry, world.mSurfS); m.frustumCulled = false; m.src = p; m.matrixAutoUpdate = false; SKY.pg.add(m); } SKY.sc.add(SKY.pg);
  SKY.props = new THREE.Group(); SKY.props.matrixAutoUpdate = false; for (const o of world.props.GS.children) { const m = new THREE.InstancedMesh(o.geometry, world.mSurfS, 64); m.instanceMatrix = o.instanceMatrix; m.src = o; m.frustumCulled = false; SKY.props.add(m); } SKY.sc.add(SKY.props);
}
function skyShadow() {
  const lod = world.lod === undefined ? 2 : world.lod, L = U.uSunC.value, O = U.uSO.value; if (L.y < 1e-3 || !lod && SKY.day < .02) { O.x = 0; /* на плавной графике тени луны не считаем: их почти не видно */ U.uDO.value.x = 0; return; } if (!SKY.sc) skyShadowInit();
  const N = lod === 2 ? 2048 : lod === 1 ? 1536 : 1024; if (!SKY.rt || SKY.rt.width !== N) { if (SKY.rt) { SKY.rt.depthTexture.dispose(); SKY.rt.dispose(); } SKY.rt = SKY.mk(N); SKY.at.x = 1e9; } O.y = N; O.z = .55; O.w = lod === 2 ? 1 : 0;
  const cc = Math.floor(car.s / CH), V = tmp.set(0, 0, -1).applyQuaternion(cam.quaternion); V.y = 0; V.normalize(); const cx = cam.position.x + V.x * 24, cz = cam.position.z + V.z * 24; let ver = N + ':' + world.seed; for (const c of world.chunks) if (c.ready && Math.abs(c.idx - cc) < 3) ver += ',' + c.idx + '.' + (c.ver || 0); const moving = world.props.list.some(b => b.act > 0);
  if (SKY.ver !== ver || Math.hypot(cx - SKY.at.x, cz - SKY.at.z) > 15 || SKY.sd.dot(U.uSunD.value) < .99999 || moving && !(++SKY.hold % 4)) {
    SKY.ver = ver; SKY.at.set(cx, cam.position.y, cz); SKY.sd.copy(U.uSunD.value); const c = SKY.cam; c.position.copy(SKY.at).addScaledVector(SKY.sd, 150); c.up.set(0, 1, 0); c.lookAt(SKY.at); c.updateMatrixWorld(); // край карты стоит на сетке, чтобы тени не дрожали
    { const k = 2 * SHW / N, i = c.matrixWorldInverse, p = tmp2.set(0, 0, 0).applyMatrix4(i), X = tmp.setFromMatrixColumn(c.matrixWorld, 0), sx = p.x - Math.round(p.x / k) * k; c.position.addScaledVector(X, sx); const Y = tmp.setFromMatrixColumn(c.matrixWorld, 1), sy = p.y - Math.round(p.y / k) * k; c.position.addScaledVector(Y, sy); c.updateMatrixWorld(); }
    U.uSVP.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); for (const q of world.chunks) { q.sb.visible = !!q.ready && Math.abs(q.idx - cc) < 3; q.sb.position.copy(q.g.position); const h = q.sb.children[2]; h.visible = q.house.visible; h.position.copy(q.house.position); h.rotation.copy(q.house.rotation); h.frustumCulled = false; }
    for (const m of SKY.pg.children) { m.matrix.copy(m.src.matrixWorld); } SKY.props.matrix.copy(world.props.GS.matrix); for (const m of SKY.props.children) m.count = m.src.count; SKY.sc.updateMatrixWorld(true); U.uSH.value = null; U.uDH.value = null; O.x = 0; R.setRenderTarget(SKY.rt); R.clear(); R.render(SKY.sc, c); SKY.shots = (SKY.shots || 0) + 1; }
  U.uSH.value = SKY.rt.depthTexture; O.x = 1; skyDyn(lod);
}
// Живые тени: люди целиком, машины и мопеды простым силуэтом. Маленькая чёткая карта вокруг игрока
function skyProxy(kind) { // силуэт для тени: сотня треугольников вместо сотен тысяч
  const P = [], box = (w, h, d, x, y, z, rx = 0) => P.push([new THREE.BoxGeometry(w, h, d), '#fff', 0, M4(x, y, z, rx)]), wheel = (r, w, x, z) => P.push([new THREE.CylinderGeometry(r, r, w, 14).rotateZ(Math.PI / 2), '#fff', 0, M4(x, r, z)]);
  const hull = (pts, w0, w1) => { const n = pts.length, v = [], ix = [], y0 = Math.min(...pts.map(p => p[1])), y1 = Math.max(...pts.map(p => p[1])); for (const s of [-1, 1]) for (const [z, y] of pts) v.push(s * lerp(w0, w1, (y - y0) / (y1 - y0)), y, z); for (let i = 1; i < n - 1; i++) ix.push(0, i, i + 1, n, n + i + 1, n + i); for (let i = 0; i < n; i++) { const j = (i + 1) % n; ix.push(i, n + i, j, j, n + i, n + j); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix); g.computeVertexNormals(); P.push([g, '#fff', 0]); };
  if (kind === 1) { wheel(.24, .09, 0, MOTO.base); wheel(.24, .10, 0, -MOTO.base); box(.26, .20, .62, 0, .74, -.42); box(.24, .28, .46, 0, .42, -.05); box(.30, .52, .16, 0, .66, .36, -.35); box(.62, .05, .06, 0, 1.03, .22); }
  else if (kind) { hull([[-2.62, .30], [-2.64, .85], [-1.85, .96], [.86, .93], [1.9, .80], [2.30, .55], [2.32, .30]], .90, .82); hull([[-1.80, .95], [-1.15, 1.36], [.20, 1.38], [.88, .92]], .78, .60); for (const x of [-.78, .78]) for (const z of [BMW.FA, BMW.RA]) wheel(BMW.WR, .23, x, z); for (const x of [-.93, .93]) box(.17, .13, .10, x, .97, .62); }
  else { hull([[-2.06, .30], [-2.08, .80], [-1.25, .89], [.76, .91], [1.94, .76], [2.02, .34]], .77, .73); hull([[-1.34, .88], [-.98, 1.35], [.30, 1.38], [.78, .90]], .70, .55); for (const x of [-.69, .69]) for (const z of [FA, RA]) wheel(WR, .17, x, z); for (const x of [-.88, .88]) box(.16, .11, .07, x, .98, .50); }
  return merge(P);
}
function skyDyn(lod) {
  const D = U.uDO.value, cock = G.cam === 0 && !FT.on && G.mode === 'drive'; D.x = 0; if (lod === 0) return; const f = footPose(), near = (x, z) => Math.hypot(x - f.x, z - f.z) < 15, men = [FT.on && FT.me, ...[...NET.all.values()].map(o => o.m)].filter(m => m && m.g && near(m.x, m.z));
  if (!SKY.drt) { SKY.drt = SKY.mk(1024); SKY.ds = new THREE.Scene(); SKY.px = [0, 1, 2].map(k => { const m = new THREE.InstancedMesh(skyProxy(k), world.mSurfS, 9); m.frustumCulled = false; SKY.ds.add(m); return m; }); SKY.bx = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), world.mSurfS, 12); SKY.bx.frustumCulled = false; SKY.ds.add(SKY.bx); }
  const n = [0, 0, 0], put = (c, k) => SKY.px[k].setMatrixAt(n[k]++, c.matrixWorld); put(view.car, car.kind); for (const o of [...NET.all.values(), ...trCars()]) if (o.v && near(o.x, o.z) && n[o.v.kind] < 9) put(o.v.car, o.v.kind); { let i = 0; for (const o of trSolid()) if (o.box && i < 12 && Math.hypot(o.x - f.x, o.z - f.z) < 20) SKY.bx.setMatrixAt(i++, SKY.bm.compose(tmp2.set(o.x, o.v.car.position.y + .45 + o.box[2] / 2, o.z), q1.setFromAxisAngle(SKY.up, o.h), tmp.set(o.box[0] * 2, o.box[2] - .5, o.box[1] * 2))); SKY.bx.count = i; SKY.bx.instanceMatrix.needsUpdate = true; } SKY.px.forEach((m, k) => { m.count = n[k]; m.instanceMatrix.needsUpdate = true; });
  const h = FT.on ? 9 : 8, c = SKY.dc, y = FT.on ? FT.me.y : view.car.position.y; if (c.top !== h) { c.left = c.bottom = -h; c.right = c.top = h; c.updateProjectionMatrix(); }
  tmp2.set(f.x, y + .6, f.z); c.position.copy(tmp2).addScaledVector(U.uSunD.value, 30); c.up.set(0, 1, 0); c.lookAt(tmp2); c.updateMatrixWorld(); U.uDVP.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); U.uDH.value = null; R.setRenderTarget(SKY.drt); R.clear(); R.render(SKY.ds, c); for (const m of men) skyMan(m.g, c); const r = car.moto && view.rig && !FT.on ? view : null; if (r) skyMan({ v: r }, c); for (const o of NET.all.values()) if (o.v && o.v.moto && o.v.rig && !(o.n.ft) && near(o.x, o.z)) skyMan({ v: o.v }, c);
  U.uDH.value = SKY.drt.depthTexture; D.x = 1;
}
function skyMan({ v }, c) { // человек с костями: те же сетки, но пишем только глубину
  const L = v.casts || (v.casts = v.rig.skin.map(m => { const q = m.material.src || m.material, o = new THREE.Mesh(m.geometry, new THREE.ShaderMaterial({ uniforms: m.material.uniforms, vertexShader: q.vertexShader, fragmentShader: 'void main(){ gl_FragColor=vec4(1.); }', colorWrite: false, side: THREE.DoubleSide })); o.frustumCulled = false; o.matrixAutoUpdate = false; o.src = m; const s = new THREE.Scene(); s.matrixWorldAutoUpdate = false; s.add(o); return [s, o]; })); for (const [s, o] of L) { o.matrixWorld.copy(o.src.matrixWorld); R.render(s, c); } }
