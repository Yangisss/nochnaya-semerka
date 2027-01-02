// Онлайн: игроки одной комнаты едут по одной и той же дороге. Дорога строится из кода комнаты, поэтому по сети идёт только положение машин.
// Сервер: Firebase Realtime Database (настройки в lb.js, правила в database.rules.json). online/room/КОД/ИГРОК: имя и строка состояния, online/open: открытые комнаты.
'use strict';
const NET = { on: 0, code: '', open: 0, id: '', db: null, me: null, reg: null, room: null, info: null, off: 0, up: 0, all: new Map(), root: null, pool: [[], [], [], [], [], [], [], [], []], rdy: [], prep: [], sentAt: 0, last: '', job: 0, st: '', ask: '', timer: 0, listT: 0, hid: 0 };
const SMAX = 1e6, NMAX = 8, NRATE = 100, NSEE = 260, NCODE = /^\d{6}$/; // игроков в комнате, пауза между отправками в мс, дальше скольких метров машину не рисуем
const TINT = [['Белый', [1, 1, 1]], ['Вишня', [.50, .07, .08]], ['Синий', [.10, .22, .60]], ['Зелёный', [.10, .36, .20]], ['Жёлтый', [.95, .66, .12]], ['Чёрный', [.07, .07, .08]]];
let srvB = Date.now() - performance.now(); const srv = () => srvB + performance.now() + NET.off, // время сервера; performance.now идёт ровно, а Date.now скачет на целую миллисекунду
  others = () => [...NET.all.values()];
const FL = { brk: 1, hb: 2, rev: 4, hi: 8, pause: 16, hit: 32, moto: 64, voice: 128, bmw: 1 << 20, room: 1 << 21, ride: 1 << 22 }; // room: в машину пускают, ride: сам едет пассажиром (ride.js). С 23-го бита 3 бита неона. С 256 идут 12 бит развала: по 6 на перед и зад, шаг полградуса; 20-й бит — бумер, старые версии игры увидят на его месте семёрку
const camPack = (q = garS()) => ((Math.round(-q.camF * 2) & 63) | (Math.round(-q.camR * 2) & 63) << 6) << 8, camUnpack = f => [f >> 8, f >> 14].map(v => { v &= 63; return clamp(-(v > 31 ? v - 64 : v) / 2, ...CAMB) || 0; });

// ---------- Состояние машины одной строкой ----------
function netPack() {
  const r = Math.round, f = (car.brk > .1 ? FL.brk : 0) | (I.hb > .3 ? FL.hb : 0) | (car.gear === 0 ? FL.rev : 0) | (G.hi ? FL.hi : 0) | (G.mode !== 'drive' ? FL.pause : 0) | (S.hit ? FL.hit : 0) | ((RD.on ? RD.own.moto : car.moto) ? FL.moto : 0) | ((RD.on ? RD.own.kind : car.kind) === 2 ? FL.bmw : 0) | (RD.on ? FL.ride : S.pass && !car.moto ? FL.room : 0) | (VC.ready ? FL.voice : 0) | camPack() | (S.neon & 7) << 23, run = G.mode === 'drive' ? 1 : 0, mus = musPack();
  return [r(car.x * 100), r(car.z * 100), r(Math.atan2(Math.sin(car.h), Math.cos(car.h)) * 1000), r(car.vx * 100 * run), r(car.vz * 100 * run), r((RD.on ? clamp(G.look, -1.3, 1.3) : car.w) * 1000 * run), r(car.steer * 1000), r(car.s * 10), r(car.ww * 10 * run), r(car.rpm / 10), f, r(car.slip * 100), RD.on ? footTail(RD.o.id) * 4 + RD.seat : r((car.wl || 0) * 1000), G.pts, r(G.dr + (G.wd || 0)), garPack()].join() + footPack() + mus + shPack(mus) + tunTail(mus);
}
const tunTail = mus => { const t = tunPack(); return t ? ';'.repeat(3 - (mus || SH.key ? 1 : 0) - (SH.key ? 1 : 0)) + t : ''; }; // четвёртая часть строки: детали тюнинга
function netParse(q) { // чужим данным не верим: всё, что не похоже на число, отбрасываем
  const [q0, mu, ph, tu] = String(q).split(';'), a = q0.split(',').map(Number); if (a.length !== 17 && a.length !== 17 + FN || a.some(v => !Number.isFinite(v) || Math.abs(v) > 1e14)) return null; const [t, x, z, h, vx, vz, w, st, s, ww, rpm, f, sl, wl, pts, dr, col] = a, sp = Math.hypot(vx, vz); if (sp > 9000 || s < 0 || s > SMAX * 10 || Math.abs(x) > SMAX * 100 || Math.abs(z) > SMAX * 100) return null; /* дорога строится до места игрока: выдуманные миллионы километров вешали бы вкладку */
  const n = { t, x: x / 100, z: z / 100, h: h / 1000, vx: vx / 100, vz: vz / 100, w: clamp(w / 1000, -6, 6), steer: clamp(st / 1000, -.76, .76), s: s / 10, ww: clamp(ww / 10, -90, 90), rpm: clamp(rpm * 10, 0, 7500), f: f | 0, slip: clamp(sl / 100, 0, 1.2), wl: clamp(wl / 1000, 0, MOTO.max), pts: Math.max(0, Math.round(pts)), dr: Math.max(0, dr), ...garUnpack(col), neon: f >> 23 & 7, cam: camUnpack(f), look: col, ft: null, mus: musParse(mu), ph: shParse(ph), tun: tunParse(tu, f & FL.moto ? 1 : f & FL.bmw ? 2 : 0), ride: null }; if (n.f & FL.ride) { const v = Math.max(0, Math.round(wl)); n.ride = { to: Math.floor(v / 4), seat: v % 4, look: clamp(w / 1000, -1.3, 1.3) }; n.wl = n.w = 0; } if (a.length > 17 && !n.ride) n.ft = footParse(a.slice(17), n); return n;
}

