// Свои фото на машине видят игроки в комнате. В строке состояния едет только короткий ключ набора фото; сами картинки просит тот, кто оказался рядом,
// и получает их по частям через свой ящик в базе (online/rtc/КОД/КОМУ, тот же, что знакомит голоса), поэтому правила Firebase менять не нужно.
'use strict';
const SH = { key: '', data: '', sig: '', job: 0, no: 0, ids: new WeakMap(), idn: 0, got: new Map(), ask: new Map(), out: [], run: 0, sent: new Map(), err: 0, said: 0 };
const SHSZ = { l: [1360, 265], r: [1360, 265], h: [560, 447], t: [520, 520] }, SHSZB = { l: [1360, 213], r: [1360, 213], h: [560, 455], t: [480, 570] }, SHMAX = 52000, SHJPG = 44000, SHMSK = 14000, SHPART = 15000, SHN = 24; // размер картинки в сети, пределы в байтах на одно место (WebP, JPEG, маска), знаков в одном письме, писем в наборе
const shImgId = i => { if (!SH.ids.has(i)) SH.ids.set(i, ++SH.idn); return SH.ids.get(i); };
const shHash = s => { let a = 0x811c9dc5, b = 0x1b873593; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x85ebca6b) + 1 | 0; } return ((a >>> 0) * 4096 + (b >>> 20)).toString(36).padStart(9, '0').slice(-9); };
const shB64 = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = no; r.readAsDataURL(b); });

// ---------- Свои фото: уменьшить и сложить в одну строку ----------
const shBlob = (s, type, q) => new Promise(r => s.toBlob(r, type, q));
const shSize = (c, W, H) => { const s = garCv(Math.round(W), Math.round(H)), g = s.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, s.width, s.height); return s; };
async function shEncode(c, k, Z = SHSZ) { // чем сложнее фото, тем сильнее сжимаем, пока не влезет. Ответ: { место: картинка } или null
  const [W, H] = Z[k]; for (const [q, z] of [[.8, 1], [.62, 1], [.6, .75], [.5, .55], [.4, .4], [.3, .3]]) { const b = await shBlob(shSize(c, W * z, H * z), 'image/webp', q); if (b && b.size <= SHMAX) return { [k]: await shB64(b) }; if (!b || b.type !== 'image/webp') break; }
  // Safari на iPhone, iPad и Mac не сжимает в WebP и отдаёт тяжёлый PNG. Там шлём JPEG, а прозрачность отдельной маленькой маской: места lj и lm вместо l
  for (const [q, z] of [[.8, 1], [.62, 1], [.55, .75], [.45, .55], [.4, .4], [.3, .3]]) {
    const s = shSize(c, W * z, H * z), g = s.getContext('2d'), I = g.getImageData(0, 0, s.width, s.height), D = I.data, m = garCv(s.width, s.height), mg = m.getContext('2d'), A = mg.createImageData(s.width, s.height), M = A.data; let hole = 0, n = 1, r = 0, v = 0, b = 0;
    for (let i = 0; i < D.length; i += 4) { const a = D[i + 3]; if (a < 250) hole = 1; if (a > 127) { n++; r += D[i]; v += D[i + 1]; b += D[i + 2]; } M[i] = M[i + 1] = M[i + 2] = a; M[i + 3] = 255; }
    for (let i = 0; i < D.length; i += 4) { if (D[i + 3] < 8) { D[i] = r / n; D[i + 1] = v / n; D[i + 2] = b / n; } D[i + 3] = 255; } g.putImageData(I, 0, 0); mg.putImageData(A, 0, 0);
    const J = await shBlob(s, 'image/jpeg', q); if (!J || J.size > SHJPG) continue; if (!hole) return { [k]: await shB64(J) }; const N = await shBlob(shSize(m, W * z / 2, H * z / 2), 'image/jpeg', .7); if (N && N.size <= SHMSK) return { [k + 'j']: await shB64(J), [k + 'm']: await shB64(N) };
  } return null; }
