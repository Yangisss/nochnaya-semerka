// Пешком: выйти из машины, драться, кидаться снежками, набирать их в груде снега. Человек тот же, что сидит на мопеде.
// В онлайне каждый считает только себя: бросок и удар уходят по сети, а попали или нет, решает тот, в кого попали. Всё едет в той же строке состояния (net.js), правила базы менять не нужно.
'use strict';
const FOOT = { walk: 2.5, run: 5.6, jump: 3.7, leash: 50, side: 13, hp: 100, max: 8, ball: 12, fist: 14, v: 20, g: 7.5, r: .065, wind: .14, cd: .46, pcd: .40, down: 3, reach: 1.7 }; // leash: дальше от машины не уйти; max: снежков в руках; v, g: скорость снежка и его падение; wind: замах; cd, pcd: пауза между бросками и ударами
const FN = 18, FSONG = STATIONS.findIndex(s => s.n === 'ЗАБИВ'); // чисел в строке про пешего; какая станция играет в драке
const FT = { on: 0, job: null, root: null, men: null, ins: null, me: null, pool: [], balls: [], piles: new Map(), pile: '', yaw: 0, pit: -.08, r: 3.1, hp: 100, n: 0, last: { at: 0, yaw: 0, pit: 0, x: 0, z: 0, y: 0 }, ko: 0, by: 0, frags: 0, left: 3, cd: 0, down: 0, safe: 0, heal: 0, splat: 0, mark: 0, btn: 0, obs: [], stick: [0, 0], look: null, hint: 0, still: 0, wall: 0, id: '' };
const JACK = [[.75, .06, .05], [.05, .20, .75], [.95, .55, .04], [.05, .50, .14], [.50, .08, .62], [.03, .50, .55], [.85, .20, .45], [.62, .62, .66]]; // куртки, чтобы не путать друг друга
const footTail = id => { const v = parseInt(String(id).slice(-4), 36); return v >= 0 ? v : 0; }, footPose = () => FT.on ? FT.me : car, footDim = moto => moto ? [MOTO.hw, MOTO.hl] : [.80, 2.02];
const fA = v3(), fB = v3(), fM = new THREE.Matrix4(), fQ = new THREE.Quaternion(), fE = new THREE.Euler(), fS = v3();

