// Фоторежим: время стоит, камера летает вокруг машины, снимок уходит файлом PNG.
'use strict';
const PH = { yaw: 0, pit: .12, r: 5.4, tx: 0, ty: .7, tz: 0, fov: 45, roll: 0, ev: 0, look: 'none', from: 'drive', ptr: new Map(), pinch: 0, hide: 0 };
const LOOKS = { none: ['Обычный', 1, 0, 0], kino: ['Кино', 1.04, .1, .16, [-.012, .006, .022], [.030, .010, -.022], .006], warm: ['Тёплый', 1.08, 1, .1], cold: ['Холодный', .9, -1, .1], neon: ['Неон', 1.18, -.15, .12, [.030, -.012, .052], [.012, -.004, .026], .006], film: ['Плёнка', .72, .45, .45, [.014, .014, .010], [.012, .004, -.014], .030], bw: ['Ч/б', 0, 0, .5, 0, 0, .02] }; // насыщенность, тепло, контраст, цвет теней, цвет света, зерно
const PHR = [['Приближение', 'fov', 90, 15, 1], ['Наклон', 'roll', -45, 45, 1], ['Яркость', 'ev', -2, 2, .1]];

function lookSet(k, ev = 0) { const l = LOOKS[k] || LOOKS.none, u = mOut.uniforms; u.uG.value.set(l[1], l[2], l[3], 2 ** ev); u.uSh.value.set(...(l[4] || [0, 0, 0])); u.uHl.value.set(...(l[5] || [0, 0, 0])); u.uGr.value = l[6] || 0; }
function phShade() { lookSet(PH.look, PH.ev); }
function phDraw() { // ползунок приближения идёт справа налево по углу: вправо — крупнее
  $('phr').innerHTML = PHR.map(([n, k, a, b, st]) => { const inv = a > b, v = inv ? a + b - PH[k] : PH[k]; return `<label>${n}<input type="range" data-p="${k}" min="${Math.min(a, b)}" max="${Math.max(a, b)}" step="${st}" value="${v}"></label>`; }).join('');
  $('phl').innerHTML = Object.entries(LOOKS).map(([k, l]) => `<button data-l="${k}" aria-pressed="${k === PH.look}">${l[0]}</button>`).join('');
}
function phHide(v) { PH.hide = v; $('photo').classList.toggle('off', !!v); }
function phReset() { // машина спереди сбоку
  Object.assign(PH, { yaw: car.h + .65, pit: .10, r: 5.6, tx: 0, ty: .7, tz: 0, fov: 45, roll: 0, ev: 0, look: LOOKS[S.mood] ? S.mood : 'none' }); phShade(); phDraw();
}
function photoOn() {
  if (G.mode !== 'drive' && G.mode !== 'pause') return; PH.from = G.mode; $('panel').classList.remove('on', 'side'); G.seat = 0; garSee(); mode('photo'); phReset();
  if (G.cam) { const o = footPose(), y = (FT.on ? o.y : view.car.position.y) + PH.ty, dx = cam.position.x - o.x, dy = cam.position.y - y, dz = cam.position.z - o.z, h = Math.hypot(dx, dz); PH.yaw = Math.atan2(dx, dz); PH.pit = Math.atan2(dy, h); PH.r = clamp(Math.hypot(h, dy), 1.8, 20); PH.fov = Math.round(clamp(cam.fov, 15, 90)); phDraw(); } // снаружи начинаем с того же места, где была камера
  $('toast').className = ''; phHide(0); PH.ptr.clear(); G.cut = 1; resize();
}
function photoOff() {
  lookSet(S.mood); PH.ptr.clear(); G.cut = 1;
  if (PH.from === 'pause') { mode('pause'); resize(); cameras(.001); from = 'pause'; showPanel('Пауза', 'Продолжить'); } else { mode('drive'); resize(); snd.start(); }
}
function phTurn(dx, dy) { const q = .0055 * S.look / 100 * clamp(PH.fov / 50, .35, 1.2); PH.yaw -= dx * q; PH.pit = clamp(PH.pit + dy * q, -.35, 1.5); }
function phPan(dx, dy) { // сдвиг точки, на которую смотрит камера, в плоскости экрана
  const k = 2 * PH.r * Math.tan(PH.fov * .00873) / innerHeight; phMove(-dx * k, dy * k, 0);
}
function phMove(x, y, z) { const s = Math.sin(PH.yaw), c = Math.cos(PH.yaw); PH.tx = clamp(PH.tx + c * x - s * z, -9, 9); PH.tz = clamp(PH.tz - s * x - c * z, -9, 9); PH.ty = clamp(PH.ty + y, .1, 6); }
function phZoom(k) { PH.r = clamp(PH.r * k, 1.8, 20); }
function photoCam(dt) {
  const k = (...c) => c.some(q => K[q]) ? 1 : 0, v = dt * (k('ShiftLeft', 'ShiftRight') ? 6 : 2.2);
  phMove((k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft')) * v, (k('KeyE') - k('KeyQ')) * v, (k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown')) * v);
  const o = footPose(), x = o.x + PH.tx, y = (FT.on ? o.y : view.car.position.y) + PH.ty, z = o.z + PH.tz, h = Math.cos(PH.pit) * PH.r; cam.fov = PH.fov; cam.position.set(x + Math.sin(PH.yaw) * h, y + Math.sin(PH.pit) * PH.r, z + Math.cos(PH.yaw) * h);
  const q = world.road.find(cam.position.x, cam.position.z, car.s), g = world.road.pos(q.s, q.u).y + .25; if (cam.position.y < g) cam.position.y = g; // не под снег
  cam.up.set(0, 1, 0); cam.lookAt(tmp.set(x, y, z)); cam.rotateZ(PH.roll * Math.PI / 180); G.cut = 1;
}
function phShot() {
  render(.016); const c = $('c'), d = new Date(), p = n => String(n).padStart(2, '0'), name = `semerka-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.png`; // снимок берётся сразу после кадра: потом браузер очищает холст
  c.toBlob(b => {
    if (!b) return toast('Снимок не получился, попробуйте ещё раз'); const u = URL.createObjectURL(b), a = document.createElement('a'); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 20000); toast('Снимок сохранён в загрузки');
  }, 'image/png'); $('flash').className = ''; void $('flash').offsetWidth; $('flash').className = 'on';
}
function phKey(e) { // клавиши фоторежима
  const btn = e.target.closest && e.target.closest('button'); if (e.code === 'Escape' || e.code === 'KeyO') photoOff(); else if (e.code === 'KeyH') phHide(!PH.hide); else if (e.code === 'KeyR') phReset(); else if ((e.code === 'Space' || e.code === 'Enter') && !btn) { e.preventDefault(); phShot(); }
}
function phInit() {
  const c = $('c'), on = () => G.mode === 'photo', two = () => { const [a, b] = [...PH.ptr.values()]; return [Math.hypot(a[0] - b[0], a[1] - b[1]), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
  c.addEventListener('pointerdown', e => { if (!on()) return; if (document.activeElement) document.activeElement.blur(); if (PH.hide && e.pointerType !== 'mouse' && !PH.ptr.size) phHide(0); PH.ptr.set(e.pointerId, [e.clientX, e.clientY]); try { c.setPointerCapture(e.pointerId); } catch (_) { } });
  c.addEventListener('pointermove', e => {
    const o = PH.ptr.get(e.pointerId); if (!on() || !o) return; const n = [e.clientX, e.clientY];
    if (PH.ptr.size === 2) { const a = two(); PH.ptr.set(e.pointerId, n); const b = two(); if (b[0] > 10) phZoom(a[0] / b[0]); phPan(b[1] - a[1], b[2] - a[2]); return; } // два пальца: ближе, дальше и сдвиг
    PH.ptr.set(e.pointerId, n); (e.buttons & 6 ? phPan : phTurn)(n[0] - o[0], n[1] - o[1]);
  });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) c.addEventListener(n, e => PH.ptr.delete(e.pointerId));
  c.addEventListener('wheel', e => { if (on()) phZoom(Math.exp(clamp(e.deltaMode ? e.deltaY * 40 : e.deltaY, -200, 200) * .0011)); }, { passive: true });
  $('photo').addEventListener('input', e => { const k = e.target.dataset.p, r = k && PHR.find(q => q[1] === k); if (!r) return; PH[k] = r[2] > r[3] ? r[2] + r[3] - e.target.value : +e.target.value; phShade(); });
  $('photo').addEventListener('change', e => e.target.blur()); // чтобы дальше работали W A S D
  $('photo').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; b.blur(); if (b.dataset.l) { PH.look = b.dataset.l; phShade(); phDraw(); } else ({ phs: phShot, phh: () => phHide(1), ph0: phReset, phx: photoOff })[b.id](); });
}
