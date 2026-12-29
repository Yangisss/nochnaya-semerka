// Гараж: стиль, цвет, свои фотографии на кузове, диски, номер. Наклейки рисуются на холстах и ложатся поверх краски (uPh в car.js).
'use strict';
const GAR = { on: 0, slot: 'l', img: {}, cv: {}, sets: {}, dirty: new Set(), db: null, a: null, blank: null, yaw: 0, up: 0, zoom: 1, drag: null, pin: null, edit: null };
const STYLES = ['Пламя', 'Жека', 'Чистый'], RIMS = [['Сталь', [.60, .59, .56]], ['Белые', [.80, .80, .78]], ['Чёрные', [.02, .02, .022]], ['Золото', [.62, .36, .07]], ['Красные', [.50, .02, .02]], ['Розовые', [.60, .06, .28]], ['Голубые', [.05, .35, .75]]];
// место: название, материал, размер холста, как повернуть, чтобы фото читалось снаружи; на бортах 1 точка = 2 мм
const SLOT = { l: ['Левый борт', 'SideL', 2050, 400, -1, 1], r: ['Правый борт', 'SideR', 2050, 400, 1, 1], h: ['Капот', 'HoodArt', 1024, 818, 1, 1], t: ['Крыша', 'RoofArt', 1024, 1024, -1, 1] };
const VIEWS = { l: [1.45, 1.15, 4.3], r: [-1.45, 1.15, 4.3], h: [.35, 2.3, 4.6], t: [2.75, 3.1, 4.8], f: [.75, 1.3, 5.4], cf: [.42, .6, 3.6], cr: [2.72, .6, 3.6], b: [2.75, 1.5, 4.9] }; // откуда смотрит камера: поворот, высота, расстояние
const PPM = { l: 500, r: 500, h: 711, t: 853 }; // точек холста на метр кузова
const PH0 = () => ({ s: 100, x: 0, y: 0, a: 0, z: 0, f: 0, b: 0 }), PMAX = 1600; // масштаб, сдвиг, поворот, на весь борт, зеркально, ярче

// ---- Цвет и пакет для онлайна: старые версии игры увидят просто цвет ----
const lin1 = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, HEX = /^#[0-9a-f]{6}$/i;
const hexTint = n => [n >> 16 & 255, n >> 8 & 255, n & 255].map(v => Math.max(.004, lin1(v / 255)));
const garS = () => car && car.kind === 2 ? S.bmw : S, garK = k => car.kind === 2 ? 'bmw.' + k : k; // у бумера свои цвет, диски, развал и номер
const garTint = (q = garS()) => HEX.test(q.clr) ? hexTint(parseInt(q.clr.slice(1), 16)) : (TINT[q.col] || TINT[0])[1];
const garPack = (q = garS()) => (TINT[q.col] ? q.col : 0) + 8 * (q === S && STYLES[S.sty] ? S.sty : 0) + 32 * (RIMS[q.rim] ? q.rim : 0) + (HEX.test(q.clr) ? 256 * (parseInt(q.clr.slice(1), 16) + 1) : 0);
function garUnpack(v) { v = Number.isInteger(v) && v >= 0 && v <= 256 * 16777217 ? v : 0; const c = v % 8, sty = (v / 8 | 0) % 4, rim = (v / 32 | 0) % 8, x = Math.floor(v / 256); return { tint: x ? hexTint(x - 1) : (TINT[c] || TINT[0])[1], sty: STYLES[sty] ? sty : 0, rim: RIMS[rim] ? rim : 0 }; }

// ---- Рисунки ----
const garCv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
function garTex(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.premultiplyAlpha = true; return t; }
function garShape(g, k, all) { // куда ложится картинка; у бортов x от кормы к носу, как если смотреть на правый борт
  const [, , w, h] = SLOT[k]; g.beginPath(); if (k === 'h' || k === 't' || all) { g.rect(0, 0, w, h); return [0, 0, w, h]; }
  g.moveTo(540, 0); g.bezierCurveTo(545, 120, 590, 170, 625, 225); g.bezierCurveTo(650, 270, 665, 330, 668, 400); g.lineTo(1497, 400); g.lineTo(1497, 215); g.bezierCurveTo(1500, 120, 1530, 60, 1590, 32); g.lineTo(1590, 0); g.closePath(); return [540, 0, 1050, 400]; }
