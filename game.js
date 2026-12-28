// Езда, камеры, рендер, интерфейс.
'use strict';
const $ = id => document.getElementById(id), KEY = 'semerka-8';
const DEF = { gfx: 'auto', scale: 100, mb: 0, mirrors: 1, snow: 1, hud: 1, nav: 1, fps: 0, manual: 0, assist: 85, align: 2, steer: 100, look: 100, ctrl: 'keys', mouse: 100, back: 0, mute: 0, st: 3, best: 0, bestDrift: 0, bestAng: 0, name: '', uid: '', sent: 0, tot: 0, km: 0, sb: 0, sp: 0, sk: 0, anon: 0, view: 0, tp: 1, tips: 1, song: 0, rv: 0, veh: 0, // tot очки за всё время, km путь в метрах; sent, sb, sp, sk: что из этого уже в общем топе
 
  vol: { all: 85, eng: 100, snow: 100, wind: 80, rad: 100 }, seat: { fov: 66, x: 0, y: 0, z: 0, tilt: 0 },
  cam1: { r: 5.4, y: 1.75, x: 0, tilt: 0, fov: 55, turn: 5 }, cam2: { r: 3.9, y: .95, x: 0, tilt: 0, fov: 62, turn: 5 } }; // камера снаружи: дальняя и ближняя
const S = JSON.parse(JSON.stringify(DEF)); try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); for (const k in o) if (k in DEF) S[k] = typeof DEF[k] === 'object' ? { ...DEF[k], ...o[k] } : o[k]; } catch (e) { }
try { const o = JSON.parse(localStorage.getItem('semerka-7') || 'null'); if (o && !localStorage.getItem(KEY)) for (const k of ['best', 'bestDrift', 'manual', 'seat', 'steer', 'look']) if (k in o) S[k] = o[k]; } catch (e) { }
if (!S.rv) { S.rv = 1; S.vol.rad = 100; } if (S.rv < 2) { S.rv = 2; if (S.align) S.align = 2; } if (S.rv < 3) { S.rv = 3; S.tot = Math.max(S.tot, S.best); } if (window.SONG && !S.song) { S.song = 1; S.st = 0; } if (!STATIONS[S.st]) S.st = STATIONS.length - 1; // песня включена с первого запуска
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } };

