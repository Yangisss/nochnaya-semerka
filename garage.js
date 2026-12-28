// Гараж: стиль, цвет, свои фотографии на кузове, диски, номер. Наклейки рисуются на холстах и ложатся поверх краски (uPh в car.js).
'use strict';
const GAR = { on: 0, slot: 'l', img: {}, cv: {}, sets: {}, dirty: new Set(), db: null, a: null, blank: null, yaw: 0, up: 0, drag: null };
const STYLES = ['Пламя', 'Жека', 'Чистый'], RIMS = [['Сталь', [.60, .59, .56]], ['Белые', [.80, .80, .78]], ['Чёрные', [.02, .02, .022]], ['Золото', [.62, .36, .07]], ['Красные', [.50, .02, .02]], ['Розовые', [.60, .06, .28]], ['Голубые', [.05, .35, .75]]];
// место: название, материал, размер холста, как повернуть, чтобы фото читалось снаружи; на бортах 1 точка = 2 мм
const SLOT = { l: ['Левый борт', 'SideL', 2050, 400, -1, 1], r: ['Правый борт', 'SideR', 2050, 400, 1, 1], h: ['Капот', 'HoodArt', 1024, 818, 1, 1], t: ['Крыша', 'RoofArt', 1024, 1024, -1, 1] };
const VIEWS = { l: [1.45, 1.15, 4.3], r: [-1.45, 1.15, 4.3], h: [.35, 2.3, 4.6], t: [2.75, 3.1, 4.8], f: [.75, 1.3, 5.4] }; // откуда смотрит камера: поворот, высота, расстояние
const PH0 = () => ({ s: 100, x: 0, y: 0, a: 0, z: 0 }), PMAX = 1600;

// ---- Цвет и пакет для онлайна: старые версии игры увидят просто цвет ----
const lin1 = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, HEX = /^#[0-9a-f]{6}$/i;
const hexTint = n => [n >> 16 & 255, n >> 8 & 255, n & 255].map(v => Math.max(.004, lin1(v / 255)));
const garTint = () => HEX.test(S.clr) ? hexTint(parseInt(S.clr.slice(1), 16)) : (TINT[S.col] || TINT[0])[1];
const garPack = () => (TINT[S.col] ? S.col : 0) + 8 * (STYLES[S.sty] ? S.sty : 0) + 32 * (RIMS[S.rim] ? S.rim : 0) + (HEX.test(S.clr) ? 256 * (parseInt(S.clr.slice(1), 16) + 1) : 0);
function garUnpack(v) { v = Number.isInteger(v) && v >= 0 && v <= 256 * 16777217 ? v : 0; const c = v % 8, sty = (v / 8 | 0) % 4, rim = (v / 32 | 0) % 8, x = Math.floor(v / 256); return { tint: x ? hexTint(x - 1) : (TINT[c] || TINT[0])[1], sty: STYLES[sty] ? sty : 0, rim: RIMS[rim] ? rim : 0 }; }

// ---- Рисунки ----
const garCv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
function garTex(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.premultiplyAlpha = true; return t; }
function garShape(g, k, all) { // куда ложится картинка; у бортов x от кормы к носу, как если смотреть на правый борт
  const [, , w, h] = SLOT[k]; g.beginPath(); if (k === 'h' || k === 't' || all) { g.rect(0, 0, w, h); return [0, 0, w, h]; }
  g.moveTo(540, 0); g.bezierCurveTo(545, 120, 590, 170, 625, 225); g.bezierCurveTo(650, 270, 665, 330, 668, 400); g.lineTo(1497, 400); g.lineTo(1497, 215); g.bezierCurveTo(1500, 120, 1530, 60, 1590, 32); g.lineTo(1590, 0); g.closePath(); return [540, 0, 1050, 400]; }
const glow_ = (g, x, y, r, c, w = 2050, h = 1024) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, c); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); };
function laptop(g, x, y, s) { // светящийся экран ноутбука
  g.save(); glow_(g, x, y, 260 * s, 'rgba(20,110,255,.55)'); g.translate(x, y); g.scale(s, s); g.shadowColor = '#2a8cff'; g.shadowBlur = 30; const q = g.createLinearGradient(-60, -50, 50, 50); q.addColorStop(0, '#0b46d8'); q.addColorStop(.5, '#35b4ff'); q.addColorStop(1, '#d6f4ff'); g.fillStyle = q;
  g.beginPath(); g.moveTo(-62, -44); g.lineTo(38, -58); g.lineTo(58, 42); g.lineTo(-34, 58); g.closePath(); g.fill(); g.strokeStyle = '#9fdcff'; g.lineWidth = 5; g.beginPath(); g.moveTo(-14, -76); g.lineTo(62, -82); g.lineTo(84, 40); g.stroke(); g.restore(); }