// ---------- Вход и выход ----------
const netErr = e => /permission/i.test(e && (e.code || e.message) || '') ? 'Сервер не пускает в онлайн: в Firebase нужно обновить правила базы (файл database.rules.json).' : 'Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.';
const mapOf = code => +code % 4, newCode = () => { let c; do c = 100000 + Math.random() * 900000 | 0; while (mapOf(c) !== S.road); return String(c); }, netTime = (p, ms = 12000) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(Error('timeout')), ms))]);
async function netQuick() { // самая людная открытая комната, где есть место; если таких нет, новая
  const r = await fetch(BRD.url + '/online/open.json', { signal: AbortSignal.timeout(9000) }); if (!r.ok) throw Error(r.status === 401 || r.status === 403 ? 'permission' : r.status);
  const L = Object.entries(await r.json() || {}).map(([c, p]) => [c, Object.keys(p || {}).length]).filter(([c, n]) => NCODE.test(c) && n < NMAX).sort((a, b) => b[1] - a[1]); return L.map(q => q[0]);
}
async function netJoin(how, code) { // how: quick, new, code
  if (NET.job) return; const inp = $('nn'), name = nick(inp ? inp.value : S.name); if (!NICK.test(name) && !(S.name && !inp)) { NET.st = 'Впишите имя: от 2 до 16 знаков, буквы, цифры, пробел, «-» и «_».'; return drawNet(); }
  if (document.activeElement) document.activeElement.blur(); NET.job = 1; NET.st = ''; snd.start(); drawNet();
  try {
    await shAsk();
    await lbAuth(); if (!BRD.auth) { NET.st = BRD.err || 'Онлайн сейчас недоступен, проверьте интернет.'; return; }
    if (!BRD.auth.currentUser) { await lbIn('guest', name); if (!BRD.auth.currentUser) { NET.st = BRD.err || 'Войти не получилось, попробуйте ещё раз.'; return; } } else if (inp && S.name !== name) { S.name = name; save(); topName(); lbSend(true); }
    if (!firebase.database) await lbJs('database'); if (NET.on) netLeave(); if (RD.on) rideOut(2); const db = NET.db = NET.db || firebase.database(); db.goOnline(); { const t = await netTime(db.ref('.info/serverTimeOffset').once('value')); NET.off = t.val() || 0; srvB = Date.now() - performance.now(); } /* часы сервера нужны до подсчёта мест: свои могут спешить */
    const list = how === 'quick' ? await netQuick() : how === 'new' ? [] : [code]; let snap = null, c = '';
    for (const q of list) { const g = await netTime(db.ref('online/room/' + q).get()); if (Object.values(g.val() || {}).filter(p => p && srv() - parseInt(p.s, 10) < 70000).length < NMAX) { c = q; snap = g; break; } if (how === 'code') { NET.st = 'В комнате уже ' + NMAX + ' игроков, мест нет.'; db.goOffline(); return; } }
    if (!c) c = newCode(); await netEnter(c, how === 'quick', snap && snap.val());
  } catch (e) { console.error(e); if (NET.on) { netLeave(); roadSet(); /* дорога комнаты уже построена: вернуть свою */ } else if (NET.db) NET.db.goOffline(); NET.st = netErr(e); }
  finally { NET.job = 0; if (tab === 'net' && $('panel').classList.contains('on')) drawNet(); }
}
async function netEnter(code, open, first) {
  const u = BRD.auth.currentUser, db = NET.db; Object.assign(NET, { code, open: open ? 1 : 0, uid: u.uid, id: u.uid + '-' + Math.random().toString(36).slice(2, 6), last: '', sentAt: 0, up: 0 }); // у каждого окна свой номер: одним аккаунтом можно играть с двух устройств
  NET.room = db.ref('online/room/' + code); NET.me = NET.room.child(NET.id); NET.reg = db.ref('online/open/' + code + '/' + NET.id);
  NET.info = [db.ref('.info/serverTimeOffset'), db.ref('.info/connected')]; NET.info[0].on('value', s => { NET.off = s.val() || 0; srvB = Date.now() - performance.now(); }); await netTime(NET.info[0].once('value'));
  runStop(); /* заказ из одиночной поездки остаётся в ней */ netScene(); trReset(); world.reset(+code, mapOf(code)); G.pts = G.dr = G.time = G.wd = 0; G.combo = 1; G.started = 0; place(); NET.on = 1; for (const [id, v] of Object.entries(first || {})) netGot(id, v);
  const L = others().filter(o => srv() - o.n.t < 70000).sort((a, b) => b.n.t - a.n.t); if (L.length) netTo(L.find(o => !(o.n.f & FL.pause)) || L[0], 0); else netPut(51 + Math.random() * 14, Math.random() < .5 ? -1.7 : 1.7, 0);
  await netTime(NET.me.set(netSay())); // первая запись сразу показывает, пускают ли правила
  NET.info[1].on('value', s => { const was = NET.up; NET.up = s.val() ? 1 : 0; if (NET.up) netHello(); else if (was) toast('Связь пропала, подключаюсь заново…'); });
  const got = s => netGot(s.key, s.val()), bad = e => netKick(netErr(e)); NET.room.on('child_added', got, bad); NET.room.on('child_changed', got, bad); NET.room.on('child_removed', s => netGone(s.key), bad);
  clearInterval(NET.timer); NET.timer = setInterval(netTick, NRATE); tab = 'net'; from = 'menu'; hidePanel(); document.body.classList.add('net'); drive(); talkJoin(); netList();
  if (!TIP.html || TIP.i < 0) toast(L.length ? `Комната ${code}, игроков: ${NET.all.size + 1}` : open ? 'Пока никого. Другие игроки появятся рядом' : `Комната ${code}. Позвать друга можно на паузе`);
}
function netHello() { // после каждого подключения: сервер сам уберёт игрока, если связь оборвётся
  NET.me.onDisconnect().remove(); if (NET.box) NET.box.onDisconnect().remove().catch(() => { }); if (NET.open) { NET.reg.onDisconnect().remove(); NET.reg.set(firebase.database.ServerValue.TIMESTAMP).catch(() => { }); } NET.last = ''; netTick(); }
const NLEN = 200, netSay = () => { // правила базы пускают не больше 200 знаков: если пешком с музыкой и фото вышло длиннее, без фото и музыки строка всё равно уйдёт
  const t = Math.round(srv()) + ','; let q = NET.last = netPack(); if (t.length + q.length > NLEN) { const p = q.split(';'); q = p.slice(0, 3).join(';').replace(/;+$/, ''); if (t.length + q.length > NLEN) q = p[1] ? p[0] + ';' + p[1] : p[0]; if (t.length + q.length > NLEN) q = p[0]; } return { n: S.name, s: t + q }; };
