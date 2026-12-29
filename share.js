// Свои фото на машине видят игроки в комнате. В строке состояния едет только короткий ключ набора фото; сами картинки просит тот, кто оказался рядом,
// и получает их по частям через свой ящик в базе (online/rtc/КОД/КОМУ, тот же, что знакомит голоса), поэтому правила Firebase менять не нужно.
'use strict';
const SH = { key: '', data: '', sig: '', job: 0, no: 0, ids: new WeakMap(), idn: 0, got: new Map(), ask: new Map(), out: [], run: 0, sent: new Map() };
const SHSZ = { l: [1360, 265], r: [1360, 265], h: [560, 447], t: [520, 520] }, SHMAX = 52000, SHPART = 15000, SHN = 24; // размер картинки в сети, предел в байтах на одно место, знаков в одном письме, писем в наборе
const shImgId = i => { if (!SH.ids.has(i)) SH.ids.set(i, ++SH.idn); return SH.ids.get(i); };
const shHash = s => { let a = 0x811c9dc5, b = 0x1b873593; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x85ebca6b) + 1 | 0; } return ((a >>> 0) * 4096 + (b >>> 20)).toString(36).padStart(9, '0').slice(-9); };
const shB64 = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = no; r.readAsDataURL(b); });

// ---------- Свои фото: уменьшить и сложить в одну строку ----------
async function shEncode(c, k) { // чем сложнее фото, тем сильнее сжимаем, пока не влезет
  const [W, H] = SHSZ[k]; let best = null; for (const [q, z] of [[.8, 1], [.62, 1], [.6, .75], [.5, .55], [.4, .4]]) { const s = garCv(Math.round(W * z), Math.round(H * z)), g = s.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, s.width, s.height); best = await new Promise(r => s.toBlob(r, 'image/webp', q)); if (best && best.size <= SHMAX) return shB64(best); } return ''; }
async function shBake() {
  const L = S.phs && S.phq ? Object.keys(SLOT).filter(k => GAR.img[k]) : [], sig = L.length ? JSON.stringify([S.sty, L.map(k => [k, shImgId(GAR.img[k]), S.ph[k]])]) : ''; if (sig === SH.sig || SH.job) return; SH.job = 1; SH.sig = sig;
  try { const o = {}; for (const k of L) { const c = garCv(SLOT[k][2], SLOT[k][3]); garPaint(c, k, S.sty, GAR.img[k], S.ph[k]); const b = await shEncode(c, k); if (b) o[k] = b; } SH.data = Object.keys(o).length ? JSON.stringify(o) : ''; SH.key = SH.data ? shHash(SH.data) : ''; } catch (e) { console.warn('фото не упаковались', e); SH.key = SH.data = ''; } finally { SH.job = 0; }
}
const shPack = mus => SH.key ? (mus ? '' : ';') + ';' + SH.key : '', shParse = q => /^[0-9a-z]{9}$/.test(q || '') ? q : '';