function phones(g, x, y, s, c) { // наушники
  g.save(); g.translate(x, y); g.scale(s, s); g.lineCap = 'round'; g.shadowColor = c; g.shadowBlur = 26; g.strokeStyle = c; g.lineWidth = 15; g.beginPath(); g.arc(0, 0, 86, Math.PI * 1.02, Math.PI * 1.98); g.stroke(); g.lineWidth = 4; g.beginPath(); g.arc(0, 0, 103, Math.PI * 1.12, Math.PI * 1.88); g.stroke();
  for (const d of [-1, 1]) { g.fillStyle = c; g.beginPath(); g.ellipse(d * 86, 28, 25, 44, d * .1, 0, 7); g.fill(); g.fillStyle = '#04122c'; g.beginPath(); g.ellipse(d * 91, 28, 11, 25, d * .1, 0, 7); g.fill(); }
  g.lineWidth = 5; g.beginPath(); g.moveTo(-86, 70); g.bezierCurveTo(-80, 150, 20, 90, 10, 170); g.bezierCurveTo(4, 210, -40, 200, -60, 230); g.stroke(); g.restore(); }
function jar(g, x, y, s) { // банка паштета
  g.save(); g.translate(x, y); g.scale(s, s); g.rotate(-.06); g.beginPath(); g.moveTo(-122, -128); g.bezierCurveTo(-60, -182, 70, -182, 128, -128); g.bezierCurveTo(150, -20, 128, 110, 70, 172); g.bezierCurveTo(30, 196, -40, 196, -72, 172); g.bezierCurveTo(-132, 110, -146, -20, -122, -128); g.closePath();
  const q = g.createLinearGradient(-130, 0, 130, 0); q.addColorStop(0, '#8fb3b0'); q.addColorStop(.35, '#d9ece6'); q.addColorStop(1, '#8aa9a6'); g.fillStyle = q; g.fill(); g.save(); g.clip(); g.fillStyle = '#a3202c'; g.beginPath(); g.ellipse(0, -186, 190, 82, 0, 0, 7); g.fill();
  g.fillStyle = '#4f8f3e'; for (const [a, b, r, w] of [[-70, 120, 62, 24], [-20, 160, 70, 26], [-96, 60, 40, 15]]) { g.save(); g.translate(a, b); g.rotate(-.7); g.beginPath(); g.ellipse(0, 0, r, w, 0, 0, 7); g.fill(); g.restore(); }
  g.fillStyle = '#7d2b20'; g.beginPath(); g.ellipse(56, 86, 62, 44, -.25, 0, 7); g.fill(); g.fillStyle = '#b9604a'; g.beginPath(); g.ellipse(50, 74, 48, 28, -.25, 0, 7); g.fill(); g.restore();
  g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = '700 40px "Sofia Sans",Arial'; g.fillText('паштет', 0, -122); g.fillStyle = '#a3202c'; g.strokeStyle = '#fff'; g.lineWidth = 8; g.lineJoin = 'round'; g.font = 'italic 800 54px "Sofia Sans",Arial'; g.strokeText('Сельский', 0, -34, 236); g.fillText('Сельский', 0, -34, 236); g.fillStyle = '#5b3a30'; g.font = '600 26px "Sofia Sans",Arial'; g.fillText('с луком', -30, 4); g.restore(); }
function thumb(g, x, y, s) { // большой палец вверх
  g.save(); g.translate(x, y); g.scale(s, s); g.fillStyle = '#c99a78'; g.strokeStyle = '#4a3024'; g.lineWidth = 4; g.lineJoin = 'round'; g.beginPath(); g.moveTo(-38, 20); g.bezierCurveTo(-24, -10, -16, -40, -14, -78); g.bezierCurveTo(-10, -98, 14, -96, 14, -74); g.bezierCurveTo(14, -48, 10, -30, 8, -14); g.lineTo(50, -14); g.quadraticCurveTo(62, 0, 50, 14); g.quadraticCurveTo(60, 30, 46, 42); g.quadraticCurveTo(52, 58, 36, 68); g.quadraticCurveTo(38, 84, 20, 86); g.lineTo(-20, 84); g.lineTo(-38, 72); g.closePath(); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(12, 14); g.lineTo(50, 14); g.moveTo(10, 42); g.lineTo(46, 42); g.moveTo(8, 67); g.lineTo(36, 68); g.stroke(); g.fillStyle = '#1b2233'; g.fillRect(-92, 12, 54, 72); g.restore(); }