function netTick() {
  if (!NET.on || !NET.up) return; const now = performance.now(), dt = now - NET.sentAt, q = netPack(), still = G.mode !== 'drive' || q === NET.last; if (G.mode === 'drive') NET.hid = now; else if (now - NET.hid > 15 * 60000) return netKick('Вы долго стояли на паузе и вышли из комнаты.');
  const wait = still && q === NET.last ? G.mode === 'drive' ? 700 : 5000 : NET.all.size ? 0 : 2500; if (dt < wait) return; NET.sentAt = now; NET.me.set(netSay()).catch(e => { if (/permission/i.test(e.code || e.message)) netKick(netErr(e)); });
}
function netLeave() {
  if (!NET.on) return; runStop(); talkLeave(); shLeave(); trReset(); NET.on = 0; clearInterval(NET.timer); NET.room.off(); for (const r of NET.info) r.off(); for (const id of [...NET.all.keys()]) netGone(id, 1); document.body.classList.remove('net'); $('nl').innerHTML = '';
  const db = NET.db, end = [NET.me, ...(NET.open ? [NET.reg] : [])].map(r => { r.onDisconnect().cancel().catch(() => { }); return r.remove().catch(() => { }); }); Promise.race([Promise.all(end), new Promise(r => setTimeout(r, 3000))]).then(() => { if (!NET.on && !NET.job) db.goOffline(); }); // соединение держим, только пока играют
  if (/[?&]room=/.test(location.search)) history.replaceState(null, '', location.pathname);
}
function netKick(msg) { if (!NET.on) return; menu(); NET.st = msg; from = 'menu'; tab = 'net'; showPanel('Онлайн', 'Готово'); }
addEventListener('pagehide', () => { if (NET.on) { NET.me.remove().catch(() => { }); if (NET.open) NET.reg.remove().catch(() => { }); } });
addEventListener('pageshow', e => { if (e.persisted && NET.on) { NET.last = ''; netHello(); } });

// ---------- Чужие машины ----------
function netScene() { if (NET.root) return; NET.root = new THREE.Group(); world.scene.add(NET.root); ghostGet(0); }
function ghostPrep(kind) { if (NET.prep[kind]) return; NET.prep[kind] = 1; const g = ghostMake(kind); g.root.visible = false; warm(g.root, camW, world.scene).then(() => { NET.rdy[kind] = 1; NET.pool[kind].push(g); }); } // первая машина каждого вида появляется, когда её шейдеры готовы
function netGot(id, v) {
  if (id === NET.id || !v) return; const n = netParse(v.s); if (!n) return; let o = NET.all.get(id);
  if (!o) { if (NET.all.size >= NMAX * 2) return; o = { id, name: '', n, x: n.x, z: n.z, h: n.h, ex: 0, ez: 0, eh: 0, ax: 0, ay: 0, rf: 0, rr: 0, px: 0, rz: 0, gy: null, tp: 0, tl: 0, s: n.s, u: 0, wt: 0, hz: 0, kx: 0, kz: 0, kt: 0, sl: 0, steer: 0, wl: 0, clear: 0, tag: document.createElement('div'), slot: 0, v: null, ob: [] }; const used = new Set(others().map(q => q.slot)); while (used.has(o.slot)) o.slot++; $('tags').append(o.tag); NET.all.set(id, o); if (NET.timer && G.mode === 'drive' && srv() - n.t < 5000) toast(`${nick(v.n) || 'Игрок'} в игре`); }
  o.name = nick(v.n) || 'Игрок'; if (n.t < o.n.t) return; if (n === o.n) footGot(o, 1); const p = o.n, d = (n.t - p.t) / 1000;
  if (d > .02 && d < 1) { const ax = (n.vx - p.vx) / d, az = (n.vz - p.vz) / d, s = Math.sin(n.h), c = Math.cos(n.h); o.ax = lerp(o.ax, clamp(ax * s + az * c, -9, 9), .5); o.ay = lerp(o.ay, clamp(ax * c - az * s, -9, 9), .5); }
  if (n.t > o.kt + 150) o.kx = o.kz = 0; const w = netAt(p); o.n = n; footGot(o); rideGot(o, p, n === p); const q = netAt(n), eh = o.eh + w.h - q.h; o.ex += w.x - q.x; o.ez += w.z - q.z; o.eh = Math.atan2(Math.sin(eh), Math.cos(eh)); /* сравниваем оба предсказания на этот же миг, иначе машина замирает на кадр */ if (Math.hypot(o.ex, o.ez) > 9) { o.ex = o.ez = o.eh = 0; o.clear = 0; o.cut = 1; } // телепорт: сдвигать плавно незачем
}
function netAt(n) { // где машина сейчас: пакет уже устарел на время пути, поэтому продолжаем движение по дуге
  let a = clamp((srv() - n.t) / 1000, 0, 3); if (a > .4) a = .4 + (1 - Math.exp(-(a - .4) * 3)) / 3; const k = Math.hypot(n.vx, n.vz) > 3 ? clamp(n.w, -1.2, 1.2) * a / 2 : 0, c = Math.cos(k), s = Math.sin(k); return { x: n.x + (n.vx * c + n.vz * s) * a, z: n.z + (n.vz * c - n.vx * s) * a, h: n.h + n.w * Math.min(a, .3) }; }
function netGone(id, quiet) { const o = NET.all.get(id); if (!o) return; if (RD.on && RD.o === o) rideOut(quiet ? 2 : 1, `${o.name} уже не в комнате`); NET.all.delete(id); netDrop(o); manDrop(o.m); o.tag.remove(); snd.other(id, null); if (!quiet) { if (G.mode === 'drive') toast(`${o.name} уже не в комнате`); netList(); } }
function netDrop(o) { if (!o.v) return; o.v.root.visible = false; NET.pool[o.v.kind].push(o.v); o.v = null; o.ob = []; }

