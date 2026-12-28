// Езда, камеры, рендер, интерфейс.
'use strict';
const $ = id => document.getElementById(id), KEY = 'semerka-8';
const DEF = { gfx: 'auto', scale: 100, mb: 0, mirrors: 1, snow: 1, hud: 1, nav: 1, fps: 0, manual: 0, assist: 85, steer: 100, look: 100, mute: 0, st: 3, best: 0, bestDrift: 0,
  vol: { all: 85, eng: 100, snow: 100, wind: 80, rad: 45 }, seat: { fov: 66, x: 0, y: 0, z: 0, tilt: 0 } };
const S = JSON.parse(JSON.stringify(DEF)); try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); for (const k in o) if (k in DEF) S[k] = typeof DEF[k] === 'object' ? { ...DEF[k], ...o[k] } : o[k]; } catch (e) { }
try { const o = JSON.parse(localStorage.getItem('semerka-7') || 'null'); if (o && !localStorage.getItem(KEY)) for (const k of ['best', 'bestDrift', 'manual', 'seat', 'steer', 'look']) if (k in o) S[k] = o[k]; } catch (e) { }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } };

// ---------- Физика: заднеприводная машина на снегу ----------
// Мотор, сцепление и задние колёса — отдельные вращающиеся массы; кузов стоит на четырёх пружинах.
const GEARS = [3.67, 2.10, 1.36, 1.0, .82], FINAL = 4.1, MASS = 1030, IZ = 1400, LA = 1.16, LB = 1.264, WRAD = .29, IE = .15, MW = 27, RPS = 9.5493;
const TQ = [[0, 60], [800, 96], [1500, 130], [2500, 153], [3500, 163], [4500, 159], [5500, 141], [6300, 116], [7000, 60]], torque = n => { let i = 1; while (i < TQ.length - 1 && n > TQ[i][0]) i++; const [a, b] = TQ[i - 1], [c, d] = TQ[i]; return lerp(b, d, clamp((n - a) / (c - a), 0, 1)); };
const grip = s => Math.sin(1.5 * Math.atan(7.2 * s)), n1 = x => { const i = Math.floor(x), f = x - i, h = k => { const q = Math.sin(k * 127.1) * 43758.5453; return q - Math.floor(q); }; return lerp(h(i), h(i + 1), f * f * (3 - 2 * f)) * 2 - 1; };
class Car {
  constructor() { this.fire = true; this.ign = 0; this.reset({ x: 0, z: 0, h: 0 }, 0); }
  reset(p, s) { Object.assign(this, { x: p.x, z: p.z, h: p.h, vx: 0, vz: 0, w: 0, steer: 0, sv: 0, gear: 1, rpm: 850, we: 89, ww: 0, lock: false, ta: 0, cut: false, load: 0, tg: 0, spin: 0, shift: 0, s, u: 0, ax: 0, ay: 0, rf: 0, rr: 0, beta: 0, slip: 0, slipF: 0, vf: 0, vl: 0, sp: 0, bump: 0, bank: 0, hb: 0, thr: 0, brk: 0, hz: 0, hv: 0, px: 0, pv: 0, rz: 0, rv: 0, wh: [0, 0, 0, 0], knocks: [], di: 0 }); }
  start() { this.ign = .85; this.fire = false; }
  step(dt, I, road) {
    const sh = Math.sin(this.h), ch = Math.cos(this.h), vf = this.vx * sh + this.vz * ch, vl = this.vx * ch - this.vz * sh, sp = Math.hypot(vf, vl), L = LA + LB, as = S.assist / 100;
    const beta = sp > 2.5 && vf > 0 ? Math.atan2(vl, vf) : 0; this.beta = beta;
    // руль: водитель задаёт увод передних колёс, а сами колёса тянет туда, куда едет машина — отсюда живой самовозврат в заносе
    const vlf = vl + LA * this.w, al = vf > 1.5 ? clamp(Math.atan2(vlf, vf), -.62, .62) * smooth(2, 7, sp) : 0, tgt = clamp(I.steer * lerp(.58, .150, smooth(2, 17, sp)) * (1 + .7 * this.di) + al * (.26 + .72 * as), -.64, .64), wn = 17 * (.4 + .6 * S.steer / 100);
    this.sv += ((tgt - this.steer) * wn * wn - this.sv * wn * 1.7) * dt; this.sv = clamp(this.sv, -5.2 * S.steer / 100, 5.2 * S.steer / 100); this.steer = clamp(this.steer + this.sv * dt, -.64, .64);
    // коробка
    let thr = I.thr, brk = I.brk; if (this.gear === 0) [thr, brk] = [I.brk, I.thr];
    if (this.ign > 0) { this.ign -= dt; thr = 0; if (this.ign <= 0) { this.fire = true; this.we = 175; } }
    if (!S.manual) { if (sp < .6 && I.brk > .3 && this.gear > 0 && !I.thr) { this.gear = 0; this.lock = false; } else if (this.gear === 0 && I.thr > .3 && vf > -.8) { this.gear = 1; this.lock = false; } }
    const hb = this.hb = I.hb, dir = this.gear ? 1 : -1; let Gt = (this.gear ? GEARS[this.gear - 1] : 3.53) * FINAL / WRAD; this.tg += dt;
    if (!S.manual && this.gear > 0 && this.shift <= 0 && hb < .2 && this.fire) { const gr = Math.abs(vf) * Gt * RPS, up = this.gear < 5 ? GEARS[this.gear] / GEARS[this.gear - 1] : 1, dn = this.gear > 1 ? GEARS[this.gear - 2] / GEARS[this.gear - 1] : 1, sl = Math.abs(beta) > .16;
      if (this.gear < 5 && this.tg > .45 && this.rpm > (sl ? 6250 : lerp(2700, 5750, thr)) && gr * up > 1500 + 900 * thr && (thr > .05 || gr > 4300)) this.change(1);
      else if (this.gear > 1 && this.tg > .5 && gr < lerp(1450, 2700, thr) && gr * dn < 5000) this.change(-1); }
    if (this.shift > 0) this.shift = Math.max(0, this.shift - dt / .30); const open_ = this.shift > .32; if (open_) thr = this.down ? .35 : 0;
    const ab = Math.abs(beta); if (hb > .3 && sp > 5) this.di = 1; else this.di = Math.max(0, this.di - dt * (ab > .16 && thr > .3 ? .16 : .9)); // намеренный занос: начат ручником и держится газом
    const tc = (1 - .80 * as * smooth(1.6, 5.5 + 5 * this.di, this.spin)) * (1 - .85 * as * (1 - this.di) * smooth(.10, .26, ab)); // помощник не даёт впустую шлифовать снег
    this.ta += (thr * tc - this.ta) * Math.min(1, dt * 16); 
    if (this.rpm > 6450) this.cut = true; else if (this.rpm < 6250) this.cut = false;
    // вес на осях и сцепление с дорогой
    const tr = clamp(this.ax, -7, 7) * MASS * .5 / L, rough = 1 - .25 * this.bank, Nf = MASS * 9.81 * LB / L - tr, Nr = MASS * 9.81 * LA / L + tr, cap = .70 * rough * Nr * (1 + .5 * clamp(this.wj || 0, -.3, .3)), capF = .75 * rough * Nf;
    // мотор — сцепление — задние колёса: четыре малых шага
    const vr = vl - LB * this.w, hd = dt / 4, eng = this.shift > 0 ? smooth(.32, .02, this.shift) : 1; let Fr = 0, Fyr = 0, te = 0;
    for (let k = 0; k < 4; k++) {
      const D = Math.max(Math.abs(vf), Math.abs(this.ww), 2.5), sx = (this.ww - vf) / D, sy = vr / D, sl = Math.hypot(sx, sy) + 1e-6, F = cap * grip(sl), fx = F * sx / sl, fy = -F * sy / sl; Fr += fx / 4; Fyr += fy / 4;
      const n = this.we * RPS; te = this.fire ? torque(n) * clamp((this.cut ? 0 : this.ta) + clamp((900 - n) / 260, 0, .45), 0, 1) - (13 + n * .0052) * (1 - .75 * this.ta) : -(20 + this.we * .3); if (this.ign > 0) te = (24 + 6 * Math.sin(this.ign * 60) - this.we) * 4;
      const wg = this.ww * Gt * dir, Tcap = open_ || hb > .25 ? 0 : 265 * eng * smooth(930, 930 + 1000 * (1 - .4 * (1 - this.ta)), n), bfr = hb * 5200 + brk * 1900; let mw = MW, Fw = -fx; const Iw = MW / (Gt * Gt);
      if (this.lock) { const a = (te - fx * dir / Gt) / (IE + Iw), Tc = te - IE * a; if (Math.abs(Tc) > Tcap) this.lock = false; }
      if (this.lock) { mw = MW + IE * Gt * Gt; Fw += te * Gt * dir; this.ww += Fw / mw * hd; this.we = this.ww * Gt * dir; }
      else { const d0 = this.we - wg, Tc = Math.sign(d0) * Tcap; this.we += (te - Tc) / IE * hd; this.ww += (Fw + Tc * Gt * dir) / MW * hd; const d1 = this.we - this.ww * Gt * dir; if (Tcap > 40 && d0 * d1 <= 0) { this.lock = true; const v = (this.we * IE + this.ww * Gt * dir * Iw) / (IE + Iw); this.we = v; this.ww = v / Gt * dir; } }
      const bd = bfr / mw * hd; this.ww = Math.abs(this.ww) < bd ? 0 : this.ww - Math.sign(this.ww) * bd; if (this.lock) this.we = this.ww * Gt * dir; this.we = clamp(this.we, 0, 720);
    }
    this.rpm = this.we * RPS; this.spin = Math.max(0, (this.ww - vf) * dir); this.load += (clamp(this.fire ? (this.cut ? 0 : this.ta) : 0, 0, 1) - this.load) * Math.min(1, dt * 22);
    // передние колёса
    const cs = Math.cos(this.steer), sn = Math.sin(this.steer), vxf = vf * cs + vlf * sn, vyf = vlf * cs - vf * sn, Df = Math.max(Math.abs(vxf), 2.5), aF = vyf / Df, bf = brk * .93, Bf = -Math.sign(vxf) * bf * capF * Math.min(1, Math.abs(vxf) * 1.5), Fyf = -capF * grip(Math.abs(aF)) * Math.sign(aF) * Math.sqrt(1 - .75 * bf * bf);
    const gr = (road.y(this.s + 1.5) - road.y(Math.max(0, this.s - 1.5))) / 3 * MASS * 9.81 * Math.cos(this.h - road.at(this.s).h), res = .44 * sp * sp + 110 * Math.min(1, sp * 2) + 900 * this.bank * Math.min(1, sp), Fx = Fr + Bf * cs - Fyf * sn - gr * smooth(.1, 1.5, sp) - res * vf / (sp + .01), Fy = Fyr + Fyf * cs + Bf * sn - res * vl / (sp + .01);
    const ax = Fx / MASS, ay = Fy / MASS; this.ax += (ax - this.ax) * Math.min(1, dt * 20); this.ay += (ay - this.ay) * Math.min(1, dt * 20);
    this.vx += (sh * ax + ch * ay) * dt; this.vz += (ch * ax - sh * ay) * dt; this.w += (LA * (Fyf * cs + Bf * sn) - LB * Fyr) / IZ * dt; this.w *= Math.exp(-dt * (.25 + 1.15 * as));
    const bl = lerp(.09, .72, this.di); if (Math.abs(beta) > bl) this.w += (beta - Math.sign(beta) * bl) * dt * lerp(13, 10, this.di) * as; // не даём развернуться
    if (sp < .35 && thr < .05) { const k = Math.exp(-dt * 7); this.vx *= k; this.vz *= k; this.w *= k; }
    this.x += this.vx * dt; this.z += this.vz * dt; this.h += this.w * dt;
    // бруствер
    const q = road.find(this.x, this.z, this.s); this.s = q.s; this.u = q.u; const ov = Math.abs(q.u) - (ROAD + .25), sd = Math.sign(q.u), rc = Math.cos(q.h), rs = Math.sin(q.h); this.bump = 0; this.bank = 0;
    if (ov > 0) { const vo = (this.vx * rc - this.vz * rs) * sd; this.bank = Math.min(1, ov); if (vo > 0) this.bump = vo; const k = -(ov * 26 + Math.max(0, vo) * 5) * dt * sd; this.vx += rc * k; this.vz -= rs * k;
      if (ov > 1.5) { const c = (ov - 1.5) * sd; this.x -= rc * c; this.z += rs * c; if (vo > 0) { this.vx -= rc * vo * sd * 1.2; this.vz += rs * vo * sd * 1.2; } } }
    if (q.s < 6) { const v = this.vx * rs + this.vz * rc; if (v < 0) { this.vx -= rs * v; this.vz -= rc * v; } }
    // подвеска: неровности под каждым колесом, клевки и крены
    let Fh = 0, Mp = 0, Mr = 0, jn = 0; const kS = 21000, cS = 1500, mv = Math.min(1, sp * .4);
    for (let i = 0; i < 4; i++) { const xw = i % 2 ? -.69 : .69, zw = i < 2 ? 1.212 : -1.212, d = this.s + zw * Math.cos(this.h - q.h), t = i % 2 ? 31.7 : 0, y = mv * (.0065 * n1(d * .55 + t) + .0050 * n1(d * 1.7 + t * 2) + .0028 * n1(d * 4.3 + t) + this.bank * .035 * n1(d * 1.1 + t)), yv = clamp((y - this.wh[i]) / dt, -1.2, 1.2); this.wh[i] = y;
      const c = this.hz - zw * this.px + xw * this.rz, cv = this.hv - zw * this.pv + xw * this.rv, F = -kS * (c - y) - cS * (cv - yv); Fh += F; Mp -= zw * F; Mr += xw * F; if (i > 1) jn += F; if (Math.abs(yv) > .42 && !(this.kt > 0)) { this.kt = .09; this.knocks.push(Math.abs(yv) * .55); } }
    this.kt = (this.kt || 0) - dt; this.wj = jn / Nr; this.hv += Fh / MASS * dt; this.hz += this.hv * dt; this.pv += (Mp - MASS * this.ax * .85) / 1250 * dt; this.px += this.pv * dt; this.rv += (Mr + MASS * this.ay * .58 - 14000 * this.rz) / 420 * dt; this.rz += this.rv * dt;
    this.vf = vf; this.vl = vl; this.sp = sp; this.rf += vf / WRAD * dt; this.rr += this.ww / WRAD * dt;
    this.slip = clamp((Math.abs(vr) - .5) / 5 + Math.max(0, Math.abs(this.ww - vf) - .5) / 8, 0, 1.2) * Math.min(1, sp + this.spin); this.slipF = clamp((Math.abs(aF) - .1) * 2 * Math.min(1, sp / 6) + bf * .3 * Math.min(1, sp / 8), 0, 1); this.thr = thr; this.brk = brk;
  }
  change(d) { const g = clamp(this.gear + d, S.manual ? 0 : 1, 5); if (g !== this.gear) { this.gear = g; this.shift = 1; this.down = d < 0; this.lock = false; this.tg = 0; this.clunk = 1; } }
}

