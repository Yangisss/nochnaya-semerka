// Мир: дорога, лес, фонари, снег, снежная пыль. Весь свет мира считается своими шейдерами.
'use strict';
const NL = 9;            // сколько фонарей одновременно светит
const LAMP_STEP = 48;    // метров между фонарями
const STEP = 2;          // шаг точек дороги
const CH = 64;           // длина куска дороги
const ROAD = 4.6;        // полуширина дороги
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const fetchTry = async (u, n = 3) => { for (let i = 1; ; i++) try { const r = await fetch(u); if (!r.ok) throw Error(u + ' ' + r.status); return r; } catch (e) { if (i >= n) throw e; await new Promise(k => setTimeout(k, 500 * i)); } }; // сеть моргнула: пробуем ещё
const warm = (o, c, s) => R.compileAsync(o, c, s).catch(e => console.warn('шейдеры', e)); // шейдеры собираются в фоне: если собрать их посреди кадра, вкладка замирает на секунды, а у браузера может упасть видеопроцесс
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function rng(seed) {
  return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------- Общие uniform-ы и функции света ----------
const U = {
  uLP: { value: Array.from({ length: NL }, () => new THREE.Vector4(0, -999, 0, 0)) },
  uLC: { value: Array.from({ length: NL }, () => new THREE.Vector3()) },
  uHP: { value: new THREE.Vector3() }, uHF: { value: new THREE.Vector3(0, 0, 1) },
  uHL: { value: new THREE.Vector3(1, 0, 0) }, uHU: { value: new THREE.Vector3(0, 1, 0) },
  uHI: { value: 1 }, uHB: { value: 0 },
  uCity: { value: 0 }, uLampC: { value: new THREE.Vector3(1, 1, 1) }, uTP: { value: new THREE.Vector3() }, uTI: { value: 0 },
  uInline: { value: 0 }, uTime: { value: 0 }, uNoise: { value: null }, uSnow: { value: null }, uHS: { value: null }, uHVP: { value: new THREE.Matrix4() }, uHSo: { value: 0 }, uL0: { value: 0 },
  uSee: { value: new THREE.Vector4(0, 0, 0, 0) }, uCarInv: { value: new THREE.Matrix4() }, uMo: { value: 0 }, uDepth: { value: null },
  // небо и главный свет (солнце или луна): значения ставит sky.js
  uSunD: { value: new THREE.Vector3(-.42, .40, .81).normalize() }, uSunC: { value: new THREE.Vector3() }, uAmbC: { value: new THREE.Vector3(.017, .027, .052) }, uAmbI: { value: new THREE.Vector3(.017, .027, .052) }, uFogC: { value: new THREE.Vector3(.0085, .0145, .030) }, uFogG: { value: new THREE.Vector3() }, uFogK: { value: 1 }, uNt: { value: 1 },
  uSH: { value: null }, uSVP: { value: new THREE.Matrix4() }, uSO: { value: new THREE.Vector4(0, 2048, .6, 0) }, uDH: { value: null }, uDVP: { value: new THREE.Matrix4() }, uDO: { value: new THREE.Vector4(0, 1024, 0, 0) }, uMen: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, -99, 0, 0)) }, uMenN: { value: 0 },
  uScr: { value: new THREE.Vector3(1, 1, 0) }, // z: 1 = сверять частицы с глубиной мира
};
const LIGHT = /* glsl */`
uniform vec4 uLP[${NL}]; uniform vec3 uLC[${NL}];
uniform vec3 uHP,uHF,uHL,uHU,uTP; uniform float uHI,uHB,uTI,uInline,uTime;
uniform vec3 uSunD,uSunC,uAmbC,uAmbI,uFogC,uFogG; uniform float uFogK,uNt;
#define AMB uAmbC
#define AMI uAmbI
// тень от солнца или луны: uSH — лес, столбики, фонари (снимок обновляется редко), uDH — люди и машины рядом (каждый кадр)
uniform highp sampler2D uSH,uDH; uniform mat4 uSVP,uDVP; uniform vec4 uSO,uDO; // x: есть ли, y: сторона карты, z: сколько света вдали
float pcf(highp sampler2D t,vec2 u,float N,float z){ vec2 q=u*N-.5; ivec2 b=ivec2(floor(q)); vec2 f=q-vec2(b); float s=0.,k=0.;
  if(uSO.w<.5){ for(int y=0;y<2;y++) for(int x=0;x<2;x++) s+=step(z,texelFetch(t,b+ivec2(x,y),0).r)*(x==0?1.-f.x:f.x)*(y==0?1.-f.y:f.y); return s; }
  for(int y=-1;y<=2;y++) for(int x=-1;x<=2;x++){ vec2 g=max(vec2(0.),1.6-abs(vec2(x,y)-f)); s+=step(z,texelFetch(t,b+ivec2(x,y),0).r)*g.x*g.y; k+=g.x*g.y; } return s/k; } // мягкий край; uSO.w — качество
float sunS(vec3 p,float bias){ if(uSO.x<.5) return 1.; float s=1.; vec3 u=(uSVP*vec4(p,1.)).xyz*.5+.5; vec2 e=abs(u.xy-.5); float k=smoothstep(.41,.495,max(e.x,e.y));
  if(k<1.&&u.z<1.) s=pcf(uSH,u.xy,uSO.y,u.z-bias); s=mix(s,uSO.z,k);
  if(uDO.x>.5){ vec3 d=(uDVP*vec4(p,1.)).xyz*.5+.5; vec2 g=abs(d.xy-.5); if(max(g.x,g.y)<.492&&d.z<1.) s*=pcf(uDH,d.xy,uDO.y,d.z-.0012); } return s; }
vec3 sun(vec3 p,vec3 n,float w,float bias){ float k=clamp((dot(n,uSunD)+w)/(1.+w),0.,1.); return k<=0.||uSunC.g<1e-4?vec3(0.):uSunC*k*sunS(p,bias); }
vec3 lamps(vec3 p,vec3 n,float w){
  vec3 c=sun(p,n,w,.0012); if(uNt<.004) return c;
  for(int i=0;i<${NL};i++){
    vec3 L=uLP[i].xyz-p; float d2=dot(L,L),far=1.-d2*8.3e-5; if(far<=0.) continue; vec3 l=L*inversesqrt(d2); // дальше 110 м фонарь уже не виден, не считаем
    float nd=clamp((dot(n,l)+w)/(1.+w),0.,1.);
    c+=uLC[i]*uLP[i].w*far*nd*smoothstep(.02,.7,l.y)/(d2+10.);
  } return c;
}
// тень от фар: глубина ближних елей и столбиков, снятая из точки фар
uniform sampler2D uHS; uniform mat4 uHVP; uniform float uHSo; uniform vec3 uLampC; // uLampC: свой цвет фар
float hsh(vec3 p){ if(uHSo<.5) return 1.; vec4 q=uHVP*vec4(p,1.); if(q.w<1.5) return 1.; vec2 u=q.xy/q.w*.5+.5; if(u.x<.003||u.x>.997||u.y<.004||u.y>.996) return 1.;
  float s=0.; for(int i=0;i<4;i++){ vec2 o=i==0?vec2(.6,.25):i==1?vec2(-.25,.6):i==2?vec2(-.6,-.25):vec2(.25,-.6); float d=textureLod(uHS,u+o*vec2(.0010,.0036),0.).r; s+=step(q.w-176./(110.8-(2.*d-1.)*109.2),.16+q.w*.006); } return s*.25; }
vec3 head(vec3 p,vec3 n,float w){
  vec3 v=p-uHP; float f=dot(v,uHF); if(f<.2) return vec3(0.);
  float h=dot(v,uHL)/f, e=dot(v,uHU)/f;
  float lo=exp(-h*h*2.6)*smoothstep(.035,-.03,e+.12*min(h,0.)*.3)*exp(-e*e*10.);
  float hi=exp(-(h*h*7.+e*e*20.))*1.5*uHB;
  float nd=clamp((dot(n,normalize(uHP-p))+w)/(1.+w),0.,1.);
  float I=(lo+hi)*nd*mix(.42,1.,smoothstep(1.5,11.,f)); if(I<.002) return vec3(0.); return vec3(1.,.80,.50)*uLampC*I*hsh(p)*uHI*3.7/(1.+f*f/260.);
}
// луч фар, видимый в снежной дымке; тень здесь берётся одной пробой, шум убирает сглаживание
float hsh1(vec3 p){ vec4 q=uHVP*vec4(p,1.); if(q.w<1.5) return 1.; vec2 u=q.xy/q.w*.5+.5; if(u.x<.003||u.x>.997||u.y<.004||u.y>.996) return 1.; float d=textureLod(uHS,u,0.).r; return step(q.w-176./(110.8-(2.*d-1.)*109.2),.2+q.w*.006); }
float beam(vec3 ro,vec3 rd,float d,float j){ float L=min(d,46.),s=0.; for(int i=0;i<14;i++){ float a=(float(i)+j)/14.,t=a*a*L,dt=2.*a/14.*L; vec3 p=ro+rd*t,v=p-uHP; float f=dot(v,uHF); if(f<.4) continue; float h=dot(v,uHL)/f,e=dot(v,uHU)/f,b=exp(-h*h*3.2)*smoothstep(.075,-.05,e)*exp(-e*e*9.)+uHB*exp(-(h*h*8.+e*e*22.)); if(b<.01) continue; s+=b*hsh1(p)*dt*exp(-t*.02)/(1.+f*f/120.)*smoothstep(.4,3.,f); } return s*uHI*.042; }
vec3 tail(vec3 p){ vec3 v=p-uTP; float q=dot(v,v); return vec3(1.,.05,.03)*uTI*exp(-q*.10)/(q+1.8); }
vec3 scatter(vec3 ro,vec3 rd,float d){
  vec3 c=vec3(0.);
  for(int i=0;i<${NL};i++){
    vec3 q=ro-uLP[i].xyz; float b=dot(rd,q), s=inversesqrt(max(dot(q,q)-b*b,.12));
    float a=s*(atan((d+b)*s)-atan(b*s));
    c+=uLC[i]*uLP[i].w*a*exp(-length(q)*.013);
  } return c*.0042;
}
vec3 halo(vec3 ro,vec3 rd,float d){ return uNt<.004?vec3(0.):scatter(ro,rd,d)*mix(.62,.40,smoothstep(.0,.35,rd.y)); }
vec3 hzn(vec3 rd){ float m=max(dot(rd,uSunD),0.),m4=m*m*m*m; return uFogC+uFogG*(m4*.35+m4*m4*m4*.45); } // дымка у горизонта: в сторону солнца светлее и теплее
vec3 fogged(vec3 col,vec3 ro,vec3 rd,float d){ return col*exp(-d*.0072*uFogK)+hzn(rd)*(1.-exp(-d*.0085*uFogK))+halo(ro,rd,d); }
uniform sampler2D uDepth; uniform vec3 uScr;
float behind(vec4 fc){ if(uScr.z<.5) return 9.; float d=texture2D(uDepth,fc.xy/uScr.xy).r; return 270./(900.-899.7*d)-1./fc.w; } // сколько метров до мира за частицей
// ветки между камерой и своей машиной тают, чтобы её было видно. uSee: где машина, w: включено ли
uniform vec4 uSee;
bool hides(vec3 p,vec2 fc){ if(uSee.w<.5) return false; vec3 a=uSee.xyz-cameraPosition,b=p-cameraPosition; float t=dot(b,a)/dot(a,a),k=max(smoothstep(1.7,2.6,length(b-a*max(t,0.))),smoothstep(.86,1.,t)); return k<fract(52.98*fract(dot(fc,vec2(.0671,.00584)))); }
vec3 finish(vec3 col,vec3 p){
  if(uInline<.5) return col;
  vec3 v=p-cameraPosition; float d=length(v); return fogged(col,cameraPosition,v/d,d);
}
`;
const mat = (vs, fs, extra = {}, opt = {}) => new THREE.ShaderMaterial(Object.assign({
  uniforms: Object.assign({}, U, extra), vertexShader: vs, fragmentShader: LIGHT + fs }, opt));

function makeNoise() {
  const N = 256, r = rng(7), f = new Float32Array(N * N);
  let amp = 1;
  for (let c = 4; c <= 128; c *= 2, amp *= .55) {
    const g = Array.from({ length: c * c }, r);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = x / N * c, v = y / N * c, i = u | 0, j = v | 0;
      const a = smooth(0, 1, u - i), b = smooth(0, 1, v - j), G = (p, q) => g[(q % c) * c + p % c];
      f[y * N + x] += amp * lerp(lerp(G(i, j), G(i + 1, j), a), lerp(G(i, j + 1), G(i + 1, j + 1), a), b);
    }
  }
  let lo = 1e9, hi = -1e9; for (const v of f) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  const d = new Uint8Array(N * N * 4), at = (x, y) => (f[((y + N) % N) * N + (x + N) % N] - lo) / (hi - lo);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const o = (y * N + x) * 4;
    d[o] = at(x, y) * 255;
    d[o + 1] = clamp(128 + (at(x + 1, y) - at(x - 1, y)) * 900, 0, 255);
    d[o + 2] = clamp(128 + (at(x, y + 1) - at(x, y - 1)) * 900, 0, 255);
    d[o + 3] = r() * 255;
  }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.anisotropy = 16; t.needsUpdate = true; return t;
}

// фактура снега 1024²: мягкие наплывы, крупа и комочки; r — высота, gb — наклон, a — блёстки
function makeSnowTex() {
  const N = 1024, r = rng(41), f = new Float32Array(N * N);
  const oct = (c, amp, sharp) => { const g = new Float32Array(c * c); for (let i = 0; i < g.length; i++) g[i] = r(); const X = new Int32Array(N), F = new Float32Array(N); for (let x = 0; x < N; x++) { const u = x / N * c; X[x] = u | 0; const t = u - X[x]; F[x] = t * t * (3 - 2 * t); }
    for (let y = 0; y < N; y++) { const j = X[y] * c, j2 = (X[y] + 1) % c * c, b = F[y]; for (let x = 0; x < N; x++) { const i = X[x], i2 = (i + 1) % c, a = F[x]; let v = (g[j + i] * (1 - a) + g[j + i2] * a) * (1 - b) + (g[j2 + i] * (1 - a) + g[j2 + i2] * a) * b; if (sharp) v = 1 - Math.abs(v * 2 - 1); f[y * N + x] += v * amp; } } };
  oct(6, 1, 0); oct(13, .7, 0); oct(29, .42, 1); oct(61, .26, 0); oct(127, .17, 1); oct(251, .11, 0); oct(509, .075, 0);
  for (let n = 0; n < 2600; n++) { const x = r() * N | 0, y = r() * N | 0, R = 2 + r() * r() * 13, h = (.10 + r() * .22) * Math.min(1, R / 6), q = Math.ceil(R); for (let j = -q; j <= q; j++) for (let i = -q; i <= q; i++) { const d = (i * i + j * j) / (R * R); if (d < 1) f[((y + j + N) % N) * N + (x + i + N) % N] += h * Math.sqrt(1 - d); } }
  let lo = 1e9, hi = -1e9; for (const v of f) { if (v < lo) lo = v; if (v > hi) hi = v; } const d = new Uint8Array(N * N * 4), k = 1 / (hi - lo);
  for (let y = 0; y < N; y++) { const y0 = y * N, yp = (y + 1) % N * N, ym = (y + N - 1) % N * N; for (let x = 0; x < N; x++) { const o = (y0 + x) * 4, xp = (x + 1) % N, xm = (x + N - 1) % N; d[o] = (f[y0 + x] - lo) * k * 255; d[o + 1] = clamp(128 + (f[y0 + xp] - f[y0 + xm]) * k * 1150, 0, 255); d[o + 2] = clamp(128 + (f[yp + x] - f[ym + x]) * k * 1150, 0, 255); d[o + 3] = r() * 255; } }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 16; t.needsUpdate = true; return t;
}

