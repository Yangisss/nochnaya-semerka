// Деньги, задания дня, заказы, магазин, гонка и дрифт-батл с друзьями.
// Деньги (S.cash) дают заносы, станты, километры, задания и заказы; тратятся в магазине на машины, диски, неон и тюнинг.
'use strict';
const uah = n => Math.round(n).toLocaleString('ru') + ' ₴', kmh = v => Math.round(v * 3.6);

// ---------- Что продаётся ----------
// S.own: купленное. v1 мопед, v2 бумер, rN диски, nN неон, eKL мотор и tKL шины (K машина, L ступень)
const NEON = [['Нет', null], ['Розовый', [1, .10, .55]], ['Голубой', [.05, .55, 1]], ['Фиолетовый', [.45, .10, 1]], ['Зелёный', [.08, 1, .25]], ['Красный', [1, .05, .04]], ['Жёлтый', [1, .62, .06]], ['Белый', [.85, .92, 1]]];
const PRICE = { v1: 6000, v2: 25000, r1: 500, r2: 800, r3: 1500, r4: 1000, r5: 1000, r6: 1000, r7: 3000 }; for (let i = 1; i < 8; i++) PRICE['n' + i] = 2500;
for (const [k, q] of [[0, 1], [1, .6], [2, 1.5]]) [3000, 8000, 18000].forEach((p, i) => { PRICE['e' + k + (i + 1)] = p * q; PRICE['t' + k + (i + 1)] = Math.round(p * q * .8 / 100) * 100; if (k !== 1) PRICE['u' + k + (i + 1)] = Math.round(p * q * .5 / 100) * 100; });
const VNAME = ['Семёрка', 'Мопед', 'Бумер'], has = id => !(id in PRICE) || S.own.includes(id), level = (p, k) => [3, 2, 1].find(i => S.own.includes(p + k + i)) || 0;
const goods = id => id[0] === 'v' ? VNAME[id[1]] : id[0] === 'r' ? 'Диски «' + RIMS[id[1]][0] + '»' : id[0] === 'n' ? 'Неон «' + NEON[id[1]][0] + '»' : id[0] === 'p' ? TUNE[id[2]][0] + ': ' + TUNE[id[2]][1][id[3]][0].toLowerCase() : `${PERF[id[0]][0]}, ступень ${id[2]}`;
function tune_() { const k = car.kind, fair = RUN.on && RUN.net; car.te = fair ? 1 : 1 + .06 * level('e', k); car.lk = .64 + .035 * level('u', k); car.tt = (fair ? 1 : 1 + .04 * level('t', k)) * (fair ? 1 : 1 - .14 * storm()); } // в гонке с друзьями у всех заводская машина и одинаковая дорога
const storm = () => smooth(.72, 1, S.sky.cl / 100) * smooth(130, 220, S.sky.fog); // метель: 0..1, снег скользче, заносы дороже
function pay(n, why) { n = Math.round(n); if (n <= 0) return 0; const was = S.earn; S.cash += n; S.earn += n; lvUp(was); if (why) toast(`${why}, +${uah(n)}`); return n; }
function buy(id) {
  if (has(id)) return; const p = PRICE[id]; if (S.cash < p) return toast(`Не хватает ${uah(p - S.cash)}. Деньги дают заносы, маршруты и задания`); if (lvOf(S.earn) < tunLv(id)) return toast(`Откроется на ${tunLv(id)} уровне`);
  S.cash -= p; S.own.push(id); if (id[0] === 'r') { garS().rim = +id[1]; garApply(garK('rim')); } if (id[0] === 'n') S.neon = +id[1]; if (id[0] === 'p') tunBuy(id); SHOP.ask = ''; save(); if (id[0] === 'v' && from === 'menu') setVeh(+id[1]); toast(`Куплено: ${goods(id)}`); snd.tock(.6, 520); lbSend(true); vehLock(); best(); uiCash();
}
const SHOP = { ask: '' };
function vehLock() { for (const b of $('veh').children) { const id = 'v' + b.dataset.veh, no = !has(id); b.classList.toggle('lock', no); b.title = no ? 'Цена ' + uah(PRICE[id]) : ''; } }
function vehGate(n) { if (has('v' + n)) return true; SHOP.ask = 'v' + n; from = 'menu'; tab = 'shop'; showPanel('Гараж', 'Готово'); return false; } // нажали на некупленную машину: сразу в магазин
function shopRow(id, note = '') {
  const own = has(id), ask = SHOP.ask === id; return `<div class="row good${ask ? ' ask' : ''}"><span>${goods(id)}${note ? `<small>${note}</small>` : ''}</span>${own ? '<em>Куплено</em>' : `<button class="${ask ? 'big' : 'txt'}" data-buy="${id}"${S.cash < PRICE[id] ? ' data-poor="1"' : ''}>${ask ? 'Купить за ' : ''}${uah(PRICE[id])}</button>`}</div>`; }