// ---------- Физика: заднеприводная машина на снегу ----------
// Мотор, сцепление и задние колёса — отдельные вращающиеся массы; кузов стоит на четырёх пружинах.
const ALIGN = [0, .55, .85, 1]; // сила подруливания: выкл, слегка, средне, сильно
const DRIFT = { self: .82, yaw: .15, calm: 11, swing: 5, turn: .70, flick: 2.9, keyf: 2.2, deep: .95, gas: .45, lift: .75, even: .45, grip: .72, back: .5, keep: 3.6 }; // дрифт: self — самовозврат руля, yaw — сколько шины сами разворачивают машину обратно, calm — как быстро кузов слушается руля, swing — то же при ловле после перекладки: машину ещё несёт по инерции, turn — как быстро малый поворот руля меняет угол, flick и keyf — то же для резкого движения мышью и клавишами, deep — предел, когда угол уже большой и растёт, gas и lift — как быстро угол растёт от лишнего газа и падает без газа, even — газ, при котором угол стоит (мышью), back — сила руля против заноса, grip — сцепление боком, keep — тяга, которая не даёт заносу съесть скорость
const MOUSE = { px: 520, half: .46, hold: .45, free: .55, rack: .26, spin: 3.4 }; // руль мышью: px — сколько вести мышь от центра до упора, half — где упор на экране (доля ширины от центра), spin — оборот руля в салоне, hold и free — сколько руля против заноса держит сам водитель (с полной помощью и прибавка без неё), rack — ход колёс от мыши в заносе
const BOOST = 1.42, DRAG = .215, GRIP = 1.25; // тяга колёс, сопротивление воздуха и сцепление с дорогой (1 = голый укатанный снег, так в дрифте)
const GEARS = [3.67, 2.10, 1.36, 1.0, .82], FINAL = 3.9, MASS = 1135, IZ = 1560, LA = 1.16, LB = 1.264, WRAD = .29, IE = .15, MW = 27, RPS = 9.5493;
const TQ = [[0, 40], [800, 72], [1500, 95], [2200, 107], [3400, 116], [4500, 110], [5400, 98], [6000, 82], [6600, 55], [7000, 20]], torque = n => { let i = 1; while (i < TQ.length - 1 && n > TQ[i][0]) i++; const [a, b] = TQ[i - 1], [c, d] = TQ[i]; return lerp(b, d, clamp((n - a) / (c - a), 0, 1)); };
const grip = s => Math.sin(1.5 * Math.atan(7.2 * s)), n1 = x => { const i = Math.floor(x), f = x - i, h = k => { const q = Math.sin(k * 127.1) * 43758.5453; return q - Math.floor(q); }; return lerp(h(i), h(i + 1), f * f * (3 - 2 * f)) * 2 - 1; };
class Car {
  constructor() { this.obs = []; this.hits = []; this.fire = true; this.ign = 0; this.hw = .80; this.hl = 2.02; this.moto = 0; this.reset({ x: 0, z: 0, h: 0 }, 0); }
  reset(p, s) { Object.assign(this, { x: p.x, z: p.z, h: p.h, vx: 0, vz: 0, w: 0, steer: 0, sv: 0, gear: 1, rpm: 850, we: 89, ww: 0, lock: false, ta: 0, cut: false, load: 0, tg: 0, spin: 0, shift: 0, s, u: 0, ax: 0, ay: 0, rf: 0, rr: 0, vd: 0, al: 0, ds: 0, sw: 0, th0: 0, gt: 0, Yf: 0, Yr: 0, rh: p.h, dh: 0, beta: 0, slip: 0, slipF: 0, vf: 0, vl: 0, sp: 0, bump: 0, bank: 0, hb: 0, thr: 0, brk: 0, hz: 0, hv: 0, px: 0, pv: 0, rz: 0, rv: 0, wh: [0, 0, 0, 0], knocks: [], di: 0, jx: 0, jy: 0, gy: 0, gv: 0, air: 0, tp: 0, tpv: 0, tl: 0, tlv: 0, plow: 0, wl: 0, wv: 0, wt: 0 }); this.gy = null; this.hits.length = 0; }
  get man() { return S.manual && !this.moto; } // у мопеда вариатор, передач нет
  start() { this.ign = .85; this.fire = false; }
  step(dt, I, road) {
    const sh = Math.sin(this.h), ch = Math.cos(this.h), vf = this.vx * sh + this.vz * ch, vl = this.vx * ch - this.vz * sh, sp = Math.hypot(vf, vl), L = LA + LB, as = S.assist / 100;
    const beta = sp > 2.5 && vf > 0 ? Math.atan2(vl, vf) : 0; this.beta = beta;
    // руль: водитель задаёт увод передних колёс, а сами колёса тянет туда, куда едет машина — отсюда живой самовозврат в заносе
    const vlf = vl + LA * this.w, al = vf > 1.5 ? clamp(Math.atan2(vlf, vf), -.62, .62) * smooth(2, 7, sp) : 0, us = I.ms && this.ds ? clamp(I.steer - al * (MOUSE.hold + MOUSE.free * (1 - as)), -1, 1) : I.steer, // мышью угол держится, пока руль вывернут против заноса: отпустил к центру — нос уходит глубже, вывернул сильнее — машина выпрямляется
      tgt = clamp(us * lerp(.58, I.ms && this.ds ? MOUSE.rack : .150, smooth(2, 17, sp)) * (this.ds ? (us * this.ds < 0 ? DRIFT.back : 1) : 1 + .7 * this.di) + al * (this.ds ? DRIFT.self : .26 + .72 * as), -.64, .64), wn = I.ms ? 30 : 17 * (.4 + .6 * S.steer / 100), sm = I.ms ? 12 : (5.2 + 2.6 * this.di) * S.steer / 100; // мышью колёса идут сразу за прицелом
    this.al = al; // подруливание, часть 1: руль против заноса выравнивает машину
    const cat = (S.align || I.ms) && I.hb < .2 && !this.ds ? clamp(I.steer * Math.sign(al), 0, 1) * smooth(.05, .16, Math.abs(beta)) * (1 - this.di * smooth(.15, .5, I.thr)) : 0; // в дрифте с газом руль против заноса держит угол, а не выравнивает
    // часть 2: игра смотрит вперёд по дороге и сама доворачивает колёса, чтобы машина вписалась в поворот и держала свою полосу
    const hp = I.ms ? 0 : ALIGN[S.align] || 0, on = hp && I.hb < .2 && this.gear > 0 && vf > 0 ? smooth(3, 8, sp) * (1 - this.di) * (1 - .85 * smooth(.6, 1, this.bank)) : 0; let ln = 0; this.ease = 1;
    if (on > 0) {
      const st = I.steer, as_ = Math.abs(st), rh = road.at(this.s).h, vs = this.vx * Math.cos(rh) - this.vz * Math.sin(rh), LM = ROAD - 1.7, pu = this.u + vs * .6; // vs: как быстро машину несёт поперёк дороги
      this.ut = clamp(as_ > .08 || this.ut === undefined ? pu : this.ut, -LM, LM); // отпустили руль: держим ту полосу, куда ехали
      const D = 4 + sp * .6, p = road.at(this.s + D), e = Math.atan2(p.x + Math.cos(p.h) * this.ut - this.x, p.z - Math.sin(p.h) * this.ut - this.z) - this.h - beta, se = Math.sin(e);
      if (Math.cos(e) > .3) {
        const need = clamp(2 * se / D * sp * sp, -5.2 * GRIP, 5.2 * GRIP), sl = Math.tan(Math.asin(need / (6.2 * GRIP)) / 1.5) / 7.2 - (this.w - need / sp) * .035; // боковое ускорение для этой дуги и увод колёс, который его даст
        const edge = smooth(LM + .2, ROAD - .1, Math.abs(pu)) * (st * pu > 0 ? 1 : 0), mine = st * sl > 0 ? .55 : .10; // водитель главнее: помощь слабеет, пока он рулит сам, и крепнет только у обочины
        ln = clamp(sl, -.20, .20) * hp * on * Math.max(lerp(1, mine, smooth(.05, .5, as_)), .7 * edge);
      }
      if (S.align > 2) { const t = road.nextTurn(this.s), d = t ? t.s + (t.e - t.s) * .25 - this.s : 999, vm = t ? Math.sqrt(t.R * 4.6 * GRIP) : 99; if (t && t.e - (t.e - t.s) * .3 > this.s) this.ease = 1 - (1 - this.di) * smooth(0, 2.5, sp - Math.sqrt(vm * vm + 2 * 1.6 * Math.max(0, d))); } // «сильно» ещё и сбрасывает газ перед крутым поворотом
    } else this.ut = undefined;
    this.sv += ((clamp(tgt + ln, -.64, .64) - this.steer) * wn * wn - this.sv * wn * 1.7) * dt; this.sv = clamp(this.sv, -sm, sm); this.steer = clamp(this.steer + this.sv * dt, -.64, .64);
    // коробка
    let thr = I.thr * this.ease, brk = Math.max(I.brk, (1 - this.ease) * .22); if (this.gear === 0) [thr, brk] = [I.brk, I.thr];
    if (this.ign > 0) { this.ign -= dt; thr = 0; if (this.ign <= 0) { this.fire = true; this.we = 175; } }
    if (!this.man) { if (sp < .6 && I.brk > .3 && this.gear > 0 && !I.thr) { this.gear = 0; this.lock = false; } else if (this.gear === 0 && I.thr > .05 && vf > -.8) { this.gear = 1; this.lock = false; } }
    const hb = this.hb = I.hb, dir = this.gear ? 1 : -1; let Gt = (this.gear ? GEARS[this.gear - 1] : 3.53) * FINAL / WRAD; this.tg += dt;
    if (!this.man && this.gear > 0 && this.shift <= 0 && hb < .2 && this.fire) { const gr = Math.abs(vf) * Gt * RPS, up = this.gear < 5 ? GEARS[this.gear] / GEARS[this.gear - 1] : 1, dn = this.gear > 1 ? GEARS[this.gear - 2] / GEARS[this.gear - 1] : 1, sl = Math.abs(beta) > .16;
      if (this.gear < 5 && this.tg > .45 && this.rpm > (sl ? 6250 : lerp(2600, 5650, thr)) && gr * up > 1500 + 900 * thr && (thr > .05 || gr > 4300)) this.change(1);
      else if (this.gear > 1 && this.tg > .5 && !(this.di > .5 && I.thr > .3 && sp > 7) && gr < lerp(1450, 2700, thr) && gr * dn < 5000) this.change(-1); }
    if (this.shift > 0) this.shift = Math.max(0, this.shift - dt / .40); const open_ = this.shift > .32; if (open_) thr = this.down ? .35 : 0;
    const ab = Math.abs(beta); if (cat > 0) this.di = Math.max(0, this.di - dt * 2.2 * cat); 
    // дрифт (ds: в какую сторону повёрнут нос). Угол и дугу держит водитель рулём и газом; игра только не выравнивает машину и не режет тягу
    const gas = I.thr > .15 && this.gear > 0 && vf > 3; this.gt = gas ? .6 : Math.max(0, this.gt - dt); this.dh = hb > .3 && sp > 5 ? .9 : Math.max(0, this.dh - dt); this.sw = Math.max(0, this.sw - dt);
    this.th0 += (I.thr - this.th0) * Math.min(1, dt * 2.5); if (I.ms && gas && hb < .3 && !this.ds && sp > 6 && I.thr > .75 && I.thr - this.th0 > .3 && Math.abs(I.steer) > .3 && this.w * I.steer > 0) this.dh = Math.max(this.dh, .7); // резко дал газ в повороте — зад срывается, как от ручника
    // короткий сброс газа занос не рвёт
    if (this.ds) { if (!this.gt || sp < 4 || !this.gear || hb > .3) this.ds = 0; else if (-beta * this.ds < (this.sw > .5 ? -.02 : .03)) { if (this.w * this.ds < -.45) { this.ds = -this.ds; this.sw = .9; } else if (this.sw < .5) this.ds = 0; } } // перекладка: машина проходит через ноль с размаху, и занос сразу продолжается в другую сторону
    else if (hb < .3 && gas && ab > .10 && (this.dh > 0 || this.di > .3 && I.steer * beta < -.02 || I.thr > .7 && ab > .30 && I.steer * beta < -.1)) { this.ds = -Math.sign(beta); this.dh = 0; }
    if (this.wl > .1) this.ds = this.dh = 0; // на одном колесе заноса нет
    if (this.ds || hb > .3 && sp > 5) this.di = 1; else if (I.ms && gas && this.dh > 0) this.di = Math.min(1, this.di + dt * 5); else this.di = Math.max(0, this.di - dt * (gas ? .8 : 1.8)); if (this.di < .05) this.vd = sp; else this.vd = Math.max(this.vd || 0, sp); // di: насколько помощь уступает заносу; vd: скорость, с которой вошли в дрифт
    const tc = (1 - .80 * as * (1 - .85 * this.di) * smooth(1.6, 5.5 + 5 * this.di, this.spin)) * (1 - .85 * as * (1 - this.di) * smooth(.10, .26, ab)); // помощник не даёт впустую шлифовать снег
    this.ta += ((I.ms && thr > 0 ? thr ** .6 : thr) * tc - this.ta) * Math.min(1, dt * 16); // на части газа мотор на низах тянет сильнее, чем доля педали
    if (this.rpm > 6450) this.cut = true; else if (this.rpm < 6250) this.cut = false;
    // под каждым колесом своё покрытие: накатанный лёд пятнами, у обочины рыхлый снег, он тянет машину к себе
    const rl = this.h - (this.rh ?? this.h), mus = [0, 0]; let drag = 0, pull = 0;
    for (let i = 0; i < 4; i++) { const xw = i % 2 ? -.69 : .69, zw = i < 2 ? LA : -LB, a = Math.abs((this.u || 0) + xw * Math.cos(rl) + zw * Math.sin(rl)), sw = this.s + zw, loose = smooth(3.8, 4.8, a), ice = smooth(.15, .7, n1(sw * .045 + 9)) * (1 - loose) * (.5 + .5 * Math.exp(-((a - 1.25) ** 2) * 3)); mus[i >> 1] += (1.18 - .15 * ice + .04 * loose) / 2; const d = 210 * loose * Math.min(1, sp * .5); drag += d; pull += xw * d; }
    const lat = clamp(Math.abs(this.ay) * .55 / 13.5, 0, .5), roll = lat * lat; // в повороте вес уходит на внешние колёса, и ось держит чуть хуже, передняя сильнее
    // вес на осях и сцепление с дорогой
    const tr = clamp(this.ax, -7, 7) * MASS * .5 / L, rough = (1 - .25 * this.bank) * (1 - .85 * this.air) * lerp(GRIP, DRIFT.grip, this.di), Nf = MASS * 9.81 * LB / L - tr, Nr = MASS * 9.81 * LA / L + tr, cap = .585 * rough * mus[1] * (1 - .8 * roll) * Nr * (1 + .5 * clamp(this.wj || 0, -.3, .3)), capF = .66 * rough * mus[0] * (1 - 1.3 * roll) * Nf * (1 - .5 * smooth(.05, .5, this.wl));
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
    const cs = Math.cos(this.steer), sn = Math.sin(this.steer), vxf = vf * cs + vlf * sn, vyf = vlf * cs - vf * sn, Df = Math.max(Math.abs(vxf), 2.5), aF = vyf / Df, bf = brk * .93, Bf = -Math.sign(vxf) * bf * capF * Math.min(1, Math.abs(vxf) * 1.5), Fyf = -capF * grip(Math.abs(aF)) * Math.sign(aF) * Math.sqrt(1 - .75 * bf * bf), lagk = Math.min(1, dt * Math.max(Math.abs(vf), 3) / .32); this.Yf += (Fyf - this.Yf) * lagk; this.Yr += (Fyr - this.Yr) * lagk; // шине нужно прокатиться треть метра, чтобы начать тянуть вбок
    const gr = (road.y(this.s + 1.5) - road.y(Math.max(0, this.s - 1.5))) / 3 * MASS * 9.81 * Math.cos(this.h - road.at(this.s).h), res = DRAG * sp * sp + 110 * Math.min(1, sp * 2) + drag + 900 * this.bank * Math.min(1, sp), Fx = Fr * (Fr * dir > 0 ? BOOST : 1) + Bf * cs - this.Yf * sn - gr * smooth(.1, 1.5, sp) - res * vf / (sp + .01), Fy = this.Yr + this.Yf * cs + Bf * sn - res * vl / (sp + .01);
    const ax = Fx / MASS, ay = Fy / MASS; this.ax += (ax - this.ax) * Math.min(1, dt * 20); this.ay += (ay - this.ay) * Math.min(1, dt * 20);
    this.vx += (sh * ax + ch * ay) * dt; this.vz += (ch * ax - sh * ay) * dt; this.w += (LA * (this.Yf * cs + Bf * sn) - LB * this.Yr + pull) / IZ * dt * (this.ds ? lerp(.8, DRIFT.yaw, Math.min(1, as * 1.3)) : 1); this.w *= Math.exp(-dt * (.25 + 1.15 * as * (1 - this.di)));
    const bl = lerp(.09, .72, this.di); if (Math.abs(beta) > bl) this.w += (beta - Math.sign(beta) * bl) * dt * lerp(13, 6, this.di) * as; // не даём развернуться
    if (cat > 0) { this.w += beta * cat * dt * 9; this.w *= Math.exp(-dt * 2.6 * cat); }
    if (this.ds && sp > 4) { // занос под газом
      const wp = (Fy * Math.cos(beta) - Fx * Math.sin(beta)) / MASS / sp; // wp: как быстро поворачивает сам путь машины
      const A = -beta * this.ds, au = Math.abs(us), top = I.ms ? DRIFT.flick : DRIFT.keyf, into = us * this.ds > 0; // A: угол заноса, into: руль крутит глубже
      const turn = lerp(DRIFT.turn, into ? lerp(top, DRIFT.deep, smooth(.10, .35, A)) : top, smooth(.10, .50, au)), even = I.ms ? DRIFT.even : 1, push = (I.thr > even ? (I.thr - even) / (1 - even + 1e-6) * DRIFT.gas * smooth(.65, .45, A) : -((1 - I.thr / even) ** 2) * DRIFT.lift) * smooth(.05, .25, A); // руль ведёт угол: чуть — плавно, резко — перекладка; лишний газ выносит зад, без газа зад цепляется
      const go = wp + us * turn + push * this.ds, slow = this.sw > 0 && (go - this.w) * this.ds < 0; this.w += (go - this.w) * Math.min(1, dt * (slow ? DRIFT.swing : DRIFT.calm) * (.35 + .65 * as));
      if (gas && !this.bank) { const a = clamp((this.vd - sp) * 1.6, 0, DRIFT.keep) * smooth(.2, .8, I.thr) * dt / sp; this.vx += this.vx * a; this.vz += this.vz * a; }
    }
    if (sp < .35 && thr < .05) { const k = Math.exp(-dt * 7); this.vx *= k; this.vz *= k; this.w *= k; }
    this.x += this.vx * dt; this.z += this.vz * dt; this.h += this.w * dt;
    // бруствер
    const q = road.find(this.x, this.z, this.s); this.s = q.s; this.u = q.u; this.rh = q.h; const rc = Math.cos(q.h), rs = Math.sin(q.h), cr = Math.cos(this.h - q.h), sr = Math.sin(this.h - q.h); this.bump = 0; this.bank = 0; let deep = 0, au = 0;
    let plow = 0; const vx0 = this.vx, vz0 = this.vz;
    for (let i = 0; i < 4; i++) { // снег упирается в каждый угол кузова отдельно: носом в сугроб — машину разворачивает; чем глубже и быстрее, тем сильнее он тормозит
      const cx = i % 2 ? -this.hw : this.hw, cz = i < 2 ? this.hl - .07 : .07 - this.hl, uc = q.u + cx * cr + cz * sr, pen = Math.abs(uc) - (ROAD + 1.05); if (pen <= 0) continue;
      const sd = Math.sign(uc), arm = cz * cr - cx * sr, vo = (this.vx * rc - this.vz * rs + this.w * arm) * sd, f = -((pen < .9 ? pen * 14 : lerp(12.6, .25, smooth(.9, 1.9, pen))) + Math.max(0, vo) * lerp(2.1, .5, smooth(1.2, 2.4, pen))) * sd; au += f; this.w += f * arm * MASS / IZ * .38 * dt; if (vo > this.bump) this.bump = vo; if (pen > Math.abs(deep)) deep = pen * sd;
      const vt = Math.hypot(this.vx, this.vz), k = smooth(.30, 1.5, pen) * Math.min(1, vt); if (k > 0) { const D = Math.min(k * (1.4 + .022 * vt * vt), vt / dt * .2), lat = cx * Math.cos(this.beta) - cz * Math.sin(this.beta); plow += D; this.w += D * lat * MASS / IZ * .30 * dt; } }
    if (plow) { const vt = Math.hypot(this.vx, this.vz) + 1e-6, k = Math.max(0, 1 - plow * dt / vt); this.vx *= k; this.vz *= k; } this.plow = plow;
    if (deep) { this.bank = Math.min(1, Math.abs(deep)); this.vx += rc * au * dt; this.vz -= rs * au * dt; const c = deep - Math.sign(deep) * 5.5; if (Math.abs(deep) > 5.5) { this.x -= rc * c; this.z += rs * c; const vo = (this.vx * rc - this.vz * rs) * Math.sign(deep); if (vo > 0) { this.vx -= rc * vo * Math.sign(deep) * 1.2; this.vz += rs * vo * Math.sign(deep) * 1.2; } } }
    this.touch(sh, ch); this.ground(dt, q, cr, sr);
    { const a = Math.exp(-dt * 26), dx = this.vx - vx0, dz = this.vz - vz0; this.jx = clamp(this.jx * a + (dx * sh + dz * ch) * 26, -90, 90); this.jy = clamp(this.jy * a + (dx * ch - dz * sh) * 26, -90, 90); } // рывок от удара: его чувствуют подвеска и голова водителя
    if (q.s < 6) { const v = this.vx * rs + this.vz * rc; if (v < 0) { this.vx -= rs * v; this.vz -= rc * v; } }
    // подвеска: неровности под каждым колесом, клевки и крены
    let Fh = 0, Mp = 0, Mr = 0, jn = 0; const kS = 21000, cS = 1500, mv = Math.min(1, sp * .4);
    for (let i = 0; i < 4; i++) { const xw = i % 2 ? -.69 : .69, zw = i < 2 ? 1.212 : -1.212, d = this.s + zw * Math.cos(this.h - q.h), t = i % 2 ? 31.7 : 0, y = mv * (.0065 * n1(d * .55 + t) + .0050 * n1(d * 1.7 + t * 2) + .0028 * n1(d * 4.3 + t) + this.bank * .035 * n1(d * 1.1 + t)), yv = clamp((y - this.wh[i]) / dt, -1.2, 1.2); this.wh[i] = y;
      const c = this.hz - zw * this.px + xw * this.rz, cv = this.hv - zw * this.pv + xw * this.rv, F = -kS * (c - y) - cS * (cv - yv); Fh += F; Mp -= zw * F; Mr += xw * F; if (i > 1) jn += F; if (Math.abs(yv) > .42 && !(this.kt > 0)) { this.kt = .09; this.knocks.push(Math.abs(yv) * .55); } }
    this.kt = (this.kt || 0) - dt; this.wj = jn / Nr; this.hv += Fh / MASS * dt; this.hz += this.hv * dt; this.pv += (Mp - MASS * (this.ax * .85 + this.jx * .30)) / 1250 * dt; this.px += this.pv * dt; this.rv += (Mr + MASS * (this.ay * .72 + this.jy * .16) - 14000 * this.rz) / 420 * dt; this.rz += this.rv * dt;
    this.vf = vf; this.vl = vl; this.sp = sp; this.rf += vf / WRAD * dt; this.rr += this.ww / WRAD * dt;
    this.slip = clamp((Math.abs(vr) - .5) / 5 + Math.max(0, Math.abs(this.ww - vf) - .5) / 8, 0, 1.2) * Math.min(1, sp + this.spin); this.slipF = clamp((Math.abs(aF) - .1) * 2 * Math.min(1, sp / 6) + bf * .3 * Math.min(1, sp / 8), 0, 1); this.thr = thr; this.brk = brk;
  }
  // удары о предметы: коробка кузова против круга. Тяжёлое (фонарь, ель) стоит, лёгкое улетает с честным импульсом
  touch(sh, ch) {
    for (const o of this.obs) {
      if (o.off || o.y > 1.1) continue; const dx = o.x - this.x, dz = o.z - this.z; if (dx * dx + dz * dz > 8) continue;
      const lx = dx * ch - dz * sh, lz = dx * sh + dz * ch, px = clamp(lx, -this.hw, this.hw), pz = clamp(lz, -this.hl, this.hl); let nx = lx - px, nz = lz - pz, d = Math.hypot(nx, nz); if (d >= o.r) continue;
      if (d > 1e-4) { nx /= d; nz /= d; } else { const a = this.hw - Math.abs(lx), b = this.hl - Math.abs(lz); if (a < b) { nx = Math.sign(lx) || 1; nz = 0; d = -a; } else { nx = 0; nz = Math.sign(lz) || 1; d = -b; } }
      const vl = this.vx * ch - this.vz * sh, vf = this.vx * sh + this.vz * ch, ox = (o.vx || 0) * ch - (o.vz || 0) * sh, oz = (o.vx || 0) * sh + (o.vz || 0) * ch, rx = vl + this.w * pz - ox, rz = vf - this.w * px - oz, vn = rx * nx + rz * nz;
      const im = o.m ? 1 / o.m : 0; if (!o.m) { const c = o.r - d; this.x -= (nx * ch + nz * sh) * c; this.z -= (nz * ch - nx * sh) * c; } if (vn <= 0) continue;
      const rn = pz * nx - px * nz, tx = -nz, tz = nx, rt = pz * tx - px * tz, vt = rx * tx + rz * tz; const J0 = 1.12 * vn / (1 / MASS + rn * rn / IZ + im), J = J0 + Math.min(o.hold || 0, vn * 200); // hold: сколько импульса съедает вкопанный столбик
      const Jt = clamp(vt / (1 / MASS + rt * rt / IZ + im), -.35 * J, .35 * J), jx = J * nx + Jt * tx, jz = J * nz + Jt * tz; this.vx -= (jx * ch + jz * sh) / MASS; this.vz -= (jz * ch - jx * sh) / MASS; this.w -= (pz * jx - px * jz) / IZ;
      if (this.hits.length < 12) this.hits.push({ o, v: vn, dv: J / MASS, lx: px, lz: pz, nx, nz, ix: (jx * ch + jz * sh) * im * J0 / J, iz: (jz * ch - jx * sh) * im * J0 / J }); if (o.m) o.off = 1; // дальше предмет ведёт мир
    }
  }
  // высота и наклон: колёса идут по снегу, на бруствере машину подбрасывает, в воздухе она падает сама
  ground(dt, q, cr, sr) {
    const flat = Math.abs(q.u) < 3; let g = 0, tp = 0, tl = 0; if (!flat) for (let i = 0; i < 4; i++) { const xw = i % 2 ? -.69 : .69, zw = i < 2 ? 1.212 : -1.212, y = Road.tread(q.u + xw * cr + zw * sr, q.s + zw * cr - xw * sr); g += y / 4; tp -= y * Math.sign(zw) / 4.85; tl += y * Math.sign(xw) / 2.76; } else g = Road.prof(q.u, q.s);
    if (this.gy === null) { this.gy = g; this.tp = tp; this.tl = tl; } const d = g - this.gy, a = -9.81 + (d > -.0196 ? Math.max(0, 500 * (d + .0196) - 26 * this.gv) : 0); this.gv += a * dt; this.gy += this.gv * dt; if (this.gy < g - .10) { this.gy = g - .10; if (this.gv < 0) this.gv = 0; } this.air = smooth(.03, .12, this.gy - g); this.hv -= clamp(a, -20, 60) * .35 * dt;
    const k = this.air > .5 ? 0 : 1; this.tpv += ((tp - this.tp) * 190 * k - this.tpv * (3 + 11 * k)) * dt; this.tp += this.tpv * dt; this.tlv += ((tl - this.tl) * 190 * k - this.tlv * (3 + 11 * k)) * dt; this.tl += this.tlv * dt;
  }
  change(d) { const g = clamp(this.gear + d, this.man ? 0 : 1, 5); if (g !== this.gear) { this.gear = g; this.shift = 1; this.down = d < 0; this.lock = false; this.tg = 0; this.clunk = 1; } }
}