const JEKA = { side: 0, h: 0, t: 0 }; // «Жека»: фотографии с картинки автора, грузятся, когда стиль впервые понадобился
function jekaLoad() { if (JEKA.on) return; JEKA.on = 1; for (const [k, f] of [['side', 'side'], ['h', 'hood'], ['t', 'roof']]) { const i = new Image(); i.onload = () => { JEKA[k] = i; for (const q of k === 'side' ? ['l', 'r'] : [k]) { GAR.dirty.add(q); if (GAR.sets[1]) { garPaint(GAR.sets[1][q].image, q, 1, i, PH0()); GAR.sets[1][q].needsUpdate = true; } } if (GAR.on) draw(); }; i.src = `car/jeka_${f}.webp`; } }
const isSide = k => k === 'l' || k === 'r', jekaImg = k => { jekaLoad(); return JEKA[isSide(k) ? 'side' : k] || null; }, garPic = k => GAR.img[k] || (S.sty === 1 ? jekaImg(k) : null); // какая картинка сейчас на этом месте: своя или из стиля
function garBox(k, img, p, b) { // где лежит картинка: центр, размеры, угол. Для «Жеки» масштаб 100 % — двери ровно от арки до арки
  const jk = img === JEKA.side && isSide(k), q0 = jk ? 957 / img.width : Math.max(b[2] / img.width, b[3] / img.height), q = q0 * p.s / 100; return { cx: b[0] + b[2] * (.5 + p.x / 100) + (jk ? k === 'l' ? 46.5 : -46.5 : 0), cy: b[1] + b[3] * (.5 - p.y / 100), w: img.width * q, h: img.height * q, a: p.a * Math.PI / 180, q0 }; }
function garPaint(c, k, sty, img, p, edit) { // холст одного места: чёрный фон стиля, поверх него фотография
  const [, , w, h, fx] = SLOT[k], g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); if (sty !== 1 && !img) return;
  g.save(); if (sty === 1) { g.fillStyle = '#020306'; garShape(g, k, 0); g.fill(); } if (!img) return g.restore();
  g.save(); const b = garShape(g, k, p.z && isSide(k)); g.clip(); const flip = () => { if (fx < 0) { g.translate(b[0] * 2 + b[2], 0); g.scale(-1, 1); } }, B = garBox(k, img, p, b); // область задана от кормы к носу на обоих бортах, зеркалится только содержимое
  flip(); g.translate(B.cx, B.cy); g.rotate(B.a); g.imageSmoothingQuality = 'high'; g.save(); if (p.f) g.scale(-1, 1); g.drawImage(img, -B.w / 2, -B.h / 2, B.w, B.h); if (p.b > 0) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = p.b / 100; g.drawImage(img, -B.w / 2, -B.h / 2, B.w, B.h); } g.restore(); g.restore();
  if (edit) { const m = PPM[k], r = m * .035; flip(); g.translate(B.cx, B.cy); g.rotate(B.a); g.lineWidth = m * .009; g.strokeStyle = '#ff5fa8'; g.setLineDash([m * .04, m * .025]); g.strokeRect(-B.w / 2, -B.h / 2, B.w, B.h); g.setLineDash([]); for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.beginPath(); g.arc(x * B.w / 2, y * B.h / 2, r, 0, 7); g.fillStyle = '#fff'; g.fill(); g.stroke(); } }
  g.restore();
}
function garPlate(c, sty, txt) { // номер: свой текст или чёрная табличка «Жигули»
  const g = c.getContext('2d'), W = c.width, H = c.height, bl = sty === 1; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = bl ? '#0a0a0b' : '#e8e7e1'; g.fillRect(0, 0, W, H); g.strokeStyle = bl ? '#3c3d40' : '#6d6e6a'; g.lineWidth = 6; g.strokeRect(8, 8, W - 16, H - 16); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = bl ? '#e9ebee' : '#14120f';
  if (txt) { g.font = '800 200px "Sofia Sans Extra Condensed",Arial'; g.fillText(txt, W / 2, H / 2 + 10, W - 90); return; }
  g.save(); g.transform(1, 0, -.28, 1, 30, 0); g.font = 'italic 700 132px "Sofia Sans",Arial'; g.fillText('Жигули', W / 2, H / 2 - 12); g.restore(); g.strokeStyle = '#e9ebee'; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.moveTo(230, 160); g.quadraticCurveTo(480, 186, 800, 150); g.stroke(); }

// ---- На машину ----
function garSet(sty) { // стиль без фотографий, один на все чужие машины
  if (GAR.sets[sty]) return GAR.sets[sty]; const o = {}; for (const k in SLOT) { if (sty !== 1) { o[k] = GAR.blank; continue; } const c = garCv(SLOT[k][2], SLOT[k][3]); garPaint(c, k, sty, jekaImg(k), PH0()); o[k] = garTex(c); }
  if (sty === 1) { const c = garCv(1000, 215); garPlate(c, 1, ''); o.plate = garTex(c); } else o.plate = GAR.plate0; return GAR.sets[sty] = o; }