// ---------- Рендер ----------
const G = { mode: 'load', cam: 0, t: 0, pts: 0, combo: 1, dr: 0, drT: 0, still: 0, msg: 0, look: 0, lookT: 0, lookY: 0, hi: 0, wip: 1, wipT: 0, scaleA: 1 };
const R = new THREE.WebGLRenderer({ canvas: $('c'), antialias: false, powerPreference: 'high-performance', stencil: false }); R.autoClear = false; R.toneMapping = THREE.NoToneMapping; R.outputColorSpace = THREE.LinearSRGBColorSpace; R.info.autoReset = false;
const HF = THREE.HalfFloatType, rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: HF, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o });
const mir = { mid: rt(576, 132, { depthBuffer: true }), left: rt(288, 152, { depthBuffer: true }), right: rt(192, 102, { depthBuffer: true }) };
const FSQ = 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }', qg = new THREE.PlaneGeometry(2, 2), qc = new THREE.OrthographicCamera(), qs = new THREE.Scene(), qm = new THREE.Mesh(qg); qm.frustumCulled = false; qs.add(qm);
const pass = (m, t, clear) => { qm.material = m; R.setRenderTarget(t); if (clear) R.clear(); R.render(qs, qc); }, fm = (fs, u, o = {}) => new THREE.ShaderMaterial({ vertexShader: FSQ, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false, ...o });
const mFog = mat(FSQ, /* glsl */`varying vec2 v; uniform sampler2D tC; uniform mat4 uIVP,uPVP; uniform vec3 uCam; uniform float uMB;
  void main(){ float z=texture2D(uDepth,v).r; vec4 h=uIVP*vec4(vec3(v,z)*2.-1.,1.); vec3 w=h.xyz/h.w; vec4 q=uPVP*vec4(w,1.); vec2 vel=(v-(q.xy/q.w*.5+.5))*uMB; float l=length(vel); vel*=min(1.,.035/max(l,1e-5)); l=min(l,.035);
    vec3 c=vec3(0.); float j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));
    if(l<.0008) c=min(texture2D(tC,v).rgb,30.); else { for(int i=0;i<9;i++) c+=min(texture2D(tC,v-vel*((float(i)+j)/9.-.5)).rgb,30.); c/=9.; }
    vec3 rd=w-uCam; float d=length(rd); gl_FragColor=vec4(fogged(c,uCam,rd/d,min(d,420.))+(uHSo>.5?beam(uCam,rd/d,d,j):vec3(0.)),1.); }`, { tC: { value: null }, uIVP: { value: new THREE.Matrix4() }, uPVP: { value: new THREE.Matrix4() }, uCam: { value: v3() }, uMB: { value: 0 } }, { depthTest: false, depthWrite: false });