// ---------- Рендер ----------
const G = { mode: 'load', cam: 0, t: 0, pts: 0, combo: 1, dr: 0, drT: 0, still: 0, msg: 0, look: 0, lookT: 0, lookY: 0, hi: 0, wip: 1, wipT: 0, scaleA: 1, n_: 0 };
const R = new THREE.WebGLRenderer({ canvas: $('c'), antialias: false, powerPreference: 'high-performance', stencil: false }); R.autoClear = false; R.toneMapping = THREE.NoToneMapping; R.outputColorSpace = THREE.LinearSRGBColorSpace; R.info.autoReset = false;
const HF = THREE.HalfFloatType, rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: HF, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o });
const mir = { mid: rt(576, 132, { depthBuffer: true }), left: rt(288, 152, { depthBuffer: true }), right: rt(192, 102, { depthBuffer: true }) };
const FSQ = 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }', qg = new THREE.PlaneGeometry(2, 2), qc = new THREE.OrthographicCamera(), qs = new THREE.Scene(), qm = new THREE.Mesh(qg); qm.frustumCulled = false; qs.add(qm);
const pass = (m, t, clear) => { qm.material = m; R.setRenderTarget(t); if (clear) R.clear(); R.render(qs, qc); }, fm = (fs, u, o = {}) => new THREE.ShaderMaterial({ vertexShader: FSQ, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false, ...o });
const mFog = mat(FSQ.replace('position.xy,0.,1.', 'position.xy,1.,1.'), /* glsl */`varying vec2 v; uniform sampler2D tC,uNoise; uniform mat4 uIVP,uPVP; uniform vec3 uCam; uniform float uMB,uAOk; uniform sampler2D tAO; uniform vec2 uAr;
  vec2 ao(float z){ vec2 s=vec2(0.); float w=0.; for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++){ vec3 q=texture2D(tAO,v+vec2(x,y)*uAr*1.35).rgb; float k=exp(-abs(q.g-z)/(.12+z*.03)); s+=q.rb*k; w+=k; } return w>.01?s/w:vec2(1.,0.); }
  void main(){ float z=texture2D(uDepth,v).r; vec4 h=uIVP*vec4(vec3(v,z)*2.-1.,1.); vec3 w=h.xyz/h.w; vec4 q=uPVP*vec4(w,1.); vec2 vel=(v-(q.xy/q.w*.5+.5))*uMB; float l=length(vel); vel*=min(1.,.035/max(l,1e-5)); l=min(l,.035);
    vec3 c=vec3(0.); float j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));
    if(l<.0008) c=min(texture2D(tC,v).rgb,30.); else { for(int i=0;i<9;i++) c+=min(texture2D(tC,v-vel*((float(i)+j)/9.-.5)).rgb,30.); c/=9.; }
    vec3 rd=w-uCam; float d=length(rd); vec2 o=vec2(1.,0.); if(uAOk>.5){ o=ao(2.*.3*900./(900.3-(2.*z-1.)*899.7)); if(d<75.) c*=mix(1.,o.x*o.x*.35+o.x*.65,.9*smoothstep(75.,45.,d)); } float hz=1.; if(d<220.){ vec2 hp=w.xz*.011+vec2(uTime*.021,uTime*.009); hz=mix(1.,.62+.95*texture2D(uNoise,hp).r*(.5+texture2D(uNoise,hp*2.7+uTime*.02).r),smoothstep(220.,120.,d)*smoothstep(9.,2.,w.y-uCam.y)*smoothstep(4.,18.,d)); } // позёмка в воздухе: дымка идёт волнами
    gl_FragColor=vec4(fogged(c,uCam,rd/d,min(d,420.)*hz)+vec3(1.,.82,.56)*o.y,1.); }`, { tC: { value: null }, uIVP: { value: new THREE.Matrix4() }, uPVP: { value: new THREE.Matrix4() }, uCam: { value: v3() }, uMB: { value: 0 }, uAOk: { value: 0 }, tAO: { value: null }, uAr: { value: new THREE.Vector2() } }, { depthWrite: false }); // мир рисуется в самую даль после салона: под салоном туман не считается
const mAO = mat(FSQ, /* glsl */`varying vec2 v; uniform sampler2D d; uniform mat4 ip,pr,uIVP; uniform vec2 r; uniform vec3 uCam; // в половину размера: затенение в щелях (r), глубина (g), луч фар в снегу (b)
  vec3 P(vec2 u){ vec4 q=ip*vec4(vec3(u,textureLod(d,u,0.).r)*2.-1.,1.); return q.xyz/q.w; }
  void main(){ vec3 p=P(v); float z=-p.z,bm=0.; if(uHSo>.5){ vec4 h=uIVP*vec4(vec3(v,textureLod(d,v,0.).r)*2.-1.,1.); vec3 rd=h.xyz/h.w-uCam; float D=length(rd); bm=beam(uCam,rd/D,D,fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))); } if(z>75.){ gl_FragColor=vec4(1.,z,bm,1.); return; } vec2 e=1./r; vec3 a=P(v+vec2(e.x,0.))-p,a2=p-P(v-vec2(e.x,0.)),b=P(v+vec2(0.,e.y))-p,b2=p-P(v-vec2(0.,e.y)); vec3 n=normalize(cross(abs(a.z)<abs(a2.z)?a:a2,abs(b.z)<abs(b2.z)?b:b2));
    float j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584)))),R=mix(.55,1.6,smoothstep(3.,30.,z)),s=0.; vec2 sc=vec2(pr[0][0],pr[1][1])*.5*R/z; sc=min(sc,vec2(.14)); for(int i=0;i<12;i++){ float k=(float(i)+.5+j*.8)/12.,g=float(i)*2.4+j*6.28; vec3 q=P(v+vec2(cos(g),sin(g))*k*sc)-p; float l=dot(q,q); s+=max(dot(q,n)/sqrt(l+1e-4)-.12,0.)*smoothstep(R*R*2.2,R*R*.3,l); } gl_FragColor=vec4(clamp(1.-s/12.*2.5,0.,1.),z,bm,1.); }`, { uIVP: mFog.uniforms.uIVP, uCam: mFog.uniforms.uCam, d: { value: null }, ip: { value: new THREE.Matrix4() }, pr: { value: new THREE.Matrix4() }, r: { value: new THREE.Vector2() } }, { depthTest: false, depthWrite: false });
const mDown = fm(`varying vec2 v; uniform sampler2D t; uniform vec2 p; uniform float k; void main(){ vec3 c=vec3(0.); for(int x=0;x<2;x++) for(int y=0;y<2;y++) c+=min(texture2D(t,v+(vec2(x,y)-.5)*2.*p).rgb,20.); c*=.25; if(k>.5){ float m=max(c.r,max(c.g,c.b)); c*=smoothstep(1.1,4.,m); } gl_FragColor=vec4(c,1.); }`, { t: { value: null }, p: { value: new THREE.Vector2() }, k: { value: 0 } });
const mUp = fm(`varying vec2 v; uniform sampler2D t; uniform vec2 p; void main(){ vec3 c=texture2D(t,v).rgb*4.; for(int i=0;i<4;i++){ vec2 o=i==0?vec2(1.,0.):i==1?vec2(-1.,0.):i==2?vec2(0.,1.):vec2(0.,-1.); c+=texture2D(t,v+o*p).rgb*2.; vec2 d=i==0?vec2(1.,1.):i==1?vec2(-1.,1.):i==2?vec2(1.,-1.):vec2(-1.,-1.); c+=texture2D(t,v+d*p).rgb; } gl_FragColor=vec4(c/16.,1.); }`, { t: { value: null }, p: { value: new THREE.Vector2() } }, { blending: THREE.AdditiveBlending, transparent: true });
const mOut = fm(/* glsl */`varying vec2 v; uniform sampler2D t,b; uniform float uT,uE,uV,uS; uniform vec2 r; uniform vec4 uG; // uG: фильтр фоторежима — насыщенность, тепло, контраст, яркость
  vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
  // яркое сжимается с сохранением оттенка: снег под фонарём остаётся снегом, а не белым или жёлтым пятном
  vec3 px(vec2 p,vec3 g,float e){ vec3 x=(min(texture2D(t,p).rgb,40.)+g)*e; float L=dot(x,vec3(.25,.65,.10))+1e-4; x*=(1.+L*.06)/(1.+L*.42); L=dot(x,vec3(.25,.65,.10))+1e-4; vec3 h=x/L*aces(vec3(L)).x; float m=max(h.r,max(h.g,h.b)); h=m>1.?mix(vec3(dot(h,vec3(.25,.65,.10))),h,1./m):h; return mix(aces(x),min(h,1.),.28); }
  void main(){ vec2 q=v-.5; float d=dot(q,q); vec3 g=texture2D(b,v).rgb*.13; float e=uE*uG.w*(1.-d*.85*uV); vec2 o=1./r; vec3 c=px(v,g,e),n1=px(v+vec2(o.x,0.),g,e),n2=px(v-vec2(o.x,0.),g,e),n3=px(v+vec2(0.,o.y),g,e),n4=px(v-vec2(0.,o.y),g,e);
    // резкость по местному контрасту: мелочи чётче, без ореолов
    vec3 lo=min(c,min(min(n1,n2),min(n3,n4))),hi=max(c,max(max(n1,n2),max(n3,n4))),a=sqrt(clamp(min(lo,1.-hi)/max(hi,1e-3),0.,1.)); vec3 w=-a*uS; c=clamp((c+(n1+n2+n3+n4)*w)/(1.+4.*w),lo*.85,min(hi*1.12,1.));
    c=pow(c,vec3(1./2.2)); float Y=dot(c,vec3(.25,.65,.10)); c=mix(vec3(Y),c,1.22); c+=vec3(-.012,.000,.022)*(1.-smoothstep(0.,.45,Y))+vec3(.016,.004,-.014)*smoothstep(.45,1.,Y); c=clamp(c,0.,1.); c=mix(c,c*c*(3.-2.*c),.36*(1.-.75*smoothstep(.35,.9,Y))); c=mix(vec3(dot(c,vec3(.25,.65,.10))),c,uG.x); c=clamp(c+vec3(.055,.008,-.05)*uG.y,0.,1.); c=mix(c,c*c*(3.-2.*c),uG.z); float n=fract(sin(dot(gl_FragCoord.xy+uT*61.,vec2(12.9898,78.233)))*43758.5453); gl_FragColor=vec4(c+(n-.5)*.010,1.); }`, { t: { value: null }, b: { value: null }, uT: { value: 0 }, uE: { value: 1.20 }, uS: { value: .155 }, uV: { value: 1 }, uG: { value: new THREE.Vector4(1, 0, 0, 1) }, r: { value: new THREE.Vector2() } });
let aoT, A, B, bl = [], W = 1, H = 1; const cam = new THREE.PerspectiveCamera(66, 1, .04, 60), camW = new THREE.PerspectiveCamera(66, 1, .3, 900), camM = new THREE.PerspectiveCamera(14, 4.4, .3, 500), main = new THREE.Scene(), pv = new THREE.Matrix4(), vp = new THREE.Matrix4();
const bg = new THREE.Mesh(qg, mFog); bg.frustumCulled = false; bg.renderOrder = 10; main.add(bg);
const Q = () => ({ auto: [G.scaleA, G.scaleA < .7 ? 2 : 4], smooth: [.65, 2], balance: [1, 4], beauty: [1.75, 4], manual: [S.scale / 100, 4] })[S.gfx];
function resize() {
  G.gpu = 0;
  let [k, aa] = Q(); if (G.mode === 'photo') { k = Math.max(k, 1.25); aa = 4; } const dpr = Math.min(devicePixelRatio || 1, 2), w = Math.max(320, innerWidth * dpr), h = Math.max(200, innerHeight * dpr), f = Math.min(k, Math.sqrt(3456 * 1944 / (w * h))); if (world) world.lod = S.gfx === 'smooth' ? 0 : S.gfx === 'balance' || S.gfx === 'auto' && G.scaleA < .9 ? (G.scaleA < .7 ? 0 : 1) : 2; const nw = Math.round(w * f), nh = Math.round(h * f); if (nw === W && nh === H && A && A.samples === aa) return; W = nw; H = nh;
  R.setPixelRatio(1); R.setSize(W, H, false); for (const t of [A, B, aoT, ...bl]) if (t) { if (t.depthTexture) t.depthTexture.dispose(); t.dispose(); }
  A = rt(W, H, { depthBuffer: true, samples: aa, depthTexture: new THREE.DepthTexture(W, H, THREE.UnsignedIntType) }); B = rt(W, H, { depthBuffer: true, samples: aa }); bl = []; for (let i = 0, a = W, b = H; i < 6; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); bl.push(rt(a, b)); }
  aoT = rt(W >> 1, H >> 1); mAO.uniforms.d.value = A.depthTexture; mAO.uniforms.r.value.set(W >> 1, H >> 1); mFog.uniforms.uAr.value.set(2 / W, 2 / H); mFog.uniforms.tAO.value = aoT.texture;
  U.uDepth.value = A.depthTexture; mFog.uniforms.tC.value = A.texture; U.uScr.value.set(W, H, 1); for (const c of [cam, camW]) c.aspect = innerWidth / innerHeight; world && (world.mSnow.uniforms.uRes.value.set(W / 2, H / 2), world.grains.m.uniforms.uPx.value = world.puffs.m.uniforms.uPx.value = H * .9); G.cut = 1;
}
let world, car, view, snd = new Sound(), mirN = 0; const tmp = v3(), tmp2 = v3(), q1 = new THREE.Quaternion();
const cubeT = new THREE.WebGLCubeRenderTarget(192, { type: HF, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }), cubeC = new THREE.CubeCamera(1.2, 460, cubeT); let cubeN = 0; UC.uEnv.value = cubeT.texture;
function reflect_(cock) {
  const all = cubeN < 6; if (world.lod === 0 && !all) return; if (cock && G.n_++ % 3) return; U.uInline.value = 1; U.uScr.value.z = 0; const hs = U.uHSo.value; U.uHSo.value = 0; if (!cubeN) { cubeC.coordinateSystem = R.coordinateSystem; cubeC.updateCoordinateSystem(); } cubeC.position.set(car.x, view.car.position.y + 1.0, car.z); cubeC.updateMatrixWorld(true); world.skyAt(cubeC.position); UC.uEnvO.value = 0; UC.uEnv.value = null; world.small(true);
  for (let i = 0; i < (all ? 6 : 1); i++) { const f = cubeC.children[cubeN % 6]; world.cull(f); R.setRenderTarget(cubeT, cubeN % 6); R.clear(); R.render(world.scene, f); cubeN++; } world.small(false); world.cullNone(); UC.uEnv.value = cubeT.texture; UC.uEnvO.value = 1; U.uHSo.value = hs; U.uInline.value = 0; U.uScr.value.z = 1; }
