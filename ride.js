// К другу в машину: сесть пассажиром, ехать в его салоне и выйти. И люди, которых видно внутри машин.
// Пассажир по сети шлёт только «я у того-то на таком-то месте» (число в поле станта и бит в флагах, net.js), поэтому правила базы менять не нужно.
// Пока едем, модель друга стоит на месте нашей машины и повторяет его движение: руль, приборы, руки и свет настоящие. Физику считает только он.
'use strict';
const RD = { on: 0, o: null, seat: 0, kind: 0, own: null, wait: 0, t: 0, hint: 0, gear: 1, figs: new Set(), hello: 0, lost: 0 };
// Места: 0 рядом с водителем, 1 и 2 сзади, 3 сам водитель. hip таз, tp наклон спины, eye откуда смотрит пассажир, foot где ступни
const SEATS = [
  [{ hip: [-.36, .555, -.46], tp: -.16, eye: [-.36, 1.150, -.40], foot: [.30, .375] }, { hip: [-.33, .545, -.95], tp: -.06, eye: [-.23, 1.165, -.93], foot: [-.46, .40] }, { hip: [.33, .545, -.95], tp: -.06, eye: [.23, 1.165, -.93], foot: [-.46, .40] }, { hip: [.36, .545, -.42], tp: .02, foot: [.30, .375] }], null,
  [{ hip: [-.406, .635, -.12], tp: -.24, eye: [-.40, 1.160, -.20], foot: [.52, .445] }, { hip: [-.38, .645, -1.02], tp: -.14, eye: [-.30, 1.165, -1.02], foot: [-.48, .43] }, { hip: [.38, .645, -1.02], tp: -.14, eye: [.30, 1.165, -1.02], foot: [-.48, .43] }, { hip: [.406, .615, -.14], tp: -.22, foot: [.50, .445] }]];
const RSZ = .92, rideTail = () => footTail(NET.id), rA = v3(), rB = v3(), rC = v3(), rP = v3(), rE = new THREE.Euler(), rQ = new THREE.Quaternion();
const rideOf = tail => others().filter(q => q.n.ride && q.n.ride.to === tail && srv() - q.n.t < 9000), rideHost = n => n.ride && (n.ride.to === rideTail() ? 'me' : others().find(q => footTail(q.id) === n.ride.to) || null);

// ---------- Сесть и выйти ----------
function rideSeat(o) { const L = rideOf(footTail(o.id)).map(q => q.n.ride.seat); return [0, 1, 2].find(i => !L.includes(i)); }
function rideNo(o) { // почему нельзя сесть; пусто, если можно
  const n = o.n; if (n.f & FL.moto) return 'На мопеде второго места нет'; if (n.ride) return `${o.name} сам едет пассажиром`; if (!(n.f & FL.room)) return `${o.name} никого не пускает в машину`; if (srv() - n.t > (n.f & FL.pause ? 75000 : 9000)) return `С игроком ${o.name} нет связи`; return rideSeat(o) === undefined ? 'В машине нет мест' : ''; }
function rideNear() { // чужая машина, до борта которой можно дотянуться
  let b = null, d = 1.5; const m = FT.me; if (!m) return null; for (const o of NET.all.values()) { if (!o.v || o.v.kind === 1 || o.sp > 1.5) continue; const dx = m.x - o.x, dz = m.z - o.z, s = Math.sin(o.h), c = Math.cos(o.h), [hw, hl] = footDim(o.v.kind), x = dx * c - dz * s, z = dx * s + dz * c, l = Math.hypot(x - clamp(x, -hw, hw), z - clamp(z, -hl, hl)); if (l < d) { d = l; b = o; } } return b && [b, d]; }