function garGhost(M, plate, n, ph, kind) { // ph: фото этого игрока (share.js)
  if (kind) { M.Rim.uniforms.uBase.value.fromArray(RIMS[n.rim][1]); plate.uniforms.uMap.value = VEH[2].plate0; return; }
  for (const k in SLOT) { const m = M[SLOT[k][1]]; if (!m) continue; m.uniforms.uMap.value = n.sty ? GAR.plain : GAR.base[k]; m.uniforms.uPh.value = ph && ph[k] || garSet(n.sty)[k]; } if (plate) plate.uniforms.uMap.value = n.plate || garSet(n.sty).plate; if (M.Rim) M.Rim.uniforms.uBase.value.fromArray(RIMS[n.rim][1]); }
function garDo() { // раз в кадр: перерисовать только то, что поменялось
  if (!GAR.dirty.size || !GAR.base) return; const V = VEH[0];
  for (const k of GAR.dirty) { if (k === 'plate2') { const V = VEH[2], txt = S.bmw.plate.trim(); if (!V) continue; if (txt) { if (!GAR.cv.plate2) GAR.cv.plate2 = garTex(garCv(1000, 215)); garPlateUa(GAR.cv.plate2.image, txt); GAR.cv.plate2.needsUpdate = true; } V.plateM.uniforms.uMap.value = txt ? GAR.cv.plate2 : V.plate0; continue; }
    if (k === 'plate') { const u = V.plateM.uniforms.uMap, txt = S.plate.trim(); if (!txt && S.sty !== 1) { u.value = GAR.plate0; continue; } if (!GAR.cv.plate) GAR.cv.plate = garTex(garCv(1000, 215)); garPlate(GAR.cv.plate.image, S.sty, txt); GAR.cv.plate.needsUpdate = true; u.value = GAR.cv.plate; continue; }
    const m = V.M[SLOT[k][1]].uniforms, img = garPic(k); m.uMap.value = S.sty ? GAR.plain : GAR.base[k]; if (S.sty !== 1 && !img) { m.uPh.value = GAR.blank; continue; }
    if (!GAR.cv[k]) GAR.cv[k] = garTex(garCv(SLOT[k][2], SLOT[k][3])); garPaint(GAR.cv[k].image, k, S.sty, img, S.ph[k], GAR.on && GAR.edit === k); GAR.cv[k].needsUpdate = true; m.uPh.value = GAR.cv[k]; }
  GAR.dirty.clear(); }
function garApply(k) { // что перерисовать после настройки k
  const q = garS(), V = VEH[car.kind === 2 ? 2 : 0]; if (k && k.startsWith('bmw.')) { k = k.slice(4); if (k === 'plate') GAR.dirty.add('plate2'); } else if (!k) GAR.dirty.add('plate2');
  if (k === 'col') { q.clr = ''; save(); } if (!k || k === 'col' || k === 'clr') UC.uTint.value.fromArray(garTint()); if (!k || k === 'camF' || k === 'camR') V && V.camber(clamp(+q.camF || 0, ...CAMB), clamp(+q.camR || 0, ...CAMB)); if (!k || k === 'rim') V && V.M.Rim.uniforms.uBase.value.fromArray((RIMS[q.rim] || RIMS[0])[1]);
  if (q !== S && k) return; if (!k || k === 'sty') for (const q of [...Object.keys(SLOT), 'plate']) GAR.dirty.add(q); else if (k === 'plate') GAR.dirty.add('plate'); else if (k.startsWith('ph.')) GAR.dirty.add(k.split('.')[1]); }