const ART = { // «Жека»: чёрные двери, капот и крыша, синий свет экрана
  side(g, b) { g.fillStyle = '#030408'; g.fillRect(b[0], b[1], b[2], b[3]); glow_(g, 760, 300, 420, 'rgba(8,50,150,.55)'); glow_(g, 1010, 190, 330, 'rgba(150,110,80,.22)'); laptop(g, 745, 285, .95); phones(g, 965, 165, .92, '#b9c6d8'); thumb(g, 1150, 215, 1.15); jar(g, 1340, 205, 1.02); },
  h(g) { g.fillStyle = '#01030c'; g.fillRect(0, 0, 1024, 818); glow_(g, 330, 480, 520, 'rgba(6,50,190,.75)'); glow_(g, 660, 360, 420, 'rgba(10,120,220,.55)'); laptop(g, 250, 600, 1.9); phones(g, 640, 340, 1.9, '#38b6ff'); },
  t(g) { g.fillStyle = '#050506'; g.fillRect(0, 0, 1024, 1024); for (const [x, w, a, k] of [[250, 60, .34, .10], [330, 26, .5, .06], [420, 90, .22, -.05], [640, 40, .16, .12], [760, 110, .10, -.08]]) { g.save(); g.transform(1, 0, k, 1, x, 0); const q = g.createLinearGradient(0, 0, w, 0); q.addColorStop(0, 'rgba(170,176,186,0)'); q.addColorStop(.5, `rgba(170,176,186,${a})`); q.addColorStop(1, 'rgba(170,176,186,0)'); g.fillStyle = q; g.fillRect(0, 0, w, 1024); g.restore(); } } };
function garPaint(c, k, sty, img, p) { // холст одного места: рисунок стиля, поверх него фотография
  const [, , w, h, fx, fy] = SLOT[k], g = c.getContext('2d'), side = k === 'l' || k === 'r'; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); if (sty !== 1 && !img) return;
  g.save(); if (img && sty === 1) { g.fillStyle = '#030408'; garShape(g, k, 0); g.fill(); } const b = garShape(g, k, img && p.z && side); g.clip(); // область задана от кормы к носу на обоих бортах, зеркалится только содержимое
  if (fx < 0) { g.translate(b[0] * 2 + b[2], 0); g.scale(-1, 1); } if (fy < 0) { g.translate(0, h); g.scale(1, -1); }
  if (img) { const q = Math.max(b[2] / img.width, b[3] / img.height) * p.s / 100; g.translate(b[0] + b[2] * (.5 + p.x / 100), b[1] + b[3] * (.5 - p.y / 100)); g.rotate(p.a * Math.PI / 180); g.imageSmoothingQuality = 'high'; g.drawImage(img, -img.width * q / 2, -img.height * q / 2, img.width * q, img.height * q); }
  else if (side) ART.side(g, b); else ART[k](g); g.restore();
}
function garPlate(c, sty, txt) { // номер: свой текст или чёрная табличка «Жигули»
  const g = c.getContext('2d'), W = c.width, H = c.height, bl = sty === 1; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = bl ? '#0a0a0b' : '#e8e7e1'; g.fillRect(0, 0, W, H); g.strokeStyle = bl ? '#3c3d40' : '#6d6e6a'; g.lineWidth = 6; g.strokeRect(8, 8, W - 16, H - 16); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = bl ? '#e9ebee' : '#14120f';
  if (txt) { g.font = '800 200px "Sofia Sans Extra Condensed",Arial'; g.fillText(txt, W / 2, H / 2 + 10, W - 90); return; }
  g.save(); g.transform(1, 0, -.28, 1, 30, 0); g.font = 'italic 700 132px "Sofia Sans",Arial'; g.fillText('Жигули', W / 2, H / 2 - 12); g.restore(); g.strokeStyle = '#e9ebee'; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.moveTo(230, 160); g.quadraticCurveTo(480, 186, 800, 150); g.stroke(); }