function drawShop() { // гараж, первая вкладка: машины
  const V = [0, 2, 1].map(i => { const id = 'v' + i, own = has(id), on = garKind() === i, ask = SHOP.ask === id; return `<div class="vcar${on ? ' on' : ''}"><div><b>${VNAME[i]}</b><span>${VTXT[i]}</span></div>${on ? '<em>Вы на ней</em>' : own ? from === 'menu' ? `<button class="mid" data-vsel="${i}">Взять</button>` : '<em>В гараже</em>' : `<button class="${ask ? 'big' : 'mid'}" data-buy="${id}"${S.cash < PRICE[id] ? ' data-poor="1"' : ''}>${ask ? 'Купить за ' : ''}${uah(PRICE[id])}</button>`}</div>`; }).join('');
  $('rows').innerHTML = RD.on ? '<p>Вы едете в машине друга. Гараж откроется, когда вернётесь в свою.</p>' : `<div class="vcars">${V}</div>${from === 'menu' ? '' : '<p>Сменить машину можно в меню.</p>'}<div class="acts gph"><button class="mid" data-tab="tun">Тюнинг</button><button class="mid" data-tab="gar">Цвет и фото</button></div>`; }
function shopClick(b) { // true: щелчок обработан
  const d = b.dataset; if (d.buy) { if (SHOP.ask === d.buy || S.cash < PRICE[d.buy]) buy(d.buy); else SHOP.ask = d.buy; draw(); return true; }
  if (d.neon) { const i = +d.neon; if (i && !has('n' + i)) SHOP.ask = 'n' + i; else { S.neon = i; SHOP.ask = ''; save(); } NET.last = ''; draw(); return true; }
  if (d.k && /rim$/.test(d.k) && !has('r' + d.v)) { SHOP.ask = 'r' + d.v; if (tab === 'gar') { TUN.sec = 1; tabGo('tun', 1); SHOP.ask = 'r' + d.v; } garLook('l', 1); draw(); return true; }
  if (d.job === 'stop') { runStop(); draw(); return true; } if (d.job) { const j = JOBS.find(q => q.id === d.job); if (j) jobStart(j); return true; } if (d.run) { back(); runCall(d.run); return true; } return false; }

// ---------- Задания дня ----------
// [номер, текст, чего сколько по трём сложностям, награда за каждую, max: лучший результат, иначе сумма, годится ли сейчас]
const TASKS = [
  ['one', n => `Один занос на ${num(n)} очков`, [600, 1500, 3000], [400, 700, 1200], 1, () => 1], ['sum', n => `Набрать заносами ${num(n)} очков`, [3000, 7000, 14000], [500, 800, 1300], 0, () => 1],
  ['ang', n => `Занос с углом ${n}°`, [35, 45, 55], [300, 500, 900], 1, () => 1], ['long', n => `Держать занос ${n} секунд`, [5, 8, 12], [400, 700, 1100], 1, () => 1], ['mult', n => `Довести множитель до ×${n}`, [3, 4, 5], [400, 600, 900], 1, () => 1],
  ['km', n => `Проехать ${n} км`, [4, 8, 14], [400, 700, 1100], 0, () => 1], ['clean', n => `Проехать ${n} км без единого удара`, [1.5, 3, 5], [400, 700, 1200], 1, () => 1], ['fast', n => `Разогнаться до ${n} км/ч`, [80, 95, 110], [300, 500, 900], 1, () => 1],
  ['near', n => `Разъехаться впритирку с машинами: ${n}`, [2, 4, 7], [400, 700, 1100], 0, () => S.traf > 0], ['job', n => n > 1 ? `Выполнить заказы: ${n}` : 'Выполнить любой заказ', [1, 2, 3], [400, 800, 1300], 0, () => 1], ['shot', () => 'Сделать снимок в фоторежиме', [1, 1, 1], [200, 200, 200], 0, () => 1],
  ['route', n => n > 1 ? `Доехать до конца маршрута: ${n}` : 'Доехать до конца маршрута', [1, 2, 3], [400, 800, 1200], 0, () => 1], ['fruit', n => `Собрать мандарины: ${n}`, [15, 35, 70], [300, 500, 900], 0, () => 1],
  ['wheel', n => `Держать стант ${n} секунды`, [2, 3, 4], [400, 700, 1000], 1, () => has('v1')],
];
const ALLDAY = 1000, today = () => { const d = new Date(); return d.getFullYear() * 1e4 + (d.getMonth() + 1) * 100 + d.getDate(); };
function dayTasks() { // три разных задания: лёгкое, среднее и трудное, одни и те же до конца дня
  const day = today(); if (S.q.day === day) return S.q.t; const r = rng(day), L = TASKS.filter(t => t[5]()), t = []; for (let i = 0; i < 3; i++) { const q = L.splice(r() * L.length | 0, 1)[0]; t.push({ id: q[0], l: i, v: 0, ok: 0 }); } S.q = { day, t, all: 0 }; save(); return t; }
const taskOf = q => TASKS.find(t => t[0] === q.id) || TASKS[0];
function qGot(id, v) { // случилось событие id со значением v
  if (!(v > 0)) return; for (const q of dayTasks()) { if (q.ok || q.id !== id) continue; const t = taskOf(q), n = t[2][q.l]; q.v = t[4] ? Math.max(q.v, v) : q.v + v; if (q.v < n - 1e-6) continue; q.v = n; q.ok = 1; pay(t[3][q.l]); QT.push(`Задание выполнено, +${uah(t[3][q.l])}`); if (S.q.t.every(e => e.ok) && !S.q.all) { S.q.all = 1; pay(ALLDAY); QT.push(`Все задания дня, +${uah(ALLDAY)}`); } save(); } }