// ---------- Человек ----------
function footData() { return MOTO.data ? Promise.resolve(MOTO.data) : FT.job || (FT.job = loadMoped().then(d => MOTO.data = MOTO.data || d).catch(e => { FT.job = null; throw e; })); }
function footScene() {
  if (FT.root) return; FT.root = new THREE.Group(); FT.men = new THREE.Group(); FT.ins = new THREE.Group(); FT.root.add(FT.men, FT.ins); world.scene.add(FT.root); const m = world.mClod(true);
  const mk = (g, n) => { const q = new THREE.InstancedMesh(g, m, n); q.count = 0; q.frustumCulled = false; FT.ins.add(q); return q; }; FT.iB = mk(world.weld(new THREE.IcosahedronGeometry(1, 2)), 72); FT.iP = mk(pileGeo(), 8);
}
function pileGeo() { // груда: оплывший холм и готовые снежки у подножия
  const N = 30, M = 11, P = [], I = [], r = rng(77); for (let j = 0; j <= M; j++) for (let i = 0; i < N; i++) { const a = i / N * 6.2832, k = j / M, R = 1.55 * k * (1 + .10 * Math.sin(a * 3 + 1) + .06 * Math.sin(a * 7)), h = 1.12 * Math.pow(Math.max(0, 1 - k * k), 1.25) + .07 * Math.sin(a * 5 + k * 9) * k * (1 - k) * 4 + (r() - .5) * .07 * (k > .05 && k < .95 ? 1 : 0); P.push(Math.cos(a) * R, h - (j === M ? .25 : 0), Math.sin(a) * R); }
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const a = j * N + i, b = j * N + (i + 1) % N; I.push(a, b, a + N, b, b + N, a + N); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); const L = [[g, '#fff', 0]], b = world.weld(new THREE.IcosahedronGeometry(1, 1)), put = (x, y, z) => L.push([b.clone(), '#fff', 0, new THREE.Matrix4().makeScale(.085, .085, .085).setPosition(x, y, z)]);
  for (const side of [0, 2.1, 4.2]) { const c = Math.cos(side), s = Math.sin(side), at = (u, y, o = 0) => put(c * (1.62 + o) - s * u, y, s * (1.62 + o) + c * u); for (const u of [-.25, -.08, .09, .26]) at(u, .07); for (const u of [-.16, .01, .18]) at(u, .07, .16); for (const u of [-.16, .01, .18]) at(u, .21, .05); at(-.07, .34, .07); at(.10, .34, .07); }
  return merge(L);
}
function manGet() {
  let g = FT.pool.pop(); if (g) { g.v.car.visible = true; return g; } const v = buildMoped(MOTO.data, 1), own = ghostOwn(), done = new Map(); own.uCock.value = 0;
  v.car.traverse(o => { if (!o.isMesh) return; if (!done.has(o.material)) { const m = ghostMat(o.material, own); for (const k of ['uB', 'uBl', 'uJk']) m.uniforms[k] = o.material.uniforms[k]; done.set(o.material, m); } o.material = done.get(o.material); });
  const s = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, vertexShader: 'varying vec2 v; void main(){ v=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 v; void main(){ gl_FragColor=vec4(0.,0.,.004,.62*smoothstep(1.,.15,length(v))); }' })); s.frustumCulled = false; v.car.add(s); FT.men.add(v.car); return { v, own, sh: s };
}
function manDrop(m) { if (m && m.g) { m.g.v.car.visible = false; FT.pool.push(m.g); m.g = null; } }
const manNew = (x, z, h, s) => ({ x, z, h, s, u: 0, y: 0, gy: null, vx: 0, vz: 0, air: 0, vy: 0, sp: 0, dx: 0, dz: 1, ph: Math.random(), run: 0, act: 0, at: 9, alt: 0, hit: 9, struck: 1, guard: 0, hurt: 0, hf: 1, fall: 0, down: 0, balls: 0, pit: 0, step: 0, jk: 0, g: null, n: 0, ko: 0, hp: 100 });
const fkey = (t, K_, o) => { let i = 0; while (i < K_.length - 2 && t > K_[i + 1][0]) i++; const a = K_[i], b = K_[i + 1], k = smooth(0, 1, (t - a[0]) / (b[0] - a[0])); return o.set(lerp(a[1], b[1], k), lerp(a[2], b[2], k), lerp(a[3], b[3], k)); };
// позы кисти относительно плеча: время, наружу, вверх, вперёд
const ATHROW = [[0, .05, -.22, .26], [.10, .20, .26, -.24], [.14, .16, .34, -.10], [.22, -.10, .12, .52], [.34, -.20, -.22, .36], [.60, .05, -.22, .26]], APUNCH = [[0, -.06, -.06, .26], [.05, .02, -.10, .12], [.12, -.16, .02, .56], [.18, -.14, .01, .50], [.36, -.06, -.06, .28]];
const fT = v3(), fP = v3(), fH = v3();
function manPose(m, dt) {
  const { ix, pos, rot, rest, LIMB, limb, hold, turn, fist, flush, wl } = m.g.v.rig, go = (k, v, q) => { m[k] += (v - m[k]) * (1 - Math.exp(-dt * q)); return m[k]; };
  const sh = Math.sin(m.h), ch = Math.cos(m.h), sp = m.sp, mv = smooth(.15, 1, sp), run = go('run', smooth(2.8, 4.8, sp), 8), T = FT.t || 0; if (sp > .2) { go('dx', (m.vx * ch - m.vz * sh) / sp, 12); go('dz', (m.vx * sh + m.vz * ch) / sp, 12); }
  const len = lerp(1.35, 2.7, run), duty = lerp(.60, .30, run), old = m.ph; m.ph = (m.ph + sp * dt / len) % 1; const beat = (old < .5) !== (m.ph < .5); // шаг: два раза за круг
  m.hurt *= Math.exp(-dt * 5); go('fall', m.down ? 1 : 0, m.down ? 9 : 4.5); const air = smooth(.02, .2, m.air), act = m.act, at = m.at, pick = act === 3 ? smooth(0, .2, at) * smooth(.95, .65, at) : 0, thr = act === 1 && at < .6, pun = act === 2 && at < .36, gd = go('guard', m.fight > 0 && !m.down ? 1 : 0, 9), breath = Math.sin(T * 1.9 + m.jk) * .010, lie = smooth(.3, .9, m.fall);
  const tw = thr ? fkey(at, [[0, 0, 0, 0], [.10, -.65, 0, 0], [.22, .60, 0, 0], [.6, 0, 0, 0]], fT).x : pun ? (m.alt ? 1 : -1) * fkey(at, [[0, 0, 0, 0], [.05, -.25, 0, 0], [.12, .55, 0, 0], [.36, 0, 0, 0]], fT).x : -.10 * Math.sin(m.ph * 6.2832) * mv * (1 - gd);
  const tp = .03 + .20 * run * m.dz * mv + .10 * gd + .95 * pick - .55 * m.hurt * m.hf + (thr ? .22 * smooth(.10, .24, at) * smooth(.6, .3, at) : 0) + breath, side = -.10 * m.dx * mv;
  wl.position.set(0, .17 * lie, 0); wl.rotation.set(-1.50 * m.fall + (m.tilt || 0) * lie, 0, 0);
  const bob = Math.cos(m.ph * 12.566) * lerp(.015, .035, run) * mv; pos[0].set(0, 1.0108 - .035 - .035 * mv - .05 * gd - .30 * pick + bob - .06 * air + breath * .4, .01 - .10 * pick);
  turn('pelvis', tp * .30, tw * .35, side * .3); turn('spine_01', tp * .55, tw * .55, side * .6); turn('spine_02', tp * .8, tw * .8, side); turn('spine_03', tp, tw, side); const lk = m.down ? .1 : -clamp(m.pit, -.6, .6) * .8 + .35 * pick; turn('neck_01', lerp(tp, lk, .5), tw * .4, 0); turn('head', lk, 0, 0);
  for (const [n, sx] of [['l', 1], ['r', -1]]) {
    // ноги: стопа стоит на снегу, пока тело проходит над ней, потом переносится вперёд
    const p = (m.ph + (sx > 0 ? 0 : .5)) % 1, st = p < duty, q = st ? p / duty : (p - duty) / (1 - duty), S_ = Math.min(len * duty, .80), of = (st ? .5 - q : smooth(0, 1, q) - .5) * S_ * mv, lift = (st ? .10 * smooth(.6, 1, q) : lerp(.11, .30, run) * Math.sin(Math.PI * Math.min(1, q * 1.02)) + .10 * (1 - q)) * mv, L = LIMB['leg' + n], ft = L.c, w = .105 + .05 * gd + .06 * lie;
    const pit = mv * (st ? .55 * smooth(.6, 1, q) : lerp(.75, -.25, q)) + .5 * air + .3 * lie; fT.set(sx * w + m.dx * of * .8, rest[ft].y + lift + .20 * air + (sx > 0 ? .10 : 0) * lie, .015 + m.dz * of + gd * (1 - mv) * (sx > 0 ? .17 : -.19) - .06 * air + (sx > 0 ? .08 : -.05) * pick);
    limb(L, fT, fP.set(sx * .22, .1, 1)); rot[ft].setFromEuler(fE.set(pit, sx * (.14 + .2 * gd * (sx < 0 ? 1 : 0) + .3 * lie), 0, 'YXZ')); hold(ix['ball_' + n]); rot[ix['ball_' + n]].setFromEuler(fE.set(Math.min(pit, .1), sx * .14, 0, 'YXZ'));
    // руки
    const c = ix['clavicle_' + n], A = LIMB['arm' + n]; rot[c].copy(rot[ix.spine_03]); hold(c); hold(A.a); const O = pos[A.a], sw = -Math.cos((m.ph + (sx > 0 ? 0 : .5)) * 6.2832) * mv, ball = n === 'r' && m.balls > 0;
    fH.set(lerp(.10, .02, run), lerp(-.51, -.27, run) + .05 * Math.abs(sw), lerp(.07, .20, run) + sw * lerp(.20, .28, run)); fP.set(.35, -.35, -1); let k = gd * (ball ? .35 : 1); fH.lerp(fT.set(-.09, -.07, .29), k); fP.lerp(fT.set(.45, -1, -.1), k);
    if (ball && !thr) fH.lerp(fT.set(.03, -.26, .26), .75 * (1 - .5 * run)); if (thr && n === 'r') { fkey(at, ATHROW, fH); fP.set(.9, -.4, -.5); } else if (thr) fH.lerp(fT.set(-.02, -.05, .42), smooth(0, .08, at) * smooth(.5, .2, at)); if (pun && (n === 'r') === !!m.alt) { fkey(at, APUNCH, fH); fP.set(.7, -.8, -.2); }
    if (air > 0) fH.lerp(fT.set(.30, -.20, .12), air * .6); if (lie > 0) { fH.lerp(fT.set(.44, -.10, -.02), lie); fP.lerp(fT.set(.3, -.6, .5), lie); }
    fH.x *= sx; fP.x *= sx; fE.set(0, tw * .8, 0, 'YXZ'); if (!thr && !pun) fE.y *= .4; fH.applyEuler(fE).add(O); if (pick > 0) fH.lerp(fT.set(sx * (.16 + .05 * Math.sin(T * 17)), .30 + .05 * Math.sin(T * 17 + sx), .52), pick);
    limb(A, fT.copy(fH), fP); rot[A.c].copy(rot[A.b]); fist(n, sx, ball || pick > .3 || lie > .5 ? .45 : gd > .4 || pun ? 0 : .25);
  }
  flush(dt); return beat && sp > .8 && !m.down && m.air < .05;
}
function manPlace(m, dt) { // модель на снегу: высота, наклон лежащего, свет
  const R = world.road, q = R.find(m.x, m.z, m.s); m.s = q.s; m.u = q.u; const g = R.y(q.s) + World.relief(q.u, q.s) - .10 * smooth(ROAD + .3, ROAD + 1.5, Math.abs(q.u)); if (m.gy === null || Math.abs(m.gy - g) > 1.5) m.gy = g; m.gy += (g - m.gy) * (1 - Math.exp(-dt * 18)); m.y = m.gy + m.air;
  if (m.down || m.fall > .05) m.tilt = clamp(Math.atan2(world.snowY(m.x - Math.sin(m.h) * 1.6, m.z - Math.cos(m.h) * 1.6, m.s) - m.gy, 1.6), -.5, .5);
  if (!m.g) m.g = manGet(); const v = m.g.v, c = v.car, beat = manPose(m, dt); c.position.set(m.x, m.y + .01, m.z); c.rotation.set(0, m.h, 0); c.updateMatrixWorld(true); const w = m.g.own; w.uCarInv.value.copy(v.rig.wl.matrixWorld).invert(); w.uCarC.value.copy(c.position); v.rig.jk.value.set(...JACK[m.jk % JACK.length], .85);
  const A = w.uAmb.value.set(0, 0, 0); for (let i = 0; i < NL; i++) { const L = U.uLP.value[i]; A.addScaledVector(U.uLC.value[i], L.w / ((L.x - m.x) ** 2 + (L.y - m.y) ** 2 + (L.z - m.z) ** 2 + 60) * .75); }
  m.g.sh.position.set(0, .03 - m.air, -.8 * m.fall); m.g.sh.scale.set(1.0, 1, 1.0 + 1.1 * m.fall);
  if (beat) { const d = Math.hypot(m.x - cam.position.x, m.z - cam.position.z); if (d < 26) { snd.crunch((.10 + .14 * m.run) / (1 + d / 5)); for (let i = 0; i < 3 + 4 * m.run; i++) world.grain(m.x + (Math.random() - .5) * .3, m.gy + .05, m.z + (Math.random() - .5) * .3, m.vx * .3 + Math.random() - .5, .5 + Math.random() * 1.2, m.vz * .3 + Math.random() - .5); if (m.run > .5) world.puff(m.x, m.gy + .08, m.z, m.vx * .2, .4, m.vz * .2, .22, .10, .7); } }
}
function manHand(m, o) { // где правая ладонь
  const { ix, pos, wl } = m.g.v.rig; return o.copy(pos[ix.hand_r]).lerp(pos[ix.middle_02_r], 1.05).applyMatrix4(wl.matrixWorld); }