function render(dt) {
  const cock = G.cam === 0 && G.mode !== 'menu' && G.mode !== 'load' && G.mode !== 'photo'; car3(cock); eye(dt); world.scene.updateMatrixWorld();
  world.headShadow(G.cut); // зеркала через кадр
  if (cock && S.mirrors) { const which = mirN++ % 4; U.uInline.value = 1; U.uScr.value.z = 0; world.small(true);
    const one = (t, x, y, z, yaw, fov) => { camM.fov = fov; camM.aspect = t.width / t.height; camM.updateProjectionMatrix(); camM.position.set(x, y, z).applyMatrix4(view.body.matrixWorld); tmp.set(x + Math.sin(yaw), y - .035, z - Math.cos(yaw)).applyMatrix4(view.body.matrixWorld); camM.lookAt(tmp); camM.updateMatrixWorld(); world.skyAt(camM.position); R.setRenderTarget(t); R.clear(); world.cull(camM); R.render(world.scene, camM); R.render(world.fx, camM); };
    if (!(which & 1)) one(mir.mid, 0, 1.2, -1.2, 0, 15); else if (which === 1) one(mir.left, .95, .98, .3, .16, 24); else one(mir.right, -.95, .98, .3, -.16, 24); U.uInline.value = 0; U.uScr.value.z = 1; world.small(false); world.cullNone(); }
  reflect_(cock);
  camW.fov = cam.fov; camW.updateProjectionMatrix(); cam.updateProjectionMatrix(); camW.position.copy(cam.position); camW.quaternion.copy(cam.quaternion); camW.updateMatrixWorld(); cam.updateMatrixWorld();
  vp.multiplyMatrices(camW.projectionMatrix, camW.matrixWorldInverse); const u = mFog.uniforms; u.uIVP.value.copy(vp).invert(); u.uPVP.value.copy(G.cut ? vp : pv); u.uCam.value.copy(cam.position); u.uMB.value = S.mb ? clamp(.005 / Math.max(dt, .004), .1, .6) : 0; pv.copy(vp); G.cut = 0;
  world.cull(camW); world.skyAt(cam.position); R.setRenderTarget(A); R.clear(); R.render(world.scene, camW); world.cullNone(); const hq = world.lod !== 0; mFog.uniforms.uAOk.value = hq ? 1 : 0; if (hq) { mAO.uniforms.pr.value.copy(camW.projectionMatrix); mAO.uniforms.ip.value.copy(camW.projectionMatrix).invert(); pass(mAO, aoT); } R.setRenderTarget(B); R.clear(); R.render(main, cam);
  let src = B; bl.forEach((t, i) => { mDown.uniforms.t.value = src.texture; mDown.uniforms.p.value.set(.5 / src.width, .5 / src.height); mDown.uniforms.k.value = i ? 0 : 1; pass(mDown, t); src = t; });
  for (let i = bl.length - 1; i > 0; i--) { mUp.uniforms.t.value = bl[i].texture; mUp.uniforms.p.value.set(1 / bl[i].width, 1 / bl[i].height); pass(mUp, bl[i - 1]); }
  mOut.uniforms.t.value = B.texture; mOut.uniforms.r.value.set(W, H); mOut.uniforms.b.value = bl[0].texture; mOut.uniforms.uT.value = G.t % 10; pass(mOut, null);
}
function eye(dt) { // глаз привыкает: под фонарём картинка чуть темнее, между фонарями чуть светлее
  const a = UC.uAmb.value, L = a.x * .25 + a.y * .65 + a.z * .10, e = 1.76 / (1 + 1.65 * L), u = mOut.uniforms.uE; u.value += (e - u.value) * (G.cut ? 1 : 1 - Math.exp(-dt * 1.6)); }
function car3(cock) { // положение машины и свет от неё
  const p = world.road.pos(car.s, car.u), e = world.road.y(car.s + 1.2) - world.road.y(Math.max(0, car.s - 1.2)), al = Math.cos(car.h - p.h), c = view.car; c.position.set(car.x, world.road.y(car.s) + (car.gy === null ? Road.prof(car.u, car.s) : car.gy) + .012, car.z); c.rotation.set(-e / 2.4 * al + clamp(car.tp, -.35, .35), car.h, clamp(car.tl, -.35, .35), 'YXZ');
  view.body.rotation.set(G.pitch || 0, 0, G.roll || 0); view.body.position.y = G.heave || 0; c.updateMatrixWorld(true); U.uCarInv.value.copy((view.fr || view.body).matrixWorld).invert(); U.uMo.value = car.moto;
  const m = (view.fr || view.body).matrixWorld, d = (t, x, y, z) => t.value.set(x, y, z).transformDirection(m); U.uHP.value.set(...(view.lamp || [0, .64, 1.95])).applyMatrix4(m); d(U.uHF, 0, -.035, 1); d(U.uHL, 1, 0, 0); d(U.uHU, 0, 1, .035); U.uTP.value.set(...(view.tail || [0, .65, -2.3])).applyMatrix4(m); U.uHI.value = 1; U.uHB.value += ((G.hi ? 1 : 0) - U.uHB.value) * .2; U.uTI.value = .10 + .9 * (car.brk > .1 ? 1 : 0);
  UC.uCarC.value.copy(c.position); UC.uAmb.value.set(0, 0, 0); for (let i = 0; i < NL; i++) { const L = U.uLP.value[i], k = L.w / ((L.x - car.x) ** 2 + (L.y - p.y) ** 2 + (L.z - car.z) ** 2 + 60) * .75; UC.uAmb.value.addScaledVector(U.uLC.value[i], k); }
  view.view(cock); view.lights(1, car.brk > .1 ? 1 : 0, car.gear === 0 ? 1 : 0); view.wheels(car.steer, car.rf, car.rr); for (const w of view.mirs) w.material.uniforms.off.value = S.mirrors ? 0 : 1; view.nav.visible = !!S.nav; view.wsM.uniforms.uL.value.copy(UC.uAmb.value).multiplyScalar(.75).addScalar(.006);
}

// ---------- Управление ----------
const K = {}, I = { steer: 0, thr: 0, brk: 0, hb: 0, wh: 0, lv: 0, up: 0, ms: false }, TT = { l: 0, r: 0, g: 0, b: 0, h: 0, w: 0 }; let padB = {}, padOn = false;
const ACT = { KeyO: photoOn, KeyC: () => { G.cam = S.view = (G.cam + 1) % 3; if (G.cam) S.tp = G.cam; save(); G.cut = 1; if (!G.cam) { G.lookT = clamp(G.lookT, -2.6, 2.6); G.lookY = Math.max(G.lookY, -.7); } }, KeyF: () => G.hi ^= 1, KeyV: () => { G.wip = (G.wip + 1) % 3; toast(['Дворники выключены', 'Дворники: медленно', 'Дворники: быстро'][G.wip]); }, KeyN: () => tune(1), KeyB: () => tune(-1), Minus: () => radVol(-10), Equal: () => radVol(10), NumpadSubtract: () => radVol(-10), NumpadAdd: () => radVol(10), KeyM: () => { S.mute ^= 1; save(); toast(S.mute ? 'Звук выключен' : 'Звук включён'); icons(); }, KeyR: toRoad, KeyT: () => wheelBy(S.ctrl === 'mouse' ? 'keys' : 'mouse'), KeyG: () => { if (byMouse()) return toast('Мышью подруливания нет: руль стоит по прицелу'); S.align = (S.align + 1) % 4; save(); toast('Подруливание: ' + ['выключено', 'слегка', 'средне', 'сильно'][S.align]); }, KeyH: () => { S.hud ^= 1; save(); apply(); }, KeyQ: () => car.man && car.change(-1), KeyE: () => car.man && car.change(1), KeyL: full };
addEventListener('keydown', e => { if (e.target.matches && e.target.matches('input') && e.code !== 'Escape') return; if (/^(Arrow|Space)/.test(e.code) && G.mode === 'drive') e.preventDefault(); if (e.ctrlKey || e.metaKey) return; if (e.repeat) { if (G.mode === 'drive' && /^(Minus|Equal|Numpad(Add|Subtract))$/.test(e.code)) ACT[e.code](); return; } K[e.code] = 1; if (G.mode === 'photo') return phKey(e); if (e.code === 'Enter' && G.mode === 'drive' && TIP.i >= 0) return tipEnd(); if (e.code === 'KeyW' || e.code === 'ArrowUp') MS.gas = GAS.w; if (e.code === 'Escape' || e.code === 'KeyP') { if (performance.now() - MS.lost < 400) return; G.mode === 'drive' ? pause() : $('panel').classList.contains('on') && back(); return; } if (G.mode === 'drive' && ACT[e.code]) ACT[e.code](); });
addEventListener('keyup', e => { K[e.code] = 0; }); addEventListener('blur', () => { for (const k in K) K[k] = 0; });
document.addEventListener('visibilitychange', () => { if (document.hidden && G.mode === 'drive') pause(); if (snd.on) { if (document.hidden) snd.c.suspend().catch(() => {}); else snd.c.resume().catch(() => {}); } });
// руль мышью: крестик свободно ходит по экрану, и руль стоит ровно по нему: в центре прямо, правее вправо, левее влево. Мышь захвачена, чтобы не уйти за край окна; если захват недоступен, крестик стоит на месте курсора
const MS = { x: 0, y: 0, gas: .33, free: 0, last: 0, lost: -1e9 }, byMouse = () => S.ctrl === 'mouse', held = () => document.pointerLockElement === $('c');
function grab(last) { if (!byMouse() || G.mode !== 'drive' || held()) return; MS.last = last; const c = $('c'); if (!c.requestPointerLock) { MS.free = 1; return; } const p = c.requestPointerLock(); p && p.catch && p.catch(() => { }); }
function wheelBy(v) { S.ctrl = v; save(); apply('ctrl'); toast(v === 'mouse' ? 'Руль: мышь' : 'Руль: клавиатура'); }
document.addEventListener('pointerlockerror', () => { if (!byMouse() || G.mode !== 'drive') return; if (!MS.last) setTimeout(grab, 1400, 1); else if (!MS.free) { MS.free = 1; toast('Щёлкните по игре, чтобы захватить мышь'); } }); // сразу после Esc браузер секунду не отдаёт мышь, поэтому вторая попытка
document.addEventListener('pointerlockchange', () => { if (held()) { MS.free = 0; if (!byMouse() || G.mode !== 'drive') document.exitPointerLock(); } else if (byMouse() && G.mode === 'drive') { MS.lost = performance.now(); pause(); } }); // Esc отпускает мышь: это и есть пауза
document.addEventListener('mousemove', e => { if (!byMouse() || G.mode !== 'drive' || drag) return; const R = innerWidth * MOUSE.half;
  if (MS.free) { MS.x = clamp((innerWidth / 2 - e.clientX) / R, -1, 1); MS.y = e.clientY / innerHeight - .5; } else { const q = S.mouse / 100 / MOUSE.px; MS.x = clamp(MS.x - clamp(e.movementX, -300, 300) * q, -1, 1); MS.y = clamp(MS.y + clamp(e.movementY, -300, 300) * q * R / innerHeight, -.46, .46); } aim(); });
// газ при руле мышью: W даёт треть, колёсико меняет его по 10 %, Shift даёт полный. Каждое новое нажатие W снова начинает с трети
const GAS = { w: .33, step: .1, min: .1 }; let whl = 0, camT = 0;
// на мопеде колёсико ставит на заднее колесо: вверх — встать и выше, вниз — ниже и опуститься; нажатое колёсико держит стант, пока не отпустят
function wheelUp(d) { if (d * whl < 0) whl = 0; whl += d; if (Math.abs(whl) < 40) return; const up = whl < 0; whl = 0; if (!up) I.lv = I.lv > .3 ? I.lv - .25 : 0; else if (I.lv || car.sp > 2.5) I.lv = I.lv ? Math.min(1, I.lv + .25) : .5; else toast('Сначала разгонитесь'); }
document.addEventListener('mousedown', e => { if (e.button === 1 && G.mode === 'drive' && car.moto) { e.preventDefault(); K.Mid = 1; } }); document.addEventListener('mouseup', e => { if (e.button === 1) K.Mid = 0; });
addEventListener('wheel', e => { if (G.mode !== 'drive') return; const d = e.deltaMode ? e.deltaY * 40 : e.deltaY; if (car.moto && !drag) return wheelUp(d); if (car.moto || !byMouse() || !(K.KeyW || K.ArrowUp)) { if (G.cam) { const c = S['cam' + G.cam]; c.r = clamp(Math.round((c.r + clamp(d, -100, 100) * .004) * 100) / 100, 2.8, 12); clearTimeout(camT); camT = setTimeout(save, 400); } return; } if (d * whl < 0) whl = 0; whl += d; if (Math.abs(whl) < 40) return; MS.gas = clamp(Math.round((MS.gas - Math.sign(whl) * GAS.step) * 100) / 100, GAS.min, 1); whl = 0; }, { passive: true }); // тачпад шлёт много мелких сдвигов, поэтому они копятся до одного щелчка
function aim() { $('aim').style.transform = `translate(${(-MS.x * innerWidth * MOUSE.half).toFixed(1)}px,${(MS.y * innerHeight).toFixed(1)}px)`; }
const center = () => { MS.x = MS.y = 0; aim(); };
let drag = null, dragT = 0; const drop = () => { if (!drag) return; drag = null; dragT = 1.5; G.lookT = Math.atan2(Math.sin(G.lookT), Math.cos(G.lookT)); $('c').style.cursor = ''; };
$('c').addEventListener('pointerdown', e => { if (G.mode === 'drive' && e.pointerType === 'mouse' && e.button !== 1) { if (byMouse()) { grab(1); if (e.button !== 2) return; } drag = [e.clientX, e.clientY]; if (!held()) $('c').setPointerCapture(e.pointerId); $('c').style.cursor = 'grabbing'; } });
$('c').addEventListener('pointermove', e => { if (!drag) return; if (G.mode !== 'drive' || !e.buttons) return drop(); const q = S.look / 100, lk = held(), dx = lk ? e.movementX : e.clientX - drag[0], dy = lk ? e.movementY : e.clientY - drag[1]; G.lookT -= dx * .005 * q; if (G.cam === 0) G.lookT = clamp(G.lookT, -2.6, 2.6); G.lookY = clamp(G.lookY - dy * .0035 * q, G.cam ? -1.3 : -.7, .55); drag = [e.clientX, e.clientY]; });
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) $('c').addEventListener(n, drop); addEventListener('blur', drop);
document.addEventListener('contextmenu', e => { if (G.mode === 'drive' || e.target === $('c')) e.preventDefault(); });
for (const b of document.querySelectorAll('[data-t]')) { const k = b.dataset.t, set = v => e => { e.preventDefault(); TT[k] = v; b.classList.toggle('on', !!v); }; b.addEventListener('pointerdown', set(1)); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, set(0)); b.addEventListener('contextmenu', e => e.preventDefault()); }
function input(dt) {
  if (S.back && byMouse() && held() && !drag && car.vf > 2) { const x = Math.abs(car.beta) > .08 ? clamp(car.al * (MOUSE.hold + MOUSE.free * (1 - S.assist / 100)), -1, 1) : 0; MS.x += (x - MS.x) * (1 - Math.exp(-dt * S.back * .03 * smooth(2, 9, car.sp))); aim(); } // самовозврат: крестик сам тянет к центру, а в заносе туда, где угол держится
  const k = (...c) => c.some(q => K[q]) ? 1 : 0, ms = byMouse() && !TT.l && !TT.r; let st = ms ? Math.sign(MS.x) * Math.max(0, (Math.abs(MS.x) - .012) / .988) : k('KeyA', 'ArrowLeft') - k('KeyD', 'ArrowRight') + TT.l - TT.r, th = Math.max(k('KeyW', 'ArrowUp') * (ms ? car.moto ? .55 : MS.gas : 1), ms ? k('ShiftLeft', 'ShiftRight') : 0, TT.g), br = Math.max(k('KeyS', 'ArrowDown'), TT.b), hb = Math.max(k('Space'), TT.h), wh = Math.max(k('KeyE', 'Mid'), TT.w), direct = ms; padOn = false; I.ms = ms;
  const ps = navigator.getGamepads ? navigator.getGamepads() : []; for (const p of ps) if (p && p.connected && p.axes.length > 1) { padOn = true; const a = p.axes[0], b = i => p.buttons[i] ? p.buttons[i].value : 0; if (Math.abs(a) > .08) { st = -Math.sign(a) * ((Math.abs(a) - .08) / .92) ** 1.4; direct = true; I.ms = false; } th = Math.max(th, b(7)); br = Math.max(br, b(6)); hb = Math.max(hb, b(0)); wh = Math.max(wh, b(1)); for (const [i, c] of [[3, 'KeyC'], [2, 'KeyF'], [5, 'KeyE'], [4, 'KeyQ'], [15, 'KeyN'], [14, 'KeyB'], [8, 'KeyR']]) { const v = b(i) > .5; if (v && !padB[i] && G.mode === 'drive') ACT[c](); padB[i] = v; } const o = b(9) > .5; if (o && !padB[9]) { padB[9] = o; G.mode === 'drive' ? pause() : back(); } padB[9] = o; break; }
  const sr = I.ms ? 30 : direct ? 12 : Math.abs(st) < .05 || st * I.steer < 0 ? 7 : lerp(4.6, 2.6, smooth(4, 20, car.sp)); I.steer += clamp(clamp(st, -1, 1) - I.steer, -dt * sr, dt * sr); I.thr += clamp(th - I.thr, -dt * 9, dt * 4.5); I.brk += clamp(br - I.brk, -dt * 9, dt * 6); I.hb += clamp(hb - I.hb, -dt * 9, dt * 9); if (I.lv && (car.sp < 2.2 || I.hb > .2 || car.ds || car.bank > .5 || I.up && !car.wl)) I.lv = 0; I.up = car.wl > 0; I.wh += clamp((car.moto ? Math.max(wh, I.lv ? 1 : 0) : 0) - I.wh, -dt * 6, dt * 9);
}
function radVol(d) { S.vol.rad = clamp(Math.round(S.vol.rad / 10) * 10 + d, 0, 150); save(); toast(STATIONS[S.st].f ? `Громкость радио ${S.vol.rad} %` : `Громкость радио ${S.vol.rad} %, радио выключено (N)`); }
function tune(d) { S.st = (S.st + d + STATIONS.length) % STATIONS.length; snd.st = S.st; snd.step = 0; save(); const s = STATIONS[S.st]; toast(s.f ? `Радио «${s.n}», ${s.f}` : 'Радио выключено'); }
function toRoad() { center(); const p = world.road.pos(Math.max(20, car.s), 0); car.reset({ x: p.x, z: p.z, h: p.h }, Math.max(20, car.s)); G.dr = 0; G.combo = 1; G.cut = 1; I.lv = 0; view.fix(); }