// ---- Фотографии: уменьшаются и лежат только в этом браузере ----
function garDb(how, f) { return new Promise((ok, no) => { const go = d => { const t = d.transaction('ph', how), r = f(t.objectStore('ph')); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => no(t.error); }; if (GAR.db) return go(GAR.db); const q = indexedDB.open('semerka-garage', 1); q.onupgradeneeded = () => q.result.createObjectStore('ph'); q.onsuccess = () => go(GAR.db = q.result); q.onerror = q.onblocked = () => no(q.error); }); }
const garImg = b => new Promise((ok, no) => { const u = URL.createObjectURL(b), i = new Image(); i.onload = () => { URL.revokeObjectURL(u); ok(i); }; i.onerror = () => { URL.revokeObjectURL(u); no(Error('image')); }; i.src = u; });
async function garAdd(k, file) {
  let c; try { const i = await garImg(file), q = Math.min(1, PMAX / Math.max(i.naturalWidth, i.naturalHeight)); if (!i.naturalWidth) throw Error('size'); c = garCv(Math.max(1, Math.round(i.naturalWidth * q)), Math.max(1, Math.round(i.naturalHeight * q))); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); } catch (e) { return toast('Этот файл не открылся. Подойдут JPG, PNG и WebP'); }
  if (!Object.keys(GAR.img).length) S.phq = 1; GAR.img[k] = c; S.ph[k] = PH0(); save(); garEdit(k); garLook(k, 1); garApply('ph.' + k); draw();
  try { const b = await new Promise(r => c.toBlob(r, /png|webp|gif|svg/.test(file.type) ? 'image/png' : 'image/jpeg', .9)); await garDb('readwrite', s => s.put(b, k)); } catch (e) { toast('Фото на машине, но браузер не дал его сохранить: после перезагрузки его не будет'); }
}
function garDel(k) { delete GAR.img[k]; S.ph[k] = PH0(); save(); garApply('ph.' + k); garDb('readwrite', s => s.delete(k)).catch(() => { }); }
async function garLoad() { for (const k in SLOT) try { const b = await garDb('readonly', s => s.get(k)); if (b && !GAR.img[k]) { GAR.img[k] = await garImg(b); garApply('ph.' + k); } } catch (e) { return; } }

// ---- Вкладка ----
const css = t => '#' + t.map(v => Math.round(255 * Math.min(1, v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055)).toString(16).padStart(2, '0')).join('');
const swatch = (k, L, cur) => L.map(([n, t], i) => `<button class="sw" data-k="${k}" data-v="${i}" aria-pressed="${cur === i}" aria-label="${n}" title="${n}"><i style="background:${css(t)}"></i></button>`).join('');
const TOOL = { fill: 'Заполнить', fit: 'Целиком', mid: 'По центру', flip: 'Отразить', rot: 'На 90°', zero: 'Сбросить' };
function drawGar() {
  if (car.kind === 2) return drawGarBmw(); if (car.moto) { $('rows').innerHTML = `<p>Гараж работает для машин, а вы на мопеде. ${from === 'pause' ? 'Выйдите в меню и смените транспорт.' : ''}</p>${from === 'pause' ? '' : '<button class="big" data-gar="car">Выкатить семёрку</button>'}`; return; }
  const k = GAR.slot, p = 'ph.' + k + '.', own = GAR.img[k], has = garPic(k), touch = matchMedia('(pointer:coarse)').matches;
  $('rows').innerHTML = `<div class="sty" role="group" aria-label="Стиль">${STYLES.map((s, i) => `<button data-k="sty" data-v="${i}" aria-pressed="${S.sty === i}"><i class="st${i}"></i>${s}</button>`).join('')}</div>`
    + `<h3 id="gsl">Фото на кузове</h3><div class="slots" role="group" aria-labelledby="gsl">${Object.entries(SLOT).map(([q, s]) => `<button data-slot="${q}" aria-pressed="${q === k}">${s[0]}${GAR.img[q] ? '<b>своё</b>' : S.sty === 1 ? '<b>стиль</b>' : ''}</button>`).join('')}</div>`
    + `<div class="acts gph"><button class="big" data-gar="add">${own ? 'Заменить фото' : has ? 'Поставить своё' : 'Выбрать фото'}</button>${own ? '<button class="txt" data-gar="del">Убрать</button>' : ''}${own && isSide(k) ? '<button class="txt" data-gar="copy">На другой борт</button>' : ''}</div><input type="file" id="gf" accept="image/*" hidden>`
    + (has ? `<p class="hint">${touch ? 'Двигайте фото пальцем прямо на машине. Двумя пальцами меняется размер и поворот.' : 'Тяните фото мышью прямо на машине. Колёсико меняет размер, <kbd>Shift</kbd> и колёсико поворачивают. Если видны углы с белыми точками, можно тянуть и за них.'}</p>`
      + [['Размер', rng_(p + 's', 10, 400, ' %')], ['Влево или вправо', rng_(p + 'x', -100, 100, ' %', .5)], ['Ниже или выше', rng_(p + 'y', -100, 100, ' %', .5)], ['Поворот', rng_(p + 'a', -180, 180, '°')], ['Ярче', rng_(p + 'b', 0, 100, ' %')]].map(ROW).join('')
      + `<div class="tools">${Object.entries(TOOL).map(([q, n]) => `<button data-tool="${q}">${n}</button>`).join('')}</div>` + (isSide(k) ? ROW(['Где', seg(p + 'z', [[0, 'На дверях'], [1, 'На весь борт']])]) : '') : '')
    + garBody(S, S.sty === 1 ? 'Жигули' : '128-97 ОЕ')
    + '<h3>Фото в онлайне</h3>' + (S.phq || !Object.keys(GAR.img).length ? ROW(['Мои фото видят другие', seg('phs', YN)]) : '<button class="big" data-k="phs" data-v="1">Показывать мои фото другим</button>') + shNote() + ROW(['Видеть чужие фото', seg('phg', YN)])
    + '<p>В онлайне игроки в вашей комнате видят стиль, цвет, диски, развал и ваши фото на машине. Номер видите только вы. Фото хранятся в этом браузере, а другим уходят уменьшенными и в базе не остаются.</p><button class="txt" data-gar="zero">Вернуть всё как было</button>';
}
function garBody(q, ph) { // цвет, диски, развал и номер: одинаково для обеих машин
  const hex = HEX.test(q.clr); return `<h3>Кузов и колёса</h3><div class="row"><span id="gcl">Цвет</span><div class="sws" role="group" aria-labelledby="gcl">${swatch(garK('col'), TINT, hex ? -1 : q.col)}<label class="sw own" title="Свой цвет"><input type="color" id="gclr" aria-label="Свой цвет" value="${hex ? q.clr : '#8a2be2'}"></label></div></div>`
    + `<div class="row"><span id="grm">Диски</span><div class="sws" role="group" aria-labelledby="grm">${swatch(garK('rim'), RIMS, q.rim)}</div></div>`
    + [['Развал спереди', rng_(garK('camF'), ...CAMB, '°', .5)], ['Развал сзади', rng_(garK('camR'), ...CAMB, '°', .5)]].map(ROW).join('')
    + `<div class="row"><label for="gpl">Номер</label><input id="gpl" maxlength="10" autocomplete="off" spellcheck="false" placeholder="${ph}" value="${esc(q.plate)}"></div>`; }