// ---------- Выйти и сесть ----------
async function footOut() {
  if (FT.on || G.mode !== 'drive' || FT.wait) return; if (car.sp > 1.5 || car.air > .3) return toast('Сначала остановитесь');
  if (!MOTO.data) { FT.wait = 1; toast('Выходим…'); try { await footData(); } catch (e) { console.error(e); return toast('Не получилось выйти: модель не загрузилась. Проверьте интернет'); } finally { FT.wait = 0; } if (FT.on || G.mode !== 'drive' || car.sp > 1.5) return; $('toast').className = ''; }
  footScene(); const side = car.moto ? .75 : 1.35, [x, z] = local(side, car.moto ? 0 : .25), m = FT.me = manNew(x, z, car.h, car.s); m.jk = NET.on ? footTail(NET.id) : 0; m.balls = FT.left; m.fight = 0; m.n = FT.n; Object.assign(FT, { on: 1, hp: FOOT.hp, yaw: car.h, pit: -.10, cd: .3, down: 0, safe: 1, heal: 0, btn: 0, still: 0, splat: 0, hint: 12, stick: [0, 0], zoom: 0 }); FT.last.at = Math.round(srv()) - 5000;
  FT.pile = pileNear() || pileMake(); G.cam = 1; G.cut = 1; G.lookT = G.lookY = 0; if (VEH[1]) VEH[1].rider(0); footSong(); I.lv = 0; document.body.classList.add('foot'); hs = ''; drop(); snd.tock(.5, 190); NET.last = ''; footUi(); grab(1);
}
function footIn(force) { // force: вернуться из любого места
  const m = FT.me; if (!FT.on) return; if (!force) { if (m.down) return; if (footCar() > 1.7) return toast('Подойдите к своей машине или нажмите R'); }
  FT.left = m.balls; FT.on = 0; manDrop(m); FT.me = null; G.cam = S.view; G.cut = 1; vh = car.h; if (VEH[1]) VEH[1].rider(1); footSong(); document.body.classList.remove('foot', 'fdown', 'fpile', 'fcar'); $('fsn').style.opacity = 0; hs = ''; center(); NET.last = ''; for (const k in TT) TT[k] = 0; if (!byMouse() && held()) document.exitPointerLock(); if (G.mode === 'drive') snd.tock(.5, 160);
}
function footReset() { footIn(1); FT.piles.clear(); FT.balls.length = 0; FT.pile = ''; FT.left = 3; FT.frags = 0; for (const o of NET.all.values()) { manDrop(o.m); o.m = null; } }
function footSong() { snd.st = FT.on && FSONG >= 0 ? FSONG : S.st; snd.step = 0; }
function footCar() { const m = FT.me, dx = m.x - car.x, dz = m.z - car.z, sh = Math.sin(car.h), ch = Math.cos(car.h), lx = dx * ch - dz * sh, lz = dx * sh + dz * ch; return Math.hypot(lx - clamp(lx, -car.hw, car.hw), lz - clamp(lz, -car.hl, car.hl)); } // сколько метров до борта своей машины

// ---------- Груда снега: одна на всех, кто рядом. Её место едет в строке каждого пешего ----------
function pileAdd(s, u) { const k = s + ',' + u; let p = FT.piles.get(k); if (!p) { if (FT.piles.size > 30) return ''; const q = world.road.pos(s / 10, u / 100); FT.piles.set(k, p = { k, S: s, U: u, s: s / 10, x: q.x, y: q.y, z: q.z, a: s % 63 / 10 }); } p.t = performance.now(); return k; }
function pileNear() { let b = '', d = 45; for (const p of FT.piles.values()) { const q = Math.hypot(p.x - car.x, p.z - car.z); if (q < d) { d = q; b = p.k; } } return b; }
function pileMake() { const sd = car.u < 0 ? -1 : 1, busy = s => others().some(o => Math.abs(o.n.s - s) < 4 && Math.sign(o.u || 0) === sd) || Math.abs(car.s - s) < 4.5; let s = car.s + 8; for (const d of [8, 12, -8, 16, -12]) if (car.s + d > 8 && !busy(car.s + d)) { s = car.s + d; break; } return pileAdd(Math.round(s * 10), Math.round(sd * (ROAD - .1) * 100)); }