const mDown = fm(`varying vec2 v; uniform sampler2D t; uniform vec2 p; uniform float k; void main(){ vec3 c=vec3(0.); for(int x=0;x<2;x++) for(int y=0;y<2;y++) c+=min(texture2D(t,v+(vec2(x,y)-.5)*2.*p).rgb,20.); c*=.25; if(k>.5){ float m=max(c.r,max(c.g,c.b)); c*=smoothstep(.35,2.2,m); } gl_FragColor=vec4(c,1.); }`, { t: { value: null }, p: { value: new THREE.Vector2() }, k: { value: 0 } });
const mUp = fm(`varying vec2 v; uniform sampler2D t; uniform vec2 p; void main(){ vec3 c=texture2D(t,v).rgb*4.; for(int i=0;i<4;i++){ vec2 o=i==0?vec2(1.,0.):i==1?vec2(-1.,0.):i==2?vec2(0.,1.):vec2(0.,-1.); c+=texture2D(t,v+o*p).rgb*2.; vec2 d=i==0?vec2(1.,1.):i==1?vec2(-1.,1.):i==2?vec2(1.,-1.):vec2(-1.,-1.); c+=texture2D(t,v+d*p).rgb; } gl_FragColor=vec4(c/16.,1.); }`, { t: { value: null }, p: { value: new THREE.Vector2() } }, { blending: THREE.AdditiveBlending, transparent: true });
const mOut = fm(/* glsl */`varying vec2 v; uniform sampler2D t,b; uniform float uT,uE,uV,uS; uniform vec2 r;
  vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
  vec3 px(vec2 p,vec3 g,float e){ return aces((min(texture2D(t,p).rgb,40.)+g)*e); }
  void main(){ vec2 q=v-.5; float d=dot(q,q); vec3 g=texture2D(b,v).rgb*.13; float e=uE*(1.-d*.85*uV); vec2 o=1./r; vec3 c=px(v,g,e),n1=px(v+vec2(o.x,0.),g,e),n2=px(v-vec2(o.x,0.),g,e),n3=px(v+vec2(0.,o.y),g,e),n4=px(v-vec2(0.,o.y),g,e);
    // резкость по местному контрасту: мелочи чётче, без ореолов
    vec3 lo=min(c,min(min(n1,n2),min(n3,n4))),hi=max(c,max(max(n1,n2),max(n3,n4))),a=sqrt(clamp(min(lo,1.-hi)/max(hi,1e-3),0.,1.)); vec3 w=-a*uS; c=clamp((c+(n1+n2+n3+n4)*w)/(1.+4.*w),lo*.85,min(hi*1.12,1.));
    c=mix(c,c*c*(3.-2.*c),.16); c=pow(c,vec3(1./2.2)); float n=fract(sin(dot(gl_FragCoord.xy+uT*61.,vec2(12.9898,78.233)))*43758.5453); gl_FragColor=vec4(c+(n-.5)*.010,1.); }`, { t: { value: null }, b: { value: null }, uT: { value: 0 }, uE: { value: 1.32 }, uS: { value: .155 }, uV: { value: 1 }, r: { value: new THREE.Vector2() } });