// ---------- Игра ----------
const lag = [0, 0]; let acc = 0, vh = 0, hd = [0, 0], hx = [0, 0], hy = [0, 0], pin = [0, 0, 0, 0], head = [0, 0, 0, 0], shake = 0, orb = .5, navK = '', radT = 0;
const spring = (a, tgt, k, c, dt) => { a[1] += ((tgt - a[0]) * k - a[1] * c) * dt; a[0] += a[1] * dt; };
function sim(dt) {
  input(dt); acc = Math.min(acc + dt, .1); world.near(car.x, car.z, car.s, car.obs); const st = 1 / 240, bank0 = car.bank; let bump = 0; while (acc >= st) { car.step(st, I, world.road); if (car.moto) { const h = wheelie(car, I, st, S.assist / 100); if (h) land(h); } bump = Math.max(bump, car.bump); acc -= st; }
  impacts(dt, bump, bank0); G.hit = (G.hit || 0) - dt; shake *= Math.exp(-dt * 4);
  const n = Math.sin(G.t * 23) * .5 + Math.sin(G.t * 37.3) * .5, rgh = clamp(car.sp / 22, 0, 1) * (.35 + car.bank), idle = car.fire && car.sp < 3 ? Math.sin(G.t * car.rpm * .105) * .00045 * smooth(1800, 700, car.rpm) : car.ign > 0 ? Math.sin(G.t * 60) * .0012 : 0; G.pitch = clamp(car.px, -.13, .13) + idle; G.roll = clamp(car.rz, -.13, .13) + idle * 1.6; G.heave = clamp(car.hz, -.08, .08) + shake * n * .012 + rgh * n * .0006; if (car.moto) { G.roll = 0; G.pitch *= .45; G.heave *= .5; }
  if (car.clunk) { car.clunk = 0; if (!car.moto) snd.gear(S.manual ? 1.2 : .9); } if (I.hb > .3 && !G.hbp) { G.hbp = 1; if (!car.moto) snd.ratchet(); } else if (I.hb < .1) G.hbp = 0;
  // следы и снежная пыль
  const sh = Math.sin(car.h), ch = Math.cos(car.h); (car.moto ? [[0, MOTO.base], [0, -MOTO.base]] : [[1, FA], [-1, FA], [1, RA], [-1, RA]]).forEach(([sx, z], i, W) => { if (car.moto && !i && car.wl > .03) { world.trail.last[0] = null; return; } const x = car.x + ch * sx * TR + sh * z, zz = car.z - sh * sx * TR + ch * z, rearW = i >= W.length / 2, q = world.road.find(x, zz, car.s), y = world.road.pos(q.s, q.u).y, sl = rearW ? car.slip : car.slipF; world.addTrail(i, x, y + .014, zz, ch, -sh, .16 + .30 * Math.min(1, sl));
    if (Math.random() < dt * (rearW ? 60 : 24) * clamp(sl * 1.2 + (car.sp > 9 ? .10 : 0) + car.bank * .8, 0, 1.3)) { const sp = rearW ? car.spin : 0; world.puff(x, y + .1, zz, car.vx * .45 - sh * sp * .35 + (Math.random() - .5) * 1.5, .7 + Math.random() * 1.1 + sl * .7, car.vz * .45 - ch * sp * .35 + (Math.random() - .5) * 1.5, .5 + Math.random() * .5, .16 + .30 * sl + .2 * car.bank, .9 + Math.random() * 1.3); } });
  if (car.sp > 7 && !car.air) { const k = smooth(7, 30, car.sp); let n = dt * (10 + 46 * k) * (1 - Math.min(1, car.bank)) + Math.random() | 0; while (n-- > 0) { const a = Math.random() - .5, wd = car.moto ? .5 : 1.5, bk = car.hl + .08, x = car.x + ch * a * wd - sh * bk, z = car.z - sh * a * wd - ch * bk; world.puff(x, view.car.position.y + .12 + Math.random() * .2, z, car.vx * .55 + ch * a * 2.2, .5 + Math.random() * 1.3, car.vz * .55 - sh * a * 2.2, .55 + Math.random() * .7, .05 + .13 * k, .9 + Math.random() * 1.5); } n = dt * 220 * clamp(car.slip * 1.2 + k * .35, 0, 1.2) + Math.random() | 0; while (n-- > 0) { const s = car.moto ? 0 : Math.random() < .5 ? 1 : -1, ra = car.moto ? -MOTO.base : RA; world.grain(car.x + ch * s * TR + sh * ra, view.car.position.y + .06, car.z - sh * s * TR + ch * ra, car.vx * .35 - sh * car.spin * .5 + (Math.random() - .5) * 2.4, .5 + Math.random() * (1.2 + 2.2 * car.slip), car.vz * .35 - ch * car.spin * .5 + (Math.random() - .5) * 2.4); } }
  if (car.fire && Math.random() < dt * (9 + car.load * 26)) { const eo = car.moto ? .17 : .42, eb = car.moto ? .84 : 2.12, ex = car.x - ch * eo - sh * eb, ez = car.z + sh * eo - ch * eb, k = 1 + car.load * 2.2; world.puff(ex, view.car.position.y + (car.moto ? .50 : .26), ez, car.vx * .75 - sh * k + (Math.random() - .5) * .3, .25 + Math.random() * .3, car.vz * .75 - ch * k + (Math.random() - .5) * .3, .13 + Math.random() * .08, .11 + car.load * .10, .8 + Math.random() * .9); }
  S.km += car.sp * dt; tipTick(dt);
  // очки за занос
  const ang = Math.abs(car.beta) * 57.3; if (ang > 9 && car.sp > 6 && car.bank < .6) { G.drT += dt; G.still = 0; G.mxA = Math.max(G.mxA || 0, Math.min(90, ang)); G.dr += dt * car.sp * Math.min(ang, 50) * .11 * G.combo; const c = Math.min(5, 1 + (G.drT / 2.5 | 0)); if (c > G.combo) { G.combo = c; } } else if (G.dr > 0) { G.still += dt; if (G.still > 1.1) { const p = Math.round(G.dr); if (p >= 20) { G.pts += p; S.tot += p; toast(`+${p.toLocaleString('ru')} за занос`); if (p > S.bestDrift) { S.bestDrift = p; S.bestAng = G.mxA || 0; setTimeout(lbSend, 50); } if (G.pts > S.best) S.best = G.pts; save(); } G.dr = 0; G.drT = 0; G.combo = 1; G.mxA = 0; } }
  // очки за стант: чем выше колесо, быстрее едете и дольше держите, тем больше
  if (car.wl > .35) { G.wd = (G.wd || 0) + dt * car.sp * Math.min(car.wl * 57.3, 60) * .06 * (G.wc = Math.min(5, 1 + (car.wt / 2.5 | 0))); G.wm = Math.max(G.wm || 0, car.wt); } else if (G.wd > 0 && car.wl < .05) { const p = Math.round(G.wd); if (p >= 20) { G.pts += p; S.tot += p; if (G.pts > S.best) S.best = G.pts; toast(`+${p.toLocaleString('ru')} за стант, ${G.wm.toFixed(1).replace('.', ',')} с на заднем`); save(); } G.wd = G.wm = 0; }
  $('drift').className = G.dr > 15 || G.wd > 15 ? 'on' : ''; if (G.wd > 15) { $('dp').textContent = Math.round(G.wd).toLocaleString('ru'); $('da').textContent = `${Math.round(car.wl * 57.3)}°`; $('dx').textContent = G.wc > 1 ? `×${G.wc}` : ''; } else if (G.dr > 15) { $('dp').textContent = Math.round(G.dr).toLocaleString('ru'); $('da').textContent = `${Math.round(ang)}°`; $('dx').textContent = G.combo > 1 ? `×${G.combo}` : ''; }
  G.time = (G.time || 0) + dt;
}
// что машина задела за этот кадр: снег, комья, вмятины, звук, рывок
function local(lx, lz) { const sh = Math.sin(car.h), ch = Math.cos(car.h); return [car.x + ch * lx + sh * lz, car.z - sh * lx + ch * lz]; }
function burn(s) { if (G.dr > 50 || G.wd > 50) toast(s); G.dr = 0; G.wd = G.wm = 0; G.combo = 1; G.drT = 0; }
function land(h) { // переднее колесо вернулось на снег или мопед задел его хвостом
  if (h < 0) { burn('Перевернулись! Стант сгорел'); snd.crash(.35); shake = Math.max(shake, .7); const [x, z] = local(0, -.9); world.burst(x, view.car.position.y + .2, z, car.vx * .6, 1.6, car.vz * .6, 26, .9); return; }
  const k = clamp(h / 4, .1, 1), [x, z] = local(0, MOTO.base); snd.thump(.25 + .5 * k); shake = Math.max(shake, .35 * k); car.hv -= .5 * k; world.burst(x, view.car.position.y + .08, z, car.vx * .7, .5 + k, car.vz * .7, Math.round(4 + 14 * k), .5);
}
function impacts(dt, bump, bank0) {
  const v = Math.hypot(car.vx, car.vz), y0 = view.car.position.y, sn = UC.uSnB.value, ws = view.wsM.uniforms.uS.value, sd = Math.sign(car.u) || 1, rel = car.h - world.road.at(car.s).h;
  const splat = k => { ws.x = Math.min(1, ws.x + k); ws.y = Math.min(1, ws.y + k); ws.z = Math.random() * 90; if (G.wip && G.wipT > 1.05) G.wipT = 0; };
  if (bump > 2.4 && !(G.hit > 0)) { // влетели в сугроб
    G.hit = .5; const k = clamp((bump - 1.5) / 8, 0, 1), nose = Math.abs(Math.sin(rel + car.beta)) > .28 && car.vf > 0, f = clamp(Math.sin(rel) * sd * 3, -1, 1), [x, z] = local(Math.cos(rel) * sd * .8, f * 1.9); snd.whump(.25 + k * .8); shake = Math.max(shake, .25 + k * .75);
    world.burst(x, y0 + .25, z, car.vx * .8, 1.2 + bump * .32, car.vz * .8, Math.round(8 + 44 * k), .7 + k * .9); if (nose || k > .5) splat(.25 + k * .8); if (f > .25) sn.x = Math.min(1, sn.x + .3 + k); sn[sd > 0 === Math.cos(rel) > 0 ? 'y' : 'z'] = Math.min(1, sn[sd > 0 === Math.cos(rel) > 0 ? 'y' : 'z'] + .25 + k * .8); if (k > .45) sn.w = Math.min(.85, sn.w + k * .4);
    if (bump > 4.5) burn('Сугроб! Занос сгорел'); }
  if (car.bank > 0) { // пашем бруствер: колея и снег веером из-под носа
    if (v > .3) world.carve(car.s, car.u, rel, car.x, car.z); const p = clamp(car.bank * v / 11, 0, 1.6); if (p > .08) { const [x, z] = local(Math.cos(rel) * sd * .85, 1.5 + Math.random() * .5), rc = Math.cos(car.rh), rs = Math.sin(car.rh), o = sd * (1 + v * .16); let n = dt * 90 * p + Math.random() | 0; while (n-- > 0) { const a = Math.random(); world.grain(x, y0 + .2 + a * .4, z, car.vx * (.4 + a * .5) + rc * o * a, 1 + a * (1.6 + v * .16), car.vz * (.4 + a * .5) - rs * o * a); if (a < .30) world.clod(x, y0 + .25, z, car.vx * (.5 + a) + rc * o * (Math.random() + .2), 1 + Math.random() * (1.4 + v * .13), car.vz * (.5 + a) - rs * o * (Math.random() + .2), .015 + Math.random() ** 3 * .075); if (a > .72) world.puff(x, y0 + .3, z, car.vx * .5 + rc * o, 1 + Math.random() * 1.6, car.vz * .5 - rs * o, .6 + Math.random() * .8, .24 + .2 * p, 1.1 + Math.random() * 1.4); }
      if (car.plow > 5 && v > 5) splat(dt * 1.1); } }
  for (const h of car.hits.splice(0)) { const o = h.o, [x, z] = local(h.lx, h.lz), hard = !o.m, k = clamp(h.dv / 9, 0, 1), sp = h.v; if (o.p && sp < .9) { o.off = 0; o.v.x += h.ix; o.v.z += h.iz; o.act = Math.max(o.act, 2); continue; } shake = Math.max(shake, Math.min(1, h.dv / 5 + (hard ? .25 : .06)));
    if (o.kind === 'tree') { world.dump(o.t, o.x, o.gy, o.z, clamp(sp / 9, .15, 1)); if (o.m) { o.off = 1; } }
    else if (o.kind !== 'pole') world.knock(o, h.ix, h.iz, car.w, (h.lx > 0 ? -1 : 1) * Math.min(1, sp / 12));
    if (hard) { if (sp > 1.2 && !(o.t0 > G.t)) { o.t0 = G.t + .25; snd.crash(clamp(sp / 13, .12, 1)); if (o.kind === 'pole') world.burst(o.x, y0 + 3, o.z, 0, -1, 0, 8, .5); } if (sp > 2) { const d = clamp((sp - 1.5) * .016, .01, .20); view.dent(h.lx, .52, h.lz, -h.nx, -h.nz, d); if (sp > 4) burn(o.kind === 'tree' ? 'Ёлка! Занос сгорел' : 'Столб! Занос сгорел'); } if (sp > 9 && car.fire && !car.man) { car.start(); setTimeout(() => snd.starter(), 250); } if (o.kind === 'tree' && sp > 3) splat(.35 + k * .5); }
    else { const big = o.m > 15; if (o.kind === 'snowman') { snd.whump(.5 + Math.min(.5, sp / 20)); splat(.35); sn.x = Math.min(1, sn.x + .35); } else if (o.kind === 'tree') snd.whump(.5); else { snd.tock(clamp(sp / 12, .15, 1), { cone: 210, barrel: 118, sign: 520, post: 300 }[o.kind] || 260); if (o.kind === 'sign' || o.kind === 'barrel') snd.crash(clamp(sp / 45, .05, .4)); } if (big && o.kind !== 'snowman' && sp > 6 && h.dv > .15) view.dent(h.lx, .5, h.lz, -h.nx, -h.nz, clamp(sp * .0016, .006, .035)); } }
  // снег с кузова сдувает, со стекла счищают щётки
  const q = Math.exp(-dt * (.012 + v * .0022)); sn.x *= q; sn.y *= q; sn.z *= q; sn.w = Math.max(.12, sn.w * Math.exp(-dt * v * .0006)); ws.x *= Math.exp(-dt * (.06 + v * .010)); ws.y *= Math.exp(-dt * (.02 + v * .003)); if (G.wipT > .15 && G.wipT < 1.05 && G.wip) ws.y *= Math.exp(-dt * 5.5);
}
function cameras(dt) {
  const m = (view.eyeO || view.body).matrixWorld, k = 1 - Math.exp(-dt * 7), near = car.moto ? .70 : 1; if (!drag && dragT > 0) dragT -= dt; if (!drag && dragT <= 0 && car.sp > 3 && !K.KeyX) { G.lookT *= Math.exp(-dt * 1.4); G.lookY *= Math.exp(-dt * 1.4); }
  if (G.mode === 'menu' || G.mode === 'load') { orb += dt * .07; const r = (innerWidth < 700 ? 7.4 : 5.6) * near, a = car.h + orb; cam.fov = 38; cam.position.set(car.x + Math.sin(a) * r, view.car.position.y + 1.05 + .35 * Math.sin(orb * .7), car.z + Math.cos(a) * r); tmp.set(car.x, view.car.position.y + (car.moto ? .95 : .72), car.z); if (innerWidth >= 700) { tmp2.set(Math.cos(a), 0, -Math.sin(a)); tmp.addScaledVector(tmp2, -1.25 * near); } cam.up.set(0, 1, 0); cam.lookAt(tmp); return; }
  if (G.mode === 'photo') return photoCam(dt);
  if (G.cam === 0) {
    const s = S.seat; spring(hd, clamp(-(car.ax + car.jx * .5) * .0125, -.085, .30), 70, 9, dt); spring(hx, clamp(-(car.ay + car.jy * .5) * .0095, -.16, .16), 75, 10, dt); hd[0] = clamp(hd[0], -.10, .17); hx[0] = clamp(hx[0], -.13, .13); spring(hy, clamp(-car.hv * .10, -.022, .022), 160, 14, dt); head[0] = hx[0]; head[1] = hd[0]; head[3] = hy[0]; const auto = clamp(car.beta * .62 + car.steer * .28, -.6, .6) * smooth(3, 8, car.sp); head[2] += (auto - head[2]) * (1 - Math.exp(-dt * 4.5)); G.look += (G.lookT - G.look) * (1 - Math.exp(-dt * 16));
    const j = shake * .022, e = view.eye; cam.fov = s.fov * (innerWidth < innerHeight ? 1.25 : 1) + clamp(car.sp - 6, 0, 30) * .30; cam.position.set(e.x + s.x / 100 + head[0] + (Math.random() - .5) * j, e.y + s.y / 100 + head[3] + (Math.random() - .5) * j, e.z + s.z / 100 + head[1]).applyMatrix4(m);
    const yaw = head[2] + G.look, pt = -.075 + clamp(car.ax * .0045, -.03, .03) + s.tilt * .01745 + G.lookY; tmp.set(Math.sin(yaw) * Math.cos(pt), Math.sin(pt), Math.cos(yaw) * Math.cos(pt)).transformDirection(m); cam.up.set(0, 1, 0).transformDirection(m).lerp(tmp2.set(0, 1, 0), .4); cam.lookAt(tmp.add(cam.position));
  } else {
    const vd = car.sp > 3 && car.vf > 0 ? car.h + car.beta * .75 : car.h; const far = G.cam === 1, c = far ? S.cam1 : S.cam2; vh += Math.atan2(Math.sin(vd - vh), Math.cos(vd - vh)) * (1 - Math.exp(-dt * c.turn)); const r = c.r * near + (spring(lag, clamp(car.ax * .16, -.55, .75), 26, 8, dt), lag[0]), a = vh + Math.PI + G.lookT, y = c.y, sx = Math.cos(a) * c.x, sz = -Math.sin(a) * c.x; cam.fov = c.fov + clamp(car.sp - 8, 0, 25) * .35;
    cam.position.set(car.x + sx + Math.sin(a) * r + (Math.random() - .5) * shake * .09, view.car.position.y + y - G.lookY * 2.2 + (Math.random() - .5) * shake * .07, car.z + sz + Math.cos(a) * r); const q = world.road.find(cam.position.x, cam.position.z, car.s), g = world.road.pos(q.s, q.u).y + .35; if (cam.position.y < g) cam.position.y = g; tmp.set(car.x + sx + Math.sin(vh) * 1.2, view.car.position.y + (far ? .95 : .85), car.z + sz + Math.cos(vh) * 1.2); cam.up.set(0, 1, 0); cam.lookAt(tmp); cam.rotateX(c.tilt * Math.PI / 180);
  }
}
// сколько миллисекунд видеокарта тратит на кадр: проба раз в 15 кадров, ответ приходит позже и ничего не тормозит
const GT = { e: R.getContext().getExtension('EXT_disjoint_timer_query_webgl2'), q: null, n: 0 };
function timed(f) {
  const gl = R.getContext(), e = GT.e; if (!e) return f();
  if (GT.q) { if (gl.getQueryParameter(GT.q, gl.QUERY_RESULT_AVAILABLE)) { const v = gl.getQueryParameter(GT.q, gl.QUERY_RESULT) / 1e6; if (!gl.getParameter(e.GPU_DISJOINT_EXT) && v > 0 && GT.w === W) G.gpu = G.gpu ? lerp(G.gpu, v, .4) : v; gl.deleteQuery(GT.q); GT.q = null; } return f(); }
  if (++GT.n % 15) return f(); GT.w = W; const q = gl.createQuery(); gl.beginQuery(e.TIME_ELAPSED_EXT, q); try { f(); } finally { gl.endQuery(e.TIME_ELAPSED_EXT); GT.q = q; }
}
let lt = 0, ft = [], fpsT = 0, lowT = 0, upT = 0; const pc = v3(), cv = v3();
function posing(dt) { // в меню водитель смотрит в камеру
  let look = null; if (G.mode !== 'drive') { const a = Math.atan2(cam.position.x - car.x, cam.position.z - car.z) - car.h, y = Math.atan2(Math.sin(a), Math.cos(a)); look = Math.abs(y) < 2.1 ? [clamp(y, -1.05, 1.05), .02] : [0, .05]; } view.pose(dt, car, G.mode === 'drive', look); }