function drawGarBmw() { $('rows').innerHTML = garBody(S.bmw, 'FLY 464') + `<h3>Багажник</h3><button class="big" data-gar="trunk">${VEH[2].trunk ? 'Закрыть багажник' : 'Открыть багажник'}</button>` + '<p>В онлайне другие видят цвет, диски и развал бумера. Номер видите только вы. Стили и фото на кузове есть только у семёрки.</p><button class="txt" data-gar="zero">Вернуть всё как было</button>'; }
function garTool(t) {
  const k = GAR.slot, img = garPic(k), p = S.ph[k]; if (!img) return; const b = garShape(document.createElement('canvas').getContext('2d'), k, p.z && isSide(k)), B = garBox(k, img, PH0(), b), rot = Math.abs(p.a) % 180 > 45 && Math.abs(p.a) % 180 < 135, w = rot ? B.h : B.w, h = rot ? B.w : B.h;
  if (t === 'fill' || t === 'fit') Object.assign(p, { s: clamp(Math.round(100 * Math[t === 'fill' ? 'max' : 'min'](b[2] / w, b[3] / h)), 10, 400), x: 0, y: 0 }); else if (t === 'mid') p.x = p.y = 0; else if (t === 'flip') p.f = p.f ? 0 : 1; else if (t === 'rot') p.a = p.a + 90 > 180 ? p.a - 270 : p.a + 90; else S.ph[k] = { ...PH0(), z: p.z }; save(); garEdit(k); garLook(k, 1); garApply('ph.' + k); garSync(); }
function garClick(b) {
  const d = b.dataset; if (d.slot) { garSlot(d.slot); const q = document.querySelector(`[data-slot="${d.slot}"]`); q && q.focus({ preventScroll: true }); return true; } if (d.tool) { garTool(d.tool); return true; } if (!d.gar) { if (tab === 'gar' && d.k) { if (d.k.startsWith('ph.')) garEdit(GAR.slot); garLook(d.k.startsWith('ph.') ? GAR.slot : /rim$/.test(d.k) ? 'l' : GAR.view, 1); } return false; }
  if (d.gar === 'trunk') { VEH[2].trunk ^= 1; garLook('b'); draw(); } else if (d.gar === 'zero' && car.kind === 2) { S.bmw = { ...DEF.bmw }; save(); garApply(); draw(); }
  else if (d.gar === 'add') $('gf').click(); else if (d.gar === 'del') { garDel(GAR.slot); draw(); } else if (d.gar === 'car') setVeh(0).then(() => { garSee(); draw(); });
  else if (d.gar === 'copy') { const o = GAR.slot === 'l' ? 'r' : 'l', c = GAR.img[GAR.slot]; GAR.img[o] = c; S.ph[o] = { ...S.ph[GAR.slot] }; save(); garApply('ph.' + o); garDb('readonly', s => s.get(GAR.slot)).then(b => b && garDb('readwrite', s => s.put(b, o))).catch(() => { }); garSlot(o); }
  else if (d.gar === 'zero') { if (Object.keys(GAR.img).length && !confirm('Убрать все фото и вернуть обычную семёрку?')) return true; for (const k in SLOT) garDel(k); S.sty = S.col = S.rim = S.camF = S.camR = 0; S.clr = S.plate = ''; save(); garApply(); draw(); } return true;
}
function garSlot(k) { GAR.slot = k; garLook(k); if (garPic(k)) garEdit(k); draw(); }
function garEdit(k) { const was = GAR.edit; GAR.edit = k; clearTimeout(GAR.et); if (k) GAR.et = setTimeout(() => garEdit(null), 2600); for (const q of [was, k]) if (q) GAR.dirty.add(q); } // рамка с точками видна, пока фото правят
function garSync() { const k = GAR.slot, p = S.ph[k]; for (const q of ['s', 'x', 'y', 'a', 'b']) { const e = document.querySelector(`input[data-k="ph.${k}.${q}"]`); if (e) { e.value = p[q]; rngShow(e); } } }