let A, B, bl = [], W = 1, H = 1; const cam = new THREE.PerspectiveCamera(66, 1, .04, 60), camW = new THREE.PerspectiveCamera(66, 1, .3, 900), camM = new THREE.PerspectiveCamera(14, 4.4, .3, 500), main = new THREE.Scene(), pv = new THREE.Matrix4(), vp = new THREE.Matrix4();
const bg = new THREE.Mesh(qg, mFog); bg.frustumCulled = false; bg.renderOrder = -10; main.add(bg);
const Q = () => ({ auto: [G.scaleA, 4], smooth: [.65, 2], balance: [1, 4], beauty: [1.5, 4], manual: [S.scale / 100, 4] })[S.gfx];
function resize() {
  const [k, aa] = Q(), dpr = Math.min(devicePixelRatio || 1, 2), w = Math.max(320, innerWidth * dpr), h = Math.max(200, innerHeight * dpr), f = Math.min(k, Math.sqrt(3456 * 1944 / (w * h))); if (world) world.lod = S.gfx === 'smooth' ? 0 : S.gfx === 'balance' || S.gfx === 'auto' && G.scaleA < .9 ? (G.scaleA < .7 ? 0 : 1) : 2; const nw = Math.round(w * f), nh = Math.round(h * f); if (nw === W && nh === H && A && A.samples === aa) return; W = nw; H = nh;
  R.setPixelRatio(1); R.setSize(W, H, false); for (const t of [A, B, ...bl]) if (t) { if (t.depthTexture) t.depthTexture.dispose(); t.dispose(); }
  A = rt(W, H, { depthBuffer: true, samples: aa, depthTexture: new THREE.DepthTexture(W, H, THREE.UnsignedIntType) }); B = rt(W, H, { depthBuffer: true, samples: aa }); bl = []; for (let i = 0, a = W, b = H; i < 6; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); bl.push(rt(a, b)); }
  U.uDepth.value = A.depthTexture; mFog.uniforms.tC.value = A.texture; U.uScr.value.set(W, H, 1); for (const c of [cam, camW]) c.aspect = innerWidth / innerHeight; world && (world.mSnow.uniforms.uRes.value.set(W / 2, H / 2), world.puffs.m.uniforms.uPx.value = H * .9); G.cut = 1;
}
let world, car, view, snd = new Sound(), mirN = 0; const tmp = v3(), tmp2 = v3(), q1 = new THREE.Quaternion();
function render(dt) {
  const cock = G.cam === 0 && G.mode !== 'menu' && G.mode !== 'load'; car3(cock);
  world.headShadow(); // зеркала через кадр
  if (cock && S.mirrors) { const which = mirN++ % 4; U.uInline.value = 1; U.uScr.value.z = 0; const back = Math.cos(car.h - world.road.at(car.s).h) < 0;
    const one = (t, x, y, z, yaw, fov) => { camM.fov = fov; camM.aspect = t.width / t.height; camM.updateProjectionMatrix(); camM.position.set(x, y, z).applyMatrix4(view.body.matrixWorld); tmp.set(x + Math.sin(yaw), y - .035, z - Math.cos(yaw)).applyMatrix4(view.body.matrixWorld); camM.lookAt(tmp); camM.updateMatrixWorld(); world.sky.position.copy(camM.position); R.setRenderTarget(t); R.clear(); world.cull(back); R.render(world.scene, camM); R.render(world.fx, camM); };
    if (!(which & 1)) one(mir.mid, 0, 1.2, -1.2, 0, 15); else if (which === 1) one(mir.left, .95, .98, .3, .16, 24); else one(mir.right, -.95, .98, .3, -.16, 24); U.uInline.value = 0; U.uScr.value.z = 1; world.cullNone(); }
  camW.fov = cam.fov; camW.updateProjectionMatrix(); cam.updateProjectionMatrix(); camW.position.copy(cam.position); camW.quaternion.copy(cam.quaternion); camW.updateMatrixWorld(); cam.updateMatrixWorld();
  vp.multiplyMatrices(camW.projectionMatrix, camW.matrixWorldInverse); const u = mFog.uniforms; u.uIVP.value.copy(vp).invert(); u.uPVP.value.copy(G.cut ? vp : pv); u.uCam.value.copy(cam.position); u.uMB.value = S.mb ? clamp(.005 / Math.max(dt, .004), .1, .6) : 0; pv.copy(vp); G.cut = 0;
  if (cock) world.cull(Math.cos(car.h - world.road.at(car.s).h) > 0);
  world.sky.position.copy(cam.position); R.setRenderTarget(A); R.clear(); R.render(world.scene, camW); world.cullNone(); R.setRenderTarget(B); R.clear(); R.render(main, cam);
  let src = B; bl.forEach((t, i) => { mDown.uniforms.t.value = src.texture; mDown.uniforms.p.value.set(.5 / src.width, .5 / src.height); mDown.uniforms.k.value = i ? 0 : 1; pass(mDown, t); src = t; });
  for (let i = bl.length - 1; i > 0; i--) { mUp.uniforms.t.value = bl[i].texture; mUp.uniforms.p.value.set(1 / bl[i].width, 1 / bl[i].height); pass(mUp, bl[i - 1]); }
  mOut.uniforms.t.value = B.texture; mOut.uniforms.r.value.set(W, H); mOut.uniforms.b.value = bl[0].texture; mOut.uniforms.uT.value = G.t % 10; pass(mOut, null);
}
function car3(cock) { // положение машины и свет от неё
  const p = world.road.pos(car.s, car.u), e = world.road.y(car.s + 1.2) - world.road.y(Math.max(0, car.s - 1.2)), al = Math.cos(car.h - p.h), c = view.car; c.position.set(car.x, p.y + .012, car.z); c.rotation.set(-e / 2.4 * al, car.h, 0, 'YXZ');
  view.body.rotation.set(G.pitch || 0, 0, G.roll || 0); view.body.position.y = G.heave || 0; c.updateMatrixWorld(true); U.uCarInv.value.copy(view.body.matrixWorld).invert();
  const m = view.body.matrixWorld, d = (t, x, y, z) => t.value.set(x, y, z).transformDirection(m); U.uHP.value.set(0, .64, 1.95).applyMatrix4(m); d(U.uHF, 0, -.035, 1); d(U.uHL, 1, 0, 0); d(U.uHU, 0, 1, .035); U.uTP.value.set(0, .65, -2.3).applyMatrix4(m); U.uHI.value = 1; U.uHB.value += ((G.hi ? 1 : 0) - U.uHB.value) * .2; U.uTI.value = .10 + .9 * (car.brk > .1 ? 1 : 0);
  UC.uAmb.value.set(0, 0, 0); for (let i = 0; i < NL; i++) { const L = U.uLP.value[i], k = L.w / ((L.x - car.x) ** 2 + (L.y - p.y) ** 2 + (L.z - car.z) ** 2 + 60) * .75; UC.uAmb.value.addScaledVector(U.uLC.value[i], k); }
  view.view(cock); view.lights(1, car.brk > .1 ? 1 : 0, car.gear === 0 ? 1 : 0); view.wheels(car.steer, car.rf, car.rr); for (const w of view.mirs) w.material.uniforms.off.value = S.mirrors ? 0 : 1; view.nav.visible = !!S.nav; view.wsM.uniforms.uL.value.copy(UC.uAmb.value).multiplyScalar(.75).addScalar(.006);
}