function frame(dt) {
  const still = G.mode === 'pause' || G.mode === 'photo'; if (!still) { G.t += dt; U.uTime.value = G.t; if (G.mode === 'drive') sim(dt); else { I.thr = I.brk = I.steer = I.hb = 0; } }
  const live = still ? 0 : dt; world.update(car.s, live); if (view.pose && (live || !view.F.t)) posing(live); car3(G.cam === 0 && G.mode === 'drive' || G.mode === 'pause' && G.cam === 0); if (G.mode === 'photo') cameras(dt); else if (live || G.seat) cameras(Math.max(live, .001));
  if (live) { cv.copy(cam.position).sub(pc).divideScalar(live); if (cv.length() > 90 || G.cut) cv.set(car.vx, 0, car.vz); } pc.copy(cam.position); world.updateSnow(cam.position, cv, live); world.mSnow.uniforms.uNear.value = G.cam === 0 && G.mode !== 'menu' && G.mode !== 'photo' ? 1.75 : .7; world.snowGeo.instanceCount = S.snow ? 7000 : 2200;
  // салон
  if (live) { const sp = [0, 2.9, 1.25][G.wip]; if (G.wip || G.wipT > .01) { const per = sp || 1.25; if (!G.wipT) snd.swish(.10); G.wipT += live; if (G.wipT > .55 && G.wipT - live <= .55) snd.swish(.07); const c = G.wipT / per; if (c >= 1) G.wipT = G.wip ? 0 : 0; const act = 1.05; view.wipe(G.wipT < act ? G.wipT / act : 0); if (!G.wip && G.wipT > act) G.wipT = 0; view.wsM.uniforms.uW.value = (G.wipT + per * .3) % per; } else view.wsM.uniforms.uW.value = Math.min(9, view.wsM.uniforms.uW.value + live * .5);
    view.hands(I.ms ? I.steer * MOUSE.spin : car.steer * 5.6, car.hb, S.manual || car.gear > 1 ? car.shift : 0, live); view.gauges(Math.abs(car.ww) * 3.6, car.rpm, { thr: car.thr, hi: G.hi, hb: car.hb }); spring(pin, clamp(-car.ay * .1, -.9, .9), 60, 1.6, live); { const b = [pin[2], pin[3]]; spring(b, clamp(-car.ax * .1, -.9, .9), 60, 1.6, live); pin[2] = b[0]; pin[3] = b[1]; } view.pine.rotation.set(-pin[2], Math.sin(G.t * .7) * .5 + .4, pin[0]);
    const t = world.road.nextTurn(car.s), d = t ? t.s - car.s : 0, on = t && d < 15, dist = !t ? 0 : on ? Math.max(0, Math.round((t.e - car.s) / 10) * 10) : Math.round(d / 10) * 10, v = t ? Math.round(Math.sqrt(t.R * 5.4 * GRIP) * 3.6 / 5) * 5 : 0, key = [t && t.dir, dist].join(); if (key !== navK) { navK = key; view.drawNav(t && (d < 420) ? t.dir : 0, dist, v, t ? t.ang : 1); }
    if ((radT += live) > .06) { radT = 0; const s = STATIONS[S.st], n = new Date(); view.drawRadio(s.n, s.f ? s.f : `${n.getHours()}:${String(n.getMinutes()).padStart(2, '0')}`, s.f ? snd.bars : snd.bars.map(() => 0)); } }
  snd.update({ paused: G.mode !== 'drive', prev: G.mode === 'pause' && tab === 'snd', cock: G.cam === 0 && !car.moto, rpm: car.moto ? 900 + car.rpm * 1.25 : car.rpm, load: car.load, fire: car.fire, wheel: car.ww, bank: car.bank, bumps: car.knocks.splice(0), v: car.sp, slip: Math.max(car.slip, car.slipF * .6, car.bank * .7 * Math.min(1, car.sp / 5)) }, S, dt); timed(() => render(dt)); hud();
}
function loop(t) { requestAnimationFrame(loop); const raw = (t - lt) / 1000; lt = t; if (!world || raw <= 0) return; const dt = Math.min(raw, .05); if (G.err) return; if (G.mode === 'pause' && !G.cut && !G.seat && (G.skip = (G.skip || 0) + 1) % 3) return; try { frame(dt); } catch (e) { G.err = e; console.error(e); fail('Игра остановилась из-за ошибки: ' + e.message); }
  if (raw < .12) ft.push(raw); if ((fpsT += raw) > 1) { const a = ft.sort((x, y) => x - y), med = a[a.length >> 1] || .016; G.fps = Math.round(1 / med); $('fps').textContent = S.fps ? `${G.fps} к/с, ${W}×${H}` : ''; fpsT = 0; ft = []; if (S.gfx === 'auto' && G.mode === 'drive' && a.length > 18) { // авто: пока кадры ровные, картинка становится чётче, при просадке отступает и запоминает предел
      const p90 = a[a.length * .9 | 0]; const up = G.gpu ? G.gpu * ((G.scaleA + .25) / G.scaleA) ** 2 < 11 : med < .0175; // кадры редкие, а видеокарта свободна: их держит браузер или батарея, картинку портить незачем
      if ((med > .0205 || p90 > .030) && !(G.gpu < 11)) { upT = 0; if (++lowT > 1 && G.scaleA > .5) { G.capA = Math.max(.6, G.scaleA - .15); G.scaleA = Math.max(.5, G.scaleA - .15); lowT = 0; resize(); } } else { lowT = 0; if (up && ++upT > 3 && G.scaleA < (G.capA || 1.5) - .01) { upT = 0; G.scaleA = Math.min(G.capA || 1.5, G.scaleA + .25); resize(); } } } } }
let hs = ''; function hud() { if (G.mode !== 'drive') return; const v = Math.round(car.sp * 3.6), g = !car.gear ? 'R' : car.moto ? 'А' : car.gear, gs = byMouse() ? Math.round(I.thr * 100) : -1, k = [v, g, gs, G.pts, (G.time || 0) | 0].join(); if (k === hs) return; hs = k; $('spd').textContent = v; $('gear').textContent = g; if (gs >= 0) { $('gt').textContent = `Газ ${gs} %`; $('gb').style.transform = `scaleX(${gs / 100})`; } $('pts').textContent = G.pts.toLocaleString('ru'); const t = G.time | 0; $('time').textContent = `${t / 60 | 0}:${String(t % 60).padStart(2, '0')}, ${(car.s / 1000).toFixed(1).replace('.', ',')} км`; $('stat').textContent = car.gear === 0 ? 'Задний ход' : car.hb > .5 ? 'Ручник' : ''; }
let toT; function toast(s) { $('toast').textContent = s; $('toast').className = 'on'; clearTimeout(toT); toT = setTimeout(() => $('toast').className = '', 2200); }
function fail(s) { $('load').className = 'err'; $('load').hidden = false; $('lt').textContent = s; }
function full() { const d = document; if (d.fullscreenElement) d.exitFullscreen(); else { const p = d.documentElement.requestFullscreen && d.documentElement.requestFullscreen(); p && p.catch(() => toast('Полный экран здесь недоступен')); } }