async function rideIn(o) {
  if (!NET.on || RD.on || RD.wait || vehJob || !o) return; if (RUN.on) return toast('Сначала закончите заезд'); let no = rideNo(o); if (no) return toast(no); if (FT.on && FT.me.down) return; const kind = o.n.f & FL.bmw ? 2 : 0;
  if (!VEH[kind] || !FT.hot) { RD.wait = 1; toast('Садимся…'); try { await Promise.all([kind && !VEH[2] ? needBmw() : 0, footWarm()]); } catch (e) { console.error(e); return toast('Не получилось сесть: модель не загрузилась. Проверьте интернет'); } finally { RD.wait = 0; } if (!NET.on || RD.on || !NET.all.has(o.id) || G.mode !== 'drive') return; no = rideNo(o); if (no) return toast(no); }
  burn(''); Object.assign(RD, { on: 1, o, seat: rideSeat(o), kind, own: { kind: car.kind, moto: car.moto }, t: 0, hint: 7, gear: 1, look: '', ph: 0, lost: 0 }); footIn(1); /* после RD.on, иначе мышь отпустится и включится пауза */ rideVeh(kind); car.reset({ x: o.x ?? o.n.x, z: o.z ?? o.n.z, h: o.h ?? o.n.h }, o.n.s); car.fire = true; car.ign = 0; I.lv = I.wh = 0; view.fix(); G.look = G.lookT = G.lookY = 0; G.cam = S.view; G.cut = 1; for (const k in TT) TT[k] = 0; o.cut = 1;
  document.body.classList.add('ride'); hs = navK = ''; drop(); center(); rideVeil(); snd.tock(.5, 160); setTimeout(() => snd.thump(.25), 170); NET.last = ''; toast(`Вы в машине игрока ${o.name}`); grab(1); netList();
}
function rideVeh(kind) { for (const [i, v] of VEH.entries()) if (v) v.car.visible = i === kind; view = VEH[kind]; car.kind = kind; car.moto = kind === 1 ? 1 : 0; [car.hw, car.hl] = footDim(kind); document.body.classList.toggle('moto', kind === 1); }
function rideBack() { // вернуть себе свою машину: модель, цвет, номер, фото, развал
  const { own, kind, o } = RD; RD.on = 0; RD.o = null; view.fix(); rideVeh(own.kind); if (VEH[kind]) { UC.uTint.value.fromArray(garTint()); for (const q of [0, 2]) if (VEH[q]) { const s = q ? S.bmw : S; VEH[q].camber(clamp(+s.camF || 0, ...CAMB), clamp(+s.camR || 0, ...CAMB)); VEH[q].M.Rim.uniforms.uBase.value.fromArray((RIMS[s.rim] || RIMS[0])[1]); } garAll(KS); garAll(KB); GAR.dirty.add('plate'); GAR.dirty.add('plate2'); }
  tunApply(); if (o && o.v) o.v.root.visible = true; for (const V of [VEH[0], VEH[2]]) if (V) V.arms.tint(null); document.body.classList.remove('ride'); hs = navK = ''; G.look = G.lookT = G.lookY = 0; G.hi = 0; G.cut = 1; NET.last = '';
}
function rideOut(how = 0, why = '') { // 0: на снег рядом с дверью, 1: сразу за руль своей машины позади, 2: без перестановки (меню и выход из комнаты)
  if (!RD.on) return; const o = RD.o, K = SEATS[RD.kind][RD.seat], sx = Math.sign(K.hip[0]) || -1; if (!how && car.sp > 1.5) return toast('Дождитесь остановки или нажмите R, чтобы вернуться за руль');
  const [x, z] = local(sx * (car.hw + .42), K.hip[2] + .1), h = car.h, s = car.s, v = car.sp, u = car.u; rideBack(); if (how === 2) return; rideVeil(); if (NET.all.has(o.id) && how) netTo(o); else netPut(s - 11, Math.abs(u) > 3 ? -1.7 : u, how ? Math.min(v, 14) : 0);
  if (!lockOn() && held() && how) unlock(); if (how) toast(why || 'Вы снова за рулём'); else { footOut({ x, z, h: h + sx * Math.PI / 2 }); toast(why || 'Ваша машина позади'); } netList();
}
function rideVeil() { let e = $('veil'); if (!e) { e = document.createElement('div'); e.id = 'veil'; $('c').after(e); } e.style.transition = 'none'; e.style.opacity = 1; void e.offsetWidth; e.style.transition = 'opacity .45s ease-out'; e.style.opacity = 0; } // короткое затемнение: дверь закрылась