// ---------- Управление ----------
const FACT = { KeyX: () => footIn(), KeyE: () => footTake(), KeyF: () => footPunch(), KeyR: () => { footIn(1); toast('Вы снова за рулём'); }, KeyC: () => { FT.r = FT.r > 3.6 ? 2.4 : FT.r > 2.7 ? 4.6 : 3.1; }, KeyN: () => footTune(), KeyB: () => footTune() };
for (const k of ['KeyO', 'KeyM', 'KeyL', 'KeyH', 'Minus', 'Equal', 'NumpadSubtract', 'NumpadAdd', 'KeyJ']) FACT[k] = () => ACT[k]();
const footTune = () => toast('Пока вы на улице, играет «Забив»');
function footLook(dx, dy) { const q = .0024 * S.look / 100; FT.yaw -= dx * q; FT.pit = clamp(FT.pit - dy * q, -1.1, .75); }
function footInput(dt) { // машина стоит на ручнике, а клавиши ведут человека
  const k = (...c) => c.some(q => K[q]) ? 1 : 0, m = FT.me; let x = k('KeyA', 'ArrowLeft') - k('KeyD', 'ArrowRight') - FT.stick[0], y = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') - FT.stick[1], run = k('ShiftLeft', 'ShiftRight') || Math.hypot(...FT.stick) > .92, jump = k('Space'), fire = FT.btn; padOn = false;
  const ps = navigator.getGamepads ? navigator.getGamepads() : []; for (const p of ps) if (p && p.connected && p.axes.length > 1) {
    padOn = true; const b = i => p.buttons[i] ? p.buttons[i].value : 0, a = i => Math.abs(p.axes[i] || 0) > .12 ? p.axes[i] : 0; x -= a(0); y -= a(1); footLook(a(2) * dt * 1100, a(3) * dt * 800); if (b(6) > .4 || b(10) > .5) run = 1; if (b(0) > .5) jump = 1; if (b(7) > .4) fire = 1;
    for (const [i, f] of [[1, footPunch], [2, footTake], [3, () => footIn()], [12, () => footIn()], [8, FACT.KeyR]]) { const v = b(i) > .5; if (v && !padB[i] && FT.on) f(); padB[i] = v; } for (const i of [4, 5, 14, 15]) padB[i] = b(i) > .5; const o = b(9) > .5; if (o && !padB[9]) { padB[9] = o; pause(); } padB[9] = o; break; }
  I.thr = I.brk = I.wh = 0; I.lv = 0; I.steer *= Math.exp(-dt * 5); I.hb = 1; I.ms = false; if (!FT.on) return; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } FT.mx = x; FT.my = y; FT.run = run; FT.jump = jump; if (fire) footThrow();
}
function footAct(kind) { const m = FT.me; m.act = kind; m.at = 0; m.struck = 0; if (kind < 3) m.fight = 2.6; }
const footBusy = () => { const m = FT.me; return !FT.on || G.mode !== 'drive' || m.down || m.fall > .4 || FT.cd > 0 || m.act === 3 && m.at < .9; };
function footThrow() { const m = FT.me; if (footBusy()) return; if (!m.balls) { if (footFoe(2.3)) return footPunch(); if (!(FT.dry > performance.now())) { FT.dry = performance.now() + 2500; toast(FT.pile && footPile() < 2.9 ? 'Наберите снежков: ' + (matchMedia('(pointer:coarse)').matches ? 'кнопка «Набрать»' : 'клавиша E') : 'Снежки кончились, наберите в груде снега'); } return; } FT.cd = FOOT.cd; footAct(1); }
function footPunch() { const m = FT.me; if (footBusy()) return; FT.cd = FOOT.pcd; const o = footFoe(2.6); if (o) { const a = Math.atan2(o.m.x - m.x, o.m.z - m.z), d = Math.hypot(o.m.x - m.x, o.m.z - m.z); m.h = a; if (d > .9) { m.vx += Math.sin(a) * 3.2; m.vz += Math.cos(a) * 3.2; } } else m.h = FT.yaw; m.alt ^= 1; footAct(2); footSay(2); snd.swish(.10); }
function footTake() { const m = FT.me; if (footBusy()) return; if (footPile() > 2.9) return toast('Снежки берут из груды снега'); if (m.balls >= FOOT.max) return toast('Больше в руки не влезет'); footAct(3); footSay(3); const p = FT.piles.get(FT.near); m.h = Math.atan2(p.x - m.x, p.z - m.z); }
function footPile() { let d = 99; FT.near = ''; for (const p of FT.piles.values()) { const q = Math.hypot(p.x - FT.me.x, p.z - FT.me.z); if (q < d) { d = q; FT.near = p.k; } } return d; }
function footFoe(r) { let b = null, d = r; for (const o of NET.all.values()) { const q = o.m; if (!q || !q.g || q.down) continue; const l = Math.hypot(q.x - FT.me.x, q.z - FT.me.z), a = Math.atan2(q.x - FT.me.x, q.z - FT.me.z) - FT.yaw; if (l < d && Math.cos(a) > .2) { d = l; b = o; } } return b; }
function footSay(kind) { FT.n = FT.me.n = (FT.n + 1) % 1000; FT.kind = kind; FT.last.at = Math.round(srv()); }