// у чужой машины свои материалы: те же шейдеры, но свой свет, своё положение и свой цвет
function ghostMat(src, own) {
  const u = {}; for (const k in src.uniforms) { const v = src.uniforms[k].value; u[k] = own[k] || (U[k] || UC[k] || !(v && v.clone) || v.isTexture ? (U[k] || UC[k] ? src.uniforms[k] : { value: v }) : { value: v.clone() }); }
  const m = new THREE.ShaderMaterial({ uniforms: u, vertexShader: src.vertexShader, fragmentShader: src.fragmentShader.replace(/\}\s*$/, ' gl_FragColor.rgb=finish(gl_FragColor.rgb,vP); }'), transparent: src.transparent, depthWrite: src.depthWrite, side: src.side, defines: { GHOST: 1 } }); m.src = src; return m;
}
function ghostOwn() { const w = v => ({ value: v }); return { uAmb: w(v3()), uCarC: w(v3()), uCock: w(0), uDash: w(0), uDk: w(0), uDn: w(Array.from({ length: 6 }, () => new THREE.Vector4())), uDd: w(Array.from({ length: 6 }, () => v3())), uSnB: w(new THREE.Vector4(.1, .1, .1, .25)), uCarInv: w(new THREE.Matrix4()), uTint: w(v3(1, 1, 1)) }; }
const GFAR = /^(Paint|SideL|SideR|HoodArt|RoofArt|Lens.*|Tire|Gloss|Plastic|LampReflector|Bulb|Halo|Tail|Under)$/; // что видно издалека
function ghostCar(kind) {
  const V = VEH[kind], own = ghostOwn(), root = new THREE.Group(), car = new THREE.Group(), body = new THREE.Group(), mats = new Map(), M = {}, small = []; root.add(car); car.add(body);
  const names = new Map(Object.entries(V.M).map(([k, m]) => [m, k])); for (const m of V.ext) names.set(m, names.get(m) || 'Lens'); const gm = m => { if (!mats.has(m)) { const q = ghostMat(m, own); mats.set(m, q); if (V.M[names.get(m)] === m) M[names.get(m)] = q; else if (m === V.lensM) M.lens = q; } return mats.get(m); };
  const copy = (o, p) => { if (!o.isMesh || !names.has(o.material)) return; const q = new THREE.Mesh(o.geometry, gm(o.material)); q.position.copy(o.position); q.quaternion.copy(o.quaternion); q.renderOrder = o.material.transparent ? 3 : 0; p.add(q); if (!GFAR.test(names.get(o.material))) small.push(q); };
  for (const o of V.body.children) if (o === V.lid) { const L = new THREE.Group(); L.position.copy(o.position); body.add(L); for (const q of o.children) copy(q, L); } else copy(o, body); const wheels = V.wheelG.map(({ st, w }) => { const a = new THREE.Group(), b = new THREE.Group(); a.position.copy(st.position); b.scale.copy(w.scale); a.add(b); car.add(a); for (const o of w.children) copy(o, b); const hb = st.children.find(q => q !== w && !q.tun); if (hb) { const q = new THREE.Group(); q.scale.copy(w.scale); a.add(q); for (const o of hb.children) copy(o, q); } return { st: a, w: b }; });
  const RM = ['Rim', 'Alu', 'Blue', 'Gloss', 'SteelDark', kind ? '' : 'Rubber'].map(k => M[k]).filter(Boolean); return { moto: 0, kind, root, car, body, own, small, wheels, rims: wheels.map(({ w }) => w.children.filter(o => RM.includes(o.material))), tm: { ...M, glass: mats.get(V.ext[0]) }, wear: (n, ph) => garGhost(M, mats.get(V.plateM), n, ph, kind), lights(br, rev) { V.sp.lamps(M, M.lens, 1, br, rev); },
    pose(o) { const c = o.n.cam; camberSet(wheels, c ? c[0] : 0, c ? c[1] : 0, V.sp, this.wide); body.rotation.set(o.px, 0, o.rz); body.position.y = this.drop || 0; wheels.forEach((w, i) => { if (i < 2) w.st.rotation.y = o.steer; w.w.rotation.x = (i < 2 ? o.rf : o.rr) * WR / V.sp.WR; }); }, fr: body };
}
function ghostMoped() {
  const v = buildMoped(MOTO.data), own = ghostOwn(), root = new THREE.Group(), done = new Map(); root.add(v.car); v.car.traverse(o => { if (o.isMesh) { if (!done.has(o.material)) { const s = o.material, m = ghostMat(s, own); for (const k of ['uB', 'uBl', 'uOn', 'uTl']) if (s.uniforms[k]) m.uniforms[k] = s.uniforms[k]; done.set(s, m); } o.material = done.get(o.material); } }); // кости и лампы остаются общими с позой этого мопеда
  return { moto: 1, kind: 1, root, rig: v.rig, car: v.car, body: v.body, rider: v.rider, own, small: [], lights: br => v.lights(1, br), pose: (o, dt) => v.pose(dt, o, true, null), fr: v.fr };
}
const netSh = () => NET.mSh || (NET.mSh = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, vertexShader: 'varying vec2 v; void main(){ v=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 v; void main(){ vec2 q=smoothstep(vec2(1.),vec2(.45),abs(v)); gl_FragColor=vec4(0.,0.,.004,.78*q.x*q.y); }' }));
function ghostGet(kind) {
  const moto = kind === 1, P = NET.pool[kind]; let g = P.pop(); if (g) { g.root.visible = true; if (g.rider) g.rider(1); return g; }
  if (moto && !MOTO.data) { if (!NET.mw) NET.mw = loadMoped().then(d => { MOTO.data = MOTO.data || d; }).catch(() => { setTimeout(() => NET.mw = null, 8000); }); return null; } // мопед догрузится сам
  if (kind === 2 && !VEH[2]) { if (!NET.bw) NET.bw = needBmw().catch(() => { setTimeout(() => NET.bw = null, 8000); }); return null; }
  if (kind > 2 && !TRK[kind].d) { trkNeed(kind); return null; }
  if (!NET.rdy[kind]) { ghostPrep(kind); return null; } return ghostMake(kind);
}
function ghostMake(kind) {
  const moto = kind === 1, g = kind > 2 ? ghostTruck(kind) : moto ? ghostMoped() : ghostCar(kind); NET.root.add(g.root);
  { const s = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), netSh()); s.scale.set(moto ? .9 : kind ? 2.6 : 2.3, 1, moto ? 2.2 : kind ? 5.9 : 4.9); s.position.y = .03; if (kind > 2) { const T = TRK[kind]; s.scale.set(T.w * 2 + .7, 1, T.lf + T.lb + .8); s.position.z = (T.lf - T.lb) / 2; } g.car.add(s); g.neon = neonMake(); g.car.add(g.neon); flareFit(g, kind); } // тень под машиной
  const D = [1.2, 2.4, 4, 6, 9, 13, 18, 24, 31], C = 9, geo = new THREE.BufferGeometry(), ix = [], uv = []; D.forEach((d, i) => { for (let j = 0; j < C; j++) { const h = (j / (C - 1) * 2 - 1) * 1.15; uv.push(h, d); if (i < D.length - 1 && j < C - 1) { const a = i * C + j; ix.push(a, a + C, a + 1, a + 1, a + C, a + C + 1); } } }); // пятно света от фар на снегу
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(uv.length / 2 * 3), 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(ix); g.beam = new THREE.Mesh(geo, NET.mBm || (NET.mBm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 v; void main(){ float d=v.y,I=exp(-v.x*v.x*2.6)*smoothstep(1.15,.75,abs(v.x))*mix(.42,1.,smoothstep(1.5,11.,d))*smoothstep(1.2,2.6,d)*smoothstep(31.,18.,d)*3.7/(1.+d*d/260.); gl_FragColor=vec4(vec3(1.,.80,.50)*I*.55*(.64/d+.24)/1.24,1.); }' }))); g.beam.frustumCulled = false; g.root.add(g.beam); return g;
}
const nt1 = v3();
function netFrame(dt) { // раз в кадр: сдвинуть чужие машины
  if (!NET.on) { sitFrame(dt); return; } const now = srv(), e6 = Math.exp(-dt * 6); if (RD.on) rideSync();
  for (const o of NET.all.values()) {
    if (o.n.ride) continue; const n = o.n, age = now - n.t, pz = n.f & FL.pause, near = Math.abs(n.s - car.s) < 500 && age < (pz ? 75000 : 9000); o.age = age; const q = netAt(n); o.ex = o.ex * e6 + o.kx * dt; o.ez = o.ez * e6 + o.kz * dt; o.eh *= e6; o.x = q.x + o.ex; o.z = q.z + o.ez; o.h = q.h + o.eh; o.sp = age > 900 ? 0 : Math.hypot(n.vx, n.vz); ghostShow(o, dt, near || o === RD.o); o.rp = null; o.same = 0;
  }
  if (RD.on) rideFrame(dt); for (const o of NET.all.values()) if (o.n.ride) rideGhost(o, dt); sitFrame(dt);
}
function ghostShow(o, dt, near = true) { // показать одну машину, игрока или встречную (traffic.js): свет, следы, пыль, звук
    const n = o.n, age = o.age, pz = n.f & FL.pause, R = world.road, kk = q => 1 - Math.exp(-dt * q); o.d = Math.hypot(o.x - car.x, o.z - car.z);
    if (!near || o.d > NSEE) { netDrop(o); o.s = n.s; o.gy = null; snd.other(o.id, null); return; }
    const kd = o.tk ? o.tk : n.f & FL.moto ? 1 : n.f & FL.bmw ? 2 : 0, mt = kd === 1, dm = kd > 2 ? TRK[kd] : kd ? BMW : SEM; if (o.v && o.v.kind !== kd) netDrop(o); if (!o.v) { o.v = ghostGet(kd); o.gy = null; o.cut = 1; } const g = o.v; if (!g) return;
    R.ensure(n.s + 200); const p = R.find(o.x, o.z, Math.abs(o.s - n.s) > 20 ? n.s : o.s), sh = Math.sin(o.h), ch = Math.cos(o.h), cr = Math.cos(o.h - p.h), sr = Math.sin(o.h - p.h); o.s = p.s; o.u = p.u; const vf = n.vx * sh + n.vz * ch, vl = n.vx * ch - n.vz * sh; o.beta = o.sp > 2.5 && vf > 0 ? Math.atan2(vl, vf) : 0;
    let y = 0, tp = 0, tl = 0; if (Math.abs(p.u) < 3) y = Road.prof(p.u, p.s); else for (let i = 0; i < 4; i++) { const xw = i % 2 ? -.69 : .69, zw = i < 2 ? 1.212 : -1.212, a = Road.tread(p.u + xw * cr + zw * sr, p.s + zw * cr - xw * sr); y += a / 4; tp -= a * Math.sign(zw) / 4.85; tl += a * Math.sign(xw) / 2.76; }
    if (o.gy === null) { o.gy = y; o.tp = tp; o.tl = tl; } o.gy += (y - o.gy) * kk(16); o.tp += (tp - o.tp) * kk(12); o.tl += (tl - o.tl) * kk(12);
    const run = age < 900 ? 1 : 0; o.px += (clamp(-o.ax * .0078 * run, -.06, .06) - o.px) * kk(7); o.rz += (clamp(o.ay * .015 * run, -.09, .09) - o.rz) * kk(7); o.steer += (n.steer - o.steer) * kk(14); o.wl += (n.wl - o.wl) * kk(12); o.wt = o.wl > .35 ? o.wt + dt : 0; o.sl += (n.slip * run - o.sl) * kk(10); o.rf += vf * run / WRAD * dt; o.rr += n.ww * run / WRAD * dt;
    const c = g.car; c.position.set(o.x, R.y(p.s) + o.gy + .012, o.z); c.rotation.set(-(R.y(p.s + 1.2) - R.y(Math.max(0, p.s - 1.2))) / 2.4 * cr + clamp(o.tp, -.35, .35), o.h, clamp(o.tl, -.35, .35), 'YXZ'); g.pose(o, Math.max(dt, .001)); g.lights(n.f & FL.brk ? 1 : 0, n.f & FL.rev ? 1 : 0); flareSet(g, 1, n.f & FL.hi ? 1 : 0, n.f & FL.brk ? 1 : 0); c.updateMatrixWorld(true);
    const w = g.own; w.uCarInv.value.copy(g.fr.matrixWorld).invert(); w.uCarC.value.copy(c.position); w.uTint.value.fromArray(n.tint); if (!o.npc && n.tun) tunGhost(g, n.tun, g.tm || {}); else if (g.tid) tunGhost(g, { ...tunParse('', g.kind) }, g.tm || {}); const ph = o.npc ? null : shOf(o); if (!mt && (g.look !== n.look || g.ph !== ph)) { g.look = n.look; g.ph = ph; g.wear(n, ph); } const A = w.uAmb.value.set(0, 0, 0); for (let i = 0; i < NL; i++) { const L = U.uLP.value[i]; A.addScaledVector(U.uLC.value[i], L.w / ((L.x - o.x) ** 2 + (L.y - c.position.y) ** 2 + (L.z - o.z) ** 2 + 60) * .75); }
    neonSet(g.neon, mt || o.npc ? 0 : n.neon); const far = o.d > 70; if (g.far !== far) { g.far = far; for (const q of g.small) q.visible = !far; }
    if (g.beam.visible = o.d < 170 && Math.abs(p.u) < 7) { const P = g.beam.geometry.attributes.position, T = g.beam.geometry.attributes.uv, nose = mt ? .5 : dm.lamp[2]; for (let i = 0; i < P.count; i++) { const d = T.getY(i), l = T.getX(i) * d, x = o.x + sh * (d + nose) + ch * l, z = o.z + ch * (d + nose) - sh * l, r = R.find(x, z, p.s + d * cr); P.setXYZ(i, x - o.x, R.y(r.s) + Road.prof(r.u, r.s) + .035 - c.position.y, z - o.z); } P.needsUpdate = true; g.beam.position.copy(c.position); }
    // следы и снежная пыль
    const T0 = 4 + o.slot * 2; if (o.cut) { o.cut = 0; world.trail.last[T0] = world.trail.last[T0 + 1] = null; }
    if (dt > 0 && o.d < 90 && run && !pz) (mt ? [[0, -MOTO.base]] : [[1, dm.RA], [-1, dm.RA]]).forEach(([sx, z], i) => { const tr = dm.TR + dm.XC, x = o.x + ch * sx * tr + sh * z, zz = o.z - sh * sx * tr + ch * z, r = R.find(x, zz, p.s), y = R.y(r.s) + Road.prof(r.u, r.s); world.addTrail(T0 + i, x, y + .014, zz, ch, -sh, .16 + .30 * Math.min(1, o.sl));
      let k = dt * 70 * clamp(o.sl * 1.2 + (o.sp > 9 ? .12 : 0), 0, 1.3) * smooth(90, 50, o.d) + Math.random() | 0; const sp = clamp(n.ww - vf, 0, 20); while (k-- > 0) world.puff(x, y + .1, zz, n.vx * .45 - sh * sp * .35 + (Math.random() - .5) * 1.5, .7 + Math.random() * 1.1 + o.sl * .7, n.vz * .45 - ch * sp * .35 + (Math.random() - .5) * 1.5, .5 + Math.random() * .5, .16 + .30 * o.sl, .9 + Math.random() * 1.3); });
    // звук: тише с расстоянием, слева или справа от того, куда смотрит камера
    if (o.d < 90 && !pz && run && o !== RD.o) { nt1.set(1, 0, 0).applyQuaternion(cam.quaternion); snd.other(o.id, { d: o.d, pan: clamp((nt1.x * (o.x - cam.position.x) + nt1.z * (o.z - cam.position.z)) / (o.d + 4), -.8, .8), rpm: mt ? 900 + n.rpm * 1.25 : n.rpm * (dm.rp || 1), slip: o.sl, cock: G.cam === 0 && !car.moto }, S); } else snd.other(o.id, null);
}
// Столкновения: каждый игрок считает удар по своей машине, а чужую толкает сам (kx, kz), пока не придёт ответ по сети. Машина на паузе стоит как вкопанная. Только что появившиеся рядом проезжают друг сквозь друга, пока не разъедутся
function netObs(out) {
  for (const o of [...(NET.on && S.hit ? NET.all.values() : []), ...trCars()]) { const n = o.n, pz = n.f & FL.pause; const far = o.tk === 4 ? 26 : 14; if (!o.v || o.d > far) { if (o.d > far) o.clear = 1; continue; } if (!(n.f & FL.hit) || o.age > (pz ? 75000 : o.sp < 1 ? 3000 : 900)) continue;
    o.ob.hitN = 0; if (o.tk) trkCirc(o).forEach(([x, z, r], i) => { const b = o.ob[i] || (o.ob[i] = { kind: 'car', y: 0 }); Object.assign(b, { x, z, r, m: TRK[o.tk].m, vx: n.vx, vz: n.vz, who: o, off: 0, set: o.ob }); }); else { const mt = o.v.moto, bw = o.v.kind === 2, sh = Math.sin(o.h), ch = Math.cos(o.h); (mt ? [-.5, .5] : bw ? [-1.60, -.53, .53, 1.52] : [-1.24, -.42, .42, 1.24]).forEach((z, i) => { const b = o.ob[i] || (o.ob[i] = { kind: 'car', y: 0 }); b.x = o.x + sh * z; b.z = o.z + ch * z; b.r = mt ? .34 : bw ? .91 : .79; b.m = pz ? 0 : mt ? 420 : MASS; b.vx = n.vx + o.kx; b.vz = n.vz + o.kz; b.who = o; b.off = 0; b.set = o.ob; }); }
    if (!o.clear) { const a = Math.sin(car.h), c = Math.cos(car.h); if (o.ob.some(b => { const x = b.x - car.x, z = b.z - car.z, lx = x * c - z * a, lz = x * a + z * c; return Math.hypot(lx - clamp(lx, -car.hw, car.hw), lz - clamp(lz, -car.hl, car.hl)) < b.r + .05; })) continue; o.clear = 1; } out.push(...o.ob); }
}

// ---------- К другому игроку ----------
function netPut(s, u, v) { // поставить свою машину на дорогу, на ходу или стоя
  if (RD.on) return rideOut(1); footIn(1); for (let k = 0; k < 12 && others().some(o => Math.abs(o.n.s - s) < 6 && srv() - o.n.t < 9000); k++) s -= 7; s = Math.max(20, s); center(); const p = world.road.pos(s, u); car.reset({ x: p.x, z: p.z, h: p.h }, s); car.u = u; G.dr = G.wd = 0; G.combo = 1; G.cut = 1; I.lv = 0; view.fix(); vh = car.h; world.trail.last.length = 0;
  if (v > 4) { car.vx = Math.sin(p.h) * v; car.vz = Math.cos(p.h) * v; car.ww = v; car.gear = v < 9 ? 2 : v < 15 ? 3 : 4; car.we = v * GEARS[car.gear - 1] * FINAL / WRAD; } for (const o of NET.all.values()) o.clear = 0;
}
function netTo(o, run = 1) { if (RUN.on) return toast('Сначала закончите заезд'); const n = o.n, v = n.f & FL.pause ? 0 : Math.hypot(n.vx, n.vz), s = n.s + v * Math.min(1, (srv() - n.t) / 1000); netPut(s - 13 - v * .3, -1.5, run ? Math.min(v, 28) : Math.min(v, 14)); }
function netNear() { // клавиша J: к ближайшему, до кого больше 40 м
  if (!NET.on) return toast('Это работает в онлайне'); if (RUN.on) return toast('Сначала закончите заезд'); const L = others().filter(o => o.age < 9000 && Math.abs(o.n.s - car.s) > 40).sort((a, b) => Math.abs(a.n.s - car.s) - Math.abs(b.n.s - car.s)); if (!L.length) return toast(NET.all.size ? 'Все и так рядом' : 'В комнате пока никого'); netTo(L[0]); toast(`Вы рядом с ${L[0].name}`);
}

// ---------- Имена над машинами и список ----------
const tagV = v3();
function netHud(dt) {
  if (!NET.on || G.mode !== 'drive') return;
  const put = []; for (const o of others().sort((a, b) => a.d - b.d)) { const t = o.tag; const mn = o.m && o.m.g ? o.m : null; let on = (o.v || mn || o.rp) && S.hud && o.d < 180 && !((o.same || o === RD.o) && !G.cam); if (on) { if (o.rp) tagV.set(o.x, o.rp.y + 1.85, o.z); else if (mn) tagV.set(mn.x, mn.y + 2.1 - 1.3 * mn.fall, mn.z); else tagV.set(o.x, o.v.car.position.y + (o.v.moto ? 2.15 : 1.85), o.z); const hp = mn ? mn.hp : -1; if (o.hpS !== hp) { o.hpS = hp; t.classList.toggle('ft', !!mn); t.style.setProperty('--hp', Math.max(0, hp) + '%'); } tagV.applyMatrix4(vp); const x = tagV.x, y = tagV.y; on = tagV.z < 1 && Math.abs(x) < 1.1 && Math.abs(y) < 1.1; if (on) { const s = o.name + (o.n.f & FL.pause ? ', пауза' : o.age > 2500 ? ', нет связи' : o.d > 45 ? `, ${Math.round(o.d / 5) * 5} м` : ''); if (o.ts !== s) t.textContent = o.ts = s; const say = o.say && performance.now() < o.sayT && S.chat ? o.say : ''; if (t.dataset.say !== say) t.dataset.say = say; if (o.tlk !== o.talk) t.classList.toggle('talk', !!(o.tlk = o.talk)); /* не o.tk: там вид грузовика */ const X = (x * .5 + .5) * innerWidth, w = s.length * 4.8; let Y = (.5 - y * .5) * innerHeight; for (const q of put) if (Math.abs(q[0] - X) < q[2] + w && Math.abs(q[1] - Y) < 21) Y = q[1] - 21; put.push([X, Y, w]); /* имена не налезают друг на друга */ t.style.transform = `translate(${X.toFixed(1)}px,${Y.toFixed(1)}px) translate(-50%,-100%)`; t.style.opacity = smooth(180, 110, o.d).toFixed(2); } } if (o.vis !== !!on) t.hidden = !(o.vis = !!on); }
  if ((NET.listT += dt) > .5) netList();
}
const netGap = o => { const d = Math.round(o.n.s - car.s), r = rideGap(o); return o.n.f & FL.pause ? 'пауза' : r ? r : Math.abs(d) < 8 ? 'рядом' : (Math.abs(d) < 1000 ? Math.abs(d) + ' м' : km(Math.abs(d)) + ' км') + (d > 0 ? ' впереди' : ' сзади'); };
function netRows() { return [{ me: 1, name: S.name, p: G.pts, dr: G.dr + (G.wd || 0) }, ...others().filter(o => srv() - o.n.t < 75000).map(o => ({ o, name: o.name, p: o.n.pts, dr: o.n.dr }))].sort((a, b) => b.p - a.p); }
function netList() {
  NET.listT = 0; if (!NET.on) return; const L = netRows(); $('nl').innerHTML = L.slice(0, NMAX).map(r => `<li class="${r.me ? 'me' : ''}${r.o && r.o.talk ? ' talk' : ''}"><span>${esc(r.name)}</span><b>${num(r.p)}</b><i>${r.dr > 15 ? '+' + num(r.dr) : r.me ? '' : netGap(r.o)}</i></li>`).join('');
  if (tab === 'net' && panOn() && $('np')) netLive();
}
setInterval(() => { if (NET.on && G.mode === 'pause') netList(); }, 1000);

// ---------- Вкладка «Онлайн» ----------
function netPlayers() { return netRows().map(r => `<li class="${r.me ? 'me' : ''}${r.o && r.o.talk ? ' talk' : ''}"><span>${esc(r.name)}${r.me ? ' (вы)' : ''}</span><i>${r.me ? '' : [netGap(r.o), vcState(r.o)].filter(Boolean).join(', ')}</i><strong>${num(r.p)}</strong>${r.me ? '<b></b>' : `<div>${!RD.on && !rideNo(r.o) ? `<button class="txt" data-ride="${esc(r.o.id)}">Подсесть</button>` : ''}<button class="txt" data-go="${esc(r.o.id)}">Догнать</button><button class="txt" data-hide="${esc(r.o.id)}">${TALK.hide.has(uidOf(r.o.id)) ? 'Вернуть' : 'Заглушить'}</button></div>`}</li>`).join(''); }
function netLive() { // список обновляется на месте: если пересобирать его каждую секунду, кнопка исчезает прямо под мышью и щелчок пропадает
  const u = $('np'), t = document.createElement('ul'); t.innerHTML = netPlayers(); const key = q => [...q.children].map(li => [...li.querySelectorAll('button')].map(b => (b.dataset.go || b.dataset.hide || b.dataset.ride) + b.textContent).join() + li.children.length).join('|');
  if (key(u) !== key(t)) { u.replaceChildren(...t.childNodes); return; } [...u.children].forEach((li, i) => { const n = t.children[i]; if (li.className !== n.className) li.className = n.className; for (const q of ['span', 'i', 'strong']) { const a = li.querySelector(q), b = n.querySelector(q); if (a.textContent !== b.textContent) a.textContent = b.textContent; } });
}
function drawNet() {
  if (tab !== 'net') return; const dis = NET.job ? ' disabled' : '', err = NET.st ? `<p class="er" role="alert">${esc(NET.st)}</p>` : '', set = '<h3>Голос</h3>' + ROW(['Мой микрофон', seg('vc', [[0, 'Выкл'], [1, 'По кнопке'], [2, 'Всегда']])]) + ROW(['Как слышно других', seg('vm', [[0, 'Рядом'], [1, 'Рация']])]) + ROW(['Громкость голосов', rng_('vol.voice', 0, 200, ' %')]) + `<p>${esc(VC.note)}${VC.note ? ' ' : ''}${S.vc === 1 ? 'Держите <kbd>Z</kbd> или значок микрофона, чтобы говорить. ' : ''}${S.vm ? 'Рация: слышно всех в комнате.' : 'Рядом: чем дальше машина, тем тише, и слышно, с какой стороны говорят.'} Пока голос включён, игроки комнаты связаны напрямую и технически могут узнать ваш IP-адрес.</p><h3>Комната</h3>` + ROW(['Чат на экране', seg('chat', YN)]) + ROW(['Столкновения с игроками', seg('hit', YN)]) + ROW(['Пускать друзей в свою машину', seg('pass', YN)]);
  if (!BRD.url) { $('rows').innerHTML = '<p>Онлайн ещё не подключён: нужны настройки Firebase в файле lb.js.</p>' + set; return; }
  if (NET.on) { const msg = $('ci2') ? $('ci2').value : ''; $('rows').innerHTML = `<p class="who"><b>Комната ${NET.code}</b><button class="txt" data-net="copy">Позвать друга</button><button class="txt" data-net="out">Выйти из комнаты</button></p><p>${NET.open ? 'Открытая комната: сюда попадают все, кто нажал «Быстрая игра».' : 'Друзья входят по этому коду или по ссылке.'}<span class="dk"> Клавиша J переносит к ближайшему игроку.</span></p><div class="acts duel"><button class="big" data-run="race">Гонка 1,5 км</button><button class="big" data-run="battle">Дрифт-батл, минута</button></div><ul class="top np" id="np">${netPlayers()}</ul><h3>Чат</h3><ul id="cp" tabindex="0" aria-label="Сообщения"></ul><form id="cf2"><input id="ci2" maxlength="120" autocomplete="off" placeholder="Сообщение" aria-label="Сообщение"><button class="big" type="submit">Отправить</button></form>${set}`; $('ci2').value = msg; chatDraw(); $('cp').scrollTop = 1e6; return; }
  const v = ['nn', 'nc'].map(i => $(i) && $(i).value), wait = NET.job ? '<p>Подключаюсь…</p>' : '', name = S.name && S.uid ? `<p>Вы играете как <b>${esc(S.name)}</b>. Имя меняется во вкладке «Топ».</p>` : `<label for="nn">Имя</label><input id="nn" maxlength="16" autocomplete="off" spellcheck="false" value="${esc(S.name || '')}">`;
  $('rows').innerHTML = `<form id="ncf" class="fm in">${NET.ask ? `<p>Вас позвали в комнату <b>${NET.ask}</b>.</p>` : '<p>Катайтесь вместе по одной дороге, до ' + NMAX + ' машин в комнате.</p>'}${name}<div class="acts">${NET.ask ? `<button class="big" type="button" data-net="ask"${dis}>Войти в комнату</button><button class="txt" type="button" data-net="quick"${dis}>Быстрая игра</button>` : `<button class="big" type="button" data-net="quick"${dis}>Быстрая игра</button>`}<button class="txt" type="button" data-net="new"${dis}>Комната для друзей</button></div><label for="nc">Код комнаты</label><div class="ln"><input id="nc" inputmode="numeric" maxlength="7" autocomplete="off" placeholder="6 цифр"><button class="txt" type="submit"${dis}>Войти по коду</button></div>${wait}${err}</form>${set}`;
  if (v[0] !== undefined && v[0] !== null && $('nn')) $('nn').value = v[0]; if (v[1]) $('nc').value = v[1];
}
async function netShare() {
  const url = location.origin + location.pathname + '?room=' + NET.code, d = { title: 'Ночная семёрка', text: `Поехали кататься, комната ${NET.code}`, url }; if (navigator.share && matchMedia('(pointer:coarse)').matches) return navigator.share(d).catch(() => { });
  try { await navigator.clipboard.writeText(url); toast('Ссылка скопирована, отправьте её другу'); } catch (e) { prompt('Ссылка на комнату', url); }
}
function netClick(b) {
  const d = b.dataset; if (d.hide) { talkHide(d.hide); netList(); return true; } if (d.go) { const o = NET.all.get(d.go); if (o) { back(); if (RD.on) rideOut(1); netTo(o); } return true; } if (d.ride) { const o = NET.all.get(d.ride); if (o) { back(); rideIn(o); } return true; } if (!d.net) return false;
  if (d.net === 'copy') netShare(); else if (d.net === 'out') menu(); else if (d.net === 'ask') netJoin('code', NET.ask); else netJoin(d.net); return true;
}
function netCode() { const c = $('nc').value.replace(/\D/g, ''); if (!NCODE.test(c)) { NET.st = 'Код комнаты: 6 цифр.'; return drawNet(); } netJoin('code', c); }
function netInit() { // ссылка вида ?room=123456 сразу зовёт в комнату
  $('net').hidden = !BRD.url; const c = new URLSearchParams(location.search).get('room'); if (BRD.url && NCODE.test(c || '')) { NET.ask = c; $('net').click(); }
}