// ---------- Пока едем ----------
const RACT = {}; for (const k of ['KeyO', 'KeyC', 'KeyV', 'KeyK', 'KeyN', 'KeyB', 'Minus', 'Equal', 'NumpadSubtract', 'NumpadAdd', 'KeyM', 'KeyH', 'KeyL', 'KeyU']) RACT[k] = () => ACT[k](); RACT.KeyX = () => rideOut(); RACT.KeyR = () => rideOut(1); RACT.KeyJ = () => rideOut(1);
function rideLook(dx, dy) { const q = .0024 * S.look / 100; G.lookT -= dx * q; if (!G.cam) G.lookT = clamp(G.lookT, -2.6, 2.6); G.lookY = clamp(G.lookY - dy * q * .8, G.cam ? -1.3 : -.9, .6); }
function rideInput(dt) { I.steer = I.thr = I.brk = I.hb = I.wh = I.lv = 0; I.ms = false; padOn = false; for (const p of navigator.getGamepads ? navigator.getGamepads() : []) if (p && p.connected && p.axes.length > 1) { padOn = true; const a = i => Math.abs(p.axes[i] || 0) > .12 ? p.axes[i] : 0; rideLook(a(2) * dt * 1100, a(3) * dt * 800); for (const [i, k] of [[3, 'KeyC'], [15, 'KeyN'], [14, 'KeyB'], [8, 'KeyR'], [12, 'KeyX']]) { const v = p.buttons[i] && p.buttons[i].value > .5; if (v && !padB[i] && RD.on) RACT[k](); padB[i] = v; } for (const i of [0, 1, 2, 4, 5]) padB[i] = p.buttons[i] && p.buttons[i].value > .5; const o = p.buttons[9] && p.buttons[9].value > .5; if (o && !padB[9]) { padB[9] = o; pause(); } padB[9] = o; break; } }
function rideSync() { const o = RD.o, q = netAt(o.n); car.x = q.x; car.z = q.z; car.s = o.n.s; } // до чужих машин: где сейчас друг, даже если пауза была долгой
function rideFrame(dt) { // после чужих машин: повторяем за другом
  const o = RD.o, n = o.n, g = o.v; RD.t += dt; RD.hint -= dt; const kind = n.f & FL.moto ? 1 : n.f & FL.bmw ? 2 : 0, age = srv() - n.t; RD.lost = age > (n.f & FL.pause ? 75000 : 9000) ? RD.lost + dt : 0;
  if (n.ride || kind !== RD.kind || !(n.f & FL.room)) return rideOut(1, n.f & FL.room ? 'Друг сменил машину, вы снова за рулём' : `${o.name} больше не пускает в машину`); if (RD.lost > .5) return rideOut(1, `С игроком ${o.name} пропала связь`);
  { const L = rideOf(footTail(o.id)).filter(q => q.id < NET.id).map(q => q.n.ride.seat); if (L.includes(RD.seat)) { const i = [0, 1, 2].find(q => !L.includes(q)); if (i === undefined) return rideOut(1, 'В машине уже нет мест'); RD.seat = i; G.cut = 1; NET.last = ''; } } // двое сели на одно место: уступает тот, у кого номер больше
  if (!g) return; g.root.visible = false; const s = Math.sin(o.h), c = Math.cos(o.h), run = age < 900 ? 1 : 0, vf = (n.vx * s + n.vz * c) * run, vl = (n.vx * c - n.vz * s) * run, k = 1 - Math.exp(-dt * 12);
  Object.assign(car, { x: o.x, z: o.z, h: o.h, vx: n.vx * run, vz: n.vz * run, w: n.w * run, s: o.s, u: o.u, sp: o.sp, vf, vl, beta: o.beta, gy: o.gy, gv: 0, tp: o.tp, tl: o.tl, steer: o.steer, rf: o.rf, rr: o.rr, ww: n.ww * run, slip: o.sl, fire: true, ign: 0, bank: smooth(ROAD + .3, ROAD + 1.4, Math.abs(o.u)), hv: 0, air: 0 });
  car.brk += ((n.f & FL.brk ? 1 : 0) - car.brk) * k; car.hb += ((n.f & FL.hb ? 1 : 0) - car.hb) * k; car.rpm += (n.rpm - car.rpm) * k; car.ax += (o.ax * run - car.ax) * k; car.ay += (o.ay * run - car.ay) * k; car.load += ((car.brk > .4 ? 0 : clamp(.22 + car.ax * .22 + car.slip * .4, 0, 1)) - car.load) * k; car.thr = car.load; car.jx *= Math.exp(-dt * 26); car.jy *= Math.exp(-dt * 26); { const hi = n.f & FL.hi ? 1 : 0; if (hi !== G.hi && RD.t > 1) view.arms.act('beam'); G.hi = hi; } G.pitch = o.px; G.roll = o.rz; G.heave = 0;
  const gr = n.f & FL.rev ? 0 : clamp(GEARS.reduce((b, q, i) => { const e = Math.abs(Math.log(Math.max(car.rpm, 900) / Math.max(300, Math.abs(car.ww) * q * FINAL / WRAD * RPS))); return e < b[1] ? [i + 1, e] : b; }, [1, 9])[0], 1, 5); if (gr !== RD.gear) { if ((RD.gt = (RD.gt || 0) + dt) > .22) { RD.gear = gr; RD.gt = 0; if (car.sp > 1) { car.shift = 1; snd.gear(.7); } } } else RD.gt = 0; car.gear = RD.gear; car.shift = Math.max(0, car.shift - dt / .4); // передачу друг не шлёт, она видна по оборотам
  if (n.f & FL.hb && !RD.hbp) snd.ratchet(); RD.hbp = n.f & FL.hb; const ph = shOf(o), V = view; const lk = n.look + ':' + n.cam + ':' + (n.tun ? n.tun.id : ''); if (RD.look !== lk || RD.ph !== ph || GAR.dirty.size) { RD.look = lk; RD.ph = ph; tunApply(n.tun || tunParse('', RD.kind)); GAR.dirty.clear(); garGhost(V.M, V.plateM, n, ph, RD.kind); V.camber(n.cam ? n.cam[0] : 0, n.cam ? n.cam[1] : 0); } UC.uTint.value.fromArray(n.tint); V.arms.tint(JACK[footTail(o.id) % JACK.length]); shake *= Math.exp(-dt * 4);
}
function rideEye() { const e = SEATS[RD.kind][RD.seat].eye; return rP.set(...e); }