const QT = []; let qtT = 0, qk = { km: 0, clean: 0, hit: 0, sp: 0 }; // сообщения идут по очереди, чтобы не затирать друг друга
function qHit(v) { routeHit(v); if (v > 1.2) { qk.clean = 0; if (RUN.on && RUN.k === 'clean' && RUN.t > .5 && G.t > (RUN.hitT || 0)) { RUN.hitT = G.t + 1; if (--RUN.lives < 0) runFail('Груз разбился'); else toast(RUN.lives ? `Осторожно, груз! Осталось ударов: ${RUN.lives}` : 'Ещё один удар, и груз разобьётся'); } } }
function qFrame(dt) {
  if ((qtT -= dt) <= 0 && QT.length) { toast(QT.shift()); qtT = 2.3; } if (FT.on || RD.on) return; const d = car.sp * dt, k0 = qk.clean / 1000 | 0; qk.km += d; qk.clean += d; if ((qk.clean / 1000 | 0) > k0) cleanKm(k0 + 1); if (qk.km > 100) { const w = qk.km; qk.km = 0; qGot('km', w / 1000); qGot('clean', qk.clean / 1000); pay(w * .02); }
  const v = kmh(car.sp); if (v > qk.sp) { qk.sp = v; qGot('fast', v); /* то же число, что на спидометре */ } else if (car.sp < 5) qk.sp = 0; if (car.wl > .35) qGot('wheel', car.wt);
  if (!S.md && G.dr > 0) { qGot('long', G.drT); qGot('mult', G.combo); if (car.sp > 6) qGot('ang', Math.floor(G.mxA || 0)); }
  if (car.sp > 8) for (const o of trCars()) { const a = o.s - car.s, w = o.qa; o.qa = a; if (w === undefined || w * a > 0 || Math.abs(a) > 8 || o.free) continue; if (Math.abs(o.u - car.u) < car.hw + (o.hw || .8) + .75 && Math.abs(o.v0 * o.L.dir - car.vf * Math.cos(car.h - car.rh)) > 6) { qGot('near', 1); } } }

// ---------- Заказы ----------
// time: успеть за время; drift: набрать заносами на отрезке; clean: довезти, не ударив (lives сколько ударов простят)
const JOBS = [
  { id: 't1', k: 'time', n: 'Успеть к ужину', len: 1000, lim: 95, pay: 500 }, { id: 't2', k: 'time', n: 'Последняя электричка', len: 1500, lim: 120, pay: 900 }, { id: 't3', k: 'time', n: 'Срочная посылка', len: 2000, lim: 140, pay: 1500 }, { id: 't4', k: 'time', n: 'Почти рекорд', len: 2500, lim: 160, pay: 2600 },
  { id: 'd1', k: 'drift', n: 'Проба боком', len: 800, goal: 800, pay: 500 }, { id: 'd2', k: 'drift', n: 'Показать соседям', len: 1200, goal: 2500, pay: 1000 }, { id: 'd3', k: 'drift', n: 'Для ролика', len: 1500, goal: 5000, pay: 1800 }, { id: 'd4', k: 'drift', n: 'Король зимы', len: 2000, goal: 10000, pay: 3500 },
  { id: 'c1', k: 'clean', n: 'Банки с вареньем', len: 1000, lim: 150, lives: 2, pay: 500 }, { id: 'c2', k: 'clean', n: 'Телевизор тёще', len: 1500, lim: 190, lives: 1, pay: 1000 }, { id: 'c3', k: 'clean', n: 'Хрустальная люстра', len: 2000, lim: 215, lives: 0, pay: 2000 }];