// ---------- Своё движение ----------
function footSim(dt) {
  const m = FT.me; if (!m) return; FT.cd -= dt; FT.safe -= dt; m.at += dt; m.fight -= dt; FT.mark -= dt; FT.hint -= dt; FT.wall -= dt; m.pit = FT.pit;
  if (m.down) { if ((FT.down -= dt) <= 0) { m.down = 0; FT.hp = FOOT.hp; FT.safe = 1.6; } } else if ((FT.heal -= dt) < 0) FT.hp = Math.min(FOOT.hp, FT.hp + dt * 7);
  const can = !m.down && m.fall < .5 && !(m.act === 3 && m.at < .85), sy = Math.sin(FT.yaw), cy = Math.cos(FT.yaw), slow = lerp(1, .55, smooth(ROAD + .4, ROAD + 1.8, Math.abs(m.u))), v = can ? (FT.run ? FOOT.run : FOOT.walk) * slow * (m.act < 3 && m.at < .3 ? .75 : 1) * (FT.my < -.3 ? .8 : 1) : 0, tx = (sy * FT.my + cy * FT.mx) * v, tz = (cy * FT.my - sy * FT.mx) * v, a = 1 - Math.exp(-dt * (m.air > .05 ? 1.5 : m.down ? 3 : 10));
  m.vx += (tx - m.vx) * a; m.vz += (tz - m.vz) * a; m.sp = Math.hypot(m.vx, m.vz); if (can && FT.jump && m.air <= 0 && !m.vy) { m.vy = FOOT.jump; snd.crunch(.2); } if (m.air > 0 || m.vy > 0) { m.vy -= 9.81 * dt; m.air += m.vy * dt; if (m.air <= 0) { m.air = m.vy = 0; snd.crunch(.3); world.puff(m.x, m.y + .05, m.z, 0, .5, 0, .35, .2, .8); } }
  m.x += m.vx * dt; m.z += m.vz * dt; if (can) { const t = m.fight > 0 || m.act === 1 && m.at < .5 ? FT.yaw : m.sp > .4 ? Math.atan2(m.vx, m.vz) : m.h, d = Math.atan2(Math.sin(t - m.h), Math.cos(t - m.h)); m.h += d * (1 - Math.exp(-dt * (m.act === 2 && m.at < .3 ? 0 : 12))); }
  footSolid(m);
  if (m.act === 1 && !m.struck && m.at >= FOOT.wind) { m.struck = 1; footRelease(); } if (m.act === 2 && !m.struck && m.at >= .12) { m.struck = 1; footSmack(); } if (m.act === 3 && !m.struck && m.at >= .7) { m.struck = 1; m.balls = FOOT.max; snd.crunch(.4); }
  if (m.act === 3 && m.at < .7) { const p = FT.piles.get(FT.near); if (p && Math.random() < dt * 30) world.grain(m.x + Math.sin(m.h) * .5, m.y + .4, m.z + Math.cos(m.h) * .5, Math.random() - .5, 1 + Math.random(), Math.random() - .5); }
  FT.left = m.balls;
}
function footSolid(m) { // машины, деревья, столбы, груда, люди; и края, дальше которых идти некуда
  const out = (x, z, r) => { const dx = m.x - x, dz = m.z - z, d = Math.hypot(dx, dz); if (d >= r || d < 1e-4) return; m.x = x + dx / d * r; m.z = z + dz / d * r; const v = (m.vx * dx + m.vz * dz) / d; if (v < 0) { m.vx -= dx / d * v; m.vz -= dz / d * v; } };
  const box = (x, z, h, hw, hl) => { const sh = Math.sin(h), ch = Math.cos(h), dx = m.x - x, dz = m.z - z, lx = dx * ch - dz * sh, lz = dx * sh + dz * ch, px = clamp(lx, -hw, hw), pz = clamp(lz, -hl, hl), R = .28; if (lx === px && lz === pz) { if (hw - Math.abs(lx) < hl - Math.abs(lz)) { const n = (Math.sign(lx) || 1) * (hw + R); m.x = x + ch * n + sh * lz; m.z = z - sh * n + ch * lz; } else { const n = (Math.sign(lz) || 1) * (hl + R); m.x = x + ch * lx + sh * n; m.z = z - sh * lx + ch * n; } return 1; } const X = x + ch * px + sh * pz, Z = z - sh * px + ch * pz, near = Math.hypot(m.x - X, m.z - Z) < R + .02; out(X, Z, R); return near; };
  box(car.x, car.z, car.h, car.hw, car.hl);
  for (const o of NET.all.values()) { if (o.v && Math.hypot(o.x - m.x, o.z - m.z) < 5) { const [hw, hl] = footDim(o.v.moto), n = o.n; if (box(o.x, o.z, o.h, hw, hl) && !(n.f & FL.pause) && o.sp > 2.8 && S.hit && n.f & FL.hit) { const c = (n.vx * (m.x - o.x) + n.vz * (m.z - o.z)); if (c > 0) footHurt(100, n.vx * .7, n.vz * .7, o.id, 1); } } if (o.m && o.m.g && !o.m.down) out(o.m.x, o.m.z, .55); }
  for (const o of world.near(m.x, m.z, m.s, FT.obs)) if (Math.abs(o.x - m.x) < 2 && Math.abs(o.z - m.z) < 2 && !(o.y > .6) && o.kind !== 'ball' && o.kind !== 'bucket') out(o.x, o.z, o.r + .24);
  for (const p of FT.piles.values()) out(p.x, p.z, 1.45);
  const q = world.road.find(m.x, m.z, m.s), e = Math.abs(q.u) - FOOT.side; if (e > 0) { const s = Math.sign(q.u) * e; m.x -= Math.cos(q.h) * s; m.z += Math.sin(q.h) * s; } if (q.s < 6) { m.x += Math.sin(q.h) * (6 - q.s); m.z += Math.cos(q.h) * (6 - q.s); }
  const dx = m.x - car.x, dz = m.z - car.z, d = Math.hypot(dx, dz); if (d > FOOT.leash) { m.x = car.x + dx / d * FOOT.leash; m.z = car.z + dz / d * FOOT.leash; if (FT.wall <= 0) { FT.wall = 6; toast('Далеко от машины не уйти. Она сзади'); } }
}