// ---- На машину ----
function garSet(sty) { // стиль без фотографий, один на все чужие машины
  if (GAR.sets[sty]) return GAR.sets[sty]; const o = {}; for (const k in SLOT) { if (sty !== 1) { o[k] = GAR.blank; continue; } const c = garCv(SLOT[k][2], SLOT[k][3]); garPaint(c, k, sty, null, PH0()); o[k] = garTex(c); }
  if (sty === 1) { const c = garCv(1000, 215); garPlate(c, 1, ''); o.plate = garTex(c); } else o.plate = GAR.plate0; return GAR.sets[sty] = o; }
function garGhost(M, plate, n) { for (const k in SLOT) { const m = M[SLOT[k][1]]; if (!m) continue; m.uniforms.uMap.value = n.sty ? GAR.plain : GAR.base[k]; m.uniforms.uPh.value = garSet(n.sty)[k]; } if (plate) plate.uniforms.uMap.value = garSet(n.sty).plate; if (M.Rim) M.Rim.uniforms.uBase.value.fromArray(RIMS[n.rim][1]); }
function garDo() { // раз в кадр: перерисовать только то, что поменялось
  if (!GAR.dirty.size || !GAR.base) return; const V = VEH[0];
  for (const k of GAR.dirty) { if (k === 'plate') { const u = V.plateM.uniforms.uMap, txt = S.plate.trim(); if (!txt && S.sty !== 1) { u.value = GAR.plate0; continue; } if (!GAR.cv.plate) GAR.cv.plate = garTex(garCv(1000, 215)); garPlate(GAR.cv.plate.image, S.sty, txt); GAR.cv.plate.needsUpdate = true; u.value = GAR.cv.plate; continue; }
    const m = V.M[SLOT[k][1]].uniforms, img = GAR.img[k]; m.uMap.value = S.sty ? GAR.plain : GAR.base[k]; if (S.sty !== 1 && !img) { m.uPh.value = GAR.blank; continue; }
    if (!GAR.cv[k]) GAR.cv[k] = garTex(garCv(SLOT[k][2], SLOT[k][3])); garPaint(GAR.cv[k].image, k, S.sty, img, S.ph[k]); GAR.cv[k].needsUpdate = true; m.uPh.value = GAR.cv[k]; }
  GAR.dirty.clear(); }
function garApply(k) { // что перерисовать после настройки k
  if (k === 'col') { S.clr = ''; save(); } if (!k || k === 'col' || k === 'clr') UC.uTint.value.fromArray(garTint()); if (!k || k === 'rim') VEH[0] && VEH[0].M.Rim.uniforms.uBase.value.fromArray((RIMS[S.rim] || RIMS[0])[1]);
  if (!k || k === 'sty') for (const q of [...Object.keys(SLOT), 'plate']) GAR.dirty.add(q); else if (k === 'plate') GAR.dirty.add('plate'); else if (k.startsWith('ph.')) GAR.dirty.add(k.split('.')[1]); }

// ---- Фотографии: уменьшаются и лежат только в этом браузере ----
function garDb(how, f) { return new Promise((ok, no) => { const go = d => { const t = d.transaction('ph', how), r = f(t.objectStore('ph')); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => no(t.error); }; if (GAR.db) return go(GAR.db); const q = indexedDB.open('semerka-garage', 1); q.onupgradeneeded = () => q.result.createObjectStore('ph'); q.onsuccess = () => go(GAR.db = q.result); q.onerror = q.onblocked = () => no(q.error); }); }
const garImg = b => new Promise((ok, no) => { const u = URL.createObjectURL(b), i = new Image(); i.onload = () => { URL.revokeObjectURL(u); ok(i); }; i.onerror = () => { URL.revokeObjectURL(u); no(Error('image')); }; i.src = u; });
async function garAdd(k, file) {
  let c; try { const i = await garImg(file), q = Math.min(1, PMAX / Math.max(i.naturalWidth, i.naturalHeight)); if (!i.naturalWidth) throw Error('size'); c = garCv(Math.max(1, Math.round(i.naturalWidth * q)), Math.max(1, Math.round(i.naturalHeight * q))); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); } catch (e) { return toast('Этот файл не открылся. Подойдут JPG, PNG и WebP'); }
  GAR.img[k] = c; S.ph[k] = PH0(); save(); garApply('ph.' + k); draw();
  try { const b = await new Promise(r => c.toBlob(r, /png|webp|gif|svg/.test(file.type) ? 'image/png' : 'image/jpeg', .9)); await garDb('readwrite', s => s.put(b, k)); } catch (e) { toast('Фото на машине, но браузер не дал его сохранить: после перезагрузки его не будет'); }
}
function garDel(k) { delete GAR.img[k]; S.ph[k] = PH0(); save(); garApply('ph.' + k); garDb('readwrite', s => s.delete(k)).catch(() => { }); }
async function garLoad() { for (const k in SLOT) try { const b = await garDb('readonly', s => s.get(k)); if (b && !GAR.img[k]) { GAR.img[k] = await garImg(b); garApply('ph.' + k); } } catch (e) { return; } }