// ---------- Люди внутри машин ----------
function sitNew(parent, own) { // own: свет чужой машины; своя берёт общий
  const v = buildMoped(MOTO.data, 1), mats = [], done = new Map(); v.car.traverse(o => { if (!o.isMesh) return; let m = o.material; if (own) { if (!done.has(m)) { const q = ghostMat(m, own); for (const k of ['uB', 'uBl', 'uJk']) q.uniforms[k] = m.uniforms[k]; done.set(m, q); } m = o.material = done.get(m); } if (!mats.includes(m)) mats.push(m); o.renderOrder = own ? 0 : -1; }); for (const m of mats) m.uniforms.uIn.value = 1;
  parent.add(v.car); v.car.scale.setScalar(RSZ); return { v, r: v.rig, mats, ay: 0, ax: 0, ly: 0, lp: 0, fear: 0, t: Math.random() * 9, jt: 0, grip: 0 }; }
function sitGet(host, i) { // host: своя модель или чужая машина
  const L = host.sit || (host.sit = []); return L[i] || (L[i] = sitNew(host.body, host.own)); }
function sitArms(f, k) { for (const m of f.mats) m.uniforms.uAr.value = k; }
function sitPose(f, kind, i, dt, q) { // q: ax, ay, steer, sp, yaw и pitch головы, jt куртка
  const { ix, pos, rot, rest, LIMB, limb, hold, turn, fist, flush, jk } = f.r, P = SEATS[kind][i], Z = 1 / RSZ, go = (k, v, r) => f[k] += (v - f[k]) * (1 - Math.exp(-dt * r)), drv = i === 3, sx0 = Math.sign(P.hip[0]) || 1; f.t += dt; f.v.car.position.set(P.hip[0], 0, P.hip[2] - (q.own ? kind ? .05 : .03 : 0));
  go('ay', clamp(q.ay, -8, 8), 6); go('ax', clamp(q.ax, -8, 8), 6); go('ly', clamp(q.yaw, -1.25, 1.25), 9); go('lp', clamp(q.pit, -.6, .5), 9); go('fear', drv ? 0 : smooth(3.2, 6, Math.abs(q.ay) + Math.max(0, -q.ax)) * smooth(4, 10, q.sp), 5); const own = q.own ? 1 : 0, hy = P.hip[1] + own * .012, br = Math.sin(f.t * 1.7) * .010, ro = clamp(f.ay * (drv ? .010 : .016), -.12, .12), nod = clamp(-f.ax * .016, -.05, .12), tp0 = P.tp + nod - own * (kind ? .34 : .30), tw = drv ? 0 : f.ly * .16;
  jk.value.set(...(q.jk ? q.jk.map(v => .02 + v * .42) : [.022, .027, .040]), .9); let tp = tp0 + (own ? 0 : f.reach || 0); const wrist = (n, sx) => q.h ? rA.copy(q.h[sx > 0 ? 0 : 1].h.position) : rA.set(Math.cos(f.th = (sx > 0 ? .46 : Math.PI - .46) - clamp(q.steer * 5.6, -.8, .8)) * .205 + sx * .015, Math.sin(f.th) * .205 - .02, -.075).applyMatrix4(sitWheel[kind]);
  pos[0].set(ro * .06, hy * Z, 0); turn('pelvis', tp - .16, 0, ro * .3); turn('spine_01', tp - .04, tw * .3, ro * .6); turn('spine_02', tp + .03 + br, tw * .6, ro * .9); turn('spine_03', tp + .09 + br, tw, ro);
  turn('neck_01', lerp(tp, f.lp, .55) + .04, f.ly * .45, -ro * .1); turn('head', f.lp + nod * .3 + br * .5, f.ly, -ro * .5);
  for (const [n, sx] of [['l', 1], ['r', -1]]) {
    const L = LIMB['leg' + n], fz = (P.foot[0] - f.v.car.position.z) * Z, tap = drv && n === 'r' ? .02 * Math.max(0, f.ax) / 4 : 0; limb(L, rA.set(sx * (drv ? .10 : .115), P.foot[1] * Z, fz + (n === 'r' ? .03 : -.02) + tap), rB.set(sx * (i === 1 || i === 2 ? .55 : .22), 1, .35)); rE.set(-.30, sx * .14, 0, 'YXZ'); rot[L.c].setFromEuler(rE); hold(ix['ball_' + n]); rot[ix['ball_' + n]].copy(rot[L.c]);
    const A = LIMB['arm' + n], c = ix['clavicle_' + n]; rot[c].copy(rot[ix.spine_03]); hold(c); hold(A.a); let op = .72;
    if (drv) { wrist(n, sx).sub(f.v.car.position).multiplyScalar(Z); const ex = rA.distanceTo(pos[A.a]) - (A.l1 + A.l2) * .97; f.ex = sx > 0 ? ex : Math.max(f.ex, ex); /* не достаёт: водитель подаётся вперёд */ if (sx < 0) f.reach = clamp((f.reach || 0) + clamp(f.ex * 1.5, -.5 * dt, 3 * dt), 0, .34); rB.set(sx * .62, -1, -.15); op = .05; }
    else { const out = sx === sx0; rA.copy(pos[ix['thigh_' + n]]).lerp(pos[ix['calf_' + n]], .60); rA.y += .092; rA.z -= .03; rA.x += sx * .045; rB.set(sx * .8, -.7, -.6); // ладони на коленях; в заносе одна рука хватается за ручку над дверью
      if (f.fear > .01) { rC.set(out ? sx * .20 : -sx * -.09, out ? (P.eye[1] + .10) * Z : rA.y + .01, out ? .20 : rA.z + .03); rA.lerp(rC, f.fear); rB.lerp(rC.set(sx * .9, -.6, -.2), f.fear); op = lerp(op, .08, f.fear); } }
    limb(A, rA, rB); rot[A.c].copy(rot[A.b]); if (drv && q.h) { /* кисть своя, поворот от предплечья */ } if (!drv) { rQ.setFromAxisAngle(rC.set(1, 0, 0), .30 * (1 - f.fear)); rot[A.c].premultiply(rQ); } fist(n, sx, op);
  }
  flush(dt); }