async function shBake() {
  const K = garKit(), Q = kitS(K), L = S.phs && S.phq && !(RD.on ? RD.own.moto : car.moto) ? Object.keys(K.slot).filter(k => K.img[k]) : [], sig = L.length ? JSON.stringify([K.kind, Q.sty, L.map(k => [k, shImgId(K.img[k]), Q.ph[k]])]) : ''; if (sig === SH.sig || SH.job) return; SH.job = 1; SH.sig = sig; SH.err = 0;
  try { const o = {}; for (const k of L) { const c = garCv(K.slot[k][2], K.slot[k][3]); garPaint(c, k, Q.sty, K.img[k], Q.ph[k], 0, K); const b = await shEncode(c, k, K.kind ? SHSZB : SHSZ); if (b) Object.assign(o, b); else SH.err = 1; } SH.data = Object.keys(o).length ? JSON.stringify(o) : ''; SH.key = SH.data ? shHash(SH.data) : ''; } catch (e) { console.warn('фото не упаковались', e); SH.key = SH.data = ''; SH.err = 1; } finally { SH.job = 0; }
}
const shPack = mus => SH.key ? (mus ? '' : ';') + ';' + SH.key : '', shParse = q => /^[0-9a-z]{9}$/.test(q || '') ? q : '';

// ---------- Письма: просьба и части ----------
function shMail(id, m) { // true, если письмо про фото
  if (!m || m.t !== 'q' && m.t !== 'p') return false; if (!NET.all.has(id)) return true;
  if (m.t === 'q') { const w = id + SH.key, n = SH.sent.get(w) || { c: 0, t: -1e9 }; if (!SH.key || m.h !== SH.key || !S.phs || performance.now() - n.t < (n.c < 5 ? 7000 : 25000) || SH.out.some(q => q.id === id)) return true; n.c++; n.t = performance.now(); SH.sent.set(w, n); SH.out.push({ id, key: SH.key, data: SH.data }); shRun(); return true; }
  const a = SH.ask.get(id); if (!a || a.key !== m.h || a.done || !Number.isInteger(m.n) || m.n < 1 || m.n > SHN || !Number.isInteger(m.i) || m.i < 0 || m.i >= m.n || typeof m.s !== 'string' || m.s.length > SHPART) return true;
  if (a.n !== m.n) { a.n = m.n; a.p = []; } a.p[m.i] = m.s; a.t = performance.now(); for (let i = 0; i < a.n; i++) if (a.p[i] === undefined) return true; a.done = 1; const s = a.p.join(''); a.p = []; shOpen(a.key, s).catch(e => console.warn('чужое фото не открылось', e)).then(ok => { if (!ok) { a.done = 0; a.n = 0; a.bad = (a.bad || 0) + 1; } }); return true; // не открылось: попросим ещё
}
async function shRun() { // по одному письму за раз, чтобы фото не мешали положению машин
  if (SH.run) return; SH.run = 1; const no = SH.no; try { while (SH.out.length && no === SH.no) { const q = SH.out[0], n = Math.ceil(q.data.length / SHPART); for (let i = 0; i < n && no === SH.no && NET.on && NET.all.has(q.id); i++) { await vcSend(q.id, { t: 'p', h: q.key, i, n, s: q.data.slice(i * SHPART, (i + 1) * SHPART) }); if (!document.hidden) await new Promise(r => setTimeout(r, 120)); } if (SH.out[0] === q) SH.out.shift(); } } catch (e) { if (no === SH.no) SH.out.shift(); console.warn('фото не ушло', e); } finally { SH.run = 0; if (SH.out.length) shRun(); /* и просьбы из новой комнаты тоже */ }
}
async function shPic(b) { // одна картинка из письма или null
  if (typeof b !== 'string' || b.length > SHMAX * 1.4) return null; const type = b.startsWith('UklGR') ? 'webp' : b.startsWith('iVBOR') ? 'png' : b.startsWith('/9j/') ? 'jpeg' : ''; if (!type) return null;
  const i = await garImg(new Blob([Uint8Array.from(atob(b), c => c.charCodeAt(0))], { type: 'image/' + type })); return i.naturalWidth > 0 && i.naturalWidth <= 1400 && i.naturalHeight <= 1400 ? i : null; }