// ---------- Управление ----------
const K = {}, I = { steer: 0, thr: 0, brk: 0, hb: 0 }, TT = { l: 0, r: 0, g: 0, b: 0, h: 0 }; let padB = {}, padOn = false;
const ACT = { KeyC: () => { G.cam = (G.cam + 1) % 3; G.cut = 1; }, KeyF: () => G.hi ^= 1, KeyV: () => { G.wip = (G.wip + 1) % 3; toast(['Дворники выключены', 'Дворники: медленно', 'Дворники: быстро'][G.wip]); }, KeyN: () => tune(1), KeyB: () => tune(-1), KeyM: () => { S.mute ^= 1; save(); toast(S.mute ? 'Звук выключен' : 'Звук включён'); icons(); }, KeyR: toRoad, KeyH: () => { S.hud ^= 1; save(); apply(); }, KeyQ: () => S.manual && car.change(-1), KeyE: () => S.manual && car.change(1), KeyL: full };
addEventListener('keydown', e => { if (e.target.matches && e.target.matches('input') && e.code !== 'Escape') return; if (/^(Arrow|Space)/.test(e.code) && G.mode === 'drive') e.preventDefault(); if (e.repeat) return; K[e.code] = 1; if (e.code === 'Escape' || e.code === 'KeyP') { G.mode === 'drive' ? pause() : $('panel').classList.contains('on') && back(); return; } if (G.mode === 'drive' && ACT[e.code]) ACT[e.code](); });
addEventListener('keyup', e => { K[e.code] = 0; }); addEventListener('blur', () => { for (const k in K) K[k] = 0; });
document.addEventListener('visibilitychange', () => { if (document.hidden && G.mode === 'drive') pause(); });
let drag = null; $('c').addEventListener('pointerdown', e => { if (G.mode === 'drive' && e.pointerType === 'mouse') { drag = [e.clientX, e.clientY]; $('c').setPointerCapture(e.pointerId); } });
$('c').addEventListener('pointermove', e => { if (!drag) return; G.lookT = clamp(G.lookT - (e.clientX - drag[0]) * .004 * S.look / 100, -2.6, 2.6); G.lookY = clamp(G.lookY - (e.clientY - drag[1]) * .003 * S.look / 100, -.6, .5); drag = [e.clientX, e.clientY]; }); for (const n of ['pointerup', 'pointercancel']) $('c').addEventListener(n, () => { drag = null; });
for (const b of document.querySelectorAll('[data-t]')) { const k = b.dataset.t, set = v => e => { e.preventDefault(); TT[k] = v; b.classList.toggle('on', !!v); }; b.addEventListener('pointerdown', set(1)); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, set(0)); b.addEventListener('contextmenu', e => e.preventDefault()); }
function input(dt) {
  const k = (...c) => c.some(q => K[q]) ? 1 : 0; let st = k('KeyA', 'ArrowLeft') - k('KeyD', 'ArrowRight') + TT.l - TT.r, th = Math.max(k('KeyW', 'ArrowUp'), TT.g), br = Math.max(k('KeyS', 'ArrowDown'), TT.b), hb = Math.max(k('Space'), TT.h), direct = false; padOn = false;
  const ps = navigator.getGamepads ? navigator.getGamepads() : []; for (const p of ps) if (p && p.connected && p.axes.length > 1) { padOn = true; const a = p.axes[0], b = i => p.buttons[i] ? p.buttons[i].value : 0; if (Math.abs(a) > .08) { st = -Math.sign(a) * ((Math.abs(a) - .08) / .92) ** 1.4; direct = true; } th = Math.max(th, b(7)); br = Math.max(br, b(6)); hb = Math.max(hb, b(0)); for (const [i, c] of [[3, 'KeyC'], [2, 'KeyF'], [5, 'KeyE'], [4, 'KeyQ'], [15, 'KeyN'], [14, 'KeyB'], [8, 'KeyR']]) { const v = b(i) > .5; if (v && !padB[i] && G.mode === 'drive') ACT[c](); padB[i] = v; } const o = b(9) > .5; if (o && !padB[9]) { padB[9] = o; G.mode === 'drive' ? pause() : back(); } padB[9] = o; break; }
  const sr = direct ? 12 : Math.abs(st) < .05 || st * I.steer < 0 ? 7 : lerp(4.6, 2.6, smooth(4, 20, car.sp)); I.steer += clamp(clamp(st, -1, 1) - I.steer, -dt * sr, dt * sr); I.thr += clamp(th - I.thr, -dt * 9, dt * 4.5); I.brk += clamp(br - I.brk, -dt * 9, dt * 6); I.hb += clamp(hb - I.hb, -dt * 9, dt * 9);
}
function tune(d) { S.st = (S.st + d + STATIONS.length) % STATIONS.length; snd.st = S.st; snd.step = 0; save(); const s = STATIONS[S.st]; toast(s.bpm ? `Радио «${s.n}», ${s.f}` : 'Радио выключено'); }
function toRoad() { const p = world.road.pos(Math.max(20, car.s), 0); car.reset({ x: p.x, z: p.z, h: p.h }, Math.max(20, car.s)); G.dr = 0; G.combo = 1; G.cut = 1; }