// ---------- Снежки и удары ----------
function footAim(out) { // куда смотрит прицел: игрок, снег или точка вдали
  const p = cam.position; cam.getWorldDirection(fA); const d0 = Math.hypot(p.x - FT.me.x, p.z - FT.me.z) + .3, h = Math.hypot(fA.x, fA.z) || 1e-3; let D = 42;
  for (const o of NET.all.values()) { const q = o.m; if (!q || !q.g) continue; const x = q.x - p.x, z = q.z - p.z, t = (x * fA.x + z * fA.z) / (h * h), off = Math.abs(x * fA.z - z * fA.x) / h, y = p.y + fA.y * t - q.y; if (t > d0 && t < D && off < .5 && y > -.2 && y < 2) D = t; }
  for (let t = d0; t < D; t += .5) if (p.y + fA.y * t < world.snowY(p.x + fA.x * t, p.z + fA.z * t, FT.me.s)) { D = t; break; } return out.copy(p).addScaledVector(fA, D);
}
function footRelease() { // снежок ушёл из руки: угол подбирается так, чтобы он прилетел в прицел
  const m = FT.me, sy = Math.sin(FT.yaw), cy = Math.cos(FT.yaw), x = m.x + sy * .42 - cy * .24, y = m.y + 1.62, z = m.z + cy * .42 + sy * .24, t = footAim(fB), dx = t.x - x, dz = t.z - z, d = Math.max(.4, Math.hypot(dx, dz)), v2 = FOOT.v ** 2, D = v2 * v2 - FOOT.g * (FOOT.g * d * d + 2 * (t.y - y) * v2), yaw = Math.atan2(dx, dz), pit = D > 0 ? Math.atan((v2 - Math.sqrt(D)) / (FOOT.g * d)) : .7;
  m.balls--; footSay(1); Object.assign(FT.last, { x, y: y - m.gy, z, yaw, pit }); ballNew(x, y, z, yaw, pit, '', 0); snd.swish(.16);
}
function ballNew(x, y, z, yaw, pit, id, age) { if (FT.balls.length > 60) FT.balls.shift(); const c = Math.cos(pit) * FOOT.v, b = { x, y, z, vx: Math.sin(yaw) * c, vy: Math.sin(pit) * FOOT.v, vz: Math.cos(yaw) * c, id, t: 0, s: footPose().s }; FT.balls.push(b); if (age > 0) ballStep(b, Math.min(age, .4)); }
const inMan = (b, m, r) => { const y = b.y - m.y; return m.down || m.fall > .6 ? Math.hypot(b.x - m.x + Math.sin(m.h) * .8, b.z - m.z + Math.cos(m.h) * .8) < .8 && y < .5 && y > -.2 : Math.hypot(b.x - m.x, b.z - m.z) < r && y > -.05 && y < 1.9; };
const inCar = (b, x, y, z, h, moto) => { const sh = Math.sin(h), ch = Math.cos(h), dx = b.x - x, dz = b.z - z, lx = dx * ch - dz * sh, lz = dx * sh + dz * ch, [hw, hl] = footDim(moto), t = moto ? 1 : Math.abs(lz + .4) < 1.1 ? 1.42 : .95; return Math.abs(lx) < hw && Math.abs(lz) < hl && b.y > y && b.y < y + t; };
function ballStep(b, dt) {
  const n = Math.ceil(dt / .010), h = dt / n; world.near(b.x, b.z, b.s, b.near || (b.near = [])); for (let i = 0; i < n; i++) {
    b.vy -= FOOT.g * h; b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h; b.t += h; let what = '';
    if (b.id && FT.on && G.mode === 'drive' && inMan(b, FT.me, .40)) { what = 'man'; if (!FT.me.down) footHurt(FOOT.ball, b.vx * .10, b.vz * .10, b.id); }
    else for (const o of NET.all.values()) { if (o.id !== b.id && o.m && o.m.g && inMan(b, o.m, .46)) { what = 'man'; if (!b.id) FT.mark = .25; break; } if (o.v && inCar(b, o.x, o.v.car.position.y, o.z, o.h, o.v.moto)) { what = 'car'; break; } }
    if (!what && inCar(b, car.x, view.car.position.y, car.z, car.h, car.moto)) what = 'car';
    if (!what) for (const o of b.near) { const r = o.r + .07; if (!o.off && (o.x - b.x) ** 2 + (o.z - b.z) ** 2 < r * r) { const top = o.kind === 'tree' ? 99 : o.kind === 'pole' ? 8 : o.k ? o.k.h + .1 : 1.1, y = b.y - (o.gy !== undefined ? o.gy : world.snowY(o.x, o.z, b.s)); if (y > top) continue; what = o.kind; if (o.kind === 'tree') { if (Math.random() < .5) world.dump(o.t, o.x, o.gy, o.z, .2); } else if (o.kind === 'snowman' || o.kind === 'cone') world.knock(o, b.vx * .10, b.vz * .10, 0, 0); break; } }
    if (!what) for (const p of FT.piles.values()) { const d = Math.hypot(b.x - p.x, b.z - p.z); if (d < 1.4 && b.y < p.y + 1.1 * (1 - (d / 1.5) ** 2)) what = 'snow'; } if (!what && b.y < world.snowY(b.x, b.z, b.s)) what = 'snow'; if (!what && b.t > 5) what = 'gone'; if (what) { ballPop(b, what); return true; } }
  return false;
}
function ballPop(b, what) { b.dead = 1; if (what === 'gone') return; const d = Math.hypot(b.x - cam.position.x, b.y - cam.position.y, b.z - cam.position.z), k = 1 / (1 + (d / 7) ** 1.5); world.burst(b.x, b.y, b.z, b.vx * .12, what === 'snow' ? .8 : .5, b.vz * .12, what === 'man' ? 9 : 5, .22); if (what === 'man') snd.whump(.5 * k); else if (what === 'snow') snd.crunch(.35 * k); else { snd.knock(.5 * k, 900, .09); if (what === 'car') snd.tock(.35 * k, 150); } }
function footSmack() { // свой кулак: звук сразу, а урон посчитает тот, кому досталось
  const m = FT.me, o = footFoe(FOOT.reach + .3); if (o) { const q = o.m; FT.mark = .25; snd.thump(.5); world.burst(q.x, q.y + 1.4, q.z, Math.sin(m.h) * 1.5, .4, Math.cos(m.h) * 1.5, 2, .15); return; }
  const s = world.props.list.find(p => p.kind === 'snowman' && !p.off && Math.hypot(p.x - m.x, p.z - m.z) < 1.4 && Math.cos(Math.atan2(p.x - m.x, p.z - m.z) - m.h) > .3); if (s) { snd.whump(.6); world.knock(s, Math.sin(m.h) * 4, Math.cos(m.h) * 4, 0, 0); }
}
function footHurt(d, vx, vz, id, ram) { // попали в меня
  const m = FT.me; if (!FT.on || m.down || FT.safe > 0 && !ram || ram && FT.safe > 1.2) return; FT.hp = Math.max(0, FT.hp - d); FT.heal = 4; m.hurt = 1; m.hf = vx * Math.sin(m.h) + vz * Math.cos(m.h) > 0 ? -1 : 1; m.vx += vx; m.vz += vz; if (m.act === 3) m.act = 0; if (d !== FOOT.fist) FT.splat = 1; if (d === FOOT.fist) snd.thump(.7); shake = Math.max(shake, .35); if (FT.hp > 0) return;
  m.down = 1; m.act = 0; FT.down = FOOT.down; FT.ko = (FT.ko + 1) % 1000; FT.by = footTail(id); m.h = Math.atan2(-vx, -vz); snd.whump(1); world.burst(m.x, m.y + .4, m.z, vx * .5, 1.2, vz * .5, 16, .6); const o = NET.all.get(id); toast(o ? (ram ? `Вас сбил ${o.name}` : `Вас уложил ${o.name}`) : 'Вас уложили');
}