// ---------- Регистрация и общий топ ----------
// Сервер: Firebase (настройки в lb.js, правила базы в database.rules.json). У каждого игрока одна строка с прогрессом, менять её может только он сам.
// Пароль хранит Firebase. Почта игроку не нужна: вместо неё уходит адрес, собранный из имени, поэтому имя занимает только один человек.
const LBC = window.LB || {}, BRD = { url: (LBC.databaseURL || '').replace(/\/+$/, ''), list: [], m: 's', at: 0, st: '', user: null, auth: null, wait: null, err: '', reg: 1, busy: 0, nm: '', fresh: 0 }, esc = q => String(q).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), nick = q => String(q || '').normalize('NFC').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);
const NICK = /^[0-9A-Za-z\u0400-\u04ff][0-9A-Za-z\u0400-\u04ff _-]{1,15}$/, mail = n => [...new TextEncoder().encode(n.toLowerCase())].map(b => b.toString(16).padStart(2, '0')).join('') + '@yangisss.github.io', byPass = u => u.providerData.some(p => p.providerId === 'password');
const MET = { s: 'Лучший занос', b: 'Лучший заезд', p: 'Всего очков' }, num = n => Math.round(n).toLocaleString('ru'), km = m => (m / 1000).toFixed(1).replace('.', ',');
const topOpen = () => tab === 'top' && $('panel').classList.contains('on'), redraw = () => { topName(); if (topOpen()) draw(); }, topName = () => { $('top').textContent = BRD.url && !S.uid ? 'Регистрация и топ' : 'Топ игроков'; };
function lbAuth() { // вход грузится, только когда он нужен
  if (!BRD.url || !LBC.apiKey) return Promise.resolve(null); if (BRD.wait) return BRD.wait;
  const js = f => new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://www.gstatic.com/firebasejs/13.5.1/firebase-' + f + '-compat.js'; s.onload = ok; s.onerror = () => no(Error('нет связи')); document.head.append(s); });
  return BRD.wait = js('app').then(() => js('auth')).then(() => { firebase.initializeApp(LBC); const a = BRD.auth = firebase.auth(); a.languageCode = 'ru'; return new Promise(ok => a.onAuthStateChanged(u => { lbUser(u); ok(u); })); }).catch(e => { BRD.wait = null; BRD.err = 'Вход сейчас недоступен, проверьте интернет.'; redraw(); return null; });
}
function wipe() { Object.assign(S, { best: 0, bestDrift: 0, bestAng: 0, tot: 0, km: 0, sent: 0, sb: 0, sp: 0, sk: 0, name: '', uid: '', anon: 0 }); }
function lbUser(u) {
  BRD.user = u; if (!u) return redraw();
  if (S.uid !== u.uid) { if (S.uid && !S.anon) wipe(); S.sent = S.sb = S.sp = S.sk = 0; S.uid = u.uid; BRD.fresh = 1; } // прогресс гостя переходит в аккаунт, прогресс другого игрока — нет
  S.anon = u.isAnonymous ? 1 : 0; if (byPass(u)) S.name = BRD.nm || nick(u.displayName) || S.name; else if (!S.name) S.name = nick((u.displayName || '').split(' ')[0]); save(); best(); redraw(); lbSend(true);
}
const ERR = { 'email-already-in-use': 'Это имя уже занято. Если оно ваше, нажмите «Вход».', 'credential-already-in-use': 'Это имя уже занято. Если оно ваше, нажмите «Вход».', 'weak-password': 'Пароль слишком простой, нужно хотя бы 6 знаков.', 'too-many-requests': 'Слишком много попыток. Подождите пару минут.', 'popup-blocked': 'Браузер не дал открыть окно входа. Разрешите всплывающие окна и нажмите ещё раз.', 'network-request-failed': 'Нет связи. Попробуйте ещё раз.', 'operation-not-allowed': 'Этот способ входа не включён в Firebase.' };
for (const c of ['wrong-password', 'user-not-found', 'invalid-credential', 'invalid-login-credentials']) ERR[c] = 'Имя или пароль не подходят.';
async function lbIn(how, name, pass) { // how: reg, log, google, guest
  if (BRD.busy) return; BRD.busy = 1; BRD.err = ''; BRD.nm = ''; redraw();
  try {
    await lbAuth(); const a = BRD.auth; if (!a) return; const u = a.currentUser, guest = u && u.isAnonymous ? u : null, old = guest && how !== 'guest' ? { id: u.uid, tok: await u.getIdToken() } : null; if (lbJob) await lbJob;
    if (how === 'guest') { if (!u) { S.name = name; await a.signInAnonymously(); } }
    else if (how === 'reg') { BRD.nm = name; const r = guest ? await guest.linkWithCredential(firebase.auth.EmailAuthProvider.credential(mail(name), pass)) : await a.createUserWithEmailAndPassword(mail(name), pass); await r.user.updateProfile({ displayName: name }).catch(() => { }); if (guest) lbUser(r.user); }
    else if (how === 'log') await a.signInWithEmailAndPassword(mail(name), pass);
    else { const g = new firebase.auth.GoogleAuthProvider(); g.setCustomParameters({ prompt: 'select_account' }); if (guest) { try { lbUser((await guest.linkWithPopup(g)).user); } catch (e) { if (e.code === 'auth/credential-already-in-use' && e.credential) await a.signInWithCredential(e.credential); else throw e; } } else await a.signInWithPopup(g); }
    if (old && a.currentUser && a.currentUser.uid !== old.id) fetch(BRD.url + '/drift/' + old.id + '.json?auth=' + old.tok, { method: 'DELETE' }).catch(() => { }); // очки гостя уже в аккаунте, вторая строка в топе не нужна
    toast(S.name ? `Вы в игре, ${S.name}` : 'Вы вошли');
  } catch (e) { const c = (e.code || '').replace('auth/', ''); if (!/popup-closed|cancelled-popup/.test(c)) BRD.err = ERR[c] || 'Войти не получилось' + (c ? ' (' + c + ')' : '') + '.'; }
  finally { BRD.busy = 0; BRD.nm = ''; redraw(); }
}
async function lbOut() { // сначала прогресс уходит на сервер, потом стирается здесь: следующий игрок начнёт со своего
  if (BRD.busy || !BRD.auth) return; BRD.busy = 1; BRD.err = ''; redraw(); if (lbJob) await lbJob; const ok = await lbSend(true); BRD.busy = 0;
  if (!ok) { BRD.err = 'Прогресс ещё не сохранился: нет связи. Выйдите, когда она появится.'; return redraw(); } await BRD.auth.signOut(); wipe(); save(); best(); redraw();
}
async function lbTop(m) { const r = await fetch(`${BRD.url}/drift.json?orderBy=%22${m}%22&limitToLast=50`, { signal: AbortSignal.timeout(9000) }); if (!r.ok) throw Error(r.status); return Object.entries(await r.json() || {}).filter(([, e]) => e && e[m] > 0).map(([p, e]) => ({ p, n: nick(e.n) || 'Без имени', v: +e[m], a: Math.round(+e.a || 0), k: +e.k || 0 })).sort((a, b) => b.v - a.v); }
async function lbLoad(force) {
  if (!BRD.url || !force && Date.now() - BRD.at < 20000) return; BRD.at = Date.now(); const m = BRD.m; if (!BRD.list.length) BRD.st = 'Загружаю таблицу…';
  try { const L = await lbTop(m); if (m !== BRD.m) return; BRD.list = L; BRD.st = L.length ? '' : 'Пока никого. Проедьте боком первым.'; }
  catch (e) { if (m !== BRD.m) return; BRD.st = BRD.list.length ? '' : 'Таблица сейчас недоступна. Ваш прогресс сохранён в браузере.'; } redraw();
}
// Прогресс уходит после рекорда, на паузе, при выходе и раз в полторы минуты. Рекорды берутся лучшие, очки и километры складываются с тем, что накатали на другом устройстве.
let lbJob = null, lbMore = 0;
function lbSend(force) { if (lbJob) { lbMore = 1; return lbJob; } return lbJob = lbPut(force).finally(() => { lbJob = null; if (lbMore) { lbMore = 0; lbSend(); } }); }
async function lbPut(force) {
  const u = BRD.user; if (!BRD.url || !u) return false; if (!force && S.bestDrift <= S.sent && S.best <= S.sb && S.tot <= S.sp && S.km - S.sk < 100) return true;
  const url = BRD.url + '/drift/' + u.uid + '.json', max = (a, b) => Math.max(a, +b || 0);
  try {
    const g = await fetch(url, { signal: AbortSignal.timeout(9000) }); if (!g.ok) throw Error(g.status); const old = await g.json() || {}; if (BRD.user !== u) return false;
    if (BRD.fresh && old.n && !byPass(u)) { S.name = nick(old.n); } if (!S.name) { save(); redraw(); return true; }
    const t0 = S.tot, k0 = S.km, rec = S.bestDrift > max(S.sent, old.s), s = max(S.bestDrift, old.s), a = old.s >= S.bestDrift ? +old.a || 0 : Math.min(90, Math.round(S.bestAng || 0)), b = max(S.best, old.b), p = Math.round((+old.p || 0) + Math.max(0, t0 - S.sp)), k = Math.round((+old.k || 0) + Math.max(0, k0 - S.sk));
    const r = await fetch(url + '?auth=' + await u.getIdToken(), { method: 'PUT', body: JSON.stringify({ n: S.name, s, a, b, p, k, t: { '.sv': 'timestamp' } }), signal: AbortSignal.timeout(9000) }); if (!r.ok) throw Error(r.status); if (BRD.user !== u) return false;
    if (s > S.bestDrift) { S.bestDrift = s; S.bestAng = a; } S.best = max(S.best, b); S.tot = p + S.tot - t0; S.km = k + S.km - k0; S.sent = s; S.sb = b; S.sp = p; S.sk = k; BRD.fresh = 0; save(); best(); redraw();
    if (rec && G.mode === 'drive') { const i = (await lbTop('s').catch(() => [])).findIndex(e => e.p === u.uid); if (i >= 0) toast(`Вы на ${i + 1} месте в топе`); } if (topOpen()) lbLoad(1); return true;
  } catch (e) { return false; }
}
setInterval(() => { if (G.mode === 'drive') { save(); lbSend(); } }, 90000);
const GI = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.500c3.540 0 6.710 1.220 9.210 3.600l6.850-6.850C35.900 2.380 30.470 0 24 0 14.620 0 6.510 5.380 2.560 13.220l7.980 6.190C12.430 13.720 17.740 9.500 24 9.500z"/><path fill="#4285F4" d="M46.980 24.550c0-1.570-.150-3.090-.380-4.550H24v9.020h12.940c-.580 2.960-2.260 5.480-4.780 7.180l7.730 6c4.510-4.180 7.090-10.360 7.090-17.650z"/><path fill="#FBBC05" d="M10.530 28.590A14.500 14.500 0 0 1 9.770 24c0-1.600.270-3.140.760-4.590l-7.980-6.190A23.900 23.900 0 0 0 0 24c0 3.880.920 7.540 2.560 10.780l7.970-6.190z"/><path fill="#34A853" d="M24 48c6.480 0 11.930-2.130 15.890-5.810l-7.730-6c-2.150 1.450-4.920 2.300-8.160 2.300-6.260 0-11.570-4.220-13.470-9.910l-7.980 6.190C6.510 42.620 14.620 48 24 48z"/></svg>';
function accHtml() { // верх вкладки: регистрация или свой прогресс
  const u = BRD.user, err = BRD.err ? `<p class="er" role="alert">${esc(BRD.err)}</p>` : '', dis = BRD.busy ? ' disabled' : '';
  const mine = `<dl class="mine">${[[MET.s, num(S.bestDrift)], [MET.b, num(S.best)], [MET.p, num(S.tot)], ['Пройдено, км', km(S.km)]].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>`;
  if (!BRD.url) return mine + '<p>Общий топ ещё не подключён, поэтому регистрации пока нет. Прогресс хранится в этом браузере.</p>';
  const tabs = `<div class="seg" role="group" aria-label="Аккаунт"><button data-reg="1" aria-pressed="${!!BRD.reg}">Регистрация</button><button data-reg="0" aria-pressed="${!BRD.reg}">Вход</button></div>`;
  const form = `<form id="nf" class="fm">${tabs}<label for="nm">Имя в топе</label><input id="nm" name="username" maxlength="16" autocomplete="username" autocapitalize="off" spellcheck="false" value="${esc(BRD.reg ? S.name || '' : '')}"><label for="pw">Пароль</label><input id="pw" name="password" type="password" maxlength="64" autocomplete="${BRD.reg ? 'new-password' : 'current-password'}">${BRD.reg ? '<small>От 6 знаков. Запомните его: восстановить пароль нельзя.</small>' : ''}<div class="acts"><button class="big" type="submit"${dis}>${BRD.busy ? 'Подождите…' : BRD.reg ? 'Зарегистрироваться' : 'Войти'}</button><button class="gg" type="button" data-in="google"${dis}>${GI}Через Google</button>${u ? '' : `<button class="txt" type="button" data-in="guest"${dis}>Без аккаунта</button>`}</div></form>`;
  if (!u) return S.uid && !BRD.err ? '<p>Вхожу…</p>' : `<div class="in"><p>Зарегистрируйтесь, и прогресс попадёт в общий топ и откроется на любом устройстве.</p>${form}${err}</div>`;
  if (u.isAnonymous) return `<p>Вы играете без аккаунта как <b>${esc(S.name)}</b>. Прогресс держится только за этим браузером, регистрация его сохранит.</p>${mine}<div class="in">${form}${err}</div>`;
  const name = byPass(u) ? '' : `<form id="nf" class="nr"><label for="nm">Имя в топе</label><div><input id="nm" maxlength="16" autocomplete="off" value="${esc(S.name || '')}"><button class="txt" type="submit">Сохранить</button></div></form>`;
  return `<p class="who"><b>${esc(S.name || 'Впишите имя, чтобы попасть в топ')}</b><button class="txt" data-in="out"${dis}>Выйти</button></p>${name}${mine}${err}`;
}
function lstHtml() {
  if (!BRD.url) return ''; const me = S.uid, row = (e, i) => `<li${e.p === me ? ' class="me"' : ''}><b>${i + 1}</b><span>${esc(e.n)}</span><i>${BRD.m === 's' ? e.a ? e.a + '°' : '' : BRD.m === 'p' ? km(e.k) + ' км' : ''}</i><strong>${num(e.v)}</strong></li>`;
  return `<div class="seg met" role="group" aria-label="Топ по">${Object.entries(MET).map(([k, n]) => `<button data-met="${k}" aria-pressed="${k === BRD.m}">${n}</button>`).join('')}</div>` + (BRD.list.length ? `<ol class="top">${BRD.list.map(row).join('')}</ol>` : `<p>${BRD.st}</p>`);
}
function drawTop() { // пока человек печатает, форма не перерисовывается
  if (!$('acc')) $('rows').innerHTML = '<div id="acc"></div><div id="lst"></div>'; const a = document.activeElement, v = ['nm', 'pw'].map(i => $(i) && $(i).value);
  if (!(a && a.matches('#acc input'))) { const f = !!$('pw'); $('acc').innerHTML = accHtml(); if (f && $('pw')) { $('nm').value = v[0]; $('pw').value = v[1]; } } $('lst').innerHTML = lstHtml(); lbLoad(); if (!BRD.err) lbAuth();
}
function lbClick(b) { // кнопки вкладки
  const d = b.dataset; if (d.met) { if (d.met !== BRD.m) { BRD.m = d.met; BRD.list = []; lbLoad(1); draw(); } return true; } if (d.reg) { BRD.reg = +d.reg; BRD.err = ''; draw(); return true; }
  if (!d.in) return false; if (d.in === 'out') lbOut(); else if (d.in === 'guest') { const n = nick($('nm').value); if (NICK.test(n)) lbIn('guest', n); else badName(); } else lbIn('google'); return true;
}
function badName() { BRD.err = 'Имя: от 2 до 16 знаков, буквы, цифры, пробел, «-» и «_».'; draw(); }
function lbForm() {
  const n = nick($('nm').value), pw = $('pw'); document.activeElement.blur(); if (!NICK.test(n)) return badName();
  if (!pw) { BRD.err = ''; S.name = n; save(); toast('Имя сохранено'); draw(); lbSend(true); return; } if (pw.value.length < 6) { BRD.err = 'Пароль: хотя бы 6 знаков.'; return draw(); } lbIn(BRD.reg ? 'reg' : 'log', n, pw.value);
}