// ---------- Дорога ----------
// Виды дорог (0 лес, 1 серпантин, 2 поле, 3 город): самая короткая прямая и разброс, радиус и разброс, угол и разброс, высота холмов, скорость трафика. Первая без изменений: по ней едут комнаты
const ROADS = [[30, 190, 48, 150, .45, 1.5, 1, 1], [12, 60, 44, 38, .75, .85, 1.9, .72], [130, 420, 140, 220, .28, .55, .55, 1.2], [70, 210, 46, 90, .40, .60, .22, .85]];
class Road {
  constructor(seed, type = 0) {
    this.type = type; Road.city = type === CITY; this.T = ROADS[type] || ROADS[0]; this.tv = this.T[7]; this.r = rng(seed); this.x = [0]; this.z = [0]; this.h = [0]; this.k = [0];
    this.turns = []; this.len = 0; this.queue(70, 0);
  }
  queue(len, k, ease = 0) {
    const n = Math.round(len / STEP);
    for (let i = 0; i < n; i++) {
      const t = i / n, kk = ease ? k * smooth(0, ease, t) * smooth(1, 1 - ease, t) : 0;
      const j = this.x.length - 1, h = this.h[j] + kk * STEP;
      this.h.push(h); this.k.push(kk);
      this.x.push(this.x[j] + Math.sin(h) * STEP); this.z.push(this.z[j] + Math.cos(h) * STEP);
    }
    this.len = (this.x.length - 1) * STEP;
  }
  ensure(s) {
    while (this.len < s) {
      const r = this.r, h = this.h[this.h.length - 1], T = this.T;
      this.queue(T[0] + r() * r() * T[1], 0);
      // курс держим в пределах ±80°, чтобы дорога не пересекала саму себя
      let dir = Math.abs(h) > .45 ? -Math.sign(h) : (r() < .5 ? -1 : 1);
      const room = 1.4 - h * dir, R = T[2] + r() * r() * T[3];
      const ang = clamp(T[4] + r() * T[5], Math.min(.4, T[4]), room), ease = .3, L = ang * R / (1 - ease);
      this.turns.push({ s: this.len, e: this.len + L, dir, R, ang });
      this.queue(L, dir / R, ease);
    }
  }
  y(s) { return this.T[6] * (2.2 * Math.sin(s * .0061) + 1.3 * Math.sin(s * .0137 + 1) - 1.3 * Math.sin(1)); }
  at(s) { // точка оси и направление
    this.ensure(s + 40); s = Math.max(0, s);
    const i = s / STEP | 0, t = s / STEP - i;
    return { x: lerp(this.x[i], this.x[i + 1], t), z: lerp(this.z[i], this.z[i + 1], t), h: lerp(this.h[i], this.h[i + 1], t), y: this.y(s) };
  }
  pos(s, u) { const p = this.at(s); return { x: p.x + Math.cos(p.h) * u, z: p.z - Math.sin(p.h) * u, y: p.y + Road.prof(u, s), h: p.h }; }
  static prof(u, s) { // поперечный профиль: дорога, бруствер, лесная обочина
    if (Road.city) return cityProf(u, s);
    const a = Math.abs(u), w = Math.sin(s * .31 + (u > 0 ? 0 : 2)) * .5 + Math.sin(s * .117 + u) * .5;
    return smooth(ROAD + .2, ROAD + 2, a) * (.75 + .16 * w) - smooth(ROAD + 2.2, ROAD + 5, a) * (.35 + .1 * w)
      + smooth(9, 40, a) * 2.2 + (a > 8 ? .22 * Math.sin(s * .4 + a * .7) : 0) - .03 * Math.min(1, a / 4) ;
  }
  static tread(u, s) { return Road.prof(u, s) - .34 * smooth(ROAD + .35, ROAD + 1.6, Math.abs(u)); } // докуда проваливаются колёса: снег у обочины рыхлый
  find(x, z, hint) {
    let bi = 0, bd = 1e9; const c = Math.max(0, Math.round(hint / STEP));
    for (let i = Math.max(0, c - 12); i <= Math.min(this.x.length - 1, c + 12); i++) {
      const d = (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2; if (d < bd) { bd = d; bi = i; }
    }
    const h = this.h[bi], dx = x - this.x[bi], dz = z - this.z[bi];
    return { s: Math.max(0, bi * STEP + dx * Math.sin(h) + dz * Math.cos(h)), u: dx * Math.cos(h) - dz * Math.sin(h), h };
  }
  nextTurn(s) { this.ensure(s + 500); return this.turns.find(t => t.e - 12 > s); }
}

// ---------- Текстуры ----------
function canvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t;
}
// Ель: стволик и полторы сотни лап. Каждая лапа — изогнутая карта «вид сверху» и вертикальная «вид сбоку», снятые с модели из Blender (blender/spruce.py)
function spruceMesh(seed) {
  const P = [], T = [], TT = [], BB = [], O = [], I = [], I2 = [], r = rng(seed);
  const grid = (nu, nv, fn) => { const o = P.length / 3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const q = fn(i / nu, j / nv); P.push(...q.p); T.push(...q.uv); TT.push(...q.t); BB.push(...q.b); O.push(q.o); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = o + j * (nu + 1) + i, b = a + nu + 1; I.push(a, a + 1, b, a + 1, b + 1, b); } if (nu < 6) { const a = o, b = o + nu, c = o + nv * (nu + 1), d = c + nu; I2.push(a, b, c, b, d, c); } else I2.push(...I.slice(-nu * nv * 6)); };
  const LV = 25, lean = [(r() - .5) * .03, (r() - .5) * .03]; let ga = r() * 6;
  for (let l = 0; l < LV; l++) {
    const f = l / LV, y = .055 + .90 * Math.pow(f, .93), R = (.232 * Math.pow(1 - y, .92) + .009) * (.84 + .32 * r()), m = f < .55 ? 7 : f < .85 ? 6 : 5;
    for (let k = 0; k < m; k++) {
      ga += 6.2832 / m + (r() - .5) * .5; const a = ga, len = R * (.72 + .5 * r()), dx = Math.cos(a), dz = Math.sin(a), up = lerp(-.16, .75, y * y) + (r() - .5) * .16, dr = lerp(.46, .12, y), yy = y + (r() - .5) * .022, roll = (r() - .5) * .5, fl = r() < .5 ? 1 : -1, ox = lean[0] * y, oz = lean[1] * y;
      const at = t => [dx * len * t + ox, yy + len * (up * t - dr * t * t), dz * len * t + oz], tan = t => { const q = up - 2 * dr * t, n = Math.hypot(1, q); return [dx / n, q / n, dz / n]; };
      // сверху: края лапы опущены
      grid(2, 2, (u, v) => { const c = at(u), w = (v - .5) * 2, hw = len * .3125, t = tan(u), sx = -dz, sz = dx; return { p: [c[0] + sx * hw * w, c[1] - hw * (.36 * w * w - roll * w), c[2] + sz * hw * w], uv: [u, lerp(.375, 1, fl > 0 ? v : 1 - v)], t, b: [sx * fl, (-.72 * w + roll) * fl * .7, sz * fl], o: lerp(.30, 1, u) * lerp(.72, 1, y) }; });
      grid(2, 1, (u, v) => { const c = at(u), t = tan(u), h = (v - .687) * .375 * len * 1.15; return { p: [c[0] - dz * roll * h, c[1] + h, c[2] + dx * roll * h], uv: [u, v * .375], t, b: [0, 1, 0], o: lerp(.28, .95, u) * lerp(.70, 1, y) }; });
    }
  }
  for (let k = 0; k < 3; k++) { const a = k * 1.05, c = Math.cos(a), z = Math.sin(a); grid(1, 1, (u, v) => { const h = (v - .687) * .022; return { p: [lean[0] + c * h, .915 + u * .085, lean[1] + z * h], uv: [u, v * .375], t: [0, 1, 0], b: [c, 0, z], o: 1 }; }); }
  grid(6, 1, (u, v) => { const a = u * 6.2832, R = lerp(.0125, .003, v); return { p: [Math.cos(a) * R + lean[0] * v, v * .94, Math.sin(a) * R + lean[1] * v], uv: [2 + u, v * 14], t: [-Math.sin(a), 0, Math.cos(a)], b: [0, 1, 0], o: .55 }; });
  const g = new THREE.BufferGeometry(); for (const [n, a, k] of [['position', P, 3], ['uv', T, 2], ['aT', TT, 3], ['aB', BB, 3], ['aO', O, 1]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); g.setIndex(I); g.far = new THREE.BufferAttribute(new Uint16Array(I2), 1); return g;
}
const IMP_W = .52; // ширина «фотографии» ели в долях высоты
function spruceShots(R, geos, tex, nrm) { // снимает ели для дальнего леса: цвет и нормали
  const n = geos.length, mk = () => new THREE.WebGLRenderTarget(512 * n, 1024, { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 8 }), out = [mk(), mk()], cam = new THREE.OrthographicCamera(-IMP_W / 2, IMP_W / 2, 1.01, -.01, -2, 2), sc = new THREE.Scene();
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { t: { value: tex }, nm: { value: nrm }, k: { value: 0 } }, vertexShader: 'attribute vec3 aT,aB; attribute float aO; varying vec2 v; varying vec3 T,B; varying float o; void main(){ v=uv; T=aT; B=aB; o=aO; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec2 v; varying vec3 T,B; varying float o; uniform sampler2D t,nm; uniform float k; void main(){ vec4 c=v.x>1.5?vec4(.030,.021,.016,1.):texture2D(t,v); if(c.a<.4) discard; vec3 N=normalize(cross(T,B)); vec3 q=texture2D(nm,v).xyz*2.-1.; if(v.x>1.5) q=vec3(0.,0.,1.); vec3 n=normalize(T*q.x+B*q.y+N*q.z); if(N.y<0.&&v.y>.375) n=-n; if(v.y>.375&&v.x<1.5&&!gl_FrontFacing==(N.z>0.)) {} if(n.z<0.) n.z*=-.5; gl_FragColor=k<.5?vec4(sqrt(c.rgb*o),1.):vec4(normalize(n)*.5+.5,1.); }' });
  const old = R.getRenderTarget(), ac = R.autoClear; R.autoClear = false;
  out.forEach((rt, k) => { m.uniforms.k.value = k; R.setRenderTarget(rt); R.setClearColor(0, 0); R.clear(); geos.forEach((g, i) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; sc.clear(); sc.add(o); rt.viewport.set(i * 512, 0, 512, 1024); R.setRenderTarget(rt); R.render(sc, cam); }); rt.viewport.set(0, 0, 512 * n, 1024); });
  R.setRenderTarget(old); R.autoClear = ac; return out.map(q => q.texture);
}

// Склейка простых тел с цветом вершин (a > 0 = светится)
function merge(parts) {
  const P = [], N = [], C = [];
  for (const [geo, col, em = 0, m] of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo; if (m) g.applyMatrix4(m);
    P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array);
    const c = new THREE.Color(col); for (let i = 0; i < g.attributes.position.count; i++) C.push(c.r, c.g, c.b, em);
  }
  const o = new THREE.BufferGeometry();
  o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  o.setAttribute('aCol', new THREE.Float32BufferAttribute(C, 4)); return o;
}
const M4 = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z);
const lampOf = i => Math.floor((i + 1) / 3) % 2 ? { c: [.62, .80, 1.0], w: 105 } : { c: [1.0, .50, .13], w: 125 };

const SURF_VS = /* glsl */`
attribute vec4 aCol; varying vec3 vP,vN,vO; varying vec4 vC;
void main(){ vO=position; vec4 p=vec4(position,1.); vec3 n=normal;
#ifdef USE_INSTANCING
 p=instanceMatrix*p; n=mat3(instanceMatrix)*n;
#endif
 vec4 w=modelMatrix*p; vP=w.xyz; vN=normalize(mat3(modelMatrix)*n); vC=aCol; gl_Position=projectionMatrix*modelViewMatrix*p; }`;