// ---------- По сети ----------
function footPack() {
  if (!FT.on) return ''; const m = FT.me, L = FT.last, r = Math.round, run = G.mode === 'drive' ? 1 : 0, w = a => r(Math.atan2(Math.sin(a), Math.cos(a)) * 1000), p = FT.piles.get(FT.pile), cm = v => clamp(r(v * 100), -9999, 9999);
  return ',' + [cm(m.x - car.x), cm(m.z - car.z), w(m.h), r(m.vx * 100 * run), r(m.vz * 100 * run), r(m.air * 100), Math.ceil(FT.hp) + 101 * m.balls + 1010 * (m.down ? 1 : 0) + 2020 * (m.fight > 0 ? 1 : 0), FT.n * 4 + (FT.kind || 0), L.at % 1e6, w(L.yaw), r(L.pit * 1000), cm(L.x - car.x), cm(L.z - car.z), clamp(r(L.y * 100), 0, 999), FT.ko, FT.by, p ? p.S : 0, p ? p.U : 0].join();
}
function footParse(a, n) { // чужие числа: всё, что не похоже на правду, поджимаем
  const [dx, dz, h, vx, vz, y, A, nk, at, yaw, pit, ox, oz, oy, ko, by, ps, pu] = a, c = (v, m) => clamp(v, -m, m), i = v => Math.max(0, Math.round(v)), q = i(A) % 4040;
  return { x: n.x + c(dx / 100, 60), z: n.z + c(dz / 100, 60), h: h / 1000, vx: c(vx / 100, 9), vz: c(vz / 100, 9), air: clamp(y / 100, 0, 2), hp: Math.min(100, q % 1010 % 101), balls: Math.min(FOOT.max, q % 1010 / 101 | 0), down: (q / 1010 | 0) % 2, fight: q / 2020 | 0, n: i(nk) >> 2, kind: i(nk) % 4, age: ((n.t - at) % 1e6 + 1e6) % 1e6 / 1000, yaw: yaw / 1000, pit: c(pit / 1000, 1.5), ox: n.x + c(ox / 100, 62), oz: n.z + c(oz / 100, 62), oy: clamp(oy / 100, 0, 6), ko: i(ko), by: i(by), ps: i(ps), pu: c(Math.round(pu), 900) };
}
function footGot(o, first) { // пришла строка игрока: что нового он сделал
  const f = o.n.ft; if (!f) { if (o.m) { manDrop(o.m); o.m = null; } return; } let m = o.m; if (f.ps && Math.abs(f.ps / 10 - o.n.s) < 120 && Math.abs(o.n.s - car.s) < 500) { world.road.ensure(f.ps / 10 + 40); pileAdd(f.ps, f.pu); }
  if (!m) { m = o.m = manNew(f.x, f.z, f.h, o.n.s); m.jk = footTail(o.id); m.n = f.n; m.ko = f.ko; m.hp = f.hp; footWant(); if (!first && G.mode === 'drive' && Math.abs(o.n.s - car.s) < 150) toast(`${o.name} вышел на улицу`); return; }
  if (f.n !== m.n) { m.n = f.n; const age = f.age + clamp((srv() - o.n.t) / 1000, 0, 1); if (f.kind && age < 1.5) { m.act = f.kind; m.struck = 0; m.at = f.kind === 1 ? FOOT.wind + age : age; if (f.kind === 2) m.alt ^= 1; if (f.kind === 1) { m.struck = 1; if (FT.root) { const y = world.snowY(f.x, f.z, o.n.s); ballNew(f.ox, y + f.oy, f.oz, f.yaw, f.pit, o.id, age); } } } }
  if (f.hp < m.hp - 5) { m.hurt = 1; m.hf = 1; } m.hp = f.hp; if (f.ko !== m.ko) { m.ko = f.ko; const w = others().find(q => footTail(q.id) === f.by); if (G.mode === 'drive') { if (NET.on && f.by === footTail(NET.id)) { FT.frags++; FT.mark = .5; toast(`Вы уложили игрока ${o.name}`); } else if (w && Math.abs(o.n.s - car.s) < 120) toast(`${w.name} укладывает игрока ${o.name}`); } }
}
function footWant() { if (!MOTO.data) footData().then(footScene).catch(() => { }); else footScene(); }
function footOthers(dt) {
  if (!NET.on) return; const now = srv(); for (const o of NET.all.values()) {
    if (o.v && o.v.rider) o.v.rider(!o.n.ft); const m = o.m, f = o.n.ft; if (!m || !f) continue; const pz = o.n.f & FL.pause; if (!FT.root || !MOTO.data || o.age === undefined || o.age > (pz ? 75000 : 9000) || Math.hypot(f.x - car.x, f.z - car.z) > NSEE || Math.abs(o.n.s - car.s) > 500) { manDrop(m); continue; }
    const a = clamp((now - o.n.t) / 1000, 0, .3), x = f.x + f.vx * a, z = f.z + f.vz * a, k = 1 - Math.exp(-dt * 13); if (Math.hypot(x - m.x, z - m.z) > 4) { m.x = x; m.z = z; m.s = o.n.s; m.gy = null; } m.x += (x - m.x) * k; m.z += (z - m.z) * k; const live = o.age < 900 ? 1 : 0; m.vx += (f.vx * live - m.vx) * k; m.vz += (f.vz * live - m.vz) * k; m.sp = Math.hypot(m.vx, m.vz); m.h += Math.atan2(Math.sin(f.h - m.h), Math.cos(f.h - m.h)) * k; m.air += (f.air * live - m.air) * (1 - Math.exp(-dt * 20)); if (m.air < .02) m.air = 0;
    m.down = f.down; m.balls = f.balls; m.fight = f.fight; m.pit = f.fight ? f.pit * .5 : 0; m.at += dt; manPlace(m, dt);
    if (m.act === 2 && !m.struck && m.at >= .12) { m.struck = 1; if (FT.on && G.mode === 'drive' && !m.down) { const q = FT.me, dx = q.x - m.x, dz = q.z - m.z; if (Math.hypot(dx, dz) < FOOT.reach + .25 && Math.cos(Math.atan2(dx, dz) - f.h) > .35 && Math.abs(q.y - m.y) < 1.2) footHurt(FOOT.fist, Math.sin(f.h) * 2.6, Math.cos(f.h) * 2.6, o.id); else snd.swish(.05); } } }
}

// ---------- Кадр ----------
function footFrame(dt) { // после чужих машин: люди, снежки, груды
  FT.t = (FT.t || 0) + dt; footOthers(dt); if (FT.on) manPlace(FT.me, dt); if (!FT.root) return; for (const b of FT.balls) ballStep(b, dt); if (FT.balls.length) FT.balls = FT.balls.filter(b => !b.dead);
  const o = world.props.o; FT.ins.position.copy(o); let n = 0; const put = (x, y, z, r) => { if (n < 72) FT.iB.setMatrixAt(n++, fM.compose(fA.set(x - o.x, y - o.y, z - o.z), fQ.identity(), fS.set(r, r, r))); }; for (const b of FT.balls) put(b.x, b.y, b.z, FOOT.r);
  const hand = m => { if (m && m.g && m.balls > 0 && !m.down && !(m.act === 1 && m.at > FOOT.wind && m.at < .45)) { manHand(m, fB); put(fB.x, fB.y, fB.z, FOOT.r * .9); } }; if (FT.on) hand(FT.me); for (const q of NET.all.values()) hand(q.m); FT.iB.count = n; FT.iB.instanceMatrix.needsUpdate = true;
  let k = 0; const now = performance.now(); if (FT.on && FT.piles.has(FT.pile)) FT.piles.get(FT.pile).t = now; for (const p of FT.piles.values()) { const d = Math.hypot(p.x - car.x, p.z - car.z); if (now - p.t > 20000 && d > 70 || Math.abs(p.s - car.s) > 700) { FT.piles.delete(p.k); continue; } if (d < 330 && k < 8) FT.iP.setMatrixAt(k++, fM.compose(fA.set(p.x - o.x, p.y - o.y - .04, p.z - o.z), fQ.setFromEuler(fE.set(0, p.a, 0, 'YXZ')), fS.set(1, 1, 1)));
    if (!FT.on && d < 2.6 && car.sp > 1.5) { const q = Math.exp(-dt * 2.6); car.vx *= q; car.vz *= q; if (!(p.b > now)) { p.b = now + 700; snd.whump(clamp(car.sp / 14, .2, .9)); world.burst(p.x, p.y + .5, p.z, car.vx * .6, 1.4, car.vz * .6, 24, 1.1); } } } // машина проехала по груде
  FT.iP.count = k; FT.iP.instanceMatrix.needsUpdate = true;
}
function footCam(dt) { // из-за плеча
  const m = FT.me, f = 1 - Math.exp(-dt * 14); FT.cy = G.cut || FT.cy === undefined ? m.y : FT.cy + (m.y - FT.cy) * f; const sy = Math.sin(FT.yaw), cy = Math.cos(FT.yaw), cp = Math.cos(FT.pit), sp = Math.sin(FT.pit), R = FT.r, e = .46, j = shake * .05, rnd = () => (Math.random() - .5) * j, h = FT.cy + 1.56 - .55 * m.fall;
  cam.fov = 60 * (innerWidth < innerHeight ? 1.2 : 1) + 5 * m.run; cam.position.set(m.x - sy * cp * R - cy * e + rnd(), h - sp * R + rnd(), m.z - cy * cp * R + sy * e + rnd()); const g = world.snowY(cam.position.x, cam.position.z, m.s) + .3; if (cam.position.y < g) cam.position.y = g;
  { const dx = cam.position.x - car.x, dz = cam.position.z - car.z, s = Math.sin(car.h), c = Math.cos(car.h); if (Math.abs(dx * c - dz * s) < car.hw + .25 && Math.abs(dx * s + dz * c) < car.hl + .25) cam.position.y = Math.max(cam.position.y, view.car.position.y + 1.75); } // не внутрь своей машины
  tmp.set(m.x - cy * e + sy * cp * 9, h + sp * 9, m.z + sy * e + cy * cp * 9); cam.up.set(0, 1, 0); cam.lookAt(tmp);
}