// ---------- Игра ----------
let acc = 0, vh = 0, hd = [0, 0], hx = [0, 0], hy = [0, 0], pin = [0, 0, 0, 0], head = [0, 0, 0, 0], shake = 0, orb = .5, navK = '', radT = 0;
const spring = (a, tgt, k, c, dt) => { a[1] += ((tgt - a[0]) * k - a[1] * c) * dt; a[0] += a[1] * dt; };
function sim(dt) {
  input(dt); acc = Math.min(acc + dt, .1); const st = 1 / 240; let bump = 0; while (acc >= st) { car.step(st, I, world.road); bump = Math.max(bump, car.bump); acc -= st; }
  if (bump > 2.6 && !(G.hit > 0)) { G.hit = .6; snd.thump(clamp(bump / 9, .15, .9)); shake = Math.min(1, bump / 8); if (bump > 4.5) { if (G.dr > 50) toast('Сугроб! Занос сгорел'); G.dr = 0; G.combo = 1; } } G.hit = (G.hit || 0) - dt; shake *= Math.exp(-dt * 4);
  const n = Math.sin(G.t * 23) * .5 + Math.sin(G.t * 37.3) * .5, rgh = clamp(car.sp / 22, 0, 1) * (.35 + car.bank), idle = car.fire && car.sp < 3 ? Math.sin(G.t * car.rpm * .105) * .00045 * smooth(1800, 700, car.rpm) : car.ign > 0 ? Math.sin(G.t * 60) * .0012 : 0; G.pitch = clamp(car.px, -.07, .07) + idle; G.roll = clamp(car.rz, -.085, .085) + idle * 1.6; G.heave = clamp(car.hz, -.05, .05) + shake * n * .012 + rgh * n * .0006;
  if (car.clunk) { car.clunk = 0; snd.gear(S.manual ? 1.2 : .9); } if (I.hb > .3 && !G.hbp) { G.hbp = 1; snd.ratchet(); } else if (I.hb < .1) G.hbp = 0;
  // следы и снежная пыль
  const sh = Math.sin(car.h), ch = Math.cos(car.h); [[1, FA], [-1, FA], [1, RA], [-1, RA]].forEach(([sx, z], i) => { const x = car.x + ch * sx * TR + sh * z, zz = car.z - sh * sx * TR + ch * z, rearW = i > 1, q = world.road.find(x, zz, car.s), y = world.road.pos(q.s, q.u).y, sl = rearW ? car.slip : car.slipF; world.addTrail(i, x, y + .014, zz, ch, -sh, .16 + .30 * Math.min(1, sl));
    if (Math.random() < dt * (rearW ? 60 : 24) * clamp(sl * 1.2 + (car.sp > 9 ? .10 : 0) + car.bank * .8, 0, 1.3)) { const sp = rearW ? car.spin : 0; world.puff(x, y + .1, zz, car.vx * .45 - sh * sp * .35 + (Math.random() - .5) * 1.5, .7 + Math.random() * 1.1 + sl * .7, car.vz * .45 - ch * sp * .35 + (Math.random() - .5) * 1.5, .5 + Math.random() * .5, .16 + .30 * sl + .2 * car.bank, .9 + Math.random() * 1.3); } });
  // очки за занос
  const ang = Math.abs(car.beta) * 57.3; if (ang > 9 && car.sp > 6 && car.bank < .6) { G.drT += dt; G.still = 0; G.dr += dt * car.sp * Math.min(ang, 50) * .11 * G.combo; const c = Math.min(5, 1 + (G.drT / 2.5 | 0)); if (c > G.combo) { G.combo = c; } } else if (G.dr > 0) { G.still += dt; if (G.still > 1.1) { const p = Math.round(G.dr); if (p >= 20) { G.pts += p; toast(`+${p.toLocaleString('ru')} за занос`); if (p > S.bestDrift) S.bestDrift = p; if (G.pts > S.best) S.best = G.pts; save(); } G.dr = 0; G.drT = 0; G.combo = 1; } }
  $('drift').className = G.dr > 15 ? 'on' : ''; if (G.dr > 15) { $('dp').textContent = Math.round(G.dr).toLocaleString('ru'); $('da').textContent = `${Math.round(ang)}°`; $('dx').textContent = G.combo > 1 ? `×${G.combo}` : ''; }
  G.time = (G.time || 0) + dt;
}
function cameras(dt) {
  const m = view.body.matrixWorld, k = 1 - Math.exp(-dt * 7); if (!drag && car.sp > 3 && !K.KeyX) { G.lookT *= Math.exp(-dt * 1.4); G.lookY *= Math.exp(-dt * 1.4); }
  if (G.mode === 'menu' || G.mode === 'load') { orb += dt * .07; const r = innerWidth < 700 ? 7.4 : 5.6, a = car.h + orb; cam.fov = 38; cam.position.set(car.x + Math.sin(a) * r, view.car.position.y + 1.05 + .35 * Math.sin(orb * .7), car.z + Math.cos(a) * r); tmp.set(car.x, view.car.position.y + .72, car.z); if (innerWidth >= 700) { tmp2.set(Math.cos(a), 0, -Math.sin(a)); tmp.addScaledVector(tmp2, -1.25); } cam.up.set(0, 1, 0); cam.lookAt(tmp); return; }
  if (G.cam === 0) {
    const s = S.seat; spring(hd, clamp(-car.ax * .0125, -.085, .10), 70, 9, dt); spring(hx, clamp(-car.ay * .0095, -.075, .075), 75, 10, dt); spring(hy, clamp(-car.hv * .10, -.022, .022), 160, 14, dt); head[0] = hx[0]; head[1] = hd[0]; head[3] = hy[0]; const auto = clamp(car.beta * .62 + car.steer * .28, -.6, .6) * smooth(3, 8, car.sp); head[2] += (auto - head[2]) * (1 - Math.exp(-dt * 4.5)); G.look += (G.lookT - G.look) * (1 - Math.exp(-dt * 16));
    const j = shake * .012, e = view.eye; cam.fov = s.fov * (innerWidth < innerHeight ? 1.25 : 1) + clamp(car.sp - 6, 0, 30) * .30; cam.position.set(e.x + s.x / 100 + head[0] + (Math.random() - .5) * j, e.y + s.y / 100 + head[3] + (Math.random() - .5) * j, e.z + s.z / 100 + head[1]).applyMatrix4(m);
    const yaw = head[2] + G.look, pt = -.075 + clamp(car.ax * .0045, -.03, .03) + s.tilt * .01745 + G.lookY; tmp.set(Math.sin(yaw) * Math.cos(pt), Math.sin(pt), Math.cos(yaw) * Math.cos(pt)).transformDirection(m); cam.up.set(0, 1, 0).transformDirection(m).lerp(tmp2.set(0, 1, 0), .4); cam.lookAt(tmp.add(cam.position));
  } else {
    const vd = car.sp > 3 && car.vf > 0 ? car.h + car.beta * .75 : car.h; vh += Math.atan2(Math.sin(vd - vh), Math.cos(vd - vh)) * (1 - Math.exp(-dt * 5)); const far = G.cam === 1, r = far ? 5.4 : 3.9, a = vh + Math.PI + G.lookT, y = far ? 1.75 : .95; cam.fov = (far ? 55 : 62) + clamp(car.sp - 8, 0, 25) * .35;
    cam.position.set(car.x + Math.sin(a) * r + (Math.random() - .5) * shake * .05, view.car.position.y + y - G.lookY * 2.2, car.z + Math.cos(a) * r); const q = world.road.find(cam.position.x, cam.position.z, car.s), g = world.road.pos(q.s, q.u).y + .35; if (cam.position.y < g) cam.position.y = g; tmp.set(car.x + Math.sin(vh) * 1.2, view.car.position.y + (far ? .95 : .85), car.z + Math.cos(vh) * 1.2); cam.up.set(0, 1, 0); cam.lookAt(tmp);
  }
}
let lt = 0, ft = [], fpsT = 0, lowT = 0, upT = 0; const pc = v3(), cv = v3();
function frame(dt) {
  if (G.mode !== 'pause') { G.t += dt; U.uTime.value = G.t; if (G.mode === 'drive') sim(dt); else { I.thr = I.brk = I.steer = I.hb = 0; } }
  const live = G.mode === 'pause' ? 0 : dt; world.update(car.s, live); car3(G.cam === 0 && G.mode === 'drive' || G.mode === 'pause' && G.cam === 0); if (live || G.seat) cameras(Math.max(live, .001));
  if (live) { cv.copy(cam.position).sub(pc).divideScalar(live); if (cv.length() > 90 || G.cut) cv.set(car.vx, 0, car.vz); } pc.copy(cam.position); world.updateSnow(cam.position, cv, live); world.mSnow.uniforms.uNear.value = G.cam === 0 && G.mode !== 'menu' ? 1.75 : .7; world.snowGeo.instanceCount = S.snow ? 7000 : 2200;
  // салон
  if (live) { const sp = [0, 2.9, 1.25][G.wip]; if (G.wip || G.wipT > .01) { const per = sp || 1.25; if (!G.wipT) snd.swish(.10); G.wipT += live; if (G.wipT > .55 && G.wipT - live <= .55) snd.swish(.07); const c = G.wipT / per; if (c >= 1) G.wipT = G.wip ? 0 : 0; const act = 1.05; view.wipe(G.wipT < act ? G.wipT / act : 0); if (!G.wip && G.wipT > act) G.wipT = 0; view.wsM.uniforms.uW.value = (G.wipT + per * .3) % per; } else view.wsM.uniforms.uW.value = Math.min(9, view.wsM.uniforms.uW.value + live * .5);
    view.hands(car.steer * 5.6, car.hb, S.manual || car.gear > 1 ? car.shift : 0, live); view.gauges(Math.abs(car.ww) * 3.6, car.rpm, { thr: car.thr, hi: G.hi, hb: car.hb }); spring(pin, clamp(-car.ay * .1, -.9, .9), 60, 1.6, live); { const b = [pin[2], pin[3]]; spring(b, clamp(-car.ax * .1, -.9, .9), 60, 1.6, live); pin[2] = b[0]; pin[3] = b[1]; } view.pine.rotation.set(-pin[2], Math.sin(G.t * .7) * .5 + .4, pin[0]);
    const t = world.road.nextTurn(car.s), d = t ? t.s - car.s : 0, on = t && d < 15, dist = !t ? 0 : on ? Math.max(0, Math.round((t.e - car.s) / 10) * 10) : Math.round(d / 10) * 10, v = t ? Math.round(Math.sqrt(t.R * 5.4) * 3.6 / 5) * 5 : 0, key = [t && t.dir, dist].join(); if (key !== navK) { navK = key; view.drawNav(t && (d < 420) ? t.dir : 0, dist, v, t ? t.ang : 1); }
    if ((radT += live) > .06) { radT = 0; const s = STATIONS[S.st], n = new Date(); view.drawRadio(s.n, s.bpm ? s.f : `${n.getHours()}:${String(n.getMinutes()).padStart(2, '0')}`, s.bpm ? snd.bars : snd.bars.map(() => 0)); } }
  snd.update({ paused: G.mode !== 'drive', cock: G.cam === 0, rpm: car.rpm, load: car.load, fire: car.fire, wheel: car.ww, bank: car.bank, bumps: car.knocks.splice(0), v: car.sp, slip: Math.max(car.slip, car.slipF * .6, car.bank * .7 * Math.min(1, car.sp / 5)) }, S, dt); render(dt); hud();
}
function loop(t) { requestAnimationFrame(loop); const raw = (t - lt) / 1000; lt = t; if (!world || raw <= 0) return; const dt = Math.min(raw, .05); if (G.err) return; try { frame(dt); } catch (e) { G.err = e; console.error(e); fail('Игра остановилась из-за ошибки: ' + e.message); }
  if (raw < .12) ft.push(raw); if ((fpsT += raw) > 1) { const a = ft.sort((x, y) => x - y), med = a[a.length >> 1] || .016; G.fps = Math.round(1 / med); $('fps').textContent = S.fps ? `${G.fps} к/с, ${W}×${H}` : ''; fpsT = 0; ft = []; if (S.gfx === 'auto' && G.mode === 'drive' && a.length > 18) { // авто: пока кадры ровные, картинка становится чётче, при просадке отступает и запоминает предел
      const p90 = a[a.length * .9 | 0]; G.rate = Math.min(G.rate || .0167, med); if (med > .0205 || p90 > .030) { upT = 0; if (++lowT > 1 && G.scaleA > .5) { G.capA = Math.max(.6, G.scaleA - .15); G.scaleA = Math.max(.5, G.scaleA - .15); lowT = 0; resize(); } } else { lowT = 0; if (med < .0175 && ++upT > 3 && G.scaleA < (G.capA || 1.5) - .01) { upT = 0; G.scaleA = Math.min(G.capA || 1.5, G.scaleA + .25); resize(); } } } } }