const sitWheel = [SEM, null, BMW].map(q => q && new THREE.Matrix4().makeRotationX(q.tilt || .42).setPosition(...q.col));
const sitJk = o => o ? JACK[footTail(o.id) % JACK.length] : NET.on ? JACK[rideTail() % JACK.length] : null;
function sitFrame(dt) { // раз в кадр: кто где сидит. В своей машине видно всех; в чужих только вблизи
  if (!FT.hot) { if ((RD.wt = (RD.wt || 0) + dt) > 1.5 && (NET.all.size || !matchMedia('(pointer:coarse)').matches)) { RD.wt = -40; footWarm().catch(() => { }); } return; } // модель человека догружается уже в поездке
  const seen = new Set(), put = (host, kind, i, q, o) => { const f = sitGet(host, i); f.v.car.visible = true; seen.add(f); RD.figs.add(f); sitPose(f, kind, i, dt, { ax: q.ax, ay: q.ay, sp: q.sp, steer: q.steer, yaw: 0, pit: .04, ...o }); return f; };
  const drv = q => ({ yaw: clamp(q.steer * 1.1 + (q.beta || 0) * .6, -.7, .7) });
  if (!car.moto && G.mode !== 'menu' && !GAR.on) { const cock = G.cam === 0 && G.mode !== 'photo', me = RD.on ? RD.o : null, L = rideOf(me ? footTail(me.id) : rideTail());
    if (me ? !me.n.ft : !FT.on) { const own = !me && cock, f = put(view, car.kind, 3, car, { ...drv(car), own, h: own || !view.arms.arms.length ? null : view.arms.arms, jk: me ? sitJk(me) : null }); sitArms(f, own ? 1 : view.arms.arms.length ? 2 : 0); sitHead(f, !own); view.arms.show(1, own); } else view.arms.show(0, 0);
    for (const q of L) if (q.n.ride.seat < 3 && !(RD.on && q.n.ride.seat === RD.seat)) { const f = put(view, car.kind, q.n.ride.seat, car, { yaw: q.lk || 0, jk: sitJk(q) }); sitHead(f, 1); } if (RD.on) { const f = put(view, car.kind, RD.seat, car, { yaw: G.look, pit: -G.lookY, own: cock, jk: sitJk() }); sitArms(f, cock ? 3 : 0); sitHead(f, !cock); } }
  for (const o of NET.all.values()) { if (!o.v || o.v.kind === 1 || o.d > 45 || o === RD.o || !o.v.root.visible) continue; const q = { ax: o.ax, ay: o.ay, sp: o.sp, steer: o.steer, beta: o.beta }; if (!o.n.ft) put(o.v, o.v.kind, 3, q, { ...drv(q), jk: sitJk(o) }); for (const r of rideOf(footTail(o.id))) if (r.n.ride.seat < 3) put(o.v, o.v.kind, r.n.ride.seat, q, { yaw: r.lk || 0, jk: sitJk(r) }); }
  for (const f of RD.figs) if (!seen.has(f)) { f.v.car.visible = false; RD.figs.delete(f); }
}
function sitHead(f, on) { const m = f.r.all; m[1].visible = m[2].visible = !!on; }
function rideGhost(o, dt) { // пассажир: своей машины у него сейчас нет, он там же, где водитель
  netDrop(o); if (o.m) { manDrop(o.m); o.m = null; } snd.other(o.id, null); const h = rideHost(o.n), me = h === 'me', a = me || h && h === RD.o ? car : h && h.v ? h : null; o.age = srv() - o.n.t; o.lk = (o.lk || 0) + (o.n.ride.look - (o.lk || 0)) * (1 - Math.exp(-dt * 9)); o.sp = 0; const q = a || o.n; o.x = q.x; o.z = q.z; o.h = q.h; o.s = q.s; o.d = Math.hypot(o.x - car.x, o.z - car.z); o.rp = a ? (a === car ? view.car : h.v.car).position : null; o.same = a === car ? 1 : 0;
}
function rideGot(o, p, first) { // пришла строка: сел, пересел или вышел
  const a = p && p.ride, b = o.n.ride; if (first || G.mode !== 'drive' || (a && a.to) === (b && b.to)) return; const me = rideTail(); if (b && b.to === me && !RD.on) { toast(`${o.name} теперь едет с вами`); snd.tock(.5, 160); } else if (a && a.to === me && !RD.on) { toast(`${o.name} больше не едет с вами`); snd.tock(.4, 190); } NET.listT = 9; }
const rideGap = o => o.n.ride ? o.n.ride.to === rideTail() ? 'с вами' : RD.on && o.n.ride.to === footTail(RD.o.id) ? 'с вами' : 'пассажир' : RD.on && o === RD.o ? 'за рулём' : '';
function rideInit() { // мышь и палец крутят голову
  document.addEventListener('mousemove', e => { if (RD.on && G.mode === 'drive' && held()) rideLook(clamp(e.movementX, -300, 300), clamp(e.movementY, -300, 300)); }); const c = $('c'); let t = null;
  c.addEventListener('pointerdown', e => { if (!RD.on || G.mode !== 'drive') return; if (e.pointerType === 'mouse') { if (!held()) grab(1); if (MS.free) t = [e.pointerId, e.clientX, e.clientY]; } else t = [e.pointerId, e.clientX, e.clientY]; }); c.addEventListener('pointermove', e => { if (!t || t[0] !== e.pointerId) return; if (!RD.on) { t = null; return; } rideLook((e.clientX - t[1]) * 2.4, (e.clientY - t[2]) * 2); t[1] = e.clientX; t[2] = e.clientY; }); for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { if (t && t[0] === e.pointerId) t = null; });
}
