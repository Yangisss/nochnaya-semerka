// Чат и голос в онлайне. Текст идёт через ту же базу (online/chat/КОД), голос — напрямую между игроками (WebRTC), база только знакомит их (online/rtc/КОД/КОМУ).
'use strict';
const TALK = { log: [], seen: new Set(), mine: [], times: [], hide: new Set(), ref: null, q: null, bad: 0, open: 0, since: 0 };
const CMAX = 120, CKEEP = 60, uidOf = id => String(id).slice(0, -5); // знаков в сообщении, сколько строк помнить; id игрока = номер аккаунта и ещё 5 знаков окна
const sayClean = q => String(q || '').normalize('NFC').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, CMAX);

// ---------- Чат ----------
function chatStart() {
  Object.assign(TALK, { log: [], seen: new Set(), mine: [], times: [], bad: 0, since: srv() }); TALK.ref = NET.db.ref('online/chat/' + NET.code); TALK.q = TALK.ref.limitToLast(20);
  TALK.q.on('child_added', s => chatGot(s.key, s.val()), () => { TALK.bad = 1; chatDraw(); }); chatDraw();
}
function chatStop() { if (!TALK.ref) return; TALK.q.off(); for (const r of TALK.mine) { r.onDisconnect().cancel().catch(() => { }); r.remove().catch(() => { }); } TALK.ref = TALK.q = null; TALK.log = []; chatClose(); chatDraw(); } // свои сообщения из базы убираем за собой
function chatGot(key, v) {
  if (!v || TALK.seen.has(key)) return; TALK.seen.add(key); const text = sayClean(v.m), id = String(v.i || ''), t = +v.t || 0; if (!text || TALK.hide.has(uidOf(id))) return;
  const me = id === NET.id, m = { key, id, me, name: nick(v.n) || 'Игрок', text, t, at: performance.now() - (t < TALK.since - 3000 ? 1e6 : 0) }; TALK.log.push(m); TALK.log.sort((a, b) => a.t - b.t); if (TALK.log.length > CKEEP) TALK.log.shift();
  const o = NET.all.get(id); if (o && m.at > 0 && t > TALK.since - 3000) { o.say = text; o.sayT = performance.now() + 3000 + text.length * 60; if (S.chat && !me) snd.knock(.12, 2400, .05); } chatDraw();
}
async function chatSend(raw) {
  const m = sayClean(raw); if (!m || !NET.on || !TALK.ref) return false; const now = performance.now(); TALK.times = TALK.times.filter(t => now - t < 10000); if (TALK.times.length >= 5) { toast('Слишком часто. Подождите пару секунд'); return false; } TALK.times.push(now);
  const r = TALK.ref.push(); r.onDisconnect().remove().catch(() => { }); TALK.mine.push(r);
  r.set({ i: NET.id, n: S.name, m, t: firebase.database.ServerValue.TIMESTAMP }).catch(e => { TALK.log = TALK.log.filter(q => q.key !== r.key); if (/permission/i.test(e.code || e.message)) TALK.bad = 1; else toast('Сообщение не ушло, проверьте связь'); chatDraw(); });
  if (TALK.mine.length > 15) TALK.mine.shift().remove().catch(() => { }); return true;
}
const CHATBAD = 'Чат и голос ещё не включены на сервере: в Firebase нужно обновить правила базы.';
const chatLines = L => L.map(m => `<li${m.me ? ' class="me"' : ''}><b>${esc(m.name)}</b> ${esc(m.text)}</li>`).join('');
function chatDraw() { // на экране последние строки, они гаснут сами; пока открыт ввод, видны все
  const now = performance.now(), L = TALK.log.filter(m => TALK.open || now - m.at < 11000).slice(-7), h = chatLines(L); if (h !== TALK.html) { TALK.html = h; $('cl').innerHTML = h; }
  $('chat').classList.toggle('open', !!TALK.open); const p = $('cp'); if (p) { const end = p.scrollHeight - p.scrollTop - p.clientHeight < 40, q = TALK.bad ? `<li class="no">${CHATBAD}</li>` : chatLines(TALK.log) || '<li class="no">Пока тихо. Напишите первым.</li>'; if (p.dataset.h !== q) { p.innerHTML = p.dataset.h = q; if (end) p.scrollTop = p.scrollHeight; } }
}
function chatOpen() { if (!NET.on) return toast('Чат работает в онлайне'); if (TALK.bad) return toast(CHATBAD); if (!S.chat) { S.chat = 1; save(); apply('chat'); } TALK.open = 1; chatDraw(); $('ci').focus({ preventScroll: true }); }
function chatClose() { TALK.open = 0; $('ci').value = ''; if (document.activeElement === $('ci')) $('ci').blur(); chatDraw(); }
setInterval(() => { if (NET.on) chatDraw(); }, 500);