let hs = ''; function hud() { if (G.mode !== 'drive') return; const v = Math.round(car.sp * 3.6), g = car.gear ? car.gear : 'R', k = [v, g, G.pts, (G.time || 0) | 0].join(); if (k === hs) return; hs = k; $('spd').textContent = v; $('gear').textContent = g; $('pts').textContent = G.pts.toLocaleString('ru'); const t = G.time | 0; $('time').textContent = `${t / 60 | 0}:${String(t % 60).padStart(2, '0')}, ${(car.s / 1000).toFixed(1).replace('.', ',')} км`; $('stat').textContent = car.gear === 0 ? 'Задний ход' : car.hb > .5 ? 'Ручник' : ''; }
let toT; function toast(s) { $('toast').textContent = s; $('toast').className = 'on'; clearTimeout(toT); toT = setTimeout(() => $('toast').className = '', 2200); }
function fail(s) { $('load').className = 'err'; $('load').hidden = false; $('lt').textContent = s; }
function full() { const d = document; if (d.fullscreenElement) d.exitFullscreen(); else { const p = d.documentElement.requestFullscreen && d.documentElement.requestFullscreen(); p && p.catch(() => toast('Полный экран здесь недоступен')); } }

// ---------- Меню ----------
const seg = (k, o) => ({ k, o }), rng_ = (k, a, b, u = '', st = 1) => ({ k, a, b, u, st }), YN = [[0, 'Выкл'], [1, 'Вкл']];
const TABS = {
  gfx: ['Графика', [['Качество', seg('gfx', [['auto', 'Авто'], ['smooth', 'Плавно'], ['balance', 'Баланс'], ['beauty', 'Красиво'], ['manual', 'Вручную']])], ['Масштаб картинки', rng_('scale', 40, 150, ' %'), () => S.gfx === 'manual'], ['Смаз в движении', seg('mb', YN)], ['Зеркала', seg('mirrors', YN)], ['Снегопад', seg('snow', [[0, 'Слабый'], [1, 'Густой']])], ['Приборы на экране', seg('hud', YN)], ['Навигатор', seg('nav', YN)], ['Показывать кадры в секунду', seg('fps', YN)]]],
  ctl: ['Управление', [['Коробка', seg('manual', [[0, 'Автомат'], [1, 'Ручная']])], ['Помощь в заносе', rng_('assist', 0, 100, ' %')], ['Скорость руля', rng_('steer', 50, 160, ' %')], ['Обзор мышью', rng_('look', 30, 200, ' %')]]],
  snd: ['Звук', [['Общая громкость', rng_('vol.all', 0, 100, ' %')], ['Мотор', rng_('vol.eng', 0, 150, ' %')], ['Колёса и снег', rng_('vol.snow', 0, 150, ' %')], ['Ветер', rng_('vol.wind', 0, 150, ' %')], ['Магнитола', rng_('vol.rad', 0, 100, ' %')], ['Станция', seg('st', STATIONS.map((s, i) => [i, s.n[0] + s.n.slice(1).toLowerCase()]))]]],
  seat: ['Посадка', [['Угол обзора', rng_('seat.fov', 45, 90, '°')], ['Вправо или влево', rng_('seat.x', -8, 8, ' см')], ['Ниже или выше', rng_('seat.y', -8, 6, ' см')], ['Назад или вперёд', rng_('seat.z', -20, 20, ' см')], ['Наклон взгляда', rng_('seat.tilt', -12, 12, '°')]]],
};
const KEYS = [['Газ и тормоз', 'W S, стрелки'], ['Руль', 'A D, стрелки'], ['Ручник', 'Пробел'], ['Камера', 'C'], ['Дальний свет', 'F'], ['Дворники', 'V'], ['Радио', 'N, B'], ['Передачи вручную', 'Q, E'], ['Осмотреться', 'тянуть мышью'], ['Вернуть на дорогу', 'R'], ['Приборы', 'H'], ['Звук', 'M'], ['Полный экран', 'L'], ['Пауза', 'Esc, P']];
const gv = k => k.split('.').reduce((o, q) => o[q], S), sv = (k, v) => { const p = k.split('.'), l = p.pop(); p.reduce((o, q) => o[q], S)[l] = v; save(); apply(k); }; let tab = 'gfx', from = 'menu';
function draw() {
  $('tabs').innerHTML = Object.entries(TABS).map(([k, t]) => `<button role="tab" id="tab-${k}" data-tab="${k}" aria-selected="${k === tab}">${t[0]}</button>`).join('');
  $('rows').innerHTML = TABS[tab][1].filter(r => !r[2] || r[2]()).map(([n, c]) => { const id = 'o-' + c.k.replace('.', '-'), v = gv(c.k); return c.o ? `<div class="row"><span id="${id}">${n}</span><div class="seg" role="group" aria-labelledby="${id}">${c.o.map(([a, b]) => `<button data-k="${c.k}" data-v="${a}" aria-pressed="${String(v) === String(a)}">${b}</button>`).join('')}</div></div>` : `<div class="row"><label for="${id}">${n}</label><div class="rng"><input type="range" id="${id}" data-k="${c.k}" data-u="${c.u}" min="${c.a}" max="${c.b}" step="${c.st}" value="${v}"><output>${v}${c.u}</output></div></div>`; }).join('')
    + (tab === 'ctl' ? `<dl class="keys">${KEYS.map(k => `<div><dt>${k[0]}</dt><dd>${k[1]}</dd></div>`).join('')}</dl><p>Геймпад подключится сам: курки это газ и тормоз, A ручник, Y камера. ${padOn ? 'Сейчас он найден.' : 'Сейчас не найден, нажмите на нём любую кнопку.'} На телефоне кнопки появятся на экране.</p>` : tab === 'seat' ? '<button class="txt" id="seat0">Вернуть посадку как была</button>' : tab === 'snd' && !INSIDE ? '<p>Мотор: запись ВАЗ-2101, автор Adrian _ (Adrijen), <a href="https://commons.wikimedia.org/wiki/File:Lada_2101_-_engine_and_exhaust_sound_(YouTube_yh69aBgYD30).opus" target="_blank" rel="noopener">Wikimedia Commons</a>, <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener">CC BY 3.0</a>, нарезана и обработана. Снег: IgnasD, OpenGameArt, CC0.</p>' : '');
}
$('panel').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.tab) { tab = b.dataset.tab; setSeat(); draw(); $('tab-' + tab).focus({ preventScroll: true }); } else if (b.dataset.k) { const v = b.dataset.v, f = `[data-k="${b.dataset.k}"][data-v="${v}"]`; sv(b.dataset.k, isNaN(+v) ? v : +v); draw(); const q = document.querySelector(f); q && q.focus({ preventScroll: true }); } else if (b.id === 'seat0') { S.seat = { ...DEF.seat }; save(); draw(); } });
$('panel').addEventListener('input', e => { const t = e.target; if (!t.dataset.k) return; t.nextElementSibling.textContent = t.value + t.dataset.u; sv(t.dataset.k, +t.value); });
function setSeat() { G.seat = tab === 'seat' && G.mode === 'pause'; $('panel').classList.toggle('side', !!G.seat); if (G.seat && G.cam) { G.cam = 0; G.cut = 1; } }
function apply(k) { if (!k || k === 'gfx' || k === 'scale') { if (k === 'gfx') G.scaleA = 1; resize(); } if (k === 'st') { snd.st = S.st; snd.step = 0; } document.body.classList.toggle('nohud', !S.hud); if (!S.fps) $('fps').textContent = ''; icons(); }
function icons() { $('bm').setAttribute('aria-pressed', !S.mute); $('bm').querySelector('path').setAttribute('d', S.mute ? 'M4 9h4l5-4v14l-5-4H4zM17 9l5 6M22 9l-5 6' : 'M4 9h4l5-4v14l-5-4H4zM17 8c2 2 2 6 0 8M19.5 5.500c4 4 4 9 0 13'); }
function mode(m) { G.mode = m; document.body.dataset.m = m; }
function pause() { mode('pause'); from = 'pause'; open('Пауза', 'Продолжить'); } function open(t, b) { $('pt').textContent = t; $('go2').textContent = b; $('exit').hidden = from !== 'pause'; $('panel').classList.add('on'); setSeat(); draw(); $('go2').focus({ preventScroll: true }); $('panel').scrollTop = 0; }
function back() { $('panel').classList.remove('on', 'side'); G.seat = 0; if (from === 'pause') { mode('drive'); snd.start(); lt = performance.now(); } else $('go').focus(); }
function drive() { snd.st = S.st; snd.start(); if (!G.started) { G.started = 1; car.start(); snd.starter(); } mode('drive'); G.cam = 0; G.cut = 1; vh = car.h; if (document.activeElement) document.activeElement.blur(); }
function menu() { $('panel').classList.remove('on', 'side'); G.seat = 0; mode('menu'); $('toast').className = ''; G.started = 0; G.cut = 1; world.reset(1 + Math.random() * 9999 | 0); place(); G.pts = 0; G.dr = 0; G.time = 0; best(); $('go').focus(); }
function best() { $('best').textContent = S.best ? `Рекорд ${S.best.toLocaleString('ru')}, лучший занос ${S.bestDrift.toLocaleString('ru')}` : 'Рекорда пока нет'; }
function place() { const s = 51, p = world.road.pos(s, -1.3); car.reset({ x: p.x, z: p.z, h: p.h + .0 }, s); vh = car.h; hs = ''; }
$('go').onclick = drive; $('set').onclick = () => { from = 'menu'; open('Настройки', 'Готово'); }; $('go2').onclick = $('px').onclick = back; $('exit').onclick = menu; $('bp').onclick = pause; $('bc').onclick = () => ACT.KeyC(); $('br').onclick = () => tune(1); $('bm').onclick = () => ACT.KeyM(); $('bf').onclick = full; for (const b of document.querySelectorAll('#ico button')) b.addEventListener('click', () => b.blur());
addEventListener('resize', () => { resize(); });

