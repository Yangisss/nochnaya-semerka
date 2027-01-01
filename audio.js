// Звук собран из записей (snd/pack*.js, нарезаны в blender/sound.py): мотор — кольца на разных оборотах, дорога, занос, снег, стуки. Синтезируются только мелодии магнитолы.
'use strict';
const PK = {}; let RPMS = [], ENG = [], INSIDE = false; // INSIDE: запись сделана из салона, глушить её ещё раз не нужно
function loadSounds() {
  const P = window.SND || {}; for (const n in P) { const p = P[n], raw = atob(p.d), L = raw.length / 2 / p.ch, ch = Array.from({ length: p.ch }, () => new Float32Array(L)); for (let i = 0, o = 0; i < L; i++) for (let k = 0; k < p.ch; k++, o += 2) { let v = raw.charCodeAt(o) | raw.charCodeAt(o + 1) << 8; if (v > 32767) v -= 65536; ch[k][i] = v / 32000 * p.pk; } PK[n] = { sr: p.sr, ch, rpm: p.rpm }; p.d = ''; }
  ENG = Object.values(PK).filter(p => p.rpm).sort((a, b) => a.rpm - b.rpm); RPMS = ENG.map(p => p.rpm); INSIDE = !!PK.slip; window.SND = null;
}
class Sound {
  constructor() { this.on = false; this.st = 0; this.bars = new Float32Array(12); this.tk = 0; }
  start() {
    if (!ENG.length) return; if (this.on) { if (this.c.state !== 'running') this.c.resume().catch(() => {}); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return; const c = this.c = new C({ latencyHint: 'interactive' }); this.on = true; c.resume().catch(() => {});
    const G = (v, to) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; }, F = (t, f, q, to, db) => { const b = c.createBiquadFilter(); b.type = t; b.frequency.value = f; b.Q.value = q; if (db !== undefined) b.gain.value = db; b.connect(to); return b; };
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -9; lim.ratio.value = 6; lim.attack.value = .004; lim.release.value = .16; lim.connect(c.destination); this.master = G(0, lim);
    // салон: глушит верх, гудит низом, даёт короткое эхо от стёкол
    this.cab = F('lowpass', 2600, .3, this.master); this.body = F('peaking', 460, .7, this.cab, 6); this.boom = F('peaking', 165, .8, this.body, 1); const room = c.createConvolver(), ir = c.createBuffer(2, c.sampleRate * .11 | 0, c.sampleRate); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); let z = 0; for (let i = 0; i < d.length; i++) { z += ((Math.random() * 2 - 1) - z) * .45; d[i] = z * Math.exp(-i / c.sampleRate * 42); } } room.buffer = ir; this.wet = G(.30, this.cab); room.connect(this.wet); this.in = G(.8, this.boom); this.in.connect(room);
    // мотор
    this.engG = G(0, this.in); this.engF = F('lowpass', 3000, .4, this.engG); this.eng = [];
    // дорога, снег, занос, ветер: стереозаписи
    this.B = {}; for (const n in PK) if (!PK[n].rpm) this.B[n] = this.buf(n);
    for (const p of ENG) { const b = c.createBuffer(1, p.ch[0].length, p.sr); b.copyToChannel(p.ch[0], 0); const s = c.createBufferSource(), g = G(0, this.engF); s.buffer = b; s.loop = true; s.connect(g); s.start(0, Math.random() * b.duration); this.eng.push({ p: p.rpm, s, g }); }
    this.nb = this.B.road; this.cr = this.B.snow || this.B.road; const slip = this.B.slip || this.B.road;
    const loop = (b, to, rate = 1) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.playbackRate.value = rate; s.connect(to); s.start(0, Math.random() * b.duration); return s; };
    this.rumG = G(0, this.in); this.rum = loop(this.B.rumble, F('lowpass', 260, .6, this.rumG), .8); this.rollG = G(0, this.in); loop(this.nb, this.rollF = F('lowpass', 900, .4, this.rollG));
    this.cruG = G(0, this.in); this.cru = loop(this.cr, this.cruG); this.slipG = G(0, this.in); this.slp = loop(slip, this.slipG); this.slipR = G(0, this.in); loop(this.cr, F('lowpass', 1400, .5, this.slipR), .62);
    this.windG = G(0, this.master); loop(this.nb, this.windF = F('bandpass', 500, .4, this.windG), .7); this.windL = c.createOscillator(); this.windL.frequency.value = .23; this.windL.connect(G(.18, this.windA = G(1, this.windG).gain)); this.windL.start();
    // магнитола: свой динамик с узкой полосой
    this.an = c.createAnalyser(); this.an.fftSize = 128; this.fd = new Uint8Array(64); this.radB = G(0, lim); this.an.connect(this.radB); this.radG = G(0, this.an); this.mus = F('highpass', 70, .5, F('peaking', 1800, .7, this.radG)); this.dly = c.createDelay(1); this.dly.delayTime.value = .32; const fb = G(.32, this.dly); this.dly.connect(fb); this.dly.connect(this.mus); this.send = G(.35, this.dly);
  }
  buf(n) { const p = PK[n] || PK.road, b = this.c.createBuffer(p.ch.length, p.ch[0].length, p.sr); p.ch.forEach((d, k) => b.copyToChannel(d, k)); return b; }
  shot(n, v, rate = 1, delay = 0, to = this.in) { if (!this.on || !this.B[n]) return false; const t = this.c.currentTime + delay, s = this.c.createBufferSource(), g = this.c.createGain(); s.buffer = this.B[n]; s.playbackRate.value = rate * (.96 + Math.random() * .08); g.gain.value = v; s.connect(g); g.connect(to); s.start(t); return true; }
  // короткие стуки: f — срез, d — длительность
  knock(v, f, d, tone = 0, to = this.in, delay = 0) { tone = 0; if (!this.on || v < .004) return; const t = this.c.currentTime + delay, s = this.c.createBufferSource(), q = this.c.createBiquadFilter(); s.buffer = this.nb; q.type = 'lowpass'; q.frequency.value = f; s.connect(q); this.env(q, t, .002, d, v).connect(to); s.start(t, Math.random() * 2.5); s.stop(t + d + .06); if (tone) this.osc('sine', tone, t, .002, d, v * .8, to, tone * .55); }
  crunch(v) { if (!this.on || v < .004) return; const c = this.c, t = c.currentTime, s = c.createBufferSource(); s.buffer = this.cr; s.playbackRate.value = .9 + Math.random() * .35; this.env(s, t, .015, .20, v * 1.6).connect(this.in); s.start(t, Math.random() * Math.max(0, this.cr.duration - .4)); s.stop(t + .3); } // шаг по снегу
  gear(v = 1) { if (this.shot('gear', .34 * v) && this.shot('gear2', .22 * v, 1, .13)) return; this.knock(.20 * v, 520, .07, 120); this.knock(.10 * v, 1900, .02, 0, this.in, .015); this.knock(.13 * v, 400, .08, 85, this.in, .13); }
  ratchet() { if (this.shot('lever', .8)) return; for (let i = 0; i < 4; i++) this.knock(.10, 3200, .014, 0, this.in, i * .032); }
  starter() { this.shot('knock', .5, .8); }
  swish(v) { if (!this.on) return; const t = this.c.currentTime, s = this.c.createBufferSource(), q = this.c.createBiquadFilter(), g = this.c.createGain(); s.buffer = this.nb; q.type = 'bandpass'; q.Q.value = .8; q.frequency.setValueAtTime(500, t); q.frequency.linearRampToValueAtTime(1100, t + .25); q.frequency.linearRampToValueAtTime(600, t + .5); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .16); g.gain.linearRampToValueAtTime(0, t + .5); s.connect(q); q.connect(g); g.connect(this.in); s.start(t, Math.random() * 2); s.stop(t + .55); }
  env(node, t, a, d, v) { const g = this.c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0008, t + a + d); node.connect(g); return g; }
  osc(type, f, t, a, d, v, to = this.mus, f2) { const o = this.c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d * .6); const g = this.env(o, t, a, d, v); g.connect(to); o.start(t); o.stop(t + a + d + .05); return g; }
  thump(v) { if (!this.on) return; if (this.shot('knock', v * 1.5, .72)) { this.knock(v * .6, 900, .3); return; } const t = this.c.currentTime; this.osc('sine', 90, t, .004, .25, v, this.cab, 38); this.knock(v * .9, 900, .3); this.knock(v * .5, 3500, .45, 0, this.in, .03); }
  // удар железом: глухой стук, хруст и звон; v — сила 0..1
  crash(v) { if (!this.on) return; const t = this.c.currentTime; this.shot('knock', .6 + v * 1.4, .62); this.shot('knock', .3 + v * .8, .9, .05); this.knock(.9 * v, 520, .34); this.knock(.55 * v, 2600, .20, 0, this.in, .012); this.knock(.32 * v, 6500, .32, 0, this.in, .05); this.osc('sine', 78, t, .003, .30, .8 * v, this.in, 34); for (const [f, a, d] of [[412, .055, .22], [733, .045, .30], [1187, .030, .26], [2210, .018, .20]]) this.osc('triangle', f * (.94 + Math.random() * .12), t + .008, .002, d * (.6 + v * .7), a * v, this.in); }
  // лёгкий предмет: пластик или жесть
  tock(v, f = 340) { if (!this.on) return; const t = this.c.currentTime; this.knock(.55 * v, 1500, .07); this.osc('triangle', f, t, .002, .09, .20 * v, this.in, f * .6); this.shot('knock', .35 * v, 1.5); }
  // снег: мягкий тяжёлый удар и шорох осыпающихся комьев
  whump(v) { if (!this.on) return; const t = this.c.currentTime; this.osc('sine', 66, t, .006, .30, .75 * v, this.in, 30); this.knock(.8 * v, 420, .32); for (const [d, l, a, f] of [[0, .55, .75, 1500], [.10, .9, .42, 3200]]) { const s = this.c.createBufferSource(), q = this.c.createBiquadFilter(); s.buffer = this.cr; q.type = 'lowpass'; q.frequency.value = f; s.connect(q); this.env(q, t + d, .02, l, a * v).connect(this.in); s.start(t + d, Math.random() * Math.max(0, this.cr.duration - 1.2)); s.stop(t + d + l + .1); } }
  note(n) { return 440 * Math.pow(2, (n - 69) / 12); }
  song(S) { // песня из файла: грузится, когда её станцию включили в первый раз
    const L = this.sgs || (this.sgs = new Map()); if (L.has(S)) return; const q = { s: null, g: null, b: null, p: 0 }; L.set(S, q); fetch(S.src).then(r => { if (!r.ok) throw Error(r.status); return r.arrayBuffer(); }).then(b => this.c.decodeAudioData(b)).then(b => { const s = q.s = this.c.createBufferSource(), g = q.g = this.c.createGain(); q.b = b; g.gain.value = 0; s.buffer = b; s.loop = true; s.loopStart = S.skip || 0; s.loopEnd = b.duration; s.connect(g); g.connect(this.radG); s.start(0, S.skip || 0); }).catch(e => { console.warn('песня не загрузилась', e); const f = S.f; S.f = 'НЕТ СИГНАЛА'; setTimeout(() => { L.delete(S); S.f = f; }, 15000); }); // связь могла вернуться: пробуем ещё
  }
  at(S) { const q = this.sgs && this.sgs.get(S); return q && q.s && STATIONS[this.st] === S ? q.p : null; } // на какой секунде песня
  tune(q, S, p) { // включить песню с секунды p: у источника нет перемотки, поэтому он новый
    const c = this.c, t = c.currentTime; if (q.s) { q.g.gain.setTargetAtTime(0, t, .04); q.s.stop(t + .3); } const s = q.s = c.createBufferSource(), g = q.g = c.createGain(); g.gain.value = 0; s.buffer = q.b; s.loop = true; s.loopStart = S.skip || 0; s.loopEnd = q.b.duration; s.connect(g); g.connect(this.radG); s.start(0, (S.skip || 0) + p); q.p = p; q.ct = t; q.on = 1; }
  same(S, at) { // своя магнитола сейчас играет ту же песню в том же месте
    const p = this.at(S); if (p === null || p === undefined) return false; const L = this.sgs.get(S).b.duration - (S.skip || 0), e = (((at - p) % L) + L) % L; return Math.min(e, L - e) < 1.5; }
  ear(S, at, v, pan = 0, cock = true) { // песня из чужой машины: проходит через кузов, поэтому в салоне глухая; pan: с какой стороны она
    let q = this.eq; if (q && q.S !== S) { q.g.gain.setTargetAtTime(0, this.c.currentTime, .1); q.s.stop(this.c.currentTime + .5); q = this.eq = null; } if (!S) return; this.song(S); const b = this.sgs.get(S).b; if (!b) return; const t = this.c.currentTime, L = b.duration - (S.skip || 0), p = ((at % L) + L) % L;
    if (q && Math.abs(((t - q.t0 - p + L * 1.5) % L) - L / 2) > .8) { q.g.gain.setTargetAtTime(0, t, .05); q.s.stop(t + .3); q = null; } if (!q) { const s = this.c.createBufferSource(), g = this.c.createGain(), f = this.c.createBiquadFilter(), P = this.c.createStereoPanner ? this.c.createStereoPanner() : null; f.type = 'lowpass'; f.frequency.value = 5200; g.gain.value = 0; s.buffer = b; s.loop = true; s.loopStart = S.skip || 0; s.loopEnd = b.duration; s.connect(f); f.connect(g); if (P) g.connect(P).connect(this.cab); else g.connect(this.cab); /* мимо общего приглушения: оно убавляет шум машины ради своего радио */ s.start(0, (S.skip || 0) + p); q = this.eq = { S, s, g, f, P, t0: t - p }; } q.g.gain.setTargetAtTime(v * .8, t, .12); q.f.frequency.setTargetAtTime(cock ? 3400 : 9000, t, .1); if (q.P) q.P.pan.setTargetAtTime(pan, t, .1);
  }
  horn(d, pan, len = .4, k = 1) { // гудок чужой машины: два тона, глуше и тише с расстоянием
    if (!this.on) return; const c = this.c, t = c.currentTime, g = c.createGain(), f = c.createBiquadFilter(), p = c.createStereoPanner ? c.createStereoPanner() : g, v = .20 / (1 + (d / 14) ** 1.4); f.type = 'lowpass'; f.frequency.value = 3200 / (1 + d / 40); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .02); g.gain.setValueAtTime(v, t + len); g.gain.linearRampToValueAtTime(0, t + len + .06); f.connect(g); if (p !== g) { p.pan.value = pan; g.connect(p); } p.connect(this.in);
    for (const q of [415, 523]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = q * k; o.connect(f); o.start(t); o.stop(t + len + .1); }
  }
  // чужая машина рядом: свой мотор и шины, тише с расстоянием. p = null убирает её
  other(id, p, set) {
    const O = this.oth || (this.oth = new Map()); let o = O.get(id); if (!p) { if (o) { O.delete(id); o.g.gain.setTargetAtTime(0, this.c.currentTime, .06); for (const s of o.src) s.stop(this.c.currentTime + .4); } return; }
    if (!this.on) return; const c = this.c, t = c.currentTime;
    if (!o) { const N = (n, to) => { n.connect(to); return n; }, g = N(c.createGain(), this.in), pan = c.createStereoPanner ? N(c.createStereoPanner(), g) : g, f = N(c.createBiquadFilter(), pan), e = N(c.createGain(), f), sl = N(c.createGain(), f), src = []; f.type = 'lowpass'; g.gain.value = e.gain.value = sl.gain.value = 0;
      const loop = (b, to) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.connect(to); s.start(0, Math.random() * b.duration); src.push(s); return s; }, i = Math.min(ENG.length - 1, ENG.length >> 1); o = { g, pan, f, e, sl, src, rpm: ENG[i].rpm, es: loop(this.eng[i].s.buffer, e) }; loop(this.B.slip || this.B.road, sl); O.set(id, o); }
    const go = (a, v, k = .06) => a.setTargetAtTime(v, t, k), a = 1 / (1 + (p.d / 9) ** 1.6), V = set.vol; go(o.g.gain, a * smooth(90, 60, p.d) * (p.cock ? .6 : 1)); if (o.pan.pan) go(o.pan.pan, p.pan); go(o.f.frequency, 5200 / (1 + p.d / 22) * (p.cock ? .5 : 1)); go(o.e.gain, (.35 + .45 * clamp((p.rpm - 900) / 3500, 0, 1)) * V.eng / 100); o.es.playbackRate.setTargetAtTime(clamp(p.rpm / o.rpm, .3, 2.6), t, .06); go(o.sl.gain, clamp(p.slip, 0, 1) * .5 * V.snow / 100);
  }
  update(p, set, dt) {
    if (!this.on) return; const t = this.c.currentTime, go = (a, v, k = .05) => a.setTargetAtTime(v, t, k), V = set.vol, ST = STATIONS[this.st], play = (!p.paused || p.prev) && ST && !!ST.f, D = play && !set.mute && (ST.src || p.own) ? 1 - .45 * clamp(V.rad / 100, 0, 1) : 1, cock = p.cock, sn = V.snow / 100, C = clamp;
    go(this.master.gain, set.mute || p.paused ? 0 : V.all / 100 * 1.15, .06); go(this.radB.gain, set.mute || !play ? 0 : V.all / 100 * 1.15 * (VC.duck ? .45 : 1) * (p.duck ?? 1), .12); go(this.in.gain, .8 * D, .15); go(this.cab.frequency, cock ? (INSIDE ? 14000 : 2600) : 15000); go(this.boom.gain, cock && !INSIDE ? 5 : 0); go(this.body.gain, cock && !INSIDE ? 4 : 0); go(this.wet.gain, cock ? (INSIDE ? .05 : .22) : .03);
    // мотор: соседние кольца плавно смешиваются; выше записанных оборотов тон растёт чуть медленнее
    const TOP = RPMS[RPMS.length - 1], r0 = Math.max(300, p.rpm * (1 + .010 * Math.sin(t * 9.1) * C(1500 / p.rpm, 0, 1) + .006 * Math.sin(t * 2.7))), rpm = r0 < TOP ? r0 : TOP * (r0 / TOP) ** .86, ld = C(p.load, 0, 1); let i = 0; while (i < RPMS.length - 2 && rpm > RPMS[i + 1]) i++; const x = C(Math.log(rpm / RPMS[i]) / Math.log(RPMS[i + 1] / RPMS[i]), 0, 1);
    this.eng.forEach((e, k) => { go(e.g.gain, k === i ? Math.cos(x * 1.5708) : k === i + 1 ? Math.sin(x * 1.5708) : 0, .02); e.s.playbackRate.setTargetAtTime(C(rpm / e.p, .3, 2.6), t, .012); });
    go(this.engF.frequency, INSIDE ? 900 + rpm * .5 + ld * 7000 : cock ? 260 + rpm * .07 + ld * 260 : 1200 + rpm * .6 + ld * 3000, .05); const dim = INSIDE || !cock ? 1 : .35; go(this.engG.gain, (p.fire ? .26 + .42 * C((rpm - 800) / 2200, 0, 1) * (.35 + .65 * ld) + .22 * ld : 0) * V.eng / 100 * (cock ? 1 : 1.2) * (p.away ?? 1), .03);
    // дорога
    const v = p.v, rl = C(v / 24, 0, 1), sl = C(p.slip, 0, 1.1); go(this.rumG.gain, (rl ** .7 * .55 + p.bank * .5 * C(v / 6, 0, 1)) * sn); this.rum.playbackRate.setTargetAtTime(.6 + rl * .5, t, .1); go(this.rollG.gain, rl * .20 * dim * sn); go(this.rollF.frequency, 700 + v * 60);
    go(this.cruG.gain, C(v / 5, 0, 1) * (1 - .6 * rl) * .16 * dim * sn); this.cru.playbackRate.setTargetAtTime(.6 + C(v / 20, 0, 1) * .6, t, .1);
    go(this.slipG.gain, sl ** 1.2 * .42 * (dim + .3) / 1.3 * sn, .05); this.slp.playbackRate.setTargetAtTime(.8 + sl * .25 + C(v / 40, 0, .2), t, .06); go(this.slipR.gain, sl * .28 * (dim + 1) / 2 * sn, .05);
    go(this.windG.gain, C((v - 7) / 30, 0, 1) ** 1.5 * .30 * V.wind / 100 * D); go(this.windF.frequency, 300 + v * 20);
    for (const b of p.bumps) this.knock(C(b, 0, 1) * .5 * sn, 260, .09, 62);
    go(this.radG.gain, V.rad / 100 * (p.foot ? p.away : cock || p.prev ? 1 : .7) * 1.35); if (play && ST.src) this.song(ST); if (this.sgs) for (const [k, q] of this.sgs) if (q.s) { const on = play && ST === k, L = q.b.duration - (k.skip || 0); if (q.on) q.p = (q.p + t - q.ct) % L; q.ct = t; q.on = on ? 1 : 0; // считаем по часам звука: кадры на слабом телефоне отстают
      if (on && p.clock !== null) { const w = p.clock % L, e = Math.abs(w - q.p); if (Math.min(e, L - e) > .35) this.tune(q, k, w); } // в онлайне станция идёт по часам сервера, как настоящее радио: у всех одно и то же место
      go(q.g.gain, on ? .62 : 0, .04); q.s.playbackRate.value = on ? 1 : 0; } // без онлайна на паузе песня ждёт
    this.an.getByteFrequencyData(this.fd); for (let i = 0; i < 12; i++) this.bars[i] += (this.fd[1 + (i * i * .3 + i) | 0] / 255 - this.bars[i]) * Math.min(1, dt * 16);
  }
}
const STATIONS = [...(window.SONGS || []).map(s => ({ id: 'song', ...s })), { id: 'sc', n: 'SOUNDCLOUD', f: 'своя музыка' }, { id: 'sp', n: 'SPOTIFY', f: 'своя музыка' }, { id: 'off', n: 'ВЫКЛ', f: '' }]; // песни из snd/radio.js, потом своя музыка (radio.js)