// ---------- Голос ----------
// S.vc: 0 выкл, 1 пока держат кнопку, 2 всегда. S.vm: 0 рядом (тише с расстоянием, слышно с какой стороны, глухо за стёклами), 1 рация (слышно всех, с шипением)
const VC = { on: 0, no: 0, mic: null, ptt: 0, mute: 0, me: 0, meT: 0, peers: new Map(), bus: null, duck: 0, note: '' };
const ICE = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }] };
async function vcStart() {
  if (!NET.on || !S.vc || VC.on || TALK.bad) return; if (!window.RTCPeerConnection) { VC.note = 'Этот браузер не умеет голос.'; return; } const n = ++VC.no; let mic = null, note = ''; VC.on = 1; VC.note = ''; VC.ready = 0; vcUi();
  try { mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } }); } catch (e) { note = e && e.name === 'NotAllowedError' ? 'Микрофон запрещён в браузере, поэтому вы только слушаете.' : 'Микрофон не найден, поэтому вы только слушаете.'; }
  if (n !== VC.no || !NET.on) { if (mic) for (const t of mic.getTracks()) t.stop(); return; } VC.mic = mic; VC.note = note; if (!snd.on) snd.start(); vcBus(); vcGate(); if (VC.mic && VC.bus) { VC.myAn = vcMeter(snd.c.createMediaStreamSource(VC.mic)); }
  VC.ready = 1; NET.last = ''; vcUi(); drawTalk();
}
function vcMicOff() { if (VC.mic) for (const t of VC.mic.getTracks()) t.stop(); VC.mic = VC.myAn = null; }
function vcStop() { if (!VC.on) return; VC.no++; VC.on = VC.ready = VC.ptt = VC.me = 0; for (const id of [...VC.peers.keys()]) vcDrop(id); vcMicOff(); VC.duck = 0; vcUi(); }
function vcGate() { const on = VC.on && !VC.mute && (S.vc === 2 || VC.ptt); if (VC.mic) for (const t of VC.mic.getAudioTracks()) t.enabled = !!on; vcUi(); }
function vcBus() { // свой выход мимо салона: голос не глохнет вместе с мотором; эхо леса — редкие отражения от стволов
  if (VC.bus || !snd.on) return; const c = snd.c, lim = c.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 5; lim.connect(c.destination); VC.bus = c.createGain(); VC.bus.connect(lim);
  const ir = c.createBuffer(2, c.sampleRate * .9 | 0, c.sampleRate); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); let z = 0; for (let i = 0; i < d.length; i++) { const t = i / c.sampleRate; z += ((Math.random() * 2 - 1) * (Math.random() < .02 + t * .1 ? 1 : .12) - z) * .35; d[i] = t < .035 ? 0 : z * Math.exp(-t * 6.5); } }
  VC.rev = c.createConvolver(); VC.rev.buffer = ir; VC.rev.connect(VC.bus);
}
function vcMeter(src) { const a = snd.c.createAnalyser(); a.fftSize = 512; src.connect(a); a.buf = new Float32Array(512); return a; }
function vcLevel(a) { a.getFloatTimeDomainData(a.buf); let s = 0; for (const v of a.buf) s += v * v; return Math.sqrt(s / a.buf.length); }
function vcSend(to, m) { return NET.db.ref('online/rtc/' + NET.code + '/' + to).push({ f: NET.id, d: JSON.stringify(m) }); }
const vcGather = pc => new Promise(ok => { if (pc.iceGatheringState === 'complete') return ok(); const t = setTimeout(ok, 1800); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); ok(); } }); }); // адреса уходят одним письмом вместе с описанием
function vcPeer(id, k) {
  const old = VC.peers.get(id), fail = old ? old.fail : 0; vcDrop(id); const pc = new RTCPeerConnection(ICE), p = { id, k, pc, fail, t0: performance.now(), up: 0, talk: 0, talkT: 0 }; VC.peers.set(id, p);
  pc.ontrack = e => vcHear(p, e.streams[0] && e.streams[0].getAudioTracks().length ? e.streams[0] : new MediaStream([e.track])); pc.onconnectionstatechange = () => { const s = pc.connectionState; if (VC.peers.get(id) !== p) return; if (s === 'connected') { p.up = 1; p.fail = 0; } else if (s === 'failed' || s === 'closed') vcFail(p); }; return p;
}
function vcFail(p) { p.fail++; p.up = 0; p.dead = 1; p.next = performance.now() + Math.min(60000, 3000 * 2 ** p.fail); vcMute(p); p.pc.close(); }
const vcTrack = id => VC.mic && !TALK.hide.has(uidOf(id)) ? VC.mic.getAudioTracks()[0] : null; // кого скрыли, тому и свой голос не отправляем
async function vcRate(tr) { try { const q = tr.sender.getParameters(); if (q.encodings && q.encodings[0]) { q.encodings[0].maxBitrate = 32000; await tr.sender.setParameters(q); } } catch (e) { } }
async function vcCall(id) { // звонит тот, у кого номер больше: так двое не звонят друг другу сразу
  const p = vcPeer(id, Math.random().toString(36).slice(2, 10)); try { const tr = p.tr = p.pc.addTransceiver('audio', { direction: 'sendrecv' }); await tr.sender.replaceTrack(vcTrack(id)); await p.pc.setLocalDescription(await p.pc.createOffer()); vcRate(tr); await vcGather(p.pc); if (VC.peers.get(id) === p) await vcSend(id, { k: p.k, t: 'o', s: p.pc.localDescription.sdp }); } catch (e) { console.warn('голос', e); if (VC.peers.get(id) === p && !p.dead) vcFail(p); }
}
async function vcSig(v) {
  let m; try { m = JSON.parse(v.d); } catch (e) { return; } const id = String(v.f || ''); if (runMail(id, m) || shMail(id, m)) return; if (!VC.on || !m || typeof m.s !== 'string' || id === NET.id) return;
  if (m.t === 'a') { const p = VC.peers.get(id); if (p && p.k === m.k && p.pc.signalingState === 'have-local-offer') p.pc.setRemoteDescription({ type: 'answer', sdp: m.s }).catch(e => console.warn('голос', e)); return; }
  if (m.t !== 'o' || id < NET.id || VC.peers.size >= NMAX && !VC.peers.has(id)) return; const p = vcPeer(id, String(m.k));
  try { await p.pc.setRemoteDescription({ type: 'offer', sdp: m.s }); const tr = p.tr = p.pc.getTransceivers()[0]; tr.direction = 'sendrecv'; await tr.sender.replaceTrack(vcTrack(id)); await p.pc.setLocalDescription(await p.pc.createAnswer()); vcRate(tr); await vcGather(p.pc); if (VC.peers.get(id) === p) await vcSend(id, { k: p.k, t: 'a', s: p.pc.localDescription.sdp }); } catch (e) { console.warn('голос', e); if (VC.peers.get(id) === p && !p.dead) vcFail(p); }
}
function vcHear(p, stream) { // две дороги сразу: «рядом» и «рация», слышно одну
  if (!VC.bus) vcBus(); if (!VC.bus) return; vcMute(p); const c = snd.c, el = p.el = new Audio(); el.muted = true; el.srcObject = stream; el.play().catch(() => { }); // без такого элемента Chrome не отдаёт чужой звук в обработку
  const N = (n, to) => { n.connect(to); return n; }, F = (t, f, q, to) => { const b = c.createBiquadFilter(); b.type = t; b.frequency.value = f; b.Q.value = q; return N(b, to); }, g0 = to => { const g = c.createGain(); g.gain.value = 0; return N(g, to); };
  const pan = p.pan = c.createPanner(); pan.panningModel = 'HRTF'; pan.rolloffFactor = 0; pan.connect(VC.bus); p.wet = g0(VC.rev); p.near = g0(pan); p.near.connect(p.wet); p.lp = F('lowpass', 5000, .5, p.near); p.box = F('peaking', 480, .8, p.lp); // box: гул салона, из которого говорят
  p.radio = g0(VC.bus); const sh = N(c.createWaveShaper(), p.radio), cur = new Float32Array(513); for (let i = 0; i < 513; i++) cur[i] = Math.tanh((i / 256 - 1) * 3.2) * .55; sh.curve = cur; const rf = F('highpass', 420, .8, F('lowpass', 2700, .9, F('peaking', 1500, .8, sh))); rf.frequency.value = 420;
  p.hiss = g0(p.radio); p.hs = c.createBufferSource(); p.hs.buffer = snd.nb; p.hs.loop = true; p.hs.connect(F('highpass', 1800, .5, p.hiss)); p.hs.start(0, Math.random() * snd.nb.duration);
  p.src = c.createMediaStreamSource(stream); const hp = F('highpass', 110, .6, p.box); p.src.connect(hp); p.src.connect(rf); p.an = vcMeter(p.src);
}
function vcMute(p) { if (p.src) { p.src.disconnect(); p.hs.stop(); for (const n of [p.pan, p.wet, p.radio]) n.disconnect(); p.src = p.an = null; } if (p.el) { p.el.srcObject = null; p.el = null; } p.talk = 0; }
function vcDrop(id) { const p = VC.peers.get(id); if (!p) return; VC.peers.delete(id); vcMute(p); p.pc.onconnectionstatechange = null; p.pc.close(); const o = NET.all.get(id); if (o) o.talk = 0; }
const vcQ = new THREE.Quaternion(), vcV = new THREE.Vector3();
function vcTick() {
  if (!VC.on || !NET.on) return; const now = performance.now(); if (VC.myAn) { if (vcLevel(VC.myAn) > .012) VC.meT = now + 300; const me = VC.meT > now ? 1 : 0; if (me !== VC.me) { VC.me = me; vcUi(); } }
  for (const o of others()) { const want = VC.ready && o.n.f & FL.voice && srv() - o.n.t < 75000, p = VC.peers.get(o.id); if (!want) { if (p) vcDrop(o.id); continue; } if (NET.id > o.id && (!p || p.dead && now > p.next)) vcCall(o.id); else if (p && !p.up && !p.dead && now - p.t0 > 20000) vcFail(p); }
  let any = 0; for (const [id, p] of VC.peers) {
    const o = NET.all.get(id); if (!o) { vcDrop(id); continue; } if (!p.an) { o.talk = 0; continue; } const hid = TALK.hide.has(uidOf(id)); if (vcLevel(p.an) > .010) p.talkT = now + 350; const talk = p.talkT > now && !hid ? 1 : 0; if (talk !== p.talk) { p.talk = talk; if (S.vm && snd.B) { const s = snd.c.createBufferSource(), g = snd.c.createGain(), t = snd.c.currentTime; s.buffer = snd.nb; g.gain.setValueAtTime(talk ? .10 : .16, t); g.gain.exponentialRampToValueAtTime(.001, t + (talk ? .05 : .13)); s.connect(g); g.connect(VC.bus); s.start(t, Math.random()); s.stop(t + .2); } } o.talk = talk; // щелчок рации в начале и хвост в конце
    const q = o.v || o.n.ride && o.d !== undefined ? o : netAt(o.n); vcV.set(q.x - cam.position.x, 0, q.z - cam.position.z); const d = vcV.length(), t = snd.c.currentTime, go = (a, v) => a.setTargetAtTime(v, t, .07); vcV.applyQuaternion(vcQ.copy(cam.quaternion).invert()); const l = vcV.length() || 1, cock = G.cam === 0 && !car.moto && G.mode === 'drive', near = d < 1.5 ? 0 : 1; // совсем рядом голос спереди
    const pos = [vcV.x / l * near, vcV.y / l * near, near ? vcV.z / l : -1]; if (p.pan.positionX) { go(p.pan.positionX, pos[0]); go(p.pan.positionY, pos[1]); go(p.pan.positionZ, pos[2]); } else p.pan.setPosition(...pos);
    const v = hid ? 0 : 1.7 / (1 + (d / 13) ** 1.6) * smooth(130, 75, d), glass = (cock ? .62 : 1) * (o.n.f & FL.moto ? 1.25 : 1); go(p.near.gain, S.vm ? 0 : v); go(p.wet.gain, .10 + .45 * smooth(8, 70, d)); go(p.lp.frequency, clamp(7200 * glass / (1 + d / 30), 900, 9000)); go(p.box.gain, o.n.f & FL.moto ? 0 : 4.5); go(p.radio.gain, S.vm && !hid ? 1.05 : 0); go(p.hiss.gain, talk ? .012 : 0); if (talk && (S.vm || d < 75)) any = 1;
  }
  VC.duck = any; if (VC.bus) VC.bus.gain.setTargetAtTime(S.mute ? 0 : S.vol.voice / 100 * S.vol.all / 100 * 1.15, snd.c.currentTime, .08);
}
setInterval(vcTick, 80);
function vcPtt(v) { if (!VC.on || S.vc !== 1 || VC.ptt === v) return; VC.ptt = v; vcGate(); }
function vcSet(v) { S.vc = v; VC.mute = 0; save(); if (!v) vcStop(); else if (!VC.on) vcStart(); vcGate(); }
function vcUi() { const b = $('bv'); b.className = !VC.on || VC.mute ? 'off' : VC.me || VC.ptt ? 'talk' : S.vc === 2 ? 'live' : ''; b.title = !VC.on ? 'Включить голос' : S.vc === 1 ? 'Держите, чтобы говорить (Z)' : VC.mute ? 'Включить микрофон' : 'Выключить микрофон'; b.setAttribute('aria-label', b.title); $('nl').classList.toggle('metalk', !!VC.me); }
function talkHide(id) { const u = uidOf(id), h = TALK.hide; h.has(u) ? h.delete(u) : h.add(u); const p = VC.peers.get(id); if (p && p.tr && !p.dead) p.tr.sender.replaceTrack(vcTrack(id)).catch(() => { }); if (h.has(u)) { TALK.log = TALK.log.filter(m => uidOf(m.id) !== u); const o = NET.all.get(id); if (o) o.say = ''; } chatDraw(); }