(async () => {
  try {
    const bar = v => $('lb').style.transform = `scaleX(${v})`; if (!R.capabilities.isWebGL2) throw Error('нужен WebGL 2'); R.getContext().getExtension('EXT_color_buffer_float');
    await Promise.race([document.fonts ? Promise.all([document.fonts.load('600 20px "Sofia Sans"', '0Ж'), document.fonts.load('800 20px "Sofia Sans Extra Condensed"', '0Ж')]).catch(() => { }) : 0, new Promise(r => setTimeout(r, 2500))]);
    const tl = new THREE.TextureLoader(), tx = async (u, srgb) => { const t = await tl.loadAsync('tex/' + u + '.webp'); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t; };
    const [data, spruce, spruceN, grass] = await Promise.all([loadCar(bar), tx('spruce', 1), tx('spruce_n'), tx('grass', 1)]); car = new Car(); world = new World(20261228, R, { spruce, spruceN, grass }); view = buildCar(data, { mid: mir.mid.texture, left: mir.left.texture, right: mir.right.texture }); main.add(view.car, world.fx, world.snowScene); world.snowScene.children[0].renderOrder = 1; world.fx.children[0].renderOrder = 2;
    place(); mode('menu'); apply(); best(); loadSounds(); bar(.96); frame(.016); bar(1); $('load').hidden = true; requestAnimationFrame(t => { lt = t; loop(t); });
  } catch (e) { console.error(e); fail('Не удалось запустить игру: ' + e.message + '. Обновите страницу или откройте её в свежем Chrome, Edge или Firefox.'); }
})();