// ---------- Меню ----------
const seg = (k, o) => ({ k, o }), rng_ = (k, a, b, u = '', st = 1) => ({ k, a, b, u, st }), YN = [[0, 'Выкл'], [1, 'Вкл']];
const TABS = {
  top: ['Топ', []],
  gfx: ['Графика', [['Качество', seg('gfx', [['auto', 'Авто'], ['smooth', 'Плавно'], ['balance', 'Баланс'], ['beauty', 'Красиво'], ['manual', 'Вручную']])], ['Масштаб картинки', rng_('scale', 40, 150, ' %'), () => S.gfx === 'manual'], ['Смаз в движении', seg('mb', YN)], ['Зеркала', seg('mirrors', YN)], ['Снегопад', seg('snow', [[0, 'Слабый'], [1, 'Густой']])], ['Приборы на экране', seg('hud', YN)], ['Навигатор', seg('nav', YN)], ['Показывать кадры в секунду', seg('fps', YN)]]],
  ctl: ['Управление', [['Чем рулить', seg('ctrl', [['keys', 'Клавиатура'], ['mouse', 'Мышь']])], ['Чувствительность мыши', rng_('mouse', 30, 250, ' %'), () => S.ctrl === 'mouse'], ['Самовозврат крестика', rng_('back', 0, 100, ' %', 5), () => S.ctrl === 'mouse'], ['Коробка', seg('manual', [[0, 'Автомат'], [1, 'Ручная']])], ['Помощь в заносе', rng_('assist', 0, 100, ' %')], ['Подруливание', seg('align', [[0, 'Выкл'], [1, 'Слегка'], [2, 'Средне'], [3, 'Сильно']]), () => S.ctrl !== 'mouse'], ['Скорость руля', rng_('steer', 50, 160, ' %'), () => S.ctrl !== 'mouse'], ['Обзор мышью', rng_('look', 30, 200, ' %')], ['Подсказки в начале игры', seg('tips', YN)]]],
  snd: ['Звук', [['Громкость радио', rng_('vol.rad', 0, 150, ' %')], ['Станция', seg('st', STATIONS.map((s, i) => [i, s.n[0] + s.n.slice(1).toLowerCase()]))], ['Общая громкость', rng_('vol.all', 0, 100, ' %')], ['Мотор', rng_('vol.eng', 0, 150, ' %')], ['Колёса и снег', rng_('vol.snow', 0, 150, ' %')], ['Ветер', rng_('vol.wind', 0, 150, ' %')]]],
  get cam() { // камера снаружи: у дальней и ближней свои настройки
    const c = 'cam' + S.tp + '.'; return ['Камера', [['Какая камера', seg('tp', [[1, 'Дальняя'], [2, 'Ближняя']])], ['Расстояние', rng_(c + 'r', 2.8, 12, ' м', .1)], ['Высота', rng_(c + 'y', .4, 5, ' м', .05)], ['Левее или правее', rng_(c + 'x', -2.5, 2.5, ' м', .1)], ['Наклон вниз или вверх', rng_(c + 'tilt', -15, 15, '°')], ['Угол обзора', rng_(c + 'fov', 35, 95, '°')], ['Скорость поворота за машиной', rng_(c + 'turn', 1, 12)]]]; },
  seat: ['Посадка', [['Угол обзора', rng_('seat.fov', 45, 90, '°')], ['Вправо или влево', rng_('seat.x', -8, 8, ' см')], ['Ниже или выше', rng_('seat.y', -8, 6, ' см')], ['Назад или вперёд', rng_('seat.z', -20, 20, ' см')], ['Наклон взгляда', rng_('seat.tilt', -12, 12, '°')]]],
};
const KEYS = [['Газ и тормоз', 'W S, стрелки'], ['Руль', 'A D, стрелки или мышь'], ['Газ с мышью', 'W 33 %, колёсико'], ['Полный газ с мышью', 'Shift'], ['Руль: мышь или клавиатура', 'T'], ['Ручник', 'Пробел'], ['Камера', 'C'], ['Ближе или дальше снаружи', 'колёсико'], ['Фоторежим', 'O'], ['Дальний свет', 'F'], ['Дворники', 'V'], ['Радио', 'N, B'], ['Громкость радио', '− и +'], ['Передачи вручную', 'Q, E'], ['Мопед: на заднее колесо', 'колёсико вверх и вниз'], ['Мопед: держать стант', 'E или нажатое колёсико'], ['Мопед: камера ближе или дальше', 'правая кнопка и колёсико'], ['Крутить камеру', 'правая кнопка мыши'], ['Вернуть на дорогу', 'R'], ['Подруливание', 'G'], ['Приборы', 'H'], ['Звук', 'M'], ['Полный экран', 'L'], ['Пауза', 'Esc, P']];
const dec = v => String(v).replace('.', ',').replace('-', '−'), gv = k => k.split('.').reduce((o, q) => o[q], S), sv = (k, v) => { const p = k.split('.'), l = p.pop(); p.reduce((o, q) => o[q], S)[l] = v; save(); apply(k); }; let tab = 'gfx', from = 'menu';
function draw() {
  $('tabs').innerHTML = Object.entries(TABS).map(([k, t]) => `<button role="tab" id="tab-${k}" data-tab="${k}" aria-selected="${k === tab}">${t[0]}</button>`).join('');
  if (tab === 'top') return drawTop();
  $('rows').innerHTML = TABS[tab][1].filter(r => !r[2] || r[2]()).map(([n, c]) => { const id = 'o-' + c.k.replace('.', '-'), v = gv(c.k); return c.o ? `<div class="row"><span id="${id}">${n}</span><div class="seg" role="group" aria-labelledby="${id}">${c.o.map(([a, b]) => `<button data-k="${c.k}" data-v="${a}" aria-pressed="${String(v) === String(a)}">${b}</button>`).join('')}</div></div>` : `<div class="row"><label for="${id}">${n}</label><div class="rng"><input type="range" id="${id}" data-k="${c.k}" data-u="${c.u}" min="${c.a}" max="${c.b}" step="${c.st}" value="${v}"><output>${dec(v)}${c.u}</output></div></div>`; }).join('')
    + (tab === 'ctl' ? (byMouse() ? '<p>Сдвинули мышь, и руль повернулся на столько же. Сам он не возвращается, если самовозврат на нуле. W даёт 33 % газа, колёсико меняет его по 10 %, Shift даёт полный.</p><p>Занос: сорвите машину ручником или резким газом в повороте и сразу ведите мышь против заноса. Больше газа — угол растёт, меньше — уменьшается. Перекладка: сбросьте газ, проведите мышь через центр на другую сторону, ловите заранее и снова дайте газ.</p>' : '') + `<dl class="keys">${KEYS.map(k => `<div><dt>${k[0]}</dt><dd>${k[1]}</dd></div>`).join('')}</dl><p>Геймпад подключится сам: курки это газ и тормоз, A ручник, B заднее колесо мопеда, Y камера. ${padOn ? 'Сейчас он найден.' : 'Сейчас не найден, нажмите на нём любую кнопку.'} На телефоне кнопки появятся на экране.</p>` : tab === 'seat' ? '<button class="txt" id="seat0">Вернуть посадку как была</button>' : tab === 'cam' ? `${from === 'pause' ? '' : '<p>Чтобы видеть, как меняется вид, откройте эту вкладку на паузе.</p>'}<button class="txt" id="cam0">Вернуть эту камеру как была</button>` : tab === 'snd' && !INSIDE ? '<p>Мотор: запись ВАЗ-2101, автор Adrian _ (Adrijen), <a href="https://commons.wikimedia.org/wiki/File:Lada_2101_-_engine_and_exhaust_sound_(YouTube_yh69aBgYD30).opus" target="_blank" rel="noopener">Wikimedia Commons</a>, <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener">CC BY 3.0</a>, нарезана и обработана. Снег: IgnasD, OpenGameArt, CC0.</p>' : '');
}
$('panel').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (lbClick(b)) return; if (b.dataset.tab) { tab = b.dataset.tab; setSeat(); draw(); $('tab-' + tab).focus({ preventScroll: true }); } else if (b.dataset.k) { const v = b.dataset.v, f = `[data-k="${b.dataset.k}"][data-v="${v}"]`; sv(b.dataset.k, isNaN(+v) ? v : +v); draw(); const q = document.querySelector(f); q && q.focus({ preventScroll: true }); } else if (b.id === 'seat0') { S.seat = { ...DEF.seat }; save(); draw(); } else if (b.id === 'cam0') { S['cam' + S.tp] = { ...DEF['cam' + S.tp] }; save(); draw(); } });
$('panel').addEventListener('submit', e => { e.preventDefault(); lbForm(); });
$('panel').addEventListener('input', e => { const t = e.target; if (!t.dataset.k) return; t.nextElementSibling.textContent = dec(t.value) + t.dataset.u; sv(t.dataset.k, +t.value); });
function setSeat() { G.seat = (tab === 'seat' || tab === 'cam') && G.mode === 'pause'; $('panel').classList.toggle('side', !!G.seat); const c = tab === 'cam' ? S.tp : 0; if (G.seat && G.cam !== c) { G.cam = S.view = c; G.cut = 1; save(); } } // эти вкладки показывают вид вживую
function apply(k) { if (!k || k === 'ctrl') { const m = byMouse(); document.body.classList.toggle('ms', m); $('ctl').textContent = m ? 'Руль: мышь' : 'Руль: клавиатура'; center(); if (m) grab(); else if (held()) document.exitPointerLock(); } if (!k || k === 'gfx' || k === 'scale') { if (k === 'gfx') G.scaleA = 1; resize(); } if (k === 'tp') setSeat(); if (k === 'st') { snd.st = S.st; snd.step = 0; } document.body.classList.toggle('nohud', !S.hud); if (!S.fps) $('fps').textContent = ''; icons(); }
function icons() { $('bm').setAttribute('aria-pressed', !S.mute); $('bm').querySelector('path').setAttribute('d', S.mute ? 'M4 9h4l5-4v14l-5-4H4zM17 9l5 6M22 9l-5 6' : 'M4 9h4l5-4v14l-5-4H4zM17 8c2 2 2 6 0 8M19.5 5.500c4 4 4 9 0 13'); }
function mode(m) { G.mode = m; document.body.dataset.m = m; if (m === 'drive') grab(); else if (held()) document.exitPointerLock(); }
function pause() { mode('pause'); save(); lbSend(); from = 'pause'; if (tab === 'top' && !BRD.url) tab = 'gfx'; showPanel('Пауза', 'Продолжить'); } function showPanel(t, b) { /* не open: так зовётся окно браузера, оно нужно для входа через Google */ $('pt').textContent = t; $('go2').textContent = b; $('exit').hidden = $('pho').hidden = from !== 'pause'; $('panel').classList.add('on'); setSeat(); draw(); $('go2').focus({ preventScroll: true }); $('panel').scrollTop = 0; }
function back() { $('panel').classList.remove('on', 'side'); G.seat = 0; if (from === 'pause') { mode('drive'); snd.start(); lt = performance.now(); } else $('go').focus(); }
function drive() { center(); snd.st = S.st; snd.start(); if (!G.started) { G.started = 1; car.start(); snd.starter(); } mode('drive'); G.cam = S.view; G.cut = 1; if (car.moto && !S.tips) toast(matchMedia('(pointer:coarse)').matches ? 'Держите «Стант», чтобы встать на заднее колесо' : 'Колёсико мыши вверх — встать на заднее колесо, вниз — опуститься'); tipStart(); vh = car.h; if (document.activeElement) document.activeElement.blur(); }
function menu() { save(); lbSend(); $('panel').classList.remove('on', 'side'); G.seat = 0; mode('menu'); $('toast').className = ''; G.started = 0; G.cut = 1; tipStop(); world.reset(1 + Math.random() * 9999 | 0); place(); G.pts = 0; G.dr = 0; G.time = 0; best(); $('go').focus(); }
// транспорт: физика и руль общие, меняются модель, габариты и стант
let VEH = [null, null], vehJob = 0;
async function setVeh(n, bar) {
  if (vehJob) return; vehJob = 1; $('veh').disabled = true;
  try { if (n && !VEH[1]) { if (!bar) toast('Выкатываем мопед…'); VEH[1] = buildMoped(await loadMoped(bar)); main.add(VEH[1].car); if (!bar) $('toast').className = ''; } }
  catch (e) { console.error(e); n = 0; toast('Мопед не загрузился. Проверьте интернет и попробуйте ещё раз'); }
  vehJob = 0; $('veh').disabled = false; view = VEH[n]; VEH.forEach((v, i) => { if (v) v.car.visible = i === n; }); car.moto = n; car.hw = n ? MOTO.hw : .80; car.hl = n ? MOTO.hl : 2.02; S.veh = n; save(); document.body.classList.toggle('moto', !!n); $('veh').textContent = n ? 'Транспорт: мопед' : 'Транспорт: семёрка'; G.cut = 1;
}
function best() { $('best').textContent = S.best ? `Рекорд ${S.best.toLocaleString('ru')}, лучший занос ${S.bestDrift.toLocaleString('ru')}` : 'Рекорда пока нет'; }
function place() { I.lv = 0; const s = 51, p = world.road.pos(s, -1.3); car.reset({ x: p.x, z: p.z, h: p.h + .0 }, s); vh = car.h; hs = ''; view.fix(); }
$('veh').onclick = () => setVeh(S.veh ? 0 : 1); $('go').onclick = () => { if (!vehJob) drive(); }; $('ctl').onclick = () => { S.ctrl = byMouse() ? 'keys' : 'mouse'; save(); apply('ctrl'); }; $('set').onclick = () => { from = 'menu'; if (tab === 'top') tab = 'gfx'; showPanel('Настройки', 'Готово'); }; $('top').onclick = () => { from = 'menu'; tab = 'top'; showPanel('Топ игроков', 'Готово'); }; $('go2').onclick = $('px').onclick = back; $('exit').onclick = menu; $('bp').onclick = pause; $('bh').onclick = $('pho').onclick = photoOn; phInit(); tipInit(); $('bc').onclick = () => ACT.KeyC(); $('br').onclick = () => tune(1); $('bm').onclick = () => ACT.KeyM(); $('bf').onclick = full; for (const b of document.querySelectorAll('#ico button')) b.addEventListener('click', () => b.blur());
addEventListener('resize', () => { resize(); aim(); });

(async () => {
  try {
    const bar = v => $('lb').style.transform = `scaleX(${v})`; if (!R.capabilities.isWebGL2) throw Error('нужен WebGL 2'); R.getContext().getExtension('EXT_color_buffer_float');
    await Promise.race([document.fonts ? Promise.all([document.fonts.load('600 20px "Sofia Sans"', '0Ж'), document.fonts.load('800 20px "Sofia Sans Extra Condensed"', '0Ж')]).catch(() => { }) : 0, new Promise(r => setTimeout(r, 2500))]);
    const tl = new THREE.TextureLoader(), tx = async (u, srgb) => { const t = await tl.loadAsync('tex/' + u + '.webp'); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t; };
    const [data, spruce, spruceN, grass] = await Promise.all([loadCar(bar), tx('spruce', 1), tx('spruce_n'), tx('grass', 1)]); car = new Car(); world = new World(20261228, R, { spruce, spruceN, grass }); view = buildCar(data, { mid: mir.mid.texture, left: mir.left.texture, right: mir.right.texture }); VEH[0] = view; main.add(view.car, world.fx, world.snowScene); world.snowScene.children[0].renderOrder = 1; world.fx.children[0].renderOrder = 2;
    if (S.veh) await setVeh(1, () => { }); place(); mode('menu'); apply(); best(); topName(); if (S.uid) lbAuth(); loadSounds(); bar(.96); frame(.016); bar(1); $('load').hidden = true; requestAnimationFrame(t => { lt = t; loop(t); });
  } catch (e) { console.error(e); fail('Не удалось запустить игру: ' + e.message + '. Обновите страницу или откройте её в свежем Chrome, Edge или Firefox.'); }
})();