// ---- Фото двигают прямо на машине ----
const gRay = new THREE.Raycaster(), gPl = new THREE.Plane(), gN = new THREE.Vector2(), gP = new THREE.Vector3(), gN3 = new THREE.Vector3();
function garRay(e) { gRay.setFromCamera(gN.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), cam); return gRay; }
function garUV(k, q) { const [, , w, h, fx] = SLOT[k], b = garShape(GAR.g0 || (GAR.g0 = garCv(2, 2).getContext('2d')), k, S.ph[k].z && isSide(k)), [u, v] = isSide(k) ? [(q.z + 2.2) / 4.1, (q.y - .15) / .8] : k === 'h' ? [(q.x + .72) / 1.44, 1 - (q.z - .75) / 1.15] : [(q.x + .6) / 1.2, (q.z + .75) / 1.25], X = u * w; return [fx < 0 ? b[0] * 2 + b[2] - X : X, (1 - v) * h, b]; } // точка кузова -> точка картинки
function garHit(e) { // на какое место кузова показывает мышь
  const V = VEH[0]; if (!GAR.mesh) GAR.mesh = Object.keys(SLOT).map(k => { const o = V.body.children.find(q => q.isMesh && q.material === V.M[SLOT[k][1]]); o.userData.slot = k; return o; }); const r = garRay(e).intersectObjects(GAR.mesh, false)[0]; return r ? { k: r.object.userData.slot, p: r.point } : null; }
const GPLANE = { l: [1, 0, 0, .8], r: [-1, 0, 0, .8], h: [0, 1, 0, .93], t: [0, 1, 0, 1.4] }; // примерная плоскость каждого места в осях кузова
function garAim(e) { // куда попали на выбранном месте: по самому кузову, а над стеклом, колесом или щелью — по его плоскости
  if (car.kind) return null; // фото только у семёрки
  const k = GAR.slot, h = garHit(e); if (h && h.k !== k) return { k: h.k }; const body = VEH[0].body, [a, b, c, d] = GPLANE[k], n = gN3.set(a, b, c), o = body.worldToLocal(gP.copy(cam.position)); if (o.dot(n) < d + .15) return null; // место отвёрнуто от камеры
  let w = h && h.p; if (!w) { gPl.setFromNormalAndCoplanarPoint(n.clone().transformDirection(body.matrixWorld), body.localToWorld(gP.set(a * d, b * d, c * d))); w = garRay(e).ray.intersectPlane(gPl, gP); if (!w) return null; w = w.clone(); } const q = garUV(k, body.worldToLocal(w.clone())), on = garPic(k) && garOn(k, q[0], q[1]), B = q[2], m = PPM[k] * .12;
  const over = q[0] > B[0] - m && q[0] < B[0] + B[2] + m && q[1] > B[1] - m && q[1] < B[1] + B[3] + m; return h || over || on && on.corner ? { k, p: w, x: q[0], y: q[1], corner: on && on.corner, B: on && on.B, pic: !!on } : null; }