// ---------- Экран ----------
let fuS = '', fuP = '';
function footUi() {
  const coarse = matchMedia('(pointer:coarse)').matches, kb_ = s => `<kbd>${s}</kbd>`; let tip = '', B = document.body.classList;
  if (G.mode !== 'drive') return; if (!FT.on) { FT.still = car.sp < .4 && !car.air ? FT.still + 1 / 60 : 0; B.toggle('slow', car.sp < 1.5); if (FT.still > 1.2 && TIP.i < 0 && !coarse && !NET.job) tip = `${padOn ? 'Крестовина вверх' : kb_('X')} выйти из машины`; }
  else {
    const m = FT.me, near = footPile() < 2.9, c = !m.down && footCar() < 1.7; B.toggle('fpile', near && m.balls < FOOT.max); B.toggle('fcar', c); B.toggle('fdown', !!m.down); FT.splat *= .965; $('fsn').style.opacity = FT.splat > .02 ? Math.min(1, FT.splat * 1.2).toFixed(2) : 0; $('fx').classList.toggle('hit', FT.mark > 0);
    const s = [Math.ceil(FT.hp), m.balls, FT.frags].join(); if (s !== fuS) { fuS = s; $('fb').textContent = m.balls; $('fbn').textContent = m.balls === 1 ? 'снежок' : m.balls > 1 && m.balls < 5 ? 'снежка' : 'снежков'; $('fh').style.transform = `scaleX(${FT.hp / FOOT.hp})`; $('fhp').classList.toggle('low', FT.hp < 35); $('fk').textContent = FT.frags ? `Уложено: ${FT.frags}` : ''; }
    if (!coarse) tip = m.down ? '' : near && m.balls < FOOT.max ? `${kb_(padOn ? 'X' : 'E')} набрать снежков` : FT.hint > 0 ? padOn ? `Правый курок снежок, ${kb_('B')} удар, ${kb_('A')} прыжок` : `Левая кнопка мыши снежок, правая удар, ${kb_('Shift')} бег, ${kb_('X')} сесть в машину` : c ? `${padOn ? kb_('Y') : kb_('X')} сесть в машину` : '';
  }
  if (tip !== fuP) { fuP = tip; $('fp').innerHTML = tip; } footMark();
}
function footMark() { // подпись над грудой, пока снежков мало
  const t = $('fm'), p = FT.on && FT.piles.get(FT.near || FT.pile); let on = p && S.hud && FT.me.balls < 3; if (on) { const d = Math.hypot(p.x - FT.me.x, p.z - FT.me.z); fA.set(p.x, p.y + 1.6, p.z).applyMatrix4(vp); on = d > 2.9 && fA.z < 1; if (on) { t.textContent = `Груда снега, ${Math.round(d)} м`; t.style.transform = `translate(${((clamp(fA.x, -.9, .9) * .5 + .5) * innerWidth).toFixed(1)}px,${((.5 - clamp(fA.y, -.8, .8) * .5) * innerHeight).toFixed(1)}px) translate(-50%,-100%)`; } } t.hidden = !on;
}
function footInit() {
  const c = $('c'); document.addEventListener('mousemove', e => { if (FT.on && G.mode === 'drive' && (held() || e.buttons & 3 || MS.free)) footLook(clamp(e.movementX, -300, 300), clamp(e.movementY, -300, 300)); });
  c.addEventListener('pointerdown', e => { if (!FT.on || G.mode !== 'drive') return; if (e.pointerType === 'mouse') { const had = held(); if (!had) grab(1); if (e.button === 0) { if (had || MS.free) { FT.btn = 1; footThrow(); } } else if (e.button === 2) footPunch(); } else { FT.look = [e.pointerId, e.clientX, e.clientY]; } });
  c.addEventListener('pointermove', e => { const L = FT.look; if (!FT.on || !L || L[0] !== e.pointerId) return; footLook((e.clientX - L[1]) * 2.4, (e.clientY - L[2]) * 2.0); L[1] = e.clientX; L[2] = e.clientY; }); const up = e => { if (e.type === 'blur' || e.pointerType === 'mouse' && e.button !== 2) FT.btn = 0; if (FT.look && FT.look[0] === e.pointerId) FT.look = null; }; for (const n of ['pointerup', 'pointercancel', 'blur']) addEventListener(n, up);
  // телефон: кружок для ходьбы и кнопки
  const st = $('fst'), nub = st.firstElementChild; let id = null; const set = e => { const r = st.getBoundingClientRect(); let x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } FT.stick = l < .15 ? [0, 0] : [x, y]; nub.style.transform = `translate(${x * 38}px,${y * 38}px)`; }, off = e => { if (e.pointerId === id) { id = null; FT.stick = [0, 0]; nub.style.transform = ''; } };
  st.addEventListener('pointerdown', e => { e.preventDefault(); id = e.pointerId; try { st.setPointerCapture(id); } catch (_) { } set(e); }); st.addEventListener('pointermove', e => { if (e.pointerId === id) set(e); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) st.addEventListener(n, off);
  const F = { throw: v => { FT.btn = v; if (v) footThrow(); }, hit: v => v && footPunch(), take: v => v && footTake(), jump: v => K.Space = v, in: v => v && footIn(), out: v => v && footOut() }; for (const b of document.querySelectorAll('[data-f]')) { b.addEventListener('pointerdown', e => { e.preventDefault(); b.classList.add('on'); F[b.dataset.f](1); }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, () => { if (b.classList.contains('on')) { b.classList.remove('on'); F[b.dataset.f](0); } }); b.addEventListener('contextmenu', e => e.preventDefault()); }
}