// ---- Вкладка ----
function drawGar() {
  if (car.moto) { $('rows').innerHTML = `<p>Гараж работает для семёрки, а вы на мопеде. ${from === 'pause' ? 'Выйдите в меню и смените транспорт.' : ''}</p>${from === 'pause' ? '' : '<button class="big" data-gar="car">Выкатить семёрку</button>'}`; return; }
  const k = GAR.slot, p = 'ph.' + k + '.', has = GAR.img[k], col = ROW(['Цвет кузова', seg('col', TINT.map((t, i) => [i, t[0]]))]).replace(/aria-pressed="true"/, m => S.clr ? 'aria-pressed="false"' : m);
  $('rows').innerHTML = ROW(['Стиль', seg('sty', STYLES.map((s, i) => [i, s]))]) + col + `<div class="row"><label for="gclr">Свой цвет</label><input type="color" id="gclr" value="${HEX.test(S.clr) ? S.clr : '#8a2be2'}"></div>` + ROW(['Диски', seg('rim', RIMS.map((r, i) => [i, r[0]]))])
    + `<div class="row"><label for="gpl">Номер</label><input id="gpl" maxlength="10" autocomplete="off" spellcheck="false" placeholder="${S.sty === 1 ? 'Жигули' : '128-97 ОЕ'}" value="${esc(S.plate)}"></div>`
    + `<div class="row"><span id="gsl">Фото</span><div class="seg" role="group" aria-labelledby="gsl">${Object.entries(SLOT).map(([q, s]) => `<button data-slot="${q}" aria-pressed="${q === k}">${s[0]}${GAR.img[q] ? ' ●' : ''}</button>`).join('')}</div></div>`
    + `<div class="acts gph"><button class="big" data-gar="add">${has ? 'Заменить фото' : 'Выбрать фото'}</button>${has ? '<button class="txt" data-gar="del">Убрать</button>' : ''}${has && (k === 'l' || k === 'r') ? '<button class="txt" data-gar="copy">Такое же на другой борт</button>' : ''}</div><input type="file" id="gf" accept="image/*" hidden>`
    + (has ? (k === 'l' || k === 'r' ? ROW(['Где', seg(p + 'z', [[0, 'На дверях'], [1, 'На весь борт']])]) : '') + [['Размер', rng_(p + 's', 20, 300, ' %')], ['Влево или вправо', rng_(p + 'x', -60, 60, ' %')], ['Ниже или выше', rng_(p + 'y', -60, 60, ' %')], ['Поворот', rng_(p + 'a', -180, 180, '°')]].map(ROW).join('') : '')
    + '<p>Фотографии остаются в этом браузере и никуда не отправляются. В онлайне другие видят ваш стиль, цвет и диски, но не фото и не свой номер.</p><button class="txt" data-gar="zero">Вернуть всё как было</button>';
}
function garClick(b) {
  const d = b.dataset; if (d.slot) { GAR.slot = d.slot; garLook(d.slot); draw(); const q = document.querySelector(`[data-slot="${d.slot}"]`); q && q.focus({ preventScroll: true }); return true; } if (!d.gar) { if (tab === 'gar' && d.k) garLook(d.k.startsWith('ph.') ? GAR.slot : d.k === 'rim' ? 'l' : GAR.view); return false; }
  if (d.gar === 'add') $('gf').click(); else if (d.gar === 'del') { garDel(GAR.slot); draw(); } else if (d.gar === 'car') setVeh(0).then(() => { garSee(); draw(); });
  else if (d.gar === 'copy') { const o = GAR.slot === 'l' ? 'r' : 'l', c = GAR.img[GAR.slot]; GAR.img[o] = c; S.ph[o] = { ...S.ph[GAR.slot] }; save(); garApply('ph.' + o); garDb('readonly', s => s.get(GAR.slot)).then(b => b && garDb('readwrite', s => s.put(b, o))).catch(() => { }); GAR.slot = o; garLook(o); draw(); }
  else if (d.gar === 'zero') { if (Object.keys(GAR.img).length && !confirm('Убрать все фото и вернуть обычную семёрку?')) return true; for (const k in SLOT) garDel(k); S.sty = S.col = S.rim = 0; S.clr = S.plate = ''; save(); garApply(); draw(); } return true;
}
function garLook(v) { GAR.view = v || 'f'; GAR.yaw = GAR.up = 0; }
function garSee() { // вкладка открыта: камера подходит к машине, панель сбоку
  const on = tab === 'gar' && $('panel').classList.contains('on') && !car.moto ? 1 : 0; if (on !== GAR.on) { GAR.on = on; GAR.a = null; G.cut = 1; if (on) garLook(); else if (G.mode === 'pause') cameras(.001); } document.body.classList.toggle('gar', !!on); if (on) { G.seat = 1; $('panel').classList.add('side'); } }