function garOn(k, x, y) { const img = garPic(k); if (!img) return null; const b = garUV(k, gP.set(0, 0, 0))[2], B = garBox(k, img, S.ph[k], b), c = Math.cos(-B.a), s = Math.sin(-B.a), dx = x - B.cx, dy = y - B.cy, lx = dx * c - dy * s, ly = dx * s + dy * c, r = PPM[k] * .10; return { B, corner: GAR.edit === k && [[-1, -1], [1, -1], [1, 1], [-1, 1]].some(q => Math.hypot(lx - q[0] * B.w / 2, ly - q[1] * B.h / 2) < r) }; }
function garDrag(e) { const d = GAR.drag, body = VEH[0].body; if (!garRay(e).ray.intersectPlane(gPl, gP)) return null; return garUV(d.k, body.worldToLocal(gP)); }
const deg = a => { a = Math.round(((a + 180) % 360 + 360) % 360 - 180); const q = Math.round(a / 90) * 90; return Math.abs(a - q) <= 3 ? q === -180 ? 180 : q : a; }; // у прямых углов прилипает
function garPut(k, o) { const p = S.ph[k]; if ('s' in o) p.s = clamp(Math.round(o.s), 10, 400); for (const q of ['x', 'y']) if (q in o) { const v = clamp(Math.round(o[q] * 2) / 2, -100, 100); p[q] = Math.abs(v) < 1.5 ? 0 : v; } if ('a' in o) p.a = deg(o.a); garEdit(k); garApply('ph.' + k); garSync(); clearTimeout(GAR.sv); GAR.sv = setTimeout(save, 300); }
const gPt = new Map();
function garDown(e) {
  if (!GAR.on) return; gPt.set(e.pointerId, [e.clientX, e.clientY]); try { $('c').setPointerCapture(e.pointerId); } catch (_) { }
  if (gPt.size === 2) { const [a, b] = [...gPt.values()], k = GAR.drag && GAR.drag.k, p = k && S.ph[k]; GAR.pin = { k, d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, a: Math.atan2(b[1] - a[1], b[0] - a[0]), s: p && p.s, r: p && p.a, z: GAR.zoom }; return; }
  const h = garAim(e); GAR.drag = { at: [e.clientX, e.clientY], mv: 0, tap: h && h.k }; if (!h || !h.pic) return; const [a, b, c] = GPLANE[h.k]; // плоскость проходит через место, за которое взялись: фото идёт точно за пальцем
  gPl.setFromNormalAndCoplanarPoint(gN3.set(a, b, c).transformDirection(VEH[0].body.matrixWorld), h.p); Object.assign(GAR.drag, { k: h.k, corner: h.corner, B: h.B, x: h.x, y: h.y, p: { ...S.ph[h.k] } }); garEdit(h.k); $('c').style.cursor = h.corner ? 'nwse-resize' : 'move';
}
function garMove(e) {
  if (!GAR.on) return; const D = GAR.drag; if (gPt.has(e.pointerId)) gPt.set(e.pointerId, [e.clientX, e.clientY]);
  if (GAR.pin && gPt.size === 2) { const P = GAR.pin, [a, b] = [...gPt.values()], m = Math.hypot(a[0] - b[0], a[1] - b[1]) / P.d; if (P.k) { const t = (Math.atan2(b[1] - a[1], b[0] - a[0]) - P.a) * 180 / Math.PI; garPut(P.k, { s: P.s * m, a: P.r + t }); } else GAR.zoom = clamp(P.z / m, .55, 1.7); return; }
  if (!D) { if (e.pointerType === 'mouse' && !e.buttons) { const h = garAim(e); $('c').style.cursor = !h ? '' : h.k !== GAR.slot ? 'pointer' : h.corner ? 'nwse-resize' : h.pic ? 'move' : ''; } return; }
  if (GAR.pin) return; const dx = e.clientX - D.at[0], dy = e.clientY - D.at[1]; D.mv += Math.abs(dx) + Math.abs(dy); D.at = [e.clientX, e.clientY]; if (!D.k) { GAR.yaw -= dx * .008; GAR.up = clamp(GAR.up + dy * .012, -3, 4); return; }
  const q = garDrag(e); if (!q) return; if (D.corner) { const B = D.B, a0 = Math.atan2(D.y - B.cy, D.x - B.cx), a1 = Math.atan2(q[1] - B.cy, q[0] - B.cx); garPut(D.k, { s: D.p.s * Math.hypot(q[0] - B.cx, q[1] - B.cy) / (Math.hypot(D.x - B.cx, D.y - B.cy) || 1), a: D.p.a + (a1 - a0) * 180 / Math.PI }); }
  else garPut(D.k, { x: D.p.x + (q[0] - D.x) / q[2][2] * 100, y: D.p.y - (q[1] - D.y) / q[2][3] * 100 });
}
function garUp(e) { gPt.delete(e.pointerId); if (gPt.size) return; const D = GAR.drag, was = GAR.pin; GAR.drag = GAR.pin = null; $('c').style.cursor = ''; if (GAR.on && D && !was && D.mv < 6 && D.tap && D.tap !== GAR.slot) garSlot(D.tap); } // щелчок по кузову выбирает место
function garWheel(e) { if (!GAR.on) return; const d = clamp((e.deltaMode ? 40 : 1) * (e.deltaY || e.deltaX), -120, 120), h = garAim(e), k = GAR.slot; if (h && h.k === k && h.pic) { const p = S.ph[k]; if (e.shiftKey) garPut(k, { a: p.a - Math.sign(d) * 5 }); else { const s = p.s * Math.exp(-d * .0012); garPut(k, { s: Math.abs(s - p.s) < 1 ? p.s - Math.sign(d) : s }); } } else GAR.zoom = clamp(GAR.zoom * Math.exp(d * .0011), .55, 1.7); }
function garLook(v, keep) { v = v || 'f'; if (keep && v === GAR.view) return; GAR.view = v; GAR.yaw = GAR.up = 0; GAR.zoom = 1; }
function garSee() { // вкладка открыта: камера подходит к машине, панель сбоку
  const on = tab === 'gar' && $('panel').classList.contains('on') && !car.moto ? 1 : 0; if (on !== GAR.on) { GAR.on = on; GAR.a = null; G.cut = 1; if (on) garLook(); else garEdit(null); if (!on && G.mode === 'pause') cameras(.001); } document.body.classList.toggle('gar', !!on); if (on) { G.seat = 1; $('panel').classList.add('side'); } }