class World {
  constructor(seed, R, tex) {
    this.R = R; this.tex = tex; this.scene = new THREE.Scene(); this.fx = new THREE.Scene(); this.snowScene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = false; this.fr = new THREE.Frustum(); this.sp = new THREE.Sphere(new THREE.Vector3(), 60); this.pm = new THREE.Matrix4(); this.hn = 0;
    U.uNoise.value = makeNoise(); U.uSnow.value = makeSnowTex(); this.spr = [31, 57, 93].map(spruceMesh); this.shots = spruceShots(R, this.spr, tex.spruce, tex.spruceN);
    this.materials(); this.chunks = [];
    const post = postMake(), birch = [birchMake(5), birchMake(23)]; this.birchG = [birch, [birchMake(5, 1), birchMake(23, 1)]];
    const bb = new THREE.PlaneGeometry(1, 1), inst = (g, n, at) => { const q = new THREE.InstancedBufferGeometry(); q.index = g.index; for (const k in g.attributes) q.setAttribute(k, g.attributes[k]); for (const [k, w] of at) q.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(n * w), w)); q.instanceCount = 0; return q; };
    const lump = new THREE.IcosahedronGeometry(1, 2); { const p = lump.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + .22 * Math.sin(x * 3.1 + y * 2.3) + .14 * Math.sin(z * 5.2 + x * 2.1) + .08 * Math.sin(y * 8 + z * 6); p.setXYZ(i, x * k, y * k * .8, z * k); } } const lumpG = this.weld(lump);
    const gr = new THREE.BufferGeometry(); { const P = [], T = [], I = []; for (let k = 0; k < 3; k++) { const a = k * 1.047, c = Math.cos(a) * .5, z = Math.sin(a) * .5, o = k * 4; P.push(-c, 0, -z, c, 0, z, c, 1, z, -c, 1, -z); T.push(0, 0, 1, 0, 1, 1, 0, 1); I.push(o, o + 1, o + 2, o, o + 2, o + 3); } gr.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); gr.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); gr.setIndex(I); }
    this.houses = housesMake(); const house = this.houses[0];
    for (let i = 0; i < 9; i++) {
      const c = { idx: -1, g: new THREE.Group() };
      const nx = World.XS.length, ns = CH + 1, geo = new THREE.BufferGeometry(), ix = [];
      for (const [n, k] of [['position', 3], ['normal', 3], ['aUS', 2]]) geo.setAttribute(n, new THREE.BufferAttribute(new Float32Array(nx * ns * k), k));
      for (let a = 0; a < ns - 1; a++) for (let b = 0; b < nx - 1; b++) { const o = a * nx + b; ix.push(o, o + nx, o + 1, o + 1, o + nx, o + nx + 1); }
      geo.setIndex(ix);
      c.sh = new THREE.WebGLRenderTarget(512, 384, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); c.mG = this.groundMat(c.sh.texture); c.ground = new THREE.Mesh(geo, c.mG);
      c.near = this.spr.map(g => new THREE.Mesh(inst(g, 60, [['iP', 4], ['iV', 4], ['iR', 4]]), this.mTree)); c.low = c.near.map((m, k) => { const q = new THREE.InstancedBufferGeometry(); q.index = this.spr[k].far; for (const n in m.geometry.attributes) q.setAttribute(n, m.geometry.attributes[n]); q.instanceCount = 0; return new THREE.Mesh(q, this.mTree); }); c.far = new THREE.Mesh(inst(bb, 150, [['iP', 4], ['iV', 4], ['iR', 4]]), this.mFar); c.farN = new THREE.Mesh(inst(bb, 150, [['iP', 4], ['iV', 4], ['iR', 4]]), this.mFar);
      c.lumps = new THREE.Mesh(inst(lumpG, 170, [['iP', 4], ['iR', 4]]), this.mLump); c.grass = new THREE.Mesh(inst(gr, 46, [['iP', 4], ['iR', 4]]), this.mGrass);
      c.posts = new THREE.InstancedMesh(post, this.mSurf, 8);
      c.house = new THREE.Mesh(house, propMat()); c.birch = birch.map(g => { const q = new THREE.InstancedMesh(g, this.mSurf, 34); q.count = 0; return q; });
      for (const m of [c.ground, ...c.near, ...c.low, c.far, c.farN, c.lumps, c.grass, c.posts, c.house, ...c.birch]) { m.frustumCulled = false; c.g.add(m); }
      c.sg = new THREE.Group(); c.sn = [c.far, c.farN].map(m => new THREE.Mesh(m.geometry, this.mTreeS)); c.sb = new THREE.Group(); for (const m of [c.far, c.farN]) { const q = new THREE.Mesh(m.geometry, this.mShB); q.frustumCulled = false; c.sb.add(q); } c.sb.add(new THREE.Mesh(house, this.mSurfS)); c.sb.visible = false; const ps = new THREE.InstancedMesh(post, this.mSurfS, 8); ps.instanceMatrix = c.posts.instanceMatrix; for (const m of [...c.sn, ps]) { m.frustumCulled = false; c.sg.add(m); } c.sg.visible = false;
      this.scene.add(c.g); this.chunks.push(c);
    }
    const poleG = poleMake();
    this.poles = Array.from({ length: NL + 2 }, () => {
      const g = new THREE.Group(); g.add(new THREE.Mesh(poleG, this.mSurf));
      const b = new THREE.Mesh(new THREE.BoxGeometry(.6, .05, .22), new THREE.MeshBasicMaterial()); b.position.set(3, 8.63, 0); g.add(b);
      g.bulb = b; g.traverse(o => o.frustumCulled = false); this.scene.add(g); return g;
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 24, 16), this.mSky); sky.frustumCulled = false; sky.renderOrder = 5; this.sky = sky; this.headInit(); this.scene.add(sky); this.wires = wiresMake(this); this.ox0 = this.oz0 = 0; cityMake(this);
    this.makeTrails(); this.makePuffs(); this.makeSnow(); this.makeProps(post); this.makeClods(); this.makeGrains();
    this.reset(seed);
  }
  weld(g) { const P = g.attributes.position, m = new Map(), v = [], ix = []; for (let i = 0; i < P.count; i++) { const k = [P.getX(i), P.getY(i), P.getZ(i)].map(q => q.toFixed(3)).join(); if (!m.has(k)) { m.set(k, v.length / 3); v.push(P.getX(i), P.getY(i), P.getZ(i)); } ix.push(m.get(k)); } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); q.setIndex(ix); q.computeVertexNormals(); return q; }
  reset(seed, type = 0) {
    this.tc = new Map(); this.lots = new Map(); this.dest = rtNext; rtNext = null;
    this.road = new Road(seed, type); this.seed = seed; U.uCity.value = type === CITY ? 1 : 0; for (const c of this.chunks) { c.idx = -1; c.ready = false; c.city.g.visible = c.city.s1.visible = c.city.s2.visible = type === CITY; }
    this.trail.n = 0; this.trail.geo.attributes.aA.array.fill(0); this.trail.geo.attributes.aA.needsUpdate = true;
    for (const p of this.puffs.list) p.life = 0; for (const p of this.clods.list) p.on = 0; this.clods.at = null; /* иначе комья со старой дороги останутся на экране */ this.grains.life.fill(0); this.props.list.length = 0;
  }
  materials() {
    const common = 'varying vec3 vP,vN; ';
    this.groundMat = sh => mat(/* glsl */`attribute vec2 aUS; varying vec3 vP,vN; varying vec2 vU;
      void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vN=normal; vU=aUS; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      common + /* glsl */`varying vec2 vU; uniform sampler2D uNoise,uSnow,uSh; uniform samplerCube uEnv; uniform mat4 uCarInv; uniform float uL0,uB0,uS0,uEnvO,uMo,uCity;
      float bx(vec3 o,vec3 d,vec3 c,vec3 h){ vec3 a=(c-h-o)/d,b=(c+h-o)/d,mn=min(a,b),mx=max(a,b); float t0=max(max(mn.x,mn.y),mn.z),t1=min(min(mx.x,mx.y),mx.z); return smoothstep(-.05,.35,t1-max(t0,0.)); }
      float carBox(vec3 o,vec3 dd){ if(uMo>1.5){ o/=vec3(1.17,1.02,1.22); dd/=vec3(1.17,1.02,1.22); } return abs(uMo-1.)<.5?max(max(bx(o,dd,vec3(0.,.48,-.02),vec3(.15,.30,.74)),bx(o,dd,vec3(0.,1.22,-.28),vec3(.27,.38,.20))),max(bx(o,dd,vec3(0.,1.72,-.14),vec3(.10,.14,.11)),bx(o,dd,vec3(0.,1.06,.14),vec3(.40,.06,.10)))):max(max(bx(o,dd,vec3(0.,.58,-.05),vec3(.76,.30,1.92)),bx(o,dd,vec3(0.,1.12,-.38),vec3(.60,.24,.72))),bx(o,dd,vec3(0.,.98,.44),vec3(.95,.07,.05))); }
      uniform vec4 uMen[4]; uniform int uMenN; // люди рядом: ступни и рост, тень от фонарей
      float menSh(vec3 p,vec3 l){ float s=1.; for(int i=0;i<4;i++){ if(i>=uMenN) break; vec3 m=uMen[i].xyz-p; float a=dot(l.xz,l.xz),t=dot(m.xz,l.xz)/max(a,1e-4); if(t<-.3) continue; t=max(t,0.); float d=length(m.xz-l.xz*t),y=l.y*t-m.y,h=uMen[i].w,r=y>h*.84?.10:y>h*.46?.23:.17,b=.03+t*.035; s*=1.-.92*smoothstep(r+b,r-b,d)*smoothstep(h+b,h-b,y)*smoothstep(-.3,.0,y); } return s; }
      void main(){
        vec2 q=vU/256.; vec4 a=texture2D(uNoise,q*4.),c=texture2D(uNoise,q*vec2(121.,7.)); float dist=length(cameraPosition-vP);
        // три масштаба фактуры: наплывы, комочки, крупа
        vec4 d1=texture2D(uSnow,vU/vec2(5.333,5.333)),d2=texture2D(uSnow,mat2(.8,.6,-.6,.8)*vU/1.7),d3=texture2D(uSnow,mat2(.6,-.8,.8,.6)*vU/.52);
        float au=abs(vU.x), road=1.-smoothstep(${ROAD.toFixed(1)}-.55,${ROAD.toFixed(1)}+.45,au+(a.r-.5)*1.1+(d1.r-.5)*.7);
        float wob=(a.r-.5)*.6; float x1=au+wob-1.25,x2=au+wob-2.85; float r1=exp(-x1*x1*11.),r2=exp(-x2*x2*11.); float rut=road*clamp((r1+r2)*(.45+a.r*.9)+(c.r-.62)*.45,0.,1.);
        // накатанная полоса: полосы вдоль, протектор, песок
        vec4 st=texture2D(uSnow,vU*vec2(1./.9,1./9.)); float xr=abs(r1>r2?x1:x2), nearK=clamp(1.5-fwidth(vU.y)*78.,0.,1.);
        float tr=smoothstep(.35,.75,abs(fract(vU.y*31.+xr*14.+(d1.r-.5)*1.5)-.5)*2.)*smoothstep(.17,.13,xr)*nearK*rut*smoothstep(.35,.65,texture2D(uNoise,q*vec2(9.,2.)).r);
        float grit=smoothstep(.80,.93,d3.a)*smoothstep(.45,.75,texture2D(uNoise,q*vec2(23.,11.)).r)*road*clamp(1.4-dist*.05,0.,1.);
        float fresh=1.-rut; vec2 g=(d1.gb-.5)*mix(1.0,.30,road)+(d2.gb-.5)*mix(1.15,.34,rut)*mix(1.,.65,road)+(d3.gb-.5)*mix(.95,.30,rut)*clamp(1.6-dist*.06,0.,1.)+(a.gb-.5)*.55*fresh+vec2((st.g-.5)*1.1,0.)*rut+vec2(0.,tr*.12);
        float hgt=d1.r*.45+d2.r*.35+d3.r*.20, ao=mix(1.,smoothstep(.12,.62,hgt),.42*fresh)*(1.-.28*tr);
        vec3 snow=vec3(.80,.85,.93)*(.58+.50*hgt), pack=mix(vec3(.50,.53,.58),vec3(.235,.25,.275),smoothstep(.25,.85,rut*(.55+.9*st.r)))*(.72+.5*st.r);
        vec3 col=mix(snow,pack,rut*.86); col=mix(col,snow*.93,road*(1.-rut)*.35); col=mix(col,vec3(.13,.105,.08),grit*.75)*ao;
        if(uCity>.5){ float k=road*smoothstep(.10,.55,rut*(.6+.8*st.r)+.18*a.r); vec3 as=vec3(.040,.043,.049)*(.65+.8*d3.r); as=mix(as,vec3(.46,.47,.48),smoothstep(.085,.06,abs(vU.x+(a.r-.5)*.02))*step(.45,fract(vU.y/8.))*smoothstep(.35,.60,d1.r+.12)*.55); col=mix(col,as,k*.88); // в городе дорогу чистят: виден мокрый асфальт и остатки разметки
          float wk=smoothstep(7.1,7.7,au)*smoothstep(10.8,10.2,au); col=mix(col,vec3(.36,.38,.41)*(.55+.7*d2.r),wk*.60); g=mix(g,g*.55,wk); } // протоптанный тротуар
        // позёмка: ветер гонит через дорогу струйки снега
        float w1=texture2D(uNoise,vec2(q.x*9.+uTime*.055,q.y*40.+uTime*.012+a.r*.10)).r,w2=texture2D(uNoise,vec2(q.x*4.+uTime*.034,q.y*11.)).r, blow=smoothstep(.50,.80,w1)*smoothstep(.42,.66,w2)*road; col=mix(col,snow*.92,blow*.62); g*=1.-.6*blow;
        vec3 n=normalize(vN+vec3(g.x,0.,g.y)*1.15), V=normalize(cameraPosition-vP), li=vec3(0.), sp=vec3(0.);
        float ice=max(rut*(1.-blow)*smoothstep(.35,.75,st.r+a.r*.4),uCity*road*smoothstep(.12,.5,rut)*(1.-blow)*.92), glo=mix(14.,90.,ice), gk=mix(.10,1.25,ice)*(1.-.7*tr), spk=pow(d2.a,34.)*15.*fresh*clamp(1.5-dist*.035,0.,1.);
        vec3 cO=(uCarInv*vec4(vP,1.)).xyz; bool nearC=dot(cO,cO)<150.;
        if(uSunC.g>1e-4){ float ss=sunS(vP,.0004); if(ss>.004){ if(nearC&&uDO.x<.5) ss*=1.-.96*carBox(cO,mat3(uCarInv)*uSunD+1e-5); vec3 e=uSunC*ss; float nl=dot(n,uSunD),nh=max(dot(n,normalize(uSunD+V)),0.); li+=e*clamp((nl+.10)/1.10,0.,1.); sp+=e*(pow(nh,glo)*gk*.8+spk*pow(nh,14.)*1.2)*smoothstep(-.05,.15,nl); li+=e*vec3(.10,.13,.17)*pow(max(dot(-V,uSunD),0.),3.)*fresh; } } // снег чуть просвечивает против солнца
        vec4 S=uNt<.004?vec4(1.):texture2D(uSh,vec2(vU.x/84.+.5,(vU.y-uS0)/64.));
        for(int i=0;i<${NL};i++){ if(uLP[i].w<.01) continue;
          vec3 L=uLP[i].xyz-vP; float d2_=dot(L,L),far=1.-d2_*8.3e-5; if(far<=0.) continue; vec3 l=L*inversesqrt(d2_); float ch=float(i)+uL0-uB0, sh=ch<-.5?1.:ch<.5?S.x:ch<1.5?S.y:ch<2.5?S.z:ch<3.5?S.w:1.;
          if(d2_<1600.){ if(nearC) sh*=1.-.95*carBox(cO,mat3(uCarInv)*l+1e-5); if(uMenN>0) sh*=menSh(vP,l); }
          vec3 e=uLC[i]*uLP[i].w*far*smoothstep(.02,.7,l.y)/(d2_+10.)*sh;
          li+=e*clamp((dot(n,l)+.08)/1.08,0.,1.);
          float nh=max(dot(n,normalize(l+V)),0.); sp+=e*(pow(nh,glo)*gk+spk*pow(nh,10.));
        }
        vec3 hd=head(vP,n,.24), cp=uMo>1.5?cO/vec3(1.17,1.,1.22):cO; float under=abs(uMo-1.)<.5?1.-.7*smoothstep(.42,.06,abs(cp.x))*smoothstep(1.05,.55,abs(cp.z))*smoothstep(-.5,-.05,cp.y)*step(cp.y,1.):1.-.8*smoothstep(1.15,.55,abs(cp.x))*smoothstep(2.5,1.7,abs(cp.z))*step(abs(cp.y),1.);
        vec3 o2=col*(li+hd+tail(vP)+AMB*1.5*under)+sp+hd*(spk*.5+pow(max(dot(n,normalize(normalize(uHP-vP)+V)),0.),glo)*gk*.35);
        // накатанный лёд отражает фонари, небо и лес
        if(uHSo>.5&&uEnvO>.5&&ice>.02){ vec3 nI=normalize(vN+vec3(g.x,0.,g.y)*.16); float fr=.03+.60*pow(1.-max(dot(nI,V),0.),5.); o2+=min(textureLod(uEnv,reflect(-V,nI),2.4).rgb,3.)*fr*ice*(1.-.6*tr)*smoothstep(70.,25.,dist); }
        gl_FragColor=vec4(finish(o2,vP),1.);
      }`, { uSh: { value: sh }, uB0: { value: 0 }, uS0: { value: 0 }, uEnv: UC.uEnv, uEnvO: UC.uEnvO });
    // свет на дереве: у каждой ели свой набор видимых фонарей (iV), нижние ярусы в тени соседей
    const TL = /* glsl */`uniform float uL0; varying vec4 vV; varying float vB0,vH;
      vec3 tl(vec3 p,vec3 n,float w){ vec3 c=sun(p,n,w*.8,.0045); if(uNt<.004) return c; for(int i=0;i<${NL};i++){ vec3 L=uLP[i].xyz-p; float d2=dot(L,L),far=1.-d2*8.3e-5; if(far<=0.) continue; vec3 l=L*inversesqrt(d2); float ch=float(i)+uL0-vB0, v=ch<-.5?.5:ch<.5?vV.x:ch<1.5?vV.y:ch<2.5?vV.z:ch<3.5?vV.w:.5; c+=uLC[i]*uLP[i].w*far*mix(v,1.,smoothstep(.45,1.15,vH)*.6)*clamp((dot(n,l)+w)/(1.+w),0.,1.)*mix(.35,1.,smoothstep(-.25,.5,l.y))/(d2+10.); } return c; }\n`;
    const IV_ = 'attribute vec4 iP,iV,iR; ';
    this.mTree = mat(IV_ + /* glsl */`attribute vec3 aT,aB; attribute float aO; varying vec3 vP,T,B; varying vec2 vT; varying vec4 vV; varying float vK,vO,vB0,vH; uniform float uTime;
      void main(){ float c=cos(iR.x),s=sin(iR.x); mat3 M=mat3(c,0.,-s,0.,1.,0.,s,0.,c); vec3 p=M*(position*vec3(iR.y,1.,iR.y))*iP.w; float sw=position.y*position.y; p.xz+=vec2(sin(uTime*1.1+iP.x),cos(uTime*.9+iP.z))*.055*sw+sin(uTime*2.7+position.x*40.+iP.z)*.006*length(position.xz)*iP.w;
      vec4 w=modelMatrix*vec4(p+iP.xyz,1.); vP=w.xyz; T=M*aT; B=M*aB; vT=uv; vV=iV; vB0=iR.w; vK=iR.z; vO=aO; vH=position.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(p+iP.xyz,1.); }`,
      TL + /* glsl */`varying vec3 vP,T,B; varying vec2 vT; varying float vK,vO; uniform sampler2D uTree,uTreeN,uNoise;
      void main(){ if(hides(vP,gl_FragCoord.xy)) discard; bool bark=vT.x>1.5; vec4 t; vec3 q;
        if(bark){ float k=texture2D(uNoise,vT*vec2(3.,.7)).r,sn=smoothstep(.62,.72,texture2D(uNoise,vT*vec2(1.3,.35)+.3).r); t=vec4(mix(vec3(.060,.042,.032)*(.4+1.3*k),vec3(.7,.74,.8),sn*.8),1.); q=vec3((k-.5)*1.2,0.,1.); }
        else { t=texture2D(uTree,vT); vec2 dx=dFdx(vT)*1024.,dy=dFdy(vT)*1024.; float lod=max(0.,.5*log2(max(dot(dx,dx),dot(dy,dy)))); t.a=t.a*(1.+lod*.28); if(t.a<.22) discard; t.a=clamp((t.a-.45)/max(fwidth(t.a),.001)+.5,0.,1.); q=texture2D(uTreeN,vT).xyz*2.-1.; }
        vec3 V=normalize(cameraPosition-vP),N=normalize(cross(T,B)); bool top=vT.y>.375&&!bark; if(top&&N.y<0.) N=-N; if(!top&&dot(N,V)<0.) N=-N;
        vec3 n=normalize(normalize(T)*q.x+normalize(B)*q.y+N*max(q.z,.12)); float snow=bark?0.:smoothstep(.16,.42,t.b);
        if(top&&dot(N,V)<0.){ t.rgb=mix(t.rgb,vec3(.020,.030,.018),snow*.93); n=normalize(-N+n*.4); snow=0.; } // снизу лапы видно хвою, а не снег
        vec3 l=tl(vP,n,mix(.45,.22,snow))+head(vP,n,.45)*.9+tail(vP)+AMB*(.7+.6*n.y);
        vec3 c=t.rgb*mix(vec3(vK*2.1,2.05,1.9),vec3(.86),snow)*l*mix(vO,1.,snow*.2); gl_FragColor=vec4(finish(c,vP),t.a); }`,
      { uTree: { value: this.tex.spruce }, uTreeN: { value: this.tex.spruceN } }, { side: THREE.DoubleSide, alphaToCoverage: true });
    this.mSurfS = mat(SURF_VS, 'void main(){ gl_FragColor=vec4(1.); }', {}, { side: THREE.DoubleSide, colorWrite: false });
    this.mFar = mat(IV_ + /* glsl */`varying vec3 vP,vD; varying vec2 vT; varying vec4 vV; varying float vK,vB0,vH,vF;
      void main(){ vec3 b=(modelMatrix*vec4(iP.xyz,1.)).xyz; vec2 d=normalize(cameraPosition.xz-b.xz+1e-4); vF=iR.x>3.14?-1.:1.; vec3 rt=vec3(d.y,0.,-d.x); vec3 w=b+rt*position.x*${IMP_W}*iP.w*iR.y+vec3(0.,(position.y+.5)*1.02-.01,0.)*iP.w; vP=w; vD=vec3(d.x,0.,d.y);
        float k=floor(iV.w<0.?0.:fract(iR.x*7.31)*3.); vT=vec2((k+.5+position.x*vF*.98)/3.,position.y+.5); vV=abs(iV); vB0=iR.w; vK=iR.z; vH=position.y+.5; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      TL + /* glsl */`varying vec3 vP,vD; varying vec2 vT; varying float vK,vF; uniform sampler2D uImp,uImpN;
      void main(){ if(hides(vP,gl_FragCoord.xy)) discard; vec4 t=texture2D(uImp,vT); if(t.a<.12) discard; vec3 c=t.rgb/max(t.a,.05); c*=c; vec3 q=texture2D(uImpN,vT).xyz/max(t.a,.05)*2.-1.; q.x*=vF; vec3 n=normalize(vec3(vD.z,0.,-vD.x)*q.x+vec3(0.,1.,0.)*q.y+vD*max(q.z,.1)); float snow=smoothstep(.12,.40,c.b);
        vec3 l=tl(vP,n,mix(.5,.3,snow))+head(vP,n,.6)*.9+tail(vP)+AMB*(.7+.6*n.y); gl_FragColor=vec4(finish(c*mix(vec3(vK*2.1,2.05,1.9),vec3(.86),snow)*l,vP),clamp((t.a-.36)/max(fwidth(t.a),.001)+.5,0.,1.)); }`,
      { uImp: { value: this.shots[0] }, uImpN: { value: this.shots[1] } }, { alphaToCoverage: true });
    this.mLump = mat('attribute vec4 iP,iR; ' + /* glsl */`varying vec3 vP,vN,vL; void main(){ float c=cos(iR.x),s=sin(iR.x); mat3 M=mat3(c,0.,-s,0.,1.,0.,s,0.,c); vec3 p=M*(position*vec3(iR.y,iR.z,1.))*iP.w; vec4 w=modelMatrix*vec4(p+iP.xyz,1.); vP=w.xyz; vL=vec3(position.xz*iP.w*2.+iP.xz,position.y); vN=M*(normal/vec3(iR.y,iR.z,1.)); gl_Position=projectionMatrix*modelViewMatrix*vec4(p+iP.xyz,1.); }`,
      common + /* glsl */`varying vec3 vL; uniform sampler2D uSnow; void main(){ vec4 t=texture2D(uSnow,vL.xy*.9+vL.z*.2); vec3 n=normalize(normalize(vN)+vec3(t.g-.5,0.,t.b-.5)*1.1); vec3 l=lamps(vP,n,.16)+head(vP,n,.38)+tail(vP)+AMB*1.5; gl_FragColor=vec4(finish(vec3(.80,.85,.93)*(.52+.52*t.r)*mix(.72,1.,smoothstep(-.1,.4,vL.z))*l,vP),1.); }`);
    this.mGrass = mat('attribute vec4 iP,iR; ' + /* glsl */`varying vec3 vP; varying vec2 vT; uniform float uTime; void main(){ float c=cos(iR.x),s=sin(iR.x); vec3 p=mat3(c,0.,-s,0.,1.,0.,s,0.,c)*position*vec3(1.,iR.y,1.)*iP.w; p.xz+=sin(uTime*2.3+iP.x*3.+position.y)*.035*position.y*position.y; vec4 w=modelMatrix*vec4(p+iP.xyz,1.); vP=w.xyz; vT=uv; gl_Position=projectionMatrix*viewMatrix*w; }`,
      /* glsl */`varying vec3 vP; varying vec2 vT; uniform sampler2D uG; void main(){ vec4 t=texture2D(uG,vT); float w=fwidth(vT.x)*512.; t.a*=1.+max(0.,w-1.)*.5; if(t.a<.15) discard; vec3 n=vec3(0.,1.,0.); gl_FragColor=vec4(finish(t.rgb*(lamps(vP,n,.8)+head(vP,normalize(uHP-vP),.5)+AMB)*mix(.5,1.,vT.y),vP),clamp((t.a-.4)/max(fwidth(t.a),.001)+.5,0.,1.)); }`,
      { uG: { value: this.tex.grass } }, { side: THREE.DoubleSide, alphaToCoverage: true });
    this.mShade = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.SrcAlphaFactor, side: THREE.DoubleSide, uniforms: { uImp: { value: this.shots[0] }, uM: { value: new THREE.Vector4() }, uL: { value: new THREE.Vector3() }, uS: { value: 0 } },
      vertexShader: /* glsl */`attribute vec4 iT; varying vec2 g; varying vec4 t; uniform vec3 uL; uniform float uS; void main(){ vec2 a=iT.xy-uL.xy; float D=length(a); a/=D; vec2 n=vec2(-a.y,a.x); float f=D*.94+(position.y+.5)*46., w=(iT.w*.5+.1)*f/D; vec2 p=uL.xy+a*f+n*position.x*2.*w; g=p; t=iT; gl_Position=vec4(p.x/42.,(p.y-uS)/32.-1.,0.,1.); }`,
      fragmentShader: /* glsl */`varying vec2 g; varying vec4 t; uniform vec3 uL; uniform vec4 uM; uniform sampler2D uImp; void main(){ vec2 a=t.xy-uL.xy; float D=length(a); a/=D; vec2 q=g-uL.xy; float f=dot(q,a),x=dot(q,vec2(-a.y,a.x))*D/f,y=uL.z*(1.-D/f)/t.z; if(f<D*.97) discard; vec2 uv=vec2(clamp(x/t.w,-.49,.49),clamp(y,.02,1.)); float s=y>1.?0.:texture2D(uImp,vec2((uv.x+.5)/3.,uv.y),1.5+max(0.,f-D)*.09).a; float base=.75*exp(-dot(g-t.xy,g-t.xy)/(t.w*t.w*.10)); s=max(s*.93*exp(-(f-D)*.018),base); gl_FragColor=1.-uM*s; }` });
    this.mSurf = mat(SURF_VS, common + /* glsl */`varying vec4 vC; varying vec3 vO; uniform sampler2D uSnow;
      void main(){ vec3 n=normalize(vN),b=vC.rgb; if(vC.a<.05){ vec3 a=abs(n); vec4 t=texture2D(uSnow,(a.y>.6?vO.xz:a.x>.6?vO.zy:vO.xy)*.83); float s=smoothstep(.55,.88,n.y)*smoothstep(.20,.42,t.r); b=mix(b*(.70+.60*t.r),vec3(.80,.85,.93)*(.56+.50*t.r),s); n=normalize(n+vec3(t.g-.5,0.,t.b-.5)*.4); } // фактура и снег на всём, что смотрит вверх
        vec3 h=head(vP,n,.6); vec3 l=lamps(vP,n,.35)+h+tail(vP)+AMB;
        gl_FragColor=vec4(finish(b*l+b*(vC.a>.9?1.15*mix(.35,1.,uNt):vC.a>.4?dot(h,vec3(2.)):0.),vP),1.); }`, {}, { side: THREE.DoubleSide });
    this.mSign = mat(`varying vec3 vP,vN; varying vec2 vT; varying float vF; void main(){ vF=determinant(mat3(instanceMatrix)); vec4 p=instanceMatrix*vec4(position,1.),w=modelMatrix*p; vP=w.xyz; vN=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*normal); vT=uv; gl_Position=projectionMatrix*modelViewMatrix*p; }`,
      common + /* glsl */`varying vec2 vT; varying float vF; uniform sampler2D uTex; void main(){ vec3 c=gl_FrontFacing==(vF>0.)?texture2D(uTex,vT).rgb:vec3(.1); vec3 n=normalize(vN); gl_FragColor=vec4(finish(c*(lamps(vP,n,.6)+head(vP,n,.9)*1.1+AMB),vP),1.); }`,
      { uTex: { value: canvas(512, 256, (g, w, h) => { g.fillStyle = '#d9dde2'; g.fillRect(0, 0, w, h); g.strokeStyle = '#b3141c'; g.lineWidth = 62;
        for (const x of [70, 240, 410]) { g.beginPath(); g.moveTo(x - 50, -30); g.lineTo(x + 50, h / 2); g.lineTo(x - 50, h + 30); g.stroke(); } }) } }, { side: THREE.DoubleSide });
    this.mSky = skyMat(); { // ель как тень: плоский снимок, повёрнутый к свету (mShB) или к фарам (mTreeS)
      const fs = 'varying vec2 vT; uniform sampler2D uImp; void main(){ if(texture2D(uImp,vT).a<.42) discard; gl_FragColor=vec4(1.); }', o = { side: THREE.DoubleSide, colorWrite: false }, u = { uImp: { value: this.shots[0] } }, vs = this.mFar.vertexShader;
      this.mShB = mat('uniform vec3 uSunD; ' + vs.replace('normalize(cameraPosition.xz-b.xz+1e-4)', 'normalize(uSunD.xz+1e-4)'), fs, u, o); this.mTreeS = mat(vs, fs, u, o); }
  }
  houseGeometry() {
    const p = [], B = (w, h, d, x, y, z, c, e = 0) => p.push([new THREE.BoxGeometry(w, h, d), c, e, M4(x, y, z)]);
    B(8, 3, 6, 0, 1.5, 0, '#5a4a36'); B(8.1, .3, 6.1, 0, .2, 0, '#39342f');
    for (const sx of [-1, 1]) p.push([new THREE.BoxGeometry(5.4, .28, 7), '#c4cdda', 0, M4(sx * 2.2, 4.05, 0, 0, 0, -sx * .55)]);
    p.push([new THREE.CylinderGeometry(.01, 4, 2.2, 4, 1), '#4a3c2c', 0, M4(0, 4, 0, 0, Math.PI / 4)]);
    B(.7, 2, .7, 1.6, 5.4, 1, '#4a2a22');
    for (const x of [-2.4, 0, 2.4]) for (const z of [-3.02, 3.02]) { B(1.2, 1.3, .06, x, 1.7, z, '#8aa0b8'); B(.95, 1.05, .1, x, 1.7, z, '#ffa23f', 1); }
    for (const z of [-1.4, 1.4]) for (const x of [-4.02, 4.02]) { B(.06, 1.3, 1.2, x, 1.7, z, '#8aa0b8'); B(.1, 1.05, .95, x, 1.7, z, '#ffa23f', 1); }
    for (let i = -14; i <= 14; i++) B(.5, 1.2 + (i % 2) * .06, .05, i * .6, .6, 5.5, '#54606b');
    return merge(p);
  }
  fill(c, idx) { for (const _ of this.filling(c, idx)); } // сразу целиком
  *filling(c, idx) { // по частям, чтобы подгрузка леса не съедала кадр
    c.idx = idx; c.ready = false; const R = this.road, s0 = idx * CH; R.ensure(s0 + CH + 60);
    const o = R.at(s0), XS = World.XS, nx = XS.length; c.g.position.set(o.x, o.y, o.z); { const e = R.at(s0 + CH / 2); c.mid = new THREE.Vector3(e.x, e.y + 7, e.z); }
    const P = c.ground.geometry.attributes.position.array, N = c.ground.geometry.attributes.normal.array, A = c.ground.geometry.attributes.aUS.array;
    let k = 0;
    for (let a = 0; a <= CH; a++) {
      if (a % 6 === 5) yield;
      const s = s0 + a, p = R.at(s), cx = Math.cos(p.h), sx = Math.sin(p.h), slope = (R.y(s + 1) - R.y(s - 1)) / 2;
      for (let b = 0; b < nx; b++, k++) {
        const u = XS[b], y = World.relief(u, s);
        P[k * 3] = p.x + cx * u - o.x; P[k * 3 + 1] = p.y + y - o.y; P[k * 3 + 2] = p.z - sx * u - o.z;
        const du = (World.relief(u + .12, s) - World.relief(u - .12, s)) / .24, sl = slope + (World.relief(u, s + .2) - World.relief(u, s - .2)) / .4, l = Math.hypot(du, sl, 1);
        N[k * 3] = (-du * cx - sl * sx) / l; N[k * 3 + 1] = 1 / l; N[k * 3 + 2] = (du * sx - sl * cx) / l;
        A[k * 2] = u; A[k * 2 + 1] = s - s0 + (idx % 4) * CH;
      }
    }
    for (const n of ['position', 'normal', 'aUS']) c.ground.geometry.attributes[n].needsUpdate = true;
    const r = rng(this.seed * 137 + idx * 971), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), sc = new THREE.Vector3(), W = (yield, this.woods(idx)), hs = s0 + 32, hSide = W.side;
    c.house.visible = W.house;
    if (W.house) { const hg = this.houses[(Math.abs(idx * 7 + this.seed) | 0) % 3]; c.house.geometry = c.sb.children[2].geometry = hg; const p = R.pos(hs, hSide * 19); c.house.position.set(p.x - o.x, p.y - o.y - .1, p.z - o.z); c.house.rotation.y = p.h + (hSide > 0 ? -1 : 1) * Math.PI / 2; }
    // фонари, которые освещают этот кусок, и их тени
    const b0 = Math.max(0, Math.round((s0 + 22) / LAMP_STEP - 1.5)), lamps = [0, 1, 2, 3].map(k => { const id = b0 + k, sd = id % 2 ? 1 : -1; return [sd * 4.6, id * LAMP_STEP + 10]; }), all = [...(idx ? this.woods(idx - 1).t : []), ...W.t, ...this.woods(idx + 1).t]; c.mG.uniforms.uB0.value = b0; c.mG.uniforms.uS0.value = (idx % 4) * CH;
    yield; this.shade(c.sh, all, lamps, s0); yield;
    const seen = t => lamps.map(([lu, ls]) => { const dx = t.u - lu, dy = t.s - ls, D = Math.hypot(dx, dy); let k = 1; if (D > 90) return .3; for (const e of all) { if (e === t) continue; const ex = e.u - lu, ey = e.s - ls, E = (ex * dx + ey * dy) / D; if (E < 2 || E > D - 1) continue; const off = Math.abs(ex * dy - ey * dx) / D, w = e.h * .17; if (off < w) k *= 1 - .55 * (1 - off / w) * Math.min(1, e.h / 9); if (k < .1) break; } return Math.max(.07, k); });
    const cnt = [0, 0, 0], bq = new THREE.Quaternion(), bn = [0, 0]; let nf = 0, nn = 0; const put = (g, i, t, p, V) => { const A = g.attributes; A.iP.setXYZW(i, p.x - o.x, p.y - o.y - .22, p.z - o.z, t.h); A.iV.setXYZW(i, ...V); A.iR.setXYZW(i, t.a, t.w, t.k, b0); };
    let tn = 0; for (const t of W.t.slice().sort((a, b) => a.s - b.s)) { // ближние ели первыми: закрытые ими точки дальше не считаются
      if (++tn % 12 === 0) yield; const p = R.pos(t.s, t.u); if (t.b) { const k = t.v & 1; if (bn[k] < 34) { const h = t.h * 1.05; c.birch[k].setMatrixAt(bn[k]++, m.compose(v.set(p.x - o.x, p.y - o.y - .1, p.z - o.z), bq.setFromAxisAngle(up, t.a), sc.set(h, h, h))); } continue; } const V = seen(t); if (t.near) { const g = c.near[t.v].geometry; put(g, cnt[t.v]++, t, p, V); put(c.farN.geometry, nn++, t, p, V); } else put(c.far.geometry, nf++, t, p, V); }
    const fin = (g, n) => { g.instanceCount = n; for (const k of ['iP', 'iV', 'iR']) if (g.attributes[k]) g.attributes[k].needsUpdate = true; }; c.near.forEach((e, i) => { fin(e.geometry, cnt[i]); c.low[i].geometry.instanceCount = cnt[i]; }); c.ver = (c.ver || 0) + 1; fin(c.far.geometry, nf); fin(c.farN.geometry, nn);
    c.birch.forEach((e, k) => { e.count = bn[k]; e.instanceMatrix.needsUpdate = true; });
    yield; // комья у бруствера и сухая трава
    const L = c.lumps.geometry, Gg = c.grass.geometry; for (let i = 0; i < 170; i++) { const side = r() < .5 ? 1 : -1, big = r() ** 5, z = .014 + .030 * r() + .022 * big, u = side * (ROAD + .15 + (r() + r()) * .85 + big * .5), s = s0 + r() * CH, p = R.pos(s, u); L.attributes.iP.setXYZW(i, p.x - o.x, p.y - Road.prof(u, s) + World.relief(u, s) - o.y - z * .22, p.z - o.z, z); L.attributes.iR.setXYZW(i, r() * 6.28, .8 + r() * .8, .55 + r() * .35, 0); } fin(L, 170);
    for (let i = 0; i < 46; i++) { const cl = r(), u = (r() < .5 ? 1 : -1) * (ROAD + 1.9 + cl * cl * 5), s = s0 + r() * CH, p = R.pos(s, u); Gg.attributes.iP.setXYZW(i, p.x - o.x, p.y - Road.prof(u, s) + World.relief(u, s) - o.y - .06, p.z - o.z, .55 + r() * .75); Gg.attributes.iR.setXYZW(i, r() * 6.28, .7 + r() * .6, 0, 0); } fin(Gg, R.type === CITY ? 0 : 46);
    for (let i = 0; i < 8; i++) {
      const p = R.pos(s0 + (i >> 1) * 16 + 4, (i % 2 ? 1 : -1) * (ROAD + 1.1)); q.setFromAxisAngle(up, p.h);
      const e = R.type === CITY ? 0 : 1; m.compose(v.set(p.x - o.x, p.y - o.y - .1, p.z - o.z), q, sc.set(e, e, e)); c.posts.setMatrixAt(i, m);
    }
    c.posts.instanceMatrix.needsUpdate = true;
    const spots = [];
    for (const t of R.turns) if (t.R < 115 && t.e > s0 && t.s < s0 + CH) for (let f = .3; f < .85; f += 18 / (t.e - t.s)) { const s = lerp(t.s, t.e, f); if (s >= s0 && s < s0 + CH) spots.push([s, -t.dir]); }
    const T = this.props, add = (kind, s, u, yaw, sink = 0) => { const p = R.pos(s, u); T.list.push(T.body(kind, idx, p.x, p.y - Road.prof(u, s) + World.relief(u, s) - sink, p.z, yaw === null ? r() * 6.28 : p.h + yaw)); };
    T.list = T.list.filter(b => (b.idx - idx) % this.chunks.length !== 0);
    for (const [s, side] of spots.slice(0, 4)) { const u = side * (ROAD + 2.3), p = R.pos(s, u); T.list.push(T.body('sign', idx, p.x, p.y - .1, p.z, p.h + Math.PI - side * .45, side)); }
    for (const t of R.turns) if (t.s - 46 >= s0 && t.s - 46 < s0 + CH && t.R < 90) { const k = (t.R * 7 | 0) % 3, s = t.s - 46; if (R.type === CITY && cityAt(s) > .2) continue; const p = R.pos(s, -(ROAD + 2.5)); T.list.push(T.body(k ? 'turn' : 'slip', idx, p.x, p.y - .15, p.z, p.h + Math.PI - .12, k ? t.dir > 0 ? -1 : 1 : 1)); } // знак перед крутым поворотом
    if (R.type === CITY && idx % 3 === 1 && cityAt(s0 + 40) < .2) { const p = R.pos(s0 + 40, -(ROAD + 2.5)); T.list.push(T.body('lim', idx, p.x, p.y - .15, p.z, p.h + Math.PI - .12)); }
    if (idx > 1) { // ремонт дороги: конусы и бочка у края; снеговики на бруствере
      const g = rng(this.seed * 53 + idx * 389), sd = g() < .5 ? 1 : -1; if (g() < .22) { const a = s0 + 6 + g() * 26; for (let k = 0; k < 6; k++) add('cone', a + k * 3.2, sd * (4.35 - .45 * Math.sin((k + .5) / 6 * Math.PI)), null); add('barrel', a + 20.5, sd * 4.5, null); }
      if (g() < .34) { const n = g() < .3 ? 2 : 1, a = s0 + 8 + g() * 46, sg = g() < .5 ? 1 : -1; for (let k = 0; k < n; k++) add('snowman', a + k * 1.7, sg * (ROAD + 1.15 + g() * .5), -sg * Math.PI / 2 + (g() - .5) * .8, .06); } }
    // во что можно врезаться: столбики и стволы елей
    c.obs = []; if (R.type !== CITY) for (let i = 0; i < 8; i++) { const p = R.pos(s0 + (i >> 1) * 16 + 4, (i % 2 ? 1 : -1) * (ROAD + 1.1)); c.obs.push({ kind: 'post', c, i, x: p.x, y: 0, z: p.z, r: .07, m: 5, hold: 130 }); }
    for (const t of W.t) if (Math.abs(t.u) < 14) { const p = R.pos(t.s, t.u); c.obs.push({ kind: 'tree', t, x: p.x, gy: p.y, y: 0, z: p.z, r: .07 + t.h * .013, m: t.h > 4.5 ? 0 : 40, hold: t.h > 4.5 ? 0 : 900 }); }
    if (R.type === CITY) { yield; cityFill(this, c, idx); }
    if (this.dest && this.dest.s >= s0 && this.dest.s < s0 + CH) for (let i = -3; i <= 3; i++) { const p = R.pos(this.dest.s + i * 1.7, -(this.dest.m.k === 'azs' ? 21 : 15)); c.obs.push({ kind: 'wall', x: p.x, y: 0, z: p.z, r: 1.7, m: 0 }); }
    c.ready = true;
  }
  headInit() { const w = 2048, h = 560; this.hrt = new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) }); this.hs = new THREE.Scene(); for (const c of this.chunks) this.hs.add(c.sg); const q = this.hc = new THREE.PerspectiveCamera(); q.projectionMatrix.makePerspective(-1.35 * .8, 1.35 * .8, .36 * .8, -.36 * .8, .8, 110); q.projectionMatrixInverse.copy(q.projectionMatrix).invert(); }
  headShadow(cut) { // глубина леса глазами фар; на слабых настройках через кадр
    if (!(this.lod > 0) && this.lod !== undefined) { U.uHSo.value = 0; return; } if (this.lod === 1 && !cut && U.uHSo.value && this.hn++ & 1) return; const R = this.R, q = this.hc, cc = Math.floor(this.s / CH); q.position.copy(U.uHP.value); q.up.copy(U.uHU.value); q.lookAt(q.position.clone().add(U.uHF.value)); q.updateMatrixWorld(); U.uHVP.value.multiplyMatrices(q.projectionMatrix, q.matrixWorldInverse); this.fr.setFromProjectionMatrix(U.uHVP.value);
    for (const c of this.chunks) { c.sg.visible = !!c.ready && c.idx >= cc - 1 && c.idx <= cc + 1 && this.seen(c); c.sg.position.copy(c.g.position); } U.uHS.value = null; U.uHSo.value = 0; R.setRenderTarget(this.hrt); R.clear(); R.render(this.hs, q); U.uHS.value = this.hrt.depthTexture; U.uHSo.value = 1; }
  woods(idx) { // где стоят ели на куске дороги; считается заранее и для соседей, чтобы тени не обрывались
    if (idx < 0) return { t: [] }; if (this.tc.has(idx)) return this.tc.get(idx); const R = this.road, s0 = idx * CH, r = rng(this.seed * 131 + idx * 977), t = []; R.ensure(s0 + CH + 60); if (R.type === CITY) { const o = { t: cityWoods(this, idx, r), house: false, side: 1 }; const D = this.dest; if (D) o.t = o.t.filter(t => Math.abs(t.s - D.s) > 16 || t.u > -4 || t.u < -30); this.tc.set(idx, o); if (this.tc.size > 40) this.tc.delete(this.tc.keys().next().value); return o; } const PB = [.03, .05, .62][R.type]; const house = idx > 1 && r() < .22 && !(this.dest && Math.abs(this.dest.s - s0 - 32) < 60), side = r() < .5 ? 1 : -1;
    for (let i = 0; i < 150; i++) { const sd = i % 2 ? 1 : -1, near = i < 56, s = s0 + r() * CH, u = sd * (near ? 9 + r() * 6.5 : 14.5 + r() * 26); let h = near ? 6 + r() * 10 : 11 + r() * 10; if (r() < .16) h *= .3; const e = { s, u, h, near, a: r() * 6.28, w: .85 + r() * .4, k: .8 + r() * .5, v: r() * 3 | 0 }; if (house && sd === side && Math.abs(s - s0 - 32) < 13 && Math.abs(u) < 27) continue; if (R.k[Math.min(R.k.length - 1, s / STEP | 0)] * u > .85) continue; if (Math.abs(u) - h * .19 < ROAD + 1.4) continue; if (R.type === 2) { const g = Math.sin(s * .011 + sd * 2 + this.seed) + Math.sin(s * .029 + sd); if (Math.abs(u) < 17 ? r() > .05 : g < .9 || r() > .6) continue; } /* в поле лес только островками */ if (this.dest && Math.abs(s - this.dest.s) < 17 && u < -3 && u > -31) continue; /* место под заправку, кафе или дом в конце маршрута */ e.b = near && Math.abs(Math.sin(e.a * 91.7)) < PB; t.push(e); }
    const o = { t, house, side }; this.tc.set(idx, o); if (this.tc.size > 40) this.tc.delete(this.tc.keys().next().value); return o; }
  shade(rt, trees, lamps, s0) { // тени елей от четырёх ближних фонарей, по каналу на фонарь
    if (!this.shG) { const q = new THREE.InstancedBufferGeometry(), b = new THREE.PlaneGeometry(1, 1, 1, 12); q.index = b.index; q.setAttribute('position', b.attributes.position); q.setAttribute('iT', new THREE.InstancedBufferAttribute(new Float32Array(460 * 4), 4)); this.shG = q; this.shM = new THREE.Mesh(q, this.mShade); this.shM.frustumCulled = false; this.shS = new THREE.Scene(); this.shS.add(this.shM); this.shC = new THREE.Camera(); }
    trees = trees.filter(t => !t.b); const A = this.shG.attributes.iT, n = Math.min(460, trees.length); for (let i = 0; i < n; i++) { const t = trees[i]; A.setXYZW(i, t.u, t.s, t.h, t.h * IMP_W * t.w); } A.needsUpdate = true; this.shG.instanceCount = n; const R = this.R, old = R.getRenderTarget(), ac = R.autoClear, cc = R.getClearColor(new THREE.Color()), ca = R.getClearAlpha(); R.autoClear = false; R.setRenderTarget(rt); R.setClearColor(0xffffff, 1); R.clear();
    lamps.forEach(([u, s], k) => { const U_ = this.mShade.uniforms; U_.uL.value.set(u, s, 8.7); U_.uS.value = s0; U_.uM.value.set(k === 0, k === 1, k === 2, k === 3); this.mShade.uniformsNeedUpdate = true; R.render(this.shS, this.shC); }); R.setClearColor(cc, ca); R.setRenderTarget(old); R.autoClear = ac; }
  static relief(u, s) { const a = Math.abs(u), k = smooth(ROAD + .1, ROAD + 1.5, a) * (Road.city ? 1 - .72 * smooth(ROAD + 1.6, ROAD + 2.6, a) : 1), y = Road.prof(u, s); if (k <= 0) return y; const n = (x, z) => { const i = Math.floor(x), j = Math.floor(z), f = smooth(0, 1, x - i), g = smooth(0, 1, z - j), h = (p, q) => { const e = Math.sin(p * 127.1 + q * 311.7) * 43758.5453; return e - Math.floor(e); }; return lerp(lerp(h(i, j), h(i + 1, j), f), lerp(h(i, j + 1), h(i + 1, j + 1), f), g) - .5; }; return y + k * (.26 * n(u * .75, s * .62) + .15 * n(u * 1.9 + 7, s * 1.45)); }
  update(s, dt) {
    let busy = 0; const c0 = Math.max(0, Math.floor(s / CH) - 2), n = this.chunks.length;
    for (let i = c0; i < c0 + n; i++) { const c = this.chunks[i % n]; if (c.idx !== i || !c.ready) { if (c.idx !== i) c.job = this.filling(c, i); if (i <= c0 + 5) { while (!c.job.next().done); } else if (!busy) { busy = 1; const t = performance.now(); while (performance.now() - t < 1.6 && !c.job.next().done); } } }
    this.s = s; const cc = Math.floor(s / CH); for (const c of this.chunks) { const full = this.lod !== 0 && c.idx >= cc - 1 && c.idx <= cc + (this.lod === 2 ? 2 : 1); c.full = full; c.lod = full && (this.lod < 2 || s < c.idx * CH - 30 || s > (c.idx + 1) * CH + 20) ? 1 : 0; c.lumps.visible = c.idx >= cc - 1 && c.idx <= cc + 1; } this.small(false);
    const l0 = Math.max(0, Math.round(s / LAMP_STEP) - 3);
    if (this.l0 !== l0 || this.lr !== this.road) {
      this.l0 = l0; U.uL0.value = l0; this.lr = this.road;
      this.poles.forEach((g, i) => {
        const id = l0 + i, L = lampOf(id), side = id % 2 ? 1 : -1, p = this.road.pos(id * LAMP_STEP + 10, side * 7.6);
        g.position.set(p.x, p.y - .3, p.z); g.rotation.y = p.h + (side > 0 ? Math.PI : 0); g.updateMatrixWorld();
        g.lamp = new THREE.Vector3(3, 8.45, 0).applyMatrix4(g.matrixWorld); g.L = L; g.sL = id * LAMP_STEP + 10;
      }); wiresPut(this);
    }
    for (const g of this.poles) g.bulb.material.color.setRGB(...g.L.c).multiplyScalar(.10 + 14 * U.uNt.value);
    for (let i = 0; i < NL; i++) {
      const g = this.poles[i], d = g.sL - s, k = smooth(260, 170, d) * smooth(-165, -110, d);
      U.uLP.value[i].set(g.lamp.x, g.lamp.y, g.lamp.z, g.L.w * k * U.uNt.value); U.uLC.value[i].fromArray(g.L.c);
    }
    this.updatePuffs(dt); this.updateProps(dt); this.updateClods(dt); this.updateGrains(dt); this.ambient(dt);
  }
  seen(c) { this.sp.center.copy(c.mid); return this.fr.intersectsSphere(this.sp); }
  cull(cam) { this.fr.setFromProjectionMatrix(this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); for (const k of this.chunks) k.g.visible = !!k.ready && this.seen(k); } // куски дороги вне кадра не рисуются
  cullNone() { for (const k of this.chunks) k.g.visible = !!k.ready; }
  small(on) { for (const c of this.chunks) { for (const e of c.near) e.visible = !on && c.full && !c.lod; for (const e of c.low) e.visible = !on && c.full && !!c.lod; c.farN.visible = on || !c.full; for (const e of c.birch) e.visible = !on; } } // в зеркалах и отражениях хватает плоских елей
  skyAt(p) { this.sky.position.copy(p); this.sky.updateMatrixWorld(); }

  // ---------- Следы шин ----------
  makeTrails() {
    const n = 2400, geo = new THREE.BufferGeometry(), ix = [];
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 12), 3)); geo.setAttribute('aA', new THREE.BufferAttribute(new Float32Array(n * 4), 1)); geo.setAttribute('aW', new THREE.BufferAttribute(new Float32Array(n * 8), 2));
    for (let i = 0; i < n; i++) ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
    geo.setIndex(ix);
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      vertexShader: 'attribute float aA; attribute vec2 aW; varying float a; varying vec2 w; void main(){ a=aA; w=aW; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying float a; varying vec2 w; void main(){ float e=smoothstep(1.,.72,abs(w.x)), k=clamp(1.6-fwidth(w.y)*66.,0.,1.); float t=smoothstep(.30,.62,abs(fract(w.y*29.+abs(w.x)*1.1)-.5)*2.), g=smoothstep(.06,.12,abs(abs(w.x)-.38)); gl_FragColor=vec4(.0,.0,.004,a*e*mix(.80,.56+.42*t*g,k)); }' }));
    m.frustumCulled = false; this.scene.add(m); this.trail = { geo, n: 0, max: n, last: [null, null] };
  }
  addTrail(w, x, y, z, nx, nz, a) {
    const T = this.trail, L = T.last[w], hw = .085;
    const e = [x - nx * hw, y, z - nz * hw, x + nx * hw, y, z + nz * hw];
    if (L && (L.x - x) ** 2 + (L.z - z) ** 2 < .16) return;
    if (L && a > 0 && (L.x - x) ** 2 + (L.z - z) ** 2 < 9) {
      const i = T.n++ % T.max; T.geo.attributes.position.array.set([...L.e, ...e], i * 12); T.geo.attributes.aA.array.set([L.a, L.a, a, a], i * 4); const v1 = (L.v || 0) + Math.hypot(L.x - x, L.z - z); T.geo.attributes.aW.array.set([-1, L.v || 0, 1, L.v || 0, -1, v1, 1, v1], i * 8); T.geo.attributes.aW.needsUpdate = true;
      T.geo.attributes.position.needsUpdate = T.geo.attributes.aA.needsUpdate = true;
    }
    T.last[w] = { e, a, x, z, v: L ? ((L.v || 0) + Math.hypot(L.x - x, L.z - z)) % 1000 : 0 };
  }
  // ---------- Предметы: стоят, пока их не собьют, потом летят, кувыркаются и ложатся в снег ----------
  makeProps(post) {
    const cyl = (a, b, h, n = 14) => new THREE.CylinderGeometry(a, b, h, n), sph = (r, y) => [new THREE.SphereGeometry(r, 18, 12), '#cfd8e6', 0, M4(0, y, 0)], ico = new THREE.IcosahedronGeometry(1, 3); { const p = ico.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + .05 * Math.sin(x * 5 + y * 3) + .04 * Math.sin(z * 7 + x * 4); p.setXYZ(i, x * k, y * k, z * k); } } const rnd = this.weld(ico), K = {
      post: { g: post, m: 5, r: .07, h: 1, pts: [[0, 0, 0], [0, 1, 0]], k: .09 },
      sign: { g: merge([[new THREE.BoxGeometry(.06, 1.75, .05), '#7d838c', 0, M4(-.5, .85, -.03)], [new THREE.BoxGeometry(.06, 1.75, .05), '#7d838c', 0, M4(.5, .85, -.03)], [new THREE.BoxGeometry(1.52, .77, .02), '#4a4f57', 0, M4(0, 1.35, -.012)]]), m: 19, r: .62, h: 1.7, hold: 420, pts: [[-.75, 1.73, 0], [.75, 1.73, 0], [-.5, 0, 0], [.5, 0, 0]], k: .40 },
      cone: { g: merge([[new THREE.BoxGeometry(.40, .035, .40), '#d8430c', .5, M4(0, .018, 0)], [cyl(.105, .150, .17), '#e2480d', .5, M4(0, .12, 0)], [cyl(.075, .105, .13), '#e8ebf0', .5, M4(0, .27, 0)], [cyl(.048, .075, .12), '#e2480d', .5, M4(0, .395, 0)], [cyl(.022, .048, .15), '#e8ebf0', .5, M4(0, .53, 0)]]), m: 3.2, r: .19, h: .6, pts: [[-.2, 0, -.2], [.2, 0, -.2], [-.2, 0, .2], [.2, 0, .2], [0, .6, 0]], k: .045, c: .16 },
      barrel: { g: merge([[cyl(.29, .29, .30, 20), '#c23a10', 0, M4(0, .15, 0)], [cyl(.292, .292, .28, 20), '#dfe3ea', .5, M4(0, .44, 0)], [cyl(.29, .29, .30, 20), '#c23a10', 0, M4(0, .73, 0)], [cyl(.305, .305, .03, 20), '#8c2a0d', 0, M4(0, .3, 0)], [cyl(.305, .305, .03, 20), '#8c2a0d', 0, M4(0, .58, 0)], [cyl(.24, .28, .05, 20), '#cfd8e6', 0, M4(0, .90, 0)]]), m: 26, r: .30, h: .88, pts: [0, 1, 2, 3].flatMap(i => [[.29 * Math.cos(i * 1.571), 0, .29 * Math.sin(i * 1.571)], [.29 * Math.cos(i * 1.571), .88, .29 * Math.sin(i * 1.571)]]), k: .12, c: .44 },
      snowman: { g: merge([sph(.44, .36), sph(.32, .94), sph(.225, 1.38), [new THREE.ConeGeometry(.035, .24, 8), '#e8641a', 0, M4(0, 1.37, .31, Math.PI / 2)], ...[-1, 1].map(s => [new THREE.SphereGeometry(.026, 8, 6), '#0b0b0d', 0, M4(s * .08, 1.45, .195)]), ...[0, 1, 2].map(i => [new THREE.SphereGeometry(.026, 8, 6), '#0b0b0d', 0, M4(0, .84 + i * .11, .30)]), ...[-1, 1].map(s => [cyl(.010, .018, .62, 6), '#3a2a1c', 0, M4(s * .52, 1.12, 0, 0, 0, -s * 1.05)]), [cyl(.17, .135, .20, 16), '#7c1f28', 0, M4(0, 1.64, 0)]]), m: 48, r: .40, h: 1.7, pts: [[0, 0, 0]], k: .2 },
      ball: { g: rnd, snow: 1, m: 16, r: .3, h: .3, pts: [[0, 0, 0]], k: .4, round: 1 },
      bucket: { g: merge([[cyl(.17, .135, .20, 16), '#7c1f28', 0, M4(0, .10, 0)]]), m: 1.2, r: .16, h: .2, pts: [[.15, 0, 0], [-.15, 0, 0], [0, .2, .17], [0, .2, -.17], [0, 0, .15], [0, 0, -.15]], k: .02, c: .1 } };
    { const N_ = propsMake(); for (const k in N_) K[k].g = N_[k]; for (const k in ROADSIGN) { const q = roadSign(k); K[k] = { g: q.g, face: q.face, tex: signFace(ROADSIGN[k][1]), m: 14, r: .12, h: 2.7, hold: 380, pts: [[0, 0, 0], [-.45, 2.3, 0], [.45, 2.3, 0], [0, 2.7, 0]], k: .7 }; } }
    const G = new THREE.Group(), GS = new THREE.Group(); G.matrixAutoUpdate = GS.matrixAutoUpdate = false; this.scene.add(G); this.hs.add(GS);
    for (const n in K) { const q = K[n], N = 64; q.n = n; q.k = q.k || .1; q.c = q.c || q.h / 2; if (q.round) q.c = 0; q.me = [new THREE.InstancedMesh(q.g, q.snow ? this.mClod(true) : this.mSurf, N)]; if (n === 'sign') { const b = new THREE.PlaneGeometry(1.5, .75); b.translate(0, 1.35, .002); q.me.push(new THREE.InstancedMesh(b, this.mSign, N)); q.me[1].instanceMatrix = q.me[0].instanceMatrix; } else if (q.face) { const m = this.mSign.clone(); for (const u in U) if (m.uniforms[u]) m.uniforms[u] = U[u]; m.uniforms.uTex = { value: q.tex }; q.me.push(new THREE.InstancedMesh(q.face, m, N)); q.me[1].instanceMatrix = q.me[0].instanceMatrix; }
      for (const m of q.me) { m.frustumCulled = false; m.count = 0; G.add(m); } const s = new THREE.InstancedMesh(q.g, this.mSurfS, N); s.instanceMatrix = q.me[0].instanceMatrix; s.frustumCulled = false; GS.add(s); q.s = s; }
    const V = () => new THREE.Vector3(); this.props = { K, G, GS, list: [], o: V(), t: [V(), V(), V(), V(), V()], q: new THREE.Quaternion(), M: new THREE.Matrix4(), sc: V(), up: new THREE.Vector3(0, 1, 0),
      body: (kind, idx, x, y, z, yaw, flip = 1, size = 1) => { const k = K[kind]; return { kind, k, idx, x, y: 0, z, gy: y, r: k.r * size, m: k.m, hold: k.hold || 0, flip, size, p: new THREE.Vector3(x, y, z), v: V(), w: V(), q: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), act: 0, vx: 0, vz: 0 }; } };
  }
  near(x, z, s, out) { // всё твёрдое рядом с машиной
    out.length = 0; const c0 = Math.floor(s / CH), D = 180; for (const c of this.chunks) if (c.ready && c.obs && Math.abs(c.idx - c0) < 2) for (const o of c.obs) if (!o.off && (o.x - x) ** 2 + (o.z - z) ** 2 < D) out.push(o);
    for (const b of this.props.list) if (!b.off && (b.x - x) ** 2 + (b.z - z) ** 2 < D) out.push(b);
    for (const g of this.poles) { const p = g.position; if ((p.x - x) ** 2 + (p.z - z) ** 2 < D) out.push(g.ob = Object.assign(g.ob || { kind: 'pole', y: 0, r: .15, m: 0 }, { x: p.x, z: p.z, g })); } return out; }
  snowY(x, z, s) { const q = this.road.find(x, z, s); return this.road.y(q.s) + World.relief(q.u, q.s); }
  knock(o, ix, iz, wy, side) { // предмет сбили: ix, iz — скорость, которую он получил
    let b = o; const v = Math.hypot(ix, iz), T = this.props;
    if (o.kind === 'post' && o.c) { const m = T.M; o.c.posts.getMatrixAt(o.i, m); const e = o.c.g.position, y = m.elements[13] + e.y; m.elements[0] = m.elements[5] = m.elements[10] = m.elements[2] = m.elements[8] = 0; o.c.posts.setMatrixAt(o.i, m); o.c.posts.instanceMatrix.needsUpdate = true; b = T.body('post', o.c.idx, o.x, y, o.z, 0); T.list.push(b); }
    if (o.kind === 'snowman') { T.list.splice(T.list.indexOf(o), 1); const y = o.p.y; [[.36, .40], [.94, .30], [1.38, .215]].forEach(([h, r], i) => { const e = T.body('ball', o.idx, o.x, y + h, o.z, Math.random() * 6, 1, r); e.v.set(ix * (.75 + .25 * i) + (Math.random() - .5) * 2, 1.2 + v * .16 * (1 + i * .4), iz * (.75 + .25 * i) + (Math.random() - .5) * 2); e.w.set(iz * 2, 0, -ix * 2); e.act = 9; e.m = 14 - i * 4; T.list.push(e); });
      const e = T.body('bucket', o.idx, o.x, y + 1.6, o.z, 0); e.v.set(ix * .8, 3 + v * .25, iz * .8); e.w.set(5, 2, -7); e.act = 9; T.list.push(e); this.burst(o.x, y + .8, o.z, ix * .7, 1.6, iz * .7, 26, 1.1); return; }
    const low = b.k.c + .12; b.act = 9; b.off = 0; b.v.set(ix, .8 + v * .20 * (.6 + Math.random() * .6), iz); b.w.set(iz * low * 1.6 + (Math.random() - .5) * 3, wy + side * 3, -ix * low * 1.6 + (Math.random() - .5) * 3); if (T.list.length > 150) { const i = T.list.findIndex(e => e.kind === 'ball' || e.kind === 'post'); if (i >= 0) T.list.splice(i, 1); }
  }
  updateProps(dt) {
    const T = this.props, [a, r, f, u, t] = T.t; const st = Math.min(4, Math.ceil(dt * 200)), h = dt / Math.max(1, st);
    for (const b of T.list) if (b.act > 0 && dt > 0) {
      const K = b.k, I = K.k * K.m; b.act -= dt; let rest = true; for (let i = 0; i < st; i++) {
        b.v.y -= 9.81 * h; b.v.multiplyScalar(1 - .12 * h); b.w.multiplyScalar(1 - .5 * h); b.p.addScaledVector(b.v, h); { const w = b.w, l = w.length(); if (l > 28) w.multiplyScalar(28 / l); if (l > 1e-4) { T.q.setFromAxisAngle(a.copy(w).divideScalar(l), l * h); b.q.premultiply(T.q).normalize(); } }
        const gy = b.gs = i && b.gs !== undefined ? b.gs : this.snowY(b.p.x, b.p.z, this.s);
        for (const q of K.pts) { // точки опоры: каждая упирается в снег отдельно, поэтому предмет честно кувыркается
          r.set(q[0], q[1] - K.c, q[2]).multiplyScalar(K.round ? 0 : 1).applyQuaternion(b.q); const py = b.p.y + K.c * (K.round ? 0 : 1) + r.y - (K.round ? b.size * .8 : 0), d = gy - .02 - py; if (d <= 0) continue; if (K.round) r.y = -b.size * .8;
          u.crossVectors(b.w, r).add(b.v); const im = 1 / K.m, rr = r.x * r.x + r.z * r.z; if (u.y < 0) { const J = -u.y * (u.y < -1.5 ? 1.28 : 1) / (im + rr / I) / 1; f.set(0, J, 0); const vt = Math.hypot(u.x, u.z), Jt = Math.min(.42 * J, vt / (im + (r.y * r.y) / I)); if (vt > 1e-4) { f.x = -u.x / vt * Jt; f.z = -u.z / vt * Jt; } b.v.addScaledVector(f, im); b.w.addScaledVector(t.crossVectors(r, f), 1 / I); if (J * im > 1.6 && Math.random() < .4) this.puff(b.p.x, gy + .1, b.p.z, b.v.x * .3, .7, b.v.z * .3, .35, .22, .8); }
          b.p.y += d * .35; }
      }
      const c = b.v.length() + b.w.length() * .15; if (c < .35) { if ((b.still = (b.still || 0) + dt) > .4) b.act = 0; } else b.still = 0; if (b.act <= 0) { b.v.set(0, 0, 0); b.w.set(0, 0, 0); }
      b.x = b.p.x; b.z = b.p.z; b.y = Math.max(0, b.p.y - (b.gs || b.p.y)); b.vx = b.v.x; b.vz = b.v.z; b.hold = 0; b.gy = b.p.y; if (b.k.h > .5 && b.r < .3) b.r = .3;
    }
    const o = T.o, L = T.list[0]; const c = this.chunks.find(e => e.ready && e.idx === Math.floor(this.s / CH)); if (c) o.copy(c.g.position); T.G.matrix.makeTranslation(o.x, o.y, o.z); T.GS.matrix.copy(T.G.matrix); T.G.updateMatrixWorld(true); T.GS.updateMatrixWorld(true);
    for (const n in T.K) T.K[n].me[0].count = 0;
    for (const b of T.list) { const m = b.k.me[0]; if (m.count >= 64 || Math.abs(b.p.x - o.x) + Math.abs(b.p.z - o.z) > 420) continue; a.set(0, b.k.round ? 0 : b.k.c, 0); r.copy(a).applyQuaternion(b.q); T.M.compose(u.set(b.p.x - o.x + a.x - r.x, b.p.y - o.y + a.y - r.y, b.p.z - o.z + a.z - r.z), b.q, T.sc.set(b.kind === 'sign' || b.k.face ? b.flip : b.size, b.size, b.size)); m.setMatrixAt(m.count++, T.M); }
    for (const n in T.K) { const q = T.K[n], m = q.me[0]; for (const e of q.me) e.count = m.count; q.s.count = m.count; m.instanceMatrix.needsUpdate = true; }
  }
  // ---------- Комья снега: вылетают из сугроба, падают и остаются лежать ----------
  mClod(inst) { return mat((inst ? '' : 'attribute vec4 iP,iR; ') + 'varying vec3 vP,vN,vL; void main(){ ' + (inst ? 'vec4 p=instanceMatrix*vec4(position,1.); vN=normalize(mat3(instanceMatrix)*normal);' : 'float c=cos(iR.x),s=sin(iR.x),d=cos(iR.y),e=sin(iR.y); mat3 M=mat3(c,0.,-s,0.,1.,0.,s,0.,c)*mat3(1.,0.,0.,0.,d,e,0.,-e,d); vec4 p=vec4(M*(position*vec3(1.,iR.z,1.))*iP.w+iP.xyz,1.); vN=M*(normal/vec3(1.,iR.z,1.));') + ' vL=position; vP=(modelMatrix*p).xyz; gl_Position=projectionMatrix*modelViewMatrix*p; }',
    'varying vec3 vP,vN,vL; uniform sampler2D uSnow; void main(){ vec4 t=texture2D(uSnow,vL.xy*.35+vL.z*.21); vec3 n=normalize(normalize(vN)+vec3(t.g-.5,0.,t.b-.5)*1.2); vec3 l=lamps(vP,n,.65)+head(vP,n,.6)+tail(vP)+AMB*2.6; gl_FragColor=vec4(finish(vec3(.80,.85,.93)*(.50+.55*t.r)*l,vP),1.); }'); }
  makeClods() {
    const n = 260, g = new THREE.InstancedBufferGeometry(), ico = new THREE.IcosahedronGeometry(1, 1), p = ico.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + .26 * Math.sin(x * 3.7 + y * 2.9) + .18 * Math.sin(z * 5.1 + x * 2.3); p.setXYZ(i, x * k, y * k, z * k); } const w = this.weld(ico); g.index = w.index; g.setAttribute('position', w.attributes.position); g.setAttribute('normal', w.attributes.normal);
    for (const k of ['iP', 'iR']) { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); } const m = new THREE.Mesh(g, this.mClod()); m.frustumCulled = false; m.matrixAutoUpdate = false; this.scene.add(m); this.clods = { g, m, i: 0, live: 0, list: Array.from({ length: n }, () => ({ on: 0 })) };
  }
  clod(x, y, z, vx, vy, vz, r) { const C = this.clods; Object.assign(C.list[C.i++ % C.list.length], { on: 1, x, y, z, vx, vy, vz, r, a: Math.random() * 6, b: Math.random() * 6, wa: (Math.random() - .5) * 14, k: .6 + Math.random() * .5 }); C.live = 3; }
  updateClods(dt) {
    const C = this.clods; if (C.live <= 0 && C.at === this.props.o.x) return; C.live -= dt; C.at = this.props.o.x; const o = this.props.o, P = C.g.attributes.iP, R = C.g.attributes.iR; C.m.matrix.makeTranslation(o.x, o.y, o.z); C.m.updateMatrixWorld(true);
    C.list.forEach((p, i) => { if (!p.on) { P.setXYZW(i, 0, -99, 0, 0); return; } if (p.on === 1 && dt > 0) { C.live = Math.max(C.live, .5); p.vy -= 9.81 * dt; const k = 1 - .25 * dt; p.vx *= k; p.vz *= k; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.b += p.wa * dt; if (p.vy < 0) { const g = this.snowY(p.x, p.z, this.s); if (p.y < g + p.r * .3) { p.y = g + p.r * .25; if (p.vy < -2.2 && p.r > .035) { p.vy *= -.22; p.vx *= .5; p.vz *= .5; p.r *= .86; } else if (Math.hypot(p.vx, p.vz) > .8) { p.vy = 0; const q = Math.exp(-dt * 5); p.vx *= q; p.vz *= q; } else p.on = 2; } } }
      P.setXYZW(i, p.x - o.x, p.y - o.y, p.z - o.z, p.r); R.setXYZW(i, p.a, p.b, p.k, 0); }); P.needsUpdate = R.needsUpdate = true;
  }
  // снежный взрыв: пыль, крупа и комья разом
  burst(x, y, z, vx, vy, vz, n, size = 1) {
    const R = () => Math.random() - .5, v = Math.hypot(vx, vz); for (let i = 0; i < n * 1.6; i++) { const k = .35 + Math.random() * .9; this.clod(x + R() * size, y + Math.random() * .3, z + R() * size, vx * k + R() * (2 + v * .4), (vy + v * .13) * (.4 + Math.random()), vz * k + R() * (2 + v * .4), .012 + Math.random() ** 4 * .075 * size); }
    for (let i = 0; i < n * .55; i++) { const k = .2 + Math.random() * .6; this.puff(x + R() * size, y + Math.random() * .5, z + R() * size, vx * k + R() * 2.4, (vy + v * .13) * (.3 + Math.random() * .8), vz * k + R() * 2.4, .5 + Math.random() * .9 * size, .26 + Math.random() * .22, 1.1 + Math.random() * 1.9); }
    for (let i = 0; i < n * 7; i++) { const k = .3 + Math.random() * 1.1; this.grain(x + R() * size, y + Math.random() * .4, z + R() * size, vx * k + R() * (3 + v * .5), (vy + v * .25) * (.2 + Math.random() * 1.1), vz * k + R() * (3 + v * .5)); }
  }
  // ---------- Снежная крупа: мелкие искры, которые летят по баллистике и сверкают в свете ----------
  makeGrains() {
    const n = 1500, g = new THREE.BufferGeometry(); for (const [k, c] of [['position', 3], ['aS', 2]]) { const a = new THREE.BufferAttribute(new Float32Array(n * c), c); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); }
    const m = mat(LIGHT + /* glsl */`attribute vec2 aS; varying vec3 vL; varying float vA; uniform float uPx; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv; float px=aS.x*uPx/max(-mv.z,.1); gl_PointSize=clamp(px,1.3,16.); vA=aS.y*min(1.,px/1.3)*smoothstep(.35,.9,-mv.z); vec3 w=(modelMatrix*vec4(position,1.)).xyz; vL=lamps(w,vec3(0.,1.,0.),1.4)*1.3+head(w,vec3(0.,1.,0.),1.8)*.9+tail(w)+AMB; }`,
      'varying vec3 vL; varying float vA; void main(){ if(behind(gl_FragCoord)<0.) discard; vec2 p=gl_PointCoord-.5; gl_FragColor=vec4(vL*1.25,vA*smoothstep(.5,.2,length(p))); }', { uPx: { value: 800 } }, { transparent: true, depthWrite: false });
    const p = new THREE.Points(g, m); p.frustumCulled = false; p.matrixAutoUpdate = false; p.renderOrder = 3; this.fx.add(p); this.grains = { g, m, p, n, i: 0, life: new Float32Array(n), d: new Float32Array(n * 7), alive: 0 };
  }
  grain(x, y, z, vx, vy, vz, r = .010 + Math.random() ** 2 * .022, life = .7 + Math.random() * 1.1) { const G = this.grains, i = G.i++ % G.n; G.life[i] = life; G.d.set([x - this.props.o.x, y - this.props.o.y, z - this.props.o.z, vx, vy, vz, r], i * 7); G.alive = 1; }
  updateGrains(dt) {
    const G = this.grains, o = this.props.o; if (G.ox !== o.x || G.oz !== o.z) { if (G.ox !== undefined) for (let i = 0; i < G.n; i++) { G.d[i * 7] += G.ox - o.x; G.d[i * 7 + 1] += G.oy - o.y; G.d[i * 7 + 2] += G.oz - o.z; } G.ox = o.x; G.oy = o.y; G.oz = o.z; G.p.matrix.makeTranslation(o.x, o.y, o.z); G.p.updateMatrixWorld(true); }
    if (!G.alive) return; const P = G.g.attributes.position, S = G.g.attributes.aS, d = G.d, q = Math.exp(-dt * 1.3); let al = 0; for (let i = 0; i < G.n; i++) { if (G.life[i] <= 0) { S.array[i * 2 + 1] = 0; continue; } al = 1; G.life[i] -= dt; const k = i * 7; d[k + 3] *= q; d[k + 5] *= q; d[k + 4] = d[k + 4] * q - 7.5 * dt; d[k] += d[k + 3] * dt; d[k + 1] += d[k + 4] * dt; d[k + 2] += d[k + 5] * dt; P.array[i * 3] = d[k]; P.array[i * 3 + 1] = d[k + 1]; P.array[i * 3 + 2] = d[k + 2]; S.array[i * 2] = d[k + 6]; S.array[i * 2 + 1] = Math.min(1, G.life[i] * 2.5); } G.alive = al; P.needsUpdate = S.needsUpdate = true;
  }
  // снег осыпается с ели: от удара или сам по себе
  dump(t, x, gy, z, k) { const h = t.h, n = Math.round(6 + 16 * k); for (let i = 0; i < n; i++) { const f = .15 + Math.random() * .7, R = h * .20 * (1 - f) + .2, a = Math.random() * 6.28, d = R * (.3 + Math.random() * .7); this.puff(x + Math.cos(a) * d, gy + f * h, z + Math.sin(a) * d, (Math.random() - .5) * .6, -.6 - Math.random() * 1.6, (Math.random() - .5) * .6, .35 + Math.random() * .6, .22 + .22 * k, 1.6 + Math.random() * 1.8); if (k > .4 && i % 2) this.clod(x + Math.cos(a) * d, gy + f * h * .8, z + Math.sin(a) * d, (Math.random() - .5), -.5, (Math.random() - .5), .03 + Math.random() * .07); for (let j = 0; j < 5; j++) this.grain(x + Math.cos(a) * d, gy + f * h - j * .15, z + Math.sin(a) * d, Math.random() - .5, -Math.random(), Math.random() - .5, undefined, 2.2); } }
  ambient(dt) { cityLod(this); if (!(dt > 0)) return; for (const c of this.chunks) if (c.ready && c.house.visible && Math.random() < dt * 5) { const p = c.house.getWorldPosition(this.smk || (this.smk = new THREE.Vector3())); if (Math.abs(c.idx * CH + 32 - this.s) < 150) { const e = [[1.7, 6.6, -.6], [-2, 7, 1], [1.3, 7.7, -1.5]][this.houses.indexOf(c.house.geometry)], h = c.house.rotation.y, a = Math.sin(h), b = Math.cos(h); this.puff(p.x + b * e[0] + a * e[2], p.y + e[1], p.z - a * e[0] + b * e[2], -.5, 2.0 + Math.random(), -.25, .5 + Math.random() * .3, .30, 5 + Math.random() * 2); } } if ((this.amb = (this.amb === undefined ? 2 : this.amb) - dt) > 0) return; this.amb = 1.8 + Math.random() * 4.5; const L = []; for (const c of this.chunks) if (c.ready && c.obs) for (const o of c.obs) if (o.kind === 'tree' && o.t.s > this.s + 8 && o.t.s < this.s + 55) L.push(o); if (L.length) { const o = L[Math.random() * L.length | 0]; this.dump(o.t, o.x, o.gy, o.z, .25); } }
  // колея: кузов и колёса продавливают бруствер, выдавленный снег ложится валиком по краям
  carve(s, u, rel, x, z) {
    const tn = Math.tan(clamp(rel, -1.2, 1.2)), hw = Math.min(1.9, .86 / Math.max(.4, Math.cos(rel))), len = 2.0 * Math.abs(Math.cos(rel)) + .8 * Math.abs(Math.sin(rel)), XS = World.XS, nx = XS.length; let any = 0;
    for (const c of this.chunks) { if (!c.ready) continue; const s0 = c.idx * CH, a0 = Math.max(0, Math.ceil(s - len - s0)), a1 = Math.min(CH, Math.floor(s + len - s0)); if (a0 > a1) continue; const g = c.ground.geometry.attributes, P = g.position.array, N = g.normal.array, oy = c.g.position.y; let ch = 0;
      for (let a = a0; a <= a1; a++) { const S = s0 + a, uc = u + (S - s) * tn, y0 = this.road.y(S) - oy; for (let b = 0; b < nx; b++) { const U_ = XS[b], d = Math.abs(U_ - uc); if (Math.abs(U_) < ROAD + .15 || d > hw + .5) continue; const k = (a * nx + b) * 3 + 1; if (d <= hw) { const y = y0 + Road.tread(U_, S) - .03 + .05 * Math.sin(S * 5.1 + U_ * 9.); if (P[k] > y + .01) { P[k] = y; ch = 1; } } else { const y = y0 + World.relief(U_, S) + .11 + .05 * Math.sin(S * 3.7 + U_ * 5.); if (P[k] < y && P[k] > y - .2) { P[k] = y; ch = 1; } } } }
      if (!ch) continue; any = 1; for (let a = Math.max(0, a0 - 1); a <= Math.min(CH, a1 + 1); a++) for (let b = 1; b < nx - 1; b++) { if (Math.abs(XS[b]) < ROAD - .2) continue; const k = a * nx + b, l = (k - 1) * 3, r = (k + 1) * 3, d = Math.max(0, a - 1) * nx * 3 + b * 3, e = Math.min(CH, a + 1) * nx * 3 + b * 3, ax = P[r] - P[l], ay = P[r + 1] - P[l + 1], az = P[r + 2] - P[l + 2], bx = P[e] - P[d], by = P[e + 1] - P[d + 1], bz = P[e + 2] - P[d + 2]; let X = by * az - bz * ay, Y = bz * ax - bx * az, Z = bx * ay - by * ax; const q = (Y < 0 ? -1 : 1) / (Math.hypot(X, Y, Z) || 1); N[k * 3] = X * q; N[k * 3 + 1] = Y * q; N[k * 3 + 2] = Z * q; }
      g.position.needsUpdate = g.normal.needsUpdate = true; const L = c.lumps.geometry.attributes.iP, o = c.g.position; let lc = 0; for (let i = 0; i < 170; i++) if (L.getW(i) > 0 && (L.getX(i) + o.x - x) ** 2 + (L.getZ(i) + o.z - z) ** 2 < 2.4) { L.setW(i, 0); lc = 1; } if (lc) L.needsUpdate = true; }
    return any;
  }
  // ---------- Снежная пыль ----------
  makePuffs() {
    const n = 560, geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); geo.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const tex = canvas(128, 128, (g) => { const r = rng(3); for (let i = 0; i < 46; i++) { const a = r() * 6.28, d = r() * 34, x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, R = 12 + r() * 18, k = g.createRadialGradient(x, y, 0, x, y, R); k.addColorStop(0, 'rgba(255,255,255,.17)'); k.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = k; g.fillRect(0, 0, 128, 128); } });
    const m = mat(LIGHT + /* glsl */`attribute vec3 aS; varying vec3 vL; varying vec2 vA; uniform float uPx;
      void main(){ vec4 mv=viewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv; gl_PointSize=min(aS.x*uPx/max(-mv.z,.1),1000.);
      vA=vec2(aS.y*mix(smoothstep(.8,3.,-mv.z),smoothstep(3.,14.,-mv.z)*.6,uInline),aS.z); vL=lamps(position,vec3(0.,1.,0.),1.2)+head(position,vec3(0.,1.,0.),1.6)*.5+tail(position)*1.2+AMB; }`,
      `varying vec3 vL; varying vec2 vA; uniform sampler2D uT; void main(){ vec2 p=gl_PointCoord-.5; float c=cos(vA.y),s=sin(vA.y); float a=texture2D(uT,mat2(c,s,-s,c)*p*.95+.5).a*vA.x; a*=smoothstep(0.,.5,behind(gl_FragCoord)); gl_FragColor=vec4(vL*.8,a); }`,
      { uT: { value: tex }, uPx: { value: 800 } }, { transparent: true, depthWrite: false });
    const p = new THREE.Points(geo, m); p.frustumCulled = false; this.fx.add(p);
    this.puffs = { geo, m, i: 0, list: Array.from({ length: n }, () => ({ life: 0 })) };
  }
  puff(x, y, z, vx, vy, vz, size, a, life) {
    Object.assign(this.puffs.list[this.puffs.i++ % this.puffs.list.length], { x, y, z, vx, vy, vz, size, a, life, max: life, rot: Math.random() * 6 });
  }
  updatePuffs(dt) {
    const P = this.puffs.geo.attributes.position, S = this.puffs.geo.attributes.aS;
    this.puffs.list.forEach((p, i) => {
      if (p.life > 0) {
        p.life -= dt; const k = Math.exp(-1.8 * dt); p.vx *= k; p.vz *= k; p.vy = p.vy * k - .35 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.size += dt * 1.9; p.rot += dt * .3;
        const t = 1 - p.life / p.max; P.setXYZ(i, p.x, p.y, p.z); S.setXYZ(i, p.size, p.a * Math.min(1, t * 8) * Math.max(0, 1 - t) ** 1.4, p.rot);
      } else S.setXYZ(i, 0, 0, 0);
    });
    P.needsUpdate = S.needsUpdate = true;
  }
  // ---------- Снегопад: каждая снежинка вытянута вдоль своего движения ----------
  makeSnow() {
    const n = 7000, g = new THREE.InstancedBufferGeometry(), r = rng(11), a = new Float32Array(n * 4);
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    for (let i = 0; i < n * 4; i++) a[i] = r(); g.setAttribute('aR', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
    this.mSnow = mat(LIGHT + /* glsl */`attribute vec4 aR; uniform vec3 uOff,uVel,uBox; uniform vec2 uRes; uniform float uNear; varying vec3 vL; varying vec2 vQ; varying float vA;
      void main(){ vec3 p=mod(aR.xyz*uBox+uOff+vec3(sin(uTime*1.3+aR.w*40.),0.,cos(uTime*1.1+aR.w*50.))*.35,uBox)-uBox*.5;
        vec3 w=p+cameraPosition; vec4 a=projectionMatrix*viewMatrix*vec4(w,1.), b=projectionMatrix*viewMatrix*vec4(w-uVel*.016,1.);
        float d=length(p); vec3 L=lamps(w,vec3(0.,1.,0.),1.4)*1.3+head(w,vec3(0.,1.,0.),1.8)*.8+AMB;
        if(a.w<.15||b.w<.15||d<uNear){ gl_Position=vec4(2.,2.,2.,1.); vL=vec3(0.); vQ=vec2(0.); vA=0.; return; }
        vec2 A=a.xy/a.w,B=b.xy/b.w,D=(B-A)*uRes; float len=length(D); vec2 t=len>.001?D/len:vec2(0.,1.), nn=vec2(-t.y,t.x);
        float r=max((.011+.016*aR.w*aR.w)/a.w*uRes.y,.95); r=min(r,uRes.y*.0065);
        vec2 px=nn*r*position.x+t*mix(-r,len+r,position.y); gl_Position=vec4((A+px/uRes)*a.w,a.zw);
        vL=L; vQ=vec2(position.x,position.y*2.-1.); vA=min(1.,2.6*r/(len*.6+2.*r))*smoothstep(uBox.x*.5,uBox.x*.32,d)*smoothstep(uNear,uNear+.8,d); }`,
      `varying vec3 vL; varying vec2 vQ; varying float vA; void main(){ if(behind(gl_FragCoord)<0.) discard; float a=(1.-vQ.x*vQ.x)*(1.-vQ.y*vQ.y*vQ.y*vQ.y); gl_FragColor=vec4(vL*1.2+.006,a*vA); }`,
      { uOff: { value: new THREE.Vector3() }, uVel: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(44, 18, 44) }, uRes: { value: new THREE.Vector2(1, 1) }, uNear: { value: 1.5 } },
      { transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const m = new THREE.Mesh(g, this.mSnow); m.frustumCulled = false; this.snowScene.add(m); this.snowGeo = g; this.drift = new THREE.Vector3();
  }
  updateSnow(cam, camVel, dt) {
    const u = this.mSnow.uniforms, g = Math.max(0, Math.sin(U.uTime.value * .21) * .6 + Math.sin(U.uTime.value * .083 + 2) * .7), wind = [-1.1 - 2.6 * g, -1.7 - .4 * g, -.5 - 1.2 * g], B = u.uBox.value, D = this.drift;
    D.x += wind[0] * dt; D.y += wind[1] * dt; D.z += wind[2] * dt;
    const md = (v, b) => ((v % b) + b) % b;
    u.uOff.value.set(md(D.x - cam.x + B.x / 2, B.x), md(D.y - cam.y + B.y / 2, B.y), md(D.z - cam.z + B.z / 2, B.z));
    u.uVel.value.set(wind[0] - camVel.x, wind[1] - camVel.y, wind[2] - camVel.z);
  }
}
World.XS = (h => [...h.map(x => -x).reverse(), 0, ...h])([1.8, 3.6, 4.5, 4.8, 5.05, 5.3, 5.55, 5.8, 6.05, 6.3, 6.6, 6.9, 7.3, 7.8, 8.4, 9.1, 10, 11.2, 12.8, 15, 18, 22, 27, 34, 42]);