async function shOpen(key, s) { // чужим данным не верим: только картинки, только четыре места, размер проверяем
  if (shHash(s) !== key) return false; const o = JSON.parse(s), no = SH.no, tex = {}; for (const k in SLOT) { const i = await shPic(o[k] || o[k + 'j']); if (!i) continue; const c = garCv(i.naturalWidth, i.naturalHeight), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0);
    if (!o[k]) { const q = await shPic(o[k + 'm']); if (!q) continue; const M = shSize(q, c.width, c.height).getContext('2d').getImageData(0, 0, c.width, c.height).data, I = g.getImageData(0, 0, c.width, c.height); for (let j = 0; j < M.length; j += 4) I.data[j + 3] = clamp((M[j] - 14) * 1.13, 0, 255); g.putImageData(I, 0, 0); } tex[k] = garTex(c); }
  if (no !== SH.no || !Object.keys(tex).length) { for (const k in tex) tex[k].dispose(); return no !== SH.no; } SH.got.set(key, tex); return true;
}
const shOf = o => o.n.ph && S.phg && !TALK.hide.has(uidOf(o.id)) ? SH.got.get(o.n.ph) || null : null; // что надеть на чужую машину
function shTick() {
  if (!NET.on) return; if (!GAR.on) shBake(); if (!SH.said && !S.phq && SH.asked && garAny()) { SH.said = 1; toast('Ваши фото видите только вы. Показать их можно в гараже'); } if (!S.phg || TALK.bad) return; const now = performance.now(); let busy = 0; for (const [id, a] of SH.ask) if (!NET.all.has(id)) SH.ask.delete(id); else if (!a.done && now - a.t < 9000) busy++;
  for (const o of others()) { const key = o.n.ph; if (!key || SH.got.has(key) || !o.v || o.v.kind === 1 || TALK.hide.has(uidOf(o.id)) || busy > 1) continue; let a = SH.ask.get(o.id); if (a && a.key === key) { if (a.done || a.bad > 3 || now - a.t < (a.c < 5 ? 9000 : 30000)) continue; } else a = null; a = { key, c: a ? a.c + 1 : 1, t: now, n: a ? a.n : 0, p: a ? a.p : [], bad: a ? a.bad : 0 }; SH.ask.set(o.id, a); busy++; Promise.resolve(vcSend(o.id, { t: 'q', h: key })).catch(() => { }); }
  for (const [k, tex] of SH.got) { if (SH.got.size <= 14) break; if (others().some(o => o.n.ph === k)) continue; SH.got.delete(k); for (const q in tex) tex[q].dispose(); }
}
setInterval(shTick, 700);
function shLeave() { SH.no++; SH.out.length = 0; SH.ask.clear(); SH.sent.clear(); for (const t of SH.got.values()) for (const k in t) t[k].dispose(); SH.got.clear(); }
async function shAsk() { // раньше фото не покидали браузер, поэтому один раз спрашиваем. Сначала ждём, пока фото прочитаются: по ссылке друга в комнату входят раньше
  if (S.phq) return; await Promise.race([GAR.ready, new Promise(r => setTimeout(r, 4000))]); if (S.phq || !garAny()) return;
  const t = performance.now(), yes = confirm('Показывать ваши фото на машине игрокам в комнате? Поменять это можно в гараже.'); SH.asked = 1; if (!yes && performance.now() - t < 80) return; // встроенные браузеры мессенджеров глотают вопрос и сразу отвечают «нет»: это не ответ
  S.phs = yes ? 1 : 0; S.phq = 1; save(); }
function shNote() { // строка в гараже: видят ли другие ваши фото прямо сейчас
  if (!garAny()) return ''; const n = NET.on && TALK.bad ? 'Сервер не пускает фото: в Firebase нужно обновить правила базы (файл database.rules.json).' : !S.phq || !S.phs ? 'Сейчас ваши фото видите только вы.' : SH.err ? 'Одно из фото не получилось подготовить для онлайна. Попробуйте другое.' : ''; return n && `<p class="er" role="status">${n}</p>`; }