function garCam(dt) {
  const v = VIEWS[GAR.view] || VIEWS.f, k = GAR.a ? 1 - Math.exp(-dt * 5) : 1, a = GAR.a || (GAR.a = [v[0], v[1], v[2]]), low = innerWidth < 700; const dy = v[0] + GAR.yaw - a[0]; a[0] += Math.atan2(Math.sin(dy), Math.cos(dy)) * k; a[1] += (clamp(v[1] + GAR.up, .35, 4.2) - a[1]) * k; const vis = low ? innerWidth / innerHeight * 1.05 : (innerWidth - G.pw) / innerHeight, wide = .40 * clamp(1.45 / vis, 1, 2.1); a[2] += (v[2] * GAR.zoom * (car.kind ? 1.12 : 1) - a[2]) * k; // узкий экран: шире угол, а не дальше камера, иначе её закрывают столбики и сугробы
  const y = view.car.position.y, h = car.h + a[0], s = Math.sin(h), c = Math.cos(h); cam.fov = Math.atan(wide) * 360 / Math.PI; cam.position.set(car.x + s * a[2], y + a[1], car.z + c * a[2]); const q = world.road.find(cam.position.x, cam.position.z, car.s), g = world.road.pos(q.s, q.u).y + .35; if (cam.position.y < g) cam.position.y = g;
  tmp.set(car.x, y + (low ? .5 - a[2] * wide * .5 : .7), car.z); /* вбок от панели картинку сдвигает panX в game.js */ cam.up.set(0, 1, 0); cam.lookAt(tmp); }
function garInit() {
  GAR.blank = garTex(garCv(2, 2)); const w = garCv(2, 2), g = w.getContext('2d'); g.fillStyle = '#e7e6e1'; g.fillRect(0, 0, 2, 2); GAR.plain = garTex(w); const M = VEH[0].M; GAR.base = {}; for (const k in SLOT) { GAR.base[k] = M[SLOT[k][1]].uniforms.uMap.value; M[SLOT[k][1]].uniforms.uPh.value = GAR.blank; } GAR.plate0 = VEH[0].plateM.uniforms.uMap.value;
  $('gar').onclick = () => { from = 'menu'; tab = 'gar'; showPanel('Гараж', 'Готово'); };
  $('panel').addEventListener('change', e => { if (e.target.id !== 'gf' || !e.target.files[0]) return; garAdd(GAR.slot, e.target.files[0]); });
  $('panel').addEventListener('input', e => { const t = e.target; if (t.id === 'gclr') { garS().clr = t.value; save(); garApply(garK('clr')); for (const b of document.querySelectorAll('[data-k$="col"]')) b.setAttribute('aria-pressed', 'false'); } else if (/cam[FR]$/.test(t.dataset.k)) garLook(/F$/.test(t.dataset.k) ? 'cf' : 'cr', 1); else if (t.id === 'gpl') { garS().plate = t.value.slice(0, 10); save(); garApply(garK('plate')); if (GAR.view !== 'f') garLook(); } });
  const c = $('c'); c.addEventListener('pointerdown', garDown); c.addEventListener('pointermove', garMove); for (const n of ['pointerup', 'pointercancel']) c.addEventListener(n, garUp); c.addEventListener('wheel', garWheel, { passive: true });
  GAR.ready = garLoad();
}