// ---------- Письма: просьба и части ----------
function shMail(id, m) { // true, если письмо про фото
  if (!m || m.t !== 'q' && m.t !== 'p') return false; if (!NET.all.has(id)) return true;
  if (m.t === 'q') { const w = id + SH.key, n = SH.sent.get(w) || { c: 0, t: -1e9 }; if (!SH.key || m.h !== SH.key || !S.phs || n.c >= 4 || performance.now() - n.t < 8000 || SH.out.some(q => q.id === id)) return true; n.c++; n.t = performance.now(); SH.sent.set(w, n); SH.out.push({ id, key: SH.key, data: SH.data }); shRun(); return true; }
  const a = SH.ask.get(id); if (!a || a.key !== m.h || a.done || !Number.isInteger(m.n) || m.n < 1 || m.n > SHN || !Number.isInteger(m.i) || m.i < 0 || m.i >= m.n || typeof m.s !== 'string' || m.s.length > SHPART) return true;
  if (a.n !== m.n) { a.n = m.n; a.p = []; } a.p[m.i] = m.s; a.t = performance.now(); for (let i = 0; i < a.n; i++) if (a.p[i] === undefined) return true; a.done = 1; const s = a.p.join(''); a.p = []; shOpen(a.key, s).catch(e => console.warn('чужое фото не открылось', e)); return true;
}
async function shRun() { // по одному письму за раз, чтобы фото не мешали положению машин
  if (SH.run) return; SH.run = 1; const no = SH.no; try { while (SH.out.length && no === SH.no) { const q = SH.out[0], n = Math.ceil(q.data.length / SHPART); for (let i = 0; i < n && no === SH.no && NET.on && NET.all.has(q.id); i++) { await vcSend(q.id, { t: 'p', h: q.key, i, n, s: q.data.slice(i * SHPART, (i + 1) * SHPART) }); await new Promise(r => setTimeout(r, 120)); } SH.out.shift(); } } catch (e) { SH.out.shift(); console.warn('фото не ушло', e); } finally { SH.run = 0; if (SH.out.length && no === SH.no) shRun(); }
}
async function shOpen(key, s) { // чужим данным не верим: только картинки, только четыре места, размер проверяем
  if (shHash(s) !== key) return; const o = JSON.parse(s), no = SH.no, tex = {}; for (const k in SLOT) { const b = o[k]; if (typeof b !== 'string' || b.length > SHMAX * 1.4) continue; const type = b.startsWith('UklGR') ? 'webp' : b.startsWith('iVBOR') ? 'png' : b.startsWith('/9j/') ? 'jpeg' : ''; if (!type) continue;
    const i = await garImg(new Blob([Uint8Array.from(atob(b), c => c.charCodeAt(0))], { type: 'image/' + type })); if (!(i.naturalWidth > 0 && i.naturalWidth <= 1400 && i.naturalHeight <= 1400)) continue; const c = garCv(i.naturalWidth, i.naturalHeight); c.getContext('2d').drawImage(i, 0, 0); tex[k] = garTex(c); }
  if (no !== SH.no || !Object.keys(tex).length) { for (const k in tex) tex[k].dispose(); return; } SH.got.set(key, tex);
}
const shOf = o => o.n.ph && S.phg && !TALK.hide.has(uidOf(o.id)) ? SH.got.get(o.n.ph) || null : null; // что надеть на чужую машину
function shTick() {
  if (!NET.on) return; if (!GAR.on) shBake(); if (!S.phg || TALK.bad) return; const now = performance.now(); let busy = 0; for (const [id, a] of SH.ask) if (!NET.all.has(id)) SH.ask.delete(id); else if (!a.done && now - a.t < 9000) busy++;
  for (const o of others()) { const key = o.n.ph; if (!key || SH.got.has(key) || !o.v || o.v.kind || TALK.hide.has(uidOf(o.id)) || busy > 1) continue; let a = SH.ask.get(o.id); if (a && a.key === key) { if (a.done || now - a.t < 9000 || a.c >= 4) continue; } else a = null; a = { key, c: a ? a.c + 1 : 1, t: now, n: 0, p: [] }; SH.ask.set(o.id, a); busy++; Promise.resolve(vcSend(o.id, { t: 'q', h: key })).catch(() => { }); }
  for (const [k, tex] of SH.got) { if (SH.got.size <= 14) break; if (others().some(o => o.n.ph === k)) continue; SH.got.delete(k); for (const q in tex) tex[q].dispose(); }
}
setInterval(shTick, 700);
function shLeave() { SH.no++; SH.out.length = 0; SH.ask.clear(); SH.sent.clear(); for (const t of SH.got.values()) for (const k in t) t[k].dispose(); SH.got.clear(); }
function shAsk() { if (S.phq || !Object.keys(GAR.img).length) return; S.phs = confirm('Показывать ваши фото на машине игрокам в комнате? Поменять это можно в гараже.') ? 1 : 0; S.phq = 1; save(); } // раньше фото не покидали браузер, поэтому один раз спрашиваем