const JK = { time: 'На время', drift: 'Заносы', clean: 'Хрупкий груз' }, jobOpen = j => { const i = JOBS.indexOf(j); return !i || JOBS[i - 1].k !== j.k || S.jobs[JOBS[i - 1].id] > 0; };
const clock = t => { t = Math.max(0, t); const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${String(Math.floor(s)).padStart(2, '0')}`; }, clockT = t => clock(t) + ',' + Math.floor(t % 1 * 10);
const jobNote = j => `${km(j.len)} км${j.k === 'drift' ? `, набрать ${num(j.goal)} очков` : `, ${clock(j.lim)}`}${j.k === 'clean' ? j.lives ? `, простят ударов: ${j.lives}` : ', без единого удара' : ''}`;
function lvCard() { const l = lvOf(S.earn), a = lvNeed(l), b = lvNeed(l + 1), top = l >= LVMAX; return `<div class="lvc"><b>${l}</b><span>${lvName(l)}<small>${top ? 'Высший уровень' : `До ${l + 1} уровня ещё ${uah(b - S.earn)}, награда ${uah(lvPay(l + 1))}`}</small><i><b style="transform:scaleX(${top ? 1 : ((S.earn - a) / (b - a)).toFixed(3)})"></b></i></span></div>`; }
function drawJob() {
  const T = dayTasks(), left = (() => { const d = new Date(), m = 1440 - d.getHours() * 60 - d.getMinutes(); return m > 90 ? Math.round(m / 60) + ' ч' : m + ' мин'; })();
  $('rows').innerHTML = `${lvCard()}${RUN.on && RUN.job ? `<div class="row good"><span>Сейчас: ${RUN.job.n}</span><button class="txt" data-job="stop">Отказаться</button></div>` : ''}<h3>Задания дня</h3><ul class="tasks">${T.map(q => { const t = taskOf(q), n = t[2][q.l], v = Math.min(q.v, n); return `<li class="${q.ok ? 'ok' : ''}"><span>${t[1](n)}</span><em>${q.ok ? 'Готово' : uah(t[3][q.l])}</em><i><b style="transform:scaleX(${(v / n).toFixed(3)})"></b></i></li>`; }).join('')}</ul><p>За все три ещё ${uah(ALLDAY)}. Новые через ${left}.</p>`
    + (NET.on ? '' : '<div class="acts gph"><button class="mid" data-lgo="map">Маршруты со звёздами</button></div>') + ['time', 'drift', 'clean'].map(k => `<h3>${JK[k]}</h3>` + JOBS.filter(j => j.k === k).map(j => { const done = S.jobs[j.id] > 0, open = jobOpen(j); return `<div class="row good"><span>${j.n}<small>${open ? jobNote(j) : 'Откроется после предыдущего'}</small></span>${open ? `<button class="txt" data-job="${j.id}">${done ? 'Ещё раз, ' + uah(j.pay * .25) : 'Поехать, ' + uah(j.pay)}</button>` : ''}</div>`; }).join('')).join('')
    + `<p>Заказ начинается там, где стоит машина. Деньги капают и без заказов: 1 ₴ за 10 очков заноса, в метель на четверть больше, и за каждый километр без удара. Всё заработанное поднимает уровень.</p>`;
}

// ---------- Заезд: заказ, гонка или батл ----------
const RUN = { on: 0, k: '', net: 0, id: '', s0: 0, s1: 0, len: 0, lim: 0, goal: 0, t: 0, cnt: 0, pts: 0, lives: 0, job: null, ids: [], fin: new Map(), endT: 0, ask: null, gate: null };
function gateMake() { // ворота на финише: две стойки и растяжка
  if (RUN.gate) return RUN.gate; const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: 0x3a3d44 }), c = garCv(1024, 128), x = c.getContext('2d'); x.fillStyle = '#c21f2b'; x.fillRect(0, 0, 1024, 128); x.fillStyle = '#fff'; x.font = '800 104px "Sofia Sans Extra Condensed",Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('Ф И Н И Ш', 512, 70); for (let i = 0; i < 4; i++) for (const q of [0, 1]) if ((i + q) % 2) { x.fillRect(q * 32, i * 32, 32, 32); x.fillRect(960 + q * 32, i * 32, 32, 32); }
  for (const s of [1, -1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, 5.4, 10), m); p.position.set(s * (ROAD + 1.3), 2.7, 0); g.add(p); } const b = new THREE.Mesh(new THREE.PlaneGeometry((ROAD + 1.3) * 2, 1.45), new THREE.MeshBasicMaterial({ map: garTex(c), side: THREE.DoubleSide })); b.rotation.y = Math.PI; b.position.y = 4.5; g.add(b); g.ban = b.material; g.post = m; g.visible = false; world.scene.add(g); return RUN.gate = g; }
function gatePut() { const g = gateMake(), p = world.road.pos(RUN.s1, 0); g.position.set(p.x, world.road.y(RUN.s1), p.z); g.rotation.y = p.h; const l = .30 + .75 * SKY.day; g.ban.color.setScalar(l); g.post.color.setRGB(.05 + .2 * SKY.day, .05 + .2 * SKY.day, .06 + .2 * SKY.day); g.visible = true; }
function runPlace(s, u) { if (RD.on) rideOut(2); footIn(1); const p = world.road.pos(s, u); car.reset({ x: p.x, z: p.z, h: p.h }, s); car.u = u; car.fire = true; car.ign = 0; vh = car.h; burn(''); G.cut = 1; I.lv = 0; center(); view.fix(); trReset(); world.trail.last.length = 0; for (const o of NET.all.values()) o.clear = 0; }
function runBegin(o) { Object.assign(RUN, { on: 1, k: '', net: 0, id: '', lim: 0, goal: 0, t: 0, cnt: 3.2, pts: 0, lives: 0, job: null, ids: [], endT: 0, end: '', hitT: 0, last: 9 }, o); RUN.fin = new Map(); RUN.s1 = RUN.s0 + RUN.len; world.road.ensure(RUN.s1 + 60); if (RUN.k !== 'battle') gatePut(); else if (RUN.gate) RUN.gate.visible = false; runDraw(); }
function jobStart(j) { if (!jobOpen(j) || !car || vehJob) return; if (NET.on) return toast('Заказы работают в одиночной поездке. С друзьями есть гонка и батл'); if (j.k === 'drift' && S.md) { S.md = 0; save(); apply('md'); } const pz = from === 'pause' && G.mode === 'pause'; hidePanel(); if (pz) { mode('drive'); snd.start(); lt = performance.now(); } else { const t = S.tips; S.tips = 0; drive(); S.tips = t; } const s0 = Math.max(51, car.s); runPlace(s0, -1.3); runBegin({ k: j.k, job: j, s0, len: j.len, lim: j.lim || 0, goal: j.goal || 0, lives: j.lives || 0 }); toast(j.n); }
function runStop() { if (!UI.res) destOff(); if (RUN.gate) RUN.gate.visible = false; RUN.on = 0; RUN.ask = null; $('run').hidden = $('ask').hidden = true; }
function runFail(why) { if (!RUN.on || RUN.end) return; RUN.end = why; RUN.endT = 4; RUN.win = 0; snd.thump(.4); runDraw(); }
function runWin() { const j = RUN.job, first = !(S.jobs[j.id] > 0), t = RUN.t, sum = Math.round(j.pay * (first ? 1 : .25)); S.jobs[j.id] = j.k === 'drift' ? Math.max(S.jobs[j.id] || 0, RUN.pts) : S.jobs[j.id] ? Math.min(S.jobs[j.id], t) : t; pay(sum); RUN.end = `Готово, +${uah(sum)}`; RUN.win = 1; RUN.endT = 5; qGot('job', 1); snd.tock(.7, 660); setTimeout(() => snd.tock(.7, 880), 130); save(); runDraw(); }
const runPts = () => RUN.pts + Math.round((G.dr || 0) + (G.wd || 0)); function paid(p) { pay(p * .1 * (1 + .25 * storm())); if (RUN.on && RUN.cnt <= 0 && !RUN.end) RUN.pts += p; }
function runHold() { // до старта машина стоит, мотор можно раскрутить
  if (!RUN.on || RUN.cnt <= 0) return; I.steer = I.brk = 0; I.hb = 1; /* сцепление выжато, газ раскручивает мотор */ car.vx = car.vz = car.w = 0; }
function runTick(dt) {
  askTick(); if (!RUN.on) return; if (RUN.end) { if ((RUN.endT -= dt) <= 0) runStop(); return; }
  if (RUN.net) { const t = (srv() - RUN.at) / 1000; RUN.t = Math.max(0, t); RUN.cnt = -t; } else if (RUN.cnt > 0) RUN.cnt -= dt; else RUN.t += dt;
  const c = Math.ceil(RUN.cnt); if (c !== RUN.last) { if (c <= 3 && c >= 0) snd.tock(c ? .5 : .8, c ? 440 : 880); RUN.last = c; runDraw(); } if (RUN.cnt > 0) return;
  if (!RUN.net && FT.on) return runFail('Вы вышли из машины'); if (!RUN.net && car.s < RUN.s0 - 60) return runFail('Не в ту сторону');
  if (RUN.net) return netRun(); if (RUN.k === 'route') return routeTick(); const at = car.s >= RUN.s1; if (RUN.k === 'drift') { if (runPts() >= RUN.goal) return runWin(); if (at) { if (G.dr > 0 && G.still < 1.1 && car.s < RUN.s1 + 120) return; return runFail(`Не хватило ${num(RUN.goal - runPts())} очков`); } }
  else { if (at) return runWin(); if (RUN.t > RUN.lim) return runFail('Время вышло'); }
}
let runS = ''; function runDraw() { // полоска вверху: счёт, время, сколько осталось
  const e = $('run'), on = RUN.on && G.mode === 'drive'; if (e.hidden === !!on) e.hidden = !on; if (!on) { runS = ''; return; } let h; const left = Math.max(0, RUN.s1 - car.s), m = left > 950 ? km(left) + ' км' : Math.round(left / 10) * 10 + ' м';
  if (RUN.end) h = `<b class="${RUN.win ? 'win' : 'bad'}">${esc(RUN.end)}</b>${RUN.net ? runTable() : ''}`; else if (RUN.k === 'route' && RUN.cnt <= 0) { e.hidden = true; runS = ''; return; } else if (RUN.cnt > 0) h = `<b class="cnt">${Math.min(9, Math.ceil(RUN.cnt))}</b>`;
  else if (RUN.k === 'battle') h = `<b>${clock(RUN.lim - RUN.t)}</b><span>${num(runPts())} очков${runRival()}</span>`; else if (RUN.k === 'drift') h = `<b>${num(runPts())}<small> из ${num(RUN.goal)}</small></b><span>${m}</span>`;
  else if (RUN.k === 'race') h = `<b>${RUN.fin.has(NET.id) ? clockT(RUN.fin.get(NET.id) / 1000) : clock(RUN.t)}</b><span>${RUN.fin.has(NET.id) ? 'Ждём остальных' : m + runRival()}</span>`; else h = `<b class="${RUN.lim - RUN.t < 10 ? 'bad' : ''}">${clock(RUN.lim - RUN.t)}</b><span>${m}</span>`;
  if (h !== runS) e.innerHTML = runS = h; }

// ---------- Гонка и батл в комнате ----------
// Письма идут через тот же ящик, что голос и фото (talk.js): call зову, yes еду, fin результат. Старт по часам сервера, поэтому у всех одновременно
const RLEN = 1500, RSEC = 60, RWAIT = 13000, RNAME = { race: 'гонку', battle: 'дрифт-батл' };
const runSay = (m, to = others().map(o => o.id)) => { for (const id of to) if (id !== NET.id) Promise.resolve(vcSend(id, { t: 'g', ...m })).catch(() => { }); };
function runCall(k) { if (!NET.on) return; if (TALK.bad) return toast('Сервер не пускает: в Firebase нужно обновить правила базы'); if (RUN.on || RUN.ask) return toast('Заезд уже идёт'); const L = others().filter(o => srv() - o.n.t < 9000 && !(o.n.f & FL.pause)); if (!L.length) return toast('Нужен хотя бы один друг за рулём');
  const m = { a: 'call', id: Math.random().toString(36).slice(2, 10), k, s: Math.round(Math.max(60, RD.on ? RD.o.n.s : car.s)), at: Math.round(srv() + RWAIT) }; RUN.ask = { ...m, from: NET.id, yes: new Set([NET.id]), me: 1 }; runSay(m, L.map(o => o.id)); askDraw(); }
function runMail(id, m) { // true, если письмо про заезд. Чужому не верим: проверяем каждое число
  if (!m || m.t !== 'g') return false; const o = NET.all.get(id); if (!o || TALK.hide.has(uidOf(id))) return true; const now = srv();
  if (m.a === 'call') { if (RUN.on || RUN.ask || !RNAME[m.k] || !/^[a-z0-9]{4,10}$/.test(m.id) || !(m.s >= 20 && m.s < SMAX) || !(m.at > now + 4500 && m.at < now + RWAIT + 5000) || G.mode !== 'drive') return true; RUN.ask = { id: m.id, k: m.k, s: Math.round(m.s), at: m.at, from: id, yes: new Set([id]), me: 0 }; snd.knock(.2, 1500, .06); askDraw(); return true; }
  if (m.a === 'yes') { if (RUN.ask && RUN.ask.id === m.id) { RUN.ask.yes.add(id); askDraw(); } return true; }
  if (m.a === 'fin' && RUN.on && RUN.net && RUN.id === m.id && RUN.ids.includes(id) && !RUN.fin.has(id) && Number.isFinite(m.v) && m.v >= 0 && m.v < 1e7) { if (RUN.k === 'race' && m.v < RLEN / 60 * 1000) return true; RUN.fin.set(id, Math.round(m.v)); runDraw(); } return true; }
function runYes() { const a = RUN.ask; if (!a || a.me) return; if (vehJob) return; a.me = 1; a.yes.add(NET.id); runSay({ a: 'yes', id: a.id }); askDraw(); }
function askTick() { const a = RUN.ask; if (!a) return; if (!NET.on) { RUN.ask = null; return askDraw(); } const left = a.at - srv(); if (left > 3600) { if (a.sec !== Math.ceil(left / 1000)) askDraw(); return; } RUN.ask = null; askDraw(); if (!a.me) return; if (left < -2000) return toast('Заезд начался без вас');
  const ids = [...a.yes].filter(id => id === NET.id || NET.all.has(id)).sort(); if (ids.length < 2) return toast('Никто не согласился'); if (G.mode !== 'drive') return; if (a.k === 'battle' && S.md) { S.md = 0; save(); apply('md'); } if (car.kind === 1 && a.k === 'battle') toast('На мопеде очки дают станты');
  const i = ids.indexOf(NET.id); runPlace(Math.max(20, a.s - 7 * (i >> 1)), i % 2 ? 1.7 : -1.7); runBegin({ k: a.k, net: 1, id: a.id, at: a.at, ids, s0: a.s, len: RLEN, lim: a.k === 'battle' ? RSEC : 0, cnt: left / 1000 }); NET.last = ''; }
function askDraw() { const a = RUN.ask, e = $('ask'); e.hidden = !a; if (!a) return; a.sec = Math.ceil((a.at - srv()) / 1000); const o = NET.all.get(a.from), n = a.yes.size, s = Math.max(0, a.sec - 4); $('askt').textContent = a.from === NET.id ? `Зовём на ${RNAME[a.k]}, едут: ${n}. Старт через ${s}` : a.me ? `Вы едете, участников: ${n}. Старт через ${s}` : `${o ? o.name : 'Друг'} зовёт на ${RNAME[a.k]}, ещё ${s} с`; $('asky').hidden = !!a.me; }
function netRun() {
  if (!RUN.fin.has(NET.id)) { const done = RUN.k === 'race' ? car.s >= RUN.s1 && !FT.on && !RD.on : RUN.t >= RUN.lim; if (done) { const v = RUN.k === 'race' ? Math.round(srv() - RUN.at) : runPts(); RUN.fin.set(NET.id, v); runSay({ a: 'fin', id: RUN.id, v }, RUN.ids); snd.tock(.7, 880); RUN.mine = RUN.t; } }
  const wait = RUN.ids.filter(id => !RUN.fin.has(id) && NET.all.has(id)), late = RUN.k === 'race' ? RUN.t > 240 || RUN.fin.size && RUN.t - Math.min(...RUN.fin.values()) / 1000 > 45 : RUN.t > RUN.lim + 6; if (wait.length && !late || !wait.length && !RUN.fin.has(NET.id) && !late && NET.all.size) return;
  const L = runOrder(), i = L.findIndex(q => q[0] === NET.id), n = RUN.ids.length; RUN.win = i === 0 ? 1 : 0; let sum = 0; if (i >= 0 && L.length > 1) sum = pay(i === 0 ? 700 + 200 * Math.min(6, n - 1) : 250); RUN.end = i === 0 ? L.length > 1 ? `Победа, +${uah(sum)}` : 'Вы доехали один' : i > 0 ? `Место ${i + 1} из ${n}, +${uah(sum)}` : 'Не доехали'; RUN.endT = 9; save(); runDraw(); }
const runOrder = () => [...RUN.fin].sort((a, b) => RUN.k === 'race' ? a[1] - b[1] : b[1] - a[1]), runName = id => id === NET.id ? 'Вы' : (NET.all.get(id) || { name: 'Игрок' }).name;
const runTable = () => `<ol>${runOrder().map(([id, v]) => `<li><span>${esc(runName(id))}</span><i>${RUN.k === 'race' ? clockT(v / 1000) : num(v)}</i></li>`).join('')}</ol>`;
function runRival() { if (RUN.k === 'race') { const s = q => q === NET.id ? car.s : NET.all.has(q) ? NET.all.get(q).n.s : 0, p = 1 + RUN.ids.filter(q => q !== NET.id && (RUN.fin.has(q) || s(q) > car.s)).length; return `, место ${p} из ${RUN.ids.length}`; } return ''; }

// ---------- Неон ----------
const NEOM = c => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5, uniforms: { c: { value: new THREE.Vector3(...c) }, k: { value: 1 } }, vertexShader: 'varying vec2 v; void main(){ v=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 v; uniform vec3 c; uniform float k; void main(){ vec2 p=abs(v)*vec2(1.95,3.35),q=max(p-vec2(.72,1.95),0.); float d=length(q); gl_FragColor=vec4(c*k*(.62*exp(-d*d*5.)*smoothstep(1.25,.4,d)+.10*exp(-d*2.)*smoothstep(1.25,.3,d)),1.); }' });
const neonMake = () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(3.9, 6.7).rotateX(-Math.PI / 2), NEOM([1, 1, 1])); m.position.y = .045; m.visible = false; return m; }, neonSet = (m, i) => { const c = NEON[i] && NEON[i][1]; m.visible = !!c; if (c) { m.material.uniforms.c.value.set(...c); m.material.uniforms.k.value = lerp(.62, .30, SKY.day); } };
let neonMe = null; function neonFrame() { if (!neonMe) { neonMe = new THREE.Group(); neonMe.m = neonMake(); neonMe.add(neonMe.m); world.scene.add(neonMe); } const c = view.car, i = RD.on ? RD.o.n.neon || 0 : panOn() && tab === 'tun' && SHOP.ask[0] === 'n' ? +SHOP.ask[1] : S.neon; neonMe.position.copy(c.position); neonMe.quaternion.copy(c.quaternion); neonSet(neonMe.m, car.moto ? 0 : i); }

// ---------- Кошелёк аккаунта ----------
const WKEY = 'semerka-wallet', WF = ['cash', 'earn', 'own', 'neon', 'q', 'jobs', 'routes', 'fruit'], wData = () => { const o = {}; for (const k of WF) o[k] = S[k]; return o; };
function wOk(o) { return o && Number.isFinite(o.cash) && Number.isFinite(o.earn) && Array.isArray(o.own) ? { cash: clamp(o.cash, 0, 1e9), earn: clamp(o.earn, 0, 1e9), own: o.own.filter(k => k in PRICE), neon: clamp(o.neon | 0, 0, 7), q: o.q && Array.isArray(o.q.t) ? o.q : { day: 0, t: [], all: 0 }, jobs: o.jobs && typeof o.jobs === 'object' ? o.jobs : {}, routes: rtJoin({}, o.routes), fruit: clamp(o.fruit | 0, 0, 1e7) } : null; }
// звёзды и рекорды маршрутов складываются: звезда, взятая хоть раз, остаётся
function rtJoin(a, b) { const o = {}; for (const q of [a, b]) if (q && typeof q === 'object') for (const k in q) { const v = q[k]; if (!/^\d\d$/.test(k) || !Array.isArray(v) || v.length !== 3 || !v.every(x => Number.isFinite(x) && x >= 0)) continue; const w = o[k]; o[k] = w ? [w[0] | v[0], w[1] && v[1] ? Math.min(w[1], v[1]) : w[1] || v[1], Math.max(w[2], v[2])] : [v[0] & 7, v[1], v[2]]; } return o; }
const wAll = () => { try { return JSON.parse(localStorage.getItem(WKEY) || '{}') || {}; } catch (e) { return {}; } };
function wKeep(uid = S.uid) { if (!uid) return; const a = wAll(); a[uid] = wData(); try { localStorage.setItem(WKEY, JSON.stringify(a)); } catch (e) { } } // вышли из аккаунта: деньги ждут на этом устройстве
const WOLD = Date.UTC(2027, 0, 8); // строка в топе старше этого дня: игрок был здесь до магазина
function wOld(p) { for (const k of ['v1', 'v2', 'r1', 'r2', 'r3', 'r4', 'r5', 'r6']) if (!S.own.includes(k)) S.own.push(k); if (!S.earn) { const n = clamp(Math.round(p * .1), 0, 10000); S.cash += n; S.earn += n; } } // машины и диски, которые раньше были у всех, и деньги за старые очки
function vehMine() { vehLock(); if (car && !has('v' + S.veh) && G.mode === 'menu') setVeh(0); }
function wNew() { Object.assign(S, { cash: 0, earn: 0, own: [], neon: 0, q: { day: 0, t: [], all: 0 }, jobs: {}, routes: {}, fruit: 0 }); }
function wTake(o) { if (!(o = wOk(o))) return false; const own = [...new Set([...S.own, ...o.own])], rts = rtJoin(S.routes, o.routes), fr = Math.max(S.fruit || 0, o.fruit); if (o.earn > S.earn) Object.assign(S, o); else if (o.earn === S.earn) S.cash = Math.min(S.cash, o.cash); S.own = own; S.routes = rts; S.fruit = fr; save(); vehLock(); return true; } // из двух кошельков остаётся тот, где заработано больше, а покупки складываются
async function wCloud(put) { if (put && wCloud.uid !== S.uid) return; /* сначала прочитать, потом писать */ // запись в базе появится, когда в Firebase обновят правила; без них всё работает на этом устройстве
  const u = BRD.user; if (!u || !BRD.url || wCloud.no) return; try { const url = `${BRD.url}/save/${u.uid}.json?auth=${await u.getIdToken()}`, r = await fetch(url, put ? { method: 'PUT', body: JSON.stringify(JSON.stringify(wData())), signal: AbortSignal.timeout(9000) } : { signal: AbortSignal.timeout(9000) }); if (r.status === 401 || r.status === 403) { wCloud.no = 1; return; } if (!put && r.ok) wCloud.uid = u.uid; if (!put && r.ok) { const s = await r.json(); if (typeof s === 'string' && BRD.user === u) wTake(JSON.parse(s)); } } catch (e) { } }

function questInit() {
  $('asky').onclick = runYes; vehLock(); dayTasks();
  addEventListener('keydown', e => { if (e.code === 'KeyY' && !e.repeat && !typing(e) && G.mode === 'drive') runYes(); });
}

// ---------- Дорога ----------
function roadSet() { if (NET.on || !world) return; runStop(); world.reset(1 + Math.random() * 9999 | 0, S.road); place(); G.cut = 1; }

// ---------- Руль на телефоне ----------
const TWH = { v: 0, id: null, tilt: 0, zero: null };
function tchUi() { document.body.classList.toggle('sld', S.tch === 1); document.body.classList.toggle('tlt', S.tch === 2); TWH.v = TWH.tilt = 0; }
function tchSet(v) { // наклон: телефон может попросить разрешение, и спросить его можно только сразу после касания
  tchUi(); TWH.zero = null; if (v !== 2) return; const D = window.DeviceOrientationEvent, no = () => { S.tch = 1; save(); tchUi(); if (panOn() && tab === 'ctl') draw(); toast('Наклон здесь недоступен, включён ползунок'); }; if (!D) return no();
  const wait = () => { TWH.wait = setTimeout(() => { if (S.tch === 2 && !TWH.seen) no(); }, 4000); }; clearTimeout(TWH.wait); TWH.seen = 0; if (D.requestPermission) D.requestPermission().then(r => r === 'granted' ? wait() : no(), no); else wait(); } // пока на вопрос не ответили, датчик молчит не по своей вине
function touchInit() {
  tchUi(); addEventListener('click', () => { if (S.tch === 2 && !TWH.seen && matchMedia('(pointer:coarse)').matches) tchSet(2); }, { once: true }); /* после перезагрузки айфон ждёт разрешения заново, а спросить можно только по касанию */ const w = $('whl'), k = w.firstElementChild, put = e => { const r = w.getBoundingClientRect(); TWH.v = clamp(-((e.clientX - r.left) / r.width * 2 - 1) * 1.15, -1, 1); k.style.transform = `translateX(${-TWH.v * 100}%)`; }, off = e => { if (e.pointerId !== TWH.id) return; TWH.id = null; TWH.v = 0; k.style.transform = ''; };
  w.addEventListener('pointerdown', e => { e.preventDefault(); TWH.id = e.pointerId; try { w.setPointerCapture(e.pointerId); } catch (_) { } put(e); }); w.addEventListener('pointermove', e => { if (e.pointerId === TWH.id) put(e); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) w.addEventListener(n, off); w.addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('deviceorientation', e => { if (S.tch !== 2 || e.beta === null || e.gamma === null) return; TWH.seen = 1; const b = e.beta * Math.PI / 180, g = e.gamma * Math.PI / 180, x = Math.cos(b) * Math.sin(g), y = -Math.sin(b), a = ((screen.orientation && screen.orientation.angle) || window.orientation || 0) * Math.PI / 180, sx = x * Math.cos(a) - y * Math.sin(a); TWH.tilt = clamp(-Math.asin(clamp(sx, -1, 1)) / .45, -1, 1); }); // насколько сила тяжести ушла вбок экрана: 26° это руль до упора
}
const touchSteer = () => S.tch === 1 ? TWH.v : S.tch === 2 && matchMedia('(pointer:coarse)').matches ? Math.sign(TWH.tilt) * Math.max(0, Math.abs(TWH.tilt) - .06) / .94 : 0;