function garCam(dt) {
  const v = VIEWS[GAR.view] || VIEWS.f, k = GAR.a ? 1 - Math.exp(-dt * 5) : 1, a = GAR.a || (GAR.a = [v[0], v[1], v[2]]), low = innerWidth < 700; const dy = v[0] + GAR.yaw - a[0]; a[0] += Math.atan2(Math.sin(dy), Math.cos(dy)) * k; a[1] += (clamp(v[1] + GAR.up, .35, 4.2) - a[1]) * k; const vis = low ? innerWidth / innerHeight * 1.05 : (innerWidth - 420) / innerHeight, wide = .40 * clamp(1.45 / vis, 1, 2.1); a[2] += (v[2] - a[2]) * k; // узкий экран: шире угол, а не дальше камера, иначе её закрывают столбики и сугробы
  const y = view.car.position.y, h = car.h + a[0], s = Math.sin(h), c = Math.cos(h); cam.fov = Math.atan(wide) * 360 / Math.PI; cam.position.set(car.x + s * a[2], y + a[1], car.z + c * a[2]); const q = world.road.find(cam.position.x, cam.position.z, car.s), g = world.road.pos(q.s, q.u).y + .35; if (cam.position.y < g) cam.position.y = g;
  const sh = low ? 0 : a[2] * wide * innerWidth / innerHeight * Math.min(420, innerWidth) / innerWidth; tmp.set(car.x + c * sh, y + (low ? .5 - a[2] * wide * .5 : .7), car.z - s * sh); cam.up.set(0, 1, 0); cam.lookAt(tmp); }
function garInit() {
  GAR.blank = garTex(garCv(2, 2)); const w = garCv(2, 2), g = w.getContext('2d'); g.fillStyle = '#e7e6e1'; g.fillRect(0, 0, 2, 2); GAR.plain = garTex(w); const M = VEH[0].M; GAR.base = {}; for (const k in SLOT) { GAR.base[k] = M[SLOT[k][1]].uniforms.uMap.value; M[SLOT[k][1]].uniforms.uPh.value = GAR.blank; } GAR.plate0 = VEH[0].plateM.uniforms.uMap.value;
  $('gar').onclick = () => { from = 'menu'; tab = 'gar'; showPanel('Гараж', 'Готово'); };
  $('panel').addEventListener('change', e => { if (e.target.id !== 'gf' || !e.target.files[0]) return; garAdd(GAR.slot, e.target.files[0]); });
  $('panel').addEventListener('input', e => { const t = e.target; if (t.id === 'gclr') { S.clr = t.value; save(); garApply('clr'); for (const b of document.querySelectorAll('[data-k="col"]')) b.setAttribute('aria-pressed', 'false'); } else if (t.id === 'gpl') { S.plate = t.value.slice(0, 10); save(); garApply('plate'); if (GAR.view !== 'f') garLook(); } });
  const c = $('c'); c.addEventListener('pointerdown', e => { if (GAR.on) { GAR.drag = [e.clientX, e.clientY]; try { c.setPointerCapture(e.pointerId); } catch (_) { } } });
  c.addEventListener('pointermove', e => { const d = GAR.drag; if (!d || !GAR.on) return; GAR.yaw -= (e.clientX - d[0]) * .008; GAR.up = clamp(GAR.up + (e.clientY - d[1]) * .012, -3, 4); GAR.drag = [e.clientX, e.clientY]; }); for (const n of ['pointerup', 'pointercancel']) c.addEventListener(n, () => GAR.drag = null);
  garLoad();
}