// ---------- Общее ----------
// свой ящик: сюда приходят письма голоса и части чужих фото (share.js). Прочитали — удалили
function boxStart() { const r = NET.box = NET.db.ref('online/rtc/' + NET.code + '/' + NET.id); r.onDisconnect().remove().catch(() => { }); r.on('child_added', s => { vcSig(s.val() || {}); s.ref.remove().catch(() => { }); }, () => { TALK.bad = 1; vcStop(); drawTalk(); }); }
function boxStop() { const r = NET.box; if (!r) return; NET.box = null; r.off(); r.onDisconnect().cancel().catch(() => { }); r.remove().catch(() => { }); }
function talkJoin() { chatStart(); boxStart(); if (S.vc) vcStart(); vcUi(); }
function talkLeave() { vcStop(); boxStop(); chatStop(); TALK.hide.clear(); }
const drawTalk = () => { if (tab === 'net' && $('panel').classList.contains('on') && !$('panel').contains(document.activeElement && document.activeElement.matches('input') ? document.activeElement : null)) drawNet(); };
const vcState = o => { if (!VC.on || !(o.n.f & FL.voice)) return ''; const p = VC.peers.get(o.id); return o.talk ? 'говорит' : p && p.up ? 'на связи' : p && p.fail > 2 ? 'голос не соединился' : 'соединяю голос'; };
function talkInit() {
  $('cf').addEventListener('submit', e => { e.preventDefault(); const v = $('ci').value; chatClose(); chatSend(v); }); $('ci').addEventListener('keydown', e => { e.stopPropagation(); if (e.code === 'Escape') { e.preventDefault(); chatClose(); } }); $('ci').addEventListener('blur', () => { if (TALK.open && !$('ci').value) chatClose(); });
  addEventListener('keydown', e => { if (e.code === 'KeyZ' && !e.repeat && !e.ctrlKey && !e.metaKey && !typing(e)) vcPtt(1); }); addEventListener('keyup', e => { if (e.code === 'KeyZ') vcPtt(0); }); addEventListener('blur', () => vcPtt(0));
  $('bt').onclick = chatOpen; const b = $('bv'); b.addEventListener('pointerdown', () => { if (VC.on && S.vc === 1) vcPtt(1); }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, () => vcPtt(0)); b.addEventListener('contextmenu', e => e.preventDefault());
  b.addEventListener('click', () => { if (!NET.on) return; if (TALK.bad) return toast(CHATBAD); if (!VC.on) { vcSet(S.vc || 1); toast(S.vc === 2 ? 'Голос включён, вас слышно' : matchMedia('(pointer:coarse)').matches ? 'Голос включён. Держите микрофон, чтобы говорить' : 'Голос включён. Держите Z, чтобы говорить'); } else if (S.vc === 2) { VC.mute ^= 1; vcGate(); toast(VC.mute ? 'Микрофон выключен' : 'Микрофон включён'); } });
}
