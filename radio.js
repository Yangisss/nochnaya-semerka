// Музыка в машине: своя из SoundCloud или Spotify, и чужая — из машин тех, кто рядом.
// Плееры официальные, встроенные (iframe). По сети идёт только номер трека и когда он начался, в той же строке состояния (net.js); каждый игрок включает его у себя с того же места.
'use strict';
const EAR = 60, EARSP = 18, IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || /Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1; // с какого расстояния в метрах слышно чужую музыку; EARSP: то же там, где громкость менять нельзя (Spotify и айфон)
const MUS = { deck: {}, js: {}, hold: 0, from: null, key: '', t0: 0, t: 0, now: '', nowT: 0, ear: '', earT: -1e9, duck: 1, err: '' };
const MNAME = { sc: 'SoundCloud', sp: 'Spotify' }, musKind = () => { const s = STATIONS[S.st]; return s && (s.id === 'sc' || s.id === 'sp') ? s.id : ''; };

// ---------- Ссылки ----------
function musLink(raw) { // что вставил игрок → { k: чей плеер, u: чистая ссылка } или { e: что не так }
  let q = String(raw || '').trim(), m = /(?:https?:\/\/)?(?:[\w-]+\.)*(?:soundcloud\.com|spotify\.com|spotify\.link|app\.link)\/\S+/i.exec(q); if (m && /\s/.test(q)) q = m[0]; /* «Поделиться» на телефоне копирует ссылку вместе с текстом */ m = /^spotify:(track|album|playlist|episode|show|artist):([A-Za-z0-9]{22})$/.exec(q); if (m) return { k: 'sp', u: m[1] + '/' + m[2] }; if (!q) return { e: 'Вставьте ссылку на трек или плейлист.' }; if (!/^https?:\/\//i.test(q)) q = 'https://' + q; let u; try { u = new URL(q); } catch (e) { return { e: 'Это не похоже на ссылку.' }; } const h = u.hostname.toLowerCase().replace(/^(www|m)\./, '');
  if (h === 'open.spotify.com') { m = /^\/(?:intl-[a-z-]+\/)?(?:embed\/)?(track|album|playlist|episode|show|artist)\/([A-Za-z0-9]{22})/.exec(u.pathname); return m ? { k: 'sp', u: m[1] + '/' + m[2] } : { e: 'Нужна ссылка на трек, альбом или плейлист Spotify.' }; }
  if (/(^|\.)(spotify\.link|spotify\.app\.link)$/.test(h)) return { e: 'Это короткая ссылка Spotify. Откройте её в браузере и скопируйте полный адрес.' };
  if (h === 'on.soundcloud.com' && /^\/[\w-]{3,40}/.test(u.pathname)) return { k: 'sc', u: 'https://on.soundcloud.com' + u.pathname };
  if (h === 'soundcloud.com') { const p = u.pathname.replace(/\/+$/, ''); if (!/^(\/[\w-]+){1,5}$/.test(p) || /^\/(discover|search|you|stream|upload|charts|pages|settings|messages|signin)(\/|$)/.test(p)) return { e: 'Откройте в SoundCloud трек, плейлист или профиль и скопируйте ссылку на него.' }; return { k: 'sc', u: 'https://soundcloud.com' + p }; }
  return { e: 'Подходят ссылки SoundCloud и Spotify.' };
}
const musList = u => /^(album|playlist|show|artist)\//.test(u) || /^https:\/\/soundcloud\.com\/[\w-]+(\/(sets\/.+|likes|tracks|albums|reposts|popular-tracks))?$/.test(u); // это список, а не один трек
const musTitle = u => u.split('/').slice(-1)[0].replace(/[-_]+/g, ' ').slice(0, 40);
function musAdd(raw) {
  const q = musLink(raw); if (q.e) { MUS.err = q.e; draw(); return; } MUS.err = ''; MUS.prev = 1; const M = S.mus; M.list = [{ k: q.k, u: q.u, n: q.k === 'sp' ? 'Spotify' : musTitle(q.u) }, ...M.list.filter(x => x.u !== q.u)].slice(0, 8); musPick(q.k, q.u); if (q.k === 'sp') musName(q.u);
}
function musPick(k, u) { const od = MUS.deck[k + 'own']; if (od && od.err) od.url = ''; /* после ошибки пробуем заново */ S.mus[k] = u; S.st = STATIONS.findIndex(s => s.id === k); snd.st = S.st; MUS.hold = 0; MUS.err = ''; save(); draw(); musTick(1); }
function musDel(u) { const M = S.mus; M.list = M.list.filter(x => x.u !== u); for (const k of ['sc', 'sp']) if (M[k] === u) { const n = M.list.find(x => x.k === k); M[k] = n ? n.u : ''; if (!n && musKind() === k) S.st = snd.st = 0; } save(); draw(); }
async function musName(u) { try { const r = await fetch('https://open.spotify.com/oembed?url=' + encodeURIComponent('https://open.spotify.com/' + u)), j = await r.json(), t = String(j.title || '').slice(0, 60); if (!t) return; const x = S.mus.list.find(q => q.u === u); if (x) { x.n = t; save(); } const d = MUS.deck.spown; if (d && d.url === u) d.title = t; if (tab === 'rad' && $('panel').classList.contains('on')) draw(); } catch (e) { } }

// Плеер SoundCloud не понимает короткие ссылки on.soundcloud.com, поэтому точный адрес для него спрашиваем у самого SoundCloud (oEmbed)
const SCAPI = /^https?:\/\/api\.soundcloud\.com\/(tracks|playlists|users)\/(?:soundcloud(?::|%3A)\w+(?::|%3A))?(\d+)(?:\?[\w=&%.-]*)?$/i, scItem = u => S.mus.list.find(q => q.k === 'sc' && q.u === u), scKind = u => { const x = scItem(u), m = x && SCAPI.exec(x.a || ''); return m ? m[1] : ''; };
async function scFind(u) {
  const x = scItem(u); if (x && SCAPI.test(x.a || '')) return x.a; const short = u.startsWith('https://on.'); let r; try { r = await fetch('https://soundcloud.com/oembed?format=json&url=' + encodeURIComponent(u), { signal: AbortSignal.timeout(9000) }); } catch (e) { if (short) throw Error('Короткая ссылка не раскрылась. Откройте её в браузере и скопируйте полный адрес сверху.'); return u; }
  if (!r.ok) { if (r.status === 429 || r.status >= 500) { if (short) throw Error('SoundCloud сейчас не отвечает. Попробуйте ещё раз через минуту.'); return u; } throw Error(r.status === 403 ? 'Автор запретил включать этот трек на других сайтах. Попробуйте другой.' : 'SoundCloud не нашёл эту ссылку. Проверьте, что трек открыт для всех.'); }
  let a = '', t = ''; try { const j = await r.json(), m = /src="([^"]+)"/.exec(j.html || ''); a = m ? new URL(m[1].replace(/&amp;/g, '&')).searchParams.get('url') || '' : ''; t = String(j.title || '').slice(0, 60); } catch (e) { } if (!SCAPI.test(a)) { if (short) throw Error('Короткая ссылка не раскрылась. Откройте её в браузере и скопируйте полный адрес сверху.'); return u; }
  if (x) { x.a = a; if (t) x.n = t; save(); if (tab === 'rad' && $('panel').classList.contains('on')) draw(); } return a;
}

// ---------- Плееры: у каждой службы один свой и один для чужой музыки ----------
function musJs(k) { // скрипт службы грузим, только когда он правда понадобился
  if (MUS.js[k]) return MUS.js[k]; return MUS.js[k] = new Promise((ok, no) => { const s = document.createElement('script'); s.async = true; s.onerror = () => { MUS.js[k] = null; s.remove(); no(Error('нет связи')); }; if (k === 'sc') { s.src = 'https://w.soundcloud.com/player/api.js'; s.onload = () => window.SC && SC.Widget ? ok(SC) : s.onerror(); } else { s.src = 'https://open.spotify.com/embed/iframe-api/v1'; window.onSpotifyIframeApiReady = ok; } document.head.append(s); });
}
function musDeck(k, who) { const id = k + who; let d = MUS.deck[id]; if (!d) { const host = document.createElement('div'); host.className = 'm' + who + ' ' + k; $('mus').append(host); d = MUS.deck[id] = { k, who, host, w: null, url: '', ready: 0, on: 0, pos: 0, posT: 0, dur: 0, vol: -1, id: '', title: '', artist: '', try: 0, cmd: 0, fails: 0, seekT: 0, t0: 0, n: 1, err: '', want: false }; } return d; }
const SCP = { show_teaser: false, hide_related: true, show_comments: false, show_reposts: false, visual: false, color: '3a3d44' };
function musLoad(d, url) {
  if (d.url === url) return; if (d.w && d.on) d.w.pause(); Object.assign(d, { url, ready: 0, on: 0, pos: 0, dur: 0, vol: -1, id: '', title: '', artist: '', try: 0, fails: 0, seekT: 0, err: '', want: false, t0: performance.now() }); const mine = () => d.url === url, bad = e => { if (!mine()) return; d.err = e; if (d.k === 'sc') { d.host.textContent = ''; d.w = null; d.ready = d.on = 0; } /* страница с ошибкой новых ссылок не слушает, поэтому плеер начинаем заново */ musErr(d); };
  if (d.k === 'sc' && d.who === 'own') scFind(url).then(a => a, e => { bad(e.message); return ''; }).then(a => a && mine() && musJs('sc').then(api => { if (mine()) { musSC(d, api, mine, bad, a); setTimeout(() => { if (mine() && !d.ready && !d.err) bad('SoundCloud не ответил. Проверьте интернет и блокировщик рекламы, потом нажмите «Подключить» ещё раз.'); }, 15000); } }, () => bad('SoundCloud не отвечает. Проверьте интернет и блокировщик рекламы.')));
  else musJs(d.k).then(api => { if (!mine()) return; d.k === 'sc' ? musSC(d, api, mine, bad, 'https://api.soundcloud.com/tracks/' + url) : musSP(d, api, mine); }).catch(() => bad(`${MNAME[d.k]} не отвечает. Проверьте интернет и блокировщик рекламы.`));
}
function musErr(d) { if (d.who !== 'own') return; if (tab === 'rad' && $('panel').classList.contains('on')) { MUS.err = d.err; draw(); } else toast(d.err); }
function musSC(d, api, mine, bad, url) {
  const ready = () => { if (!mine() || d.ready) return; d.ready = 1; d.w.getSounds(L => { if (mine() && L) d.n = L.length; }); meta(); }, meta = () => d.w.getCurrentSound(s => { if (!s || !mine()) return; const im = /(?:^|:)(\d{1,14})$/.exec(String(s.id || s.urn || '')); d.id = im ? im[1] : ''; d.title = String(s.title || '').slice(0, 90); d.artist = String(s.user && s.user.username || '').slice(0, 40); d.dur = +s.duration || d.dur; const x = d.who === 'own' && !musList(d.url) && !/^(playlists|users)$/.test(scKind(d.url)) && S.mus.list.find(q => q.u === d.url); if (x && d.title && x.n !== d.title) { x.n = d.title; save(); } });
  d.re = { ready, meta, bad }; /* обработчики событий вешаются один раз и берут текущие отсюда */ if (d.w) { d.w.load(url, { ...SCP, auto_play: false, callback: ready }); return; }
  const f = document.createElement('iframe'); f.allow = 'autoplay; encrypted-media'; f.title = 'SoundCloud'; f.src = 'https://w.soundcloud.com/player/?' + new URLSearchParams({ url, ...SCP, color: '#' + SCP.color, auto_play: false }); d.host.append(f); const w = d.w = api.Widget(f), E = api.Widget.Events;
  w.bind(E.READY, () => d.re.ready()); w.bind(E.PLAY, () => { if (d.w !== w) return; d.on = 1; d.fails = 0; d.re.meta(); musUser(d, 1); }); w.bind(E.PAUSE, () => { if (d.w !== w) return; d.on = 0; if (!(d.dur && d.dur - d.pos < 2500)) musUser(d, 0); });
  w.bind(E.PLAY_PROGRESS, e => { if (d.w !== w || d.w && !d.ready) return; d.pos = +e.currentPosition || 0; d.posT = performance.now(); if (d.pos > 0) d.on = 1; }); w.bind(E.FINISH, () => { d.on = 0; if (d.who !== 'own') return; w.getCurrentSoundIndex(i => { if (!(i < d.n - 1)) { if (d.n > 1) w.skip(0); else w.seekTo(0); d.pos = 0; d.cmd = performance.now(); w.play(); } }); }); w.bind(E.ERROR, () => d.re.bad('SoundCloud не дал включить этот трек. Возможно, он закрыт или автор запретил включать его на других сайтах.'));
}
function musSP(d, api, mine) {
  const uri = 'spotify:' + (d.who === 'own' ? d.url.replace('/', ':') : (d.url[0] === 't' ? 'track:' : 'episode:') + d.url.slice(1)); d.started = 0; { const m = /^spotify:(track|episode):(\w{22})$/.exec(uri); d.id = m ? m[1][0] + m[2] : ''; }
  { const x = S.mus.list.find(q => q.u === d.url); if (x) d.title = x.n; } if (d.w) { d.w.loadUri(uri); setTimeout(() => { if (mine()) d.ready = 1; }, 900); return; } const el = document.createElement('div'); d.host.append(el);
  api.createController(el, { uri, width: '100%', height: d.who === 'own' ? 352 : 80 }, c => { d.w = c; const up = () => { d.ready = 1; }; c.addListener('ready', up); setTimeout(up, 4000);
    c.addListener('playback_update', e => { const q = e && e.data || {}; d.pos = +q.position || 0; d.dur = +q.duration || d.dur; d.posT = performance.now(); const on = q.isPaused ? 0 : 1; if (on !== d.on) { d.on = on; if (on) { d.started = 1; d.fails = 0; } if (on || !(d.dur && d.dur - d.pos < 1500)) musUser(d, on); else if (d.who === 'own') d.started = 0; } const m = /^spotify:(track|episode):(\w{22})$/.exec(q.playingURI || ''); if (m && d.who === 'own') d.id = m[1][0] + m[2]; }); });
}
function musUser(d, on) { // игрок сам нажал «играть» или «пауза» внутри плеера
  if (d.who !== 'own' || performance.now() - d.cmd < 1500 || G.mode === 'drive') return; if (on) { MUS.hold = 0; MUS.prev = 1; if (musKind() !== d.k) { S.st = snd.st = STATIONS.findIndex(s => s.id === d.k); save(); draw(); } } else MUS.hold = 1; }
function musSet(d, play, v) { // привести плеер к нужному состоянию: команды до готовности теряются, поэтому повторяем
  const now = performance.now(); if (!d.ready || !d.w) { if (play && d.url && !d.err && now - d.t0 > 15000) { d.err = `${MNAME[d.k]} не открыл музыку. Попробуйте другую ссылку.`; musErr(d); } return; }
  if (d.k === 'sc') { const q = Math.round(clamp(v, 0, 1) * 100); if (q !== d.vol) { d.vol = q; d.w.setVolume(q); } }
  if (!!play !== d.want) { d.want = !!play; d.try = 0; d.fails = 0; } if (!!play !== !!d.on && now > d.try) { d.try = now + 2200; d.cmd = now; if (!play) d.w.pause(); else { if (d.k === 'sc') d.w.play(); else if (d.started) d.w.resume(); else d.w.play(); if (++d.fails === 4 && d.who === 'own') toast('Браузер не дал включить музыку. Откройте вкладку «Радио» и нажмите играть в плеере'); if (d.fails > 4) d.try = now + 15000; } }
}
const musPos = d => d.pos + (d.on ? performance.now() - d.posT : 0);

// ---------- Кадр ----------
function musTick(dt) {
  musPlace(); if ((MUS.t -= dt) > 0) return; MUS.t = .12; const k = musKind(), panel = $('panel').classList.contains('on') && tab === 'rad', V = S.mute ? 0 : S.vol.all / 100 * S.vol.rad / 100 * (VC.duck ? .4 : 1), me = footPose(), foot = FT.on, cock = !foot && G.cam === 0 && !car.moto;
  let own = null; if (k && S.mus[k]) { const play = !MUS.hold && S.vol.rad > 0 && (G.mode === 'drive' || panel && MUS.prev), far = foot ? Math.hypot(me.x - car.x, me.z - car.z) : 0; if (play || panel || MUS.deck[k + 'own']) { own = musDeck(k, 'own'); musLoad(own, S.mus[k]); musSet(own, play && (k === 'sc' && !IOS || far < EARSP), V * MUS.duck * (foot ? musFar(far) : cock || panel ? .85 : .6)); } }
  for (const q of ['sc', 'sp']) { const d = MUS.deck[q + 'own']; if (d && d !== own && d.on) musSet(d, 0, 0); } if (!panel) MUS.prev = 0;
  // чужая: одна, самая близкая
  let best = null, bd = EAR; if (S.mus.ear && NET.on && G.mode === 'drive') for (const o of others()) { if (!o.n.mus || o.n.f & FL.pause || srv() - o.n.t > 6000) continue; const d = Math.hypot(o.x - me.x, o.z - me.z) - (o.id === MUS.from ? 6 : 0); if (d < bd) { bd = d; best = o; } } MUS.from = best ? best.id : null; const mk = best ? best.n.mus.k : '', ownOn = !foot && S.vol.rad > 0 && !!(own && own.on || STATIONS[snd.st] && STATIONS[snd.st].src), near = best ? smooth(34, 10, bd) : 0; // near: насколько чужая машина вплотную
  const loud = best ? (S.mute ? 0 : S.vol.ear / 100 * (VC.duck ? .4 : 1)) * musFar(Math.max(0, bd)) * (cock ? .75 : 1) * (ownOn ? lerp(.6, 1, near) : 1) : 0, fs = mk[0] === 'f' && STATIONS.filter(s => s.src)[+mk.slice(1)] || null, at0 = best ? (srv() - best.n.mus.t0) / 1000 : 0, same = !!(fs && ownOn && snd.on && snd.same(fs, at0)); let pan = 0; if (best) { nt1.set(1, 0, 0).applyQuaternion(cam.quaternion); pan = clamp((nt1.x * (best.x - cam.position.x) + nt1.z * (best.z - cam.position.z)) / (bd + 4), -.7, .7); }
  if (snd.on) snd.ear(fs, at0, same ? 0 : loud, pan, cock); // та же песня в том же месте уже играет у нас: вторая копия дала бы только эхо
  const ek = mk[0] === 'c' ? 'sc' : mk[0] === 't' || mk[0] === 'e' ? 'sp' : ''; for (const q of ['sc', 'sp']) { let d = MUS.deck[q + 'ear']; if (q !== ek) { if (d && d.on) musSet(d, 0, 0); continue; }
    d = musDeck(q, 'ear'); musLoad(d, q === 'sc' ? mk.slice(1) : mk); let at = srv() - best.n.mus.t0; if (q === 'sp' && d.dur && d.dur < 31000) at %= d.dur; const live = at > -3000 && !(d.dur && at > d.dur + 1000) && (q === 'sc' && !IOS || bd < EARSP) && loud > .004; musSet(d, live, loud * S.vol.all / 100);
    if (d.ready && d.on && live && performance.now() > d.seekT && Math.abs(musPos(d) - at) > 1400 && at > 0) { d.seekT = performance.now() + 4000; d.pos = at; d.posT = performance.now(); q === 'sc' ? d.w.seekTo(Math.round(at)) : d.w.seek(Math.round(at / 1000)); } }
  { const d = MUS.deck[ek + 'ear'], on = loud > .004 && (fs ? !same && !!(snd.eq && snd.eq.S === fs) : !!(d && d.on)); MUS.duck += ((on ? 1 - .65 * near * Math.min(1, S.vol.ear / 60) : 1) - MUS.duck) * .3; } // рядом с чужой музыкой своя сама становится тише
  musNow(own, best, ek, fs);
}
const musFar = d => 1 / (1 + (d / 11) ** 1.7) * smooth(EAR, EAR * .7, d);
function musNow(own, o, ek, fs) { // строка «сейчас играет»: появляется на несколько секунд, когда трек сменился или рядом едет машина с музыкой
  const e = MUS.deck[ek + 'ear'], line = (d, who) => d && d.on && d.title ? `${who}${d.artist ? d.artist + ' — ' : ''}${d.title}` : '', now = performance.now(), say = q => { $('nowt').textContent = q; MUS.nowT = now + 7000; }, t = line(own, ''), w = o ? `У игрока ${o.name}: ` : '', q = !o ? '' : fs ? w + fs.n[0] + fs.n.slice(1).toLowerCase() : e ? line(e, w) : '';
  if (t && t !== MUS.now) { say(t); MUS.now = t; } if (!t && !(own && own.on)) MUS.now = ''; if (q) { if (q !== MUS.ear || now - MUS.earT > 45000) say(q); MUS.ear = q; MUS.earT = now; } $('now').classList.toggle('on', G.mode === 'drive' && performance.now() < MUS.nowT);
}
function musDash() { // что показать на магнитоле: [строка, подпись, столбики]
  const s = STATIONS[snd.st], n = new Date(), clock = `${n.getHours()}:${String(n.getMinutes()).padStart(2, '0')}`; if (!s || !s.f) return ['ВЫКЛ', clock, snd.bars.map(() => 0)]; if (s.src) return [s.n, s.f, snd.bars];
  const d = MUS.deck[s.id + 'own']; if (!S.mus[s.id]) return [s.n, 'нет ссылки', snd.bars.map(() => 0)]; const t = d && d.title ? (d.artist ? d.artist + ' — ' : '') + d.title : '', L = 13; let v = t || s.n; if (v.length > L) { const w = v + '   •   ', i = Math.floor(performance.now() / 260) % w.length; v = (w + w).slice(i, i + L); } const q = performance.now() / 1000; return [v, d && d.on ? s.n : MUS.hold ? 'пауза' : 'загрузка…', snd.bars.map((_, i) => d && d.on ? .18 + .55 * Math.abs(Math.sin(q * (2.1 + i * .37) + i * 1.7) * Math.sin(q * 3.9 + i)) : 0)];
}
function musNext() { const k = musKind(), d = MUS.deck[k + 'own']; if (k === 'sc' && d && d.ready && d.n > 1) { d.cmd = performance.now(); MUS.hold = 0; d.w.getCurrentSoundIndex(i => i >= d.n - 1 ? d.w.skip(0) : d.w.next()); toast('Следующий трек'); } else toast(k === 'sp' ? 'Spotify не даёт листать треки из игры, выберите их во вкладке «Радио»' : k ? 'В этой ссылке один трек. Подключите плейлист' : 'Следующий трек работает с плейлистом SoundCloud'); }

// ---------- По сети ----------
function musPack() { // ;ключ.начало: f файл игры, c SoundCloud, t и e Spotify; начало в десятых секунды по часам сервера
  const s = STATIONS[S.st]; if (!s || G.mode !== 'drive' || !S.mus.out || !(S.vol.rad > 0)) return ''; let k = '', pos = 0; if (s.src) { pos = snd.at(s); if (pos === null) return ''; k = 'f' + STATIONS.filter(q => q.src).indexOf(s); pos *= 1000; } else { const d = MUS.deck[s.id + 'own']; if (!d || !d.on || !d.id) return ''; k = (s.id === 'sc' ? 'c' : '') + d.id; pos = musPos(d); }
  const t = Math.round((srv() - pos) / 100); if (k !== MUS.key || Math.abs(t - MUS.t0) > 7) { MUS.key = k; MUS.t0 = t; } return ';' + k + '.' + MUS.t0.toString(36);
}
function musParse(q) { const m = /^(f\d|c\d{1,14}|[te][A-Za-z0-9]{22})\.([0-9a-z]{1,9})$/.exec(q || ''); return m ? { k: m[1], t0: parseInt(m[2], 36) * 100 } : null; }

// ---------- Вкладка «Радио» ----------
function drawRad() {
  const k = musKind(), M = S.mus, link = k && M[k]; $('rows').innerHTML = ROW(['Что играет', seg('st', STATIONS.map((s, i) => [i, s.id === 'song' ? s.n[0] + s.n.slice(1).toLowerCase() : MNAME[s.id] || 'Выкл']))])
    + `<h3>${k ? 'Подключить ' + MNAME[k] : 'Своя музыка'}</h3><form id="musf"><input id="musi" autocomplete="off" inputmode="url" placeholder="SoundCloud или Spotify" aria-label="Ссылка на музыку"><button class="big">Подключить</button></form>${MUS.err ? `<p class="er" role="alert">${esc(MUS.err)}</p>` : '<p>Откройте трек, плейлист или свой профиль, нажмите «Поделиться», потом «Копировать ссылку» и вставьте сюда.</p>'}`
    + (link ? `<div id="musd" style="height:${k === 'sc' ? scKind(link) ? scKind(link) === 'tracks' ? 166 : 320 : musList(link) || /^https:\/\/on\./.test(link) ? 320 : 166 : /^(track|episode)/.test(link) ? 152 : 352}px"></div>` : '')
    + (M.list.length ? `<ul class="mus">${M.list.map((x, i) => `<li><button data-mus="${i}" aria-pressed="${k === x.k && link === x.u}"><b>${esc(x.n)}</b><span>${MNAME[x.k]}${x.k === 'sc' && scKind(x.u) ? { tracks: '', playlists: ', плейлист', users: ', профиль' }[scKind(x.u)] : musList(x.u) ? ', плейлист' : ''}</span></button><button class="x" data-musx="${i}" aria-label="Убрать ${esc(x.n)}">×</button></li>`).join('')}</ul>` : '')
    + [['Громкость радио', rng_('vol.rad', 0, 150, ' %')], ['Громкость чужой музыки', rng_('vol.ear', 0, 150, ' %')], ['Мою музыку слышат рядом', seg('mus.out', YN)], ['Слышать музыку из чужих машин', seg('mus.ear', YN)]].map(ROW).join('')
    + `<p>Музыка идёт из машины: чем дальше, тем тише, за ${EAR} м не слышно. Рядом с чужой музыкой ваша сама становится тише. SoundCloud играет у всех рядом с одного места, а станции игры в онлайне у всех идут одновременно, как настоящее радио. ${k === 'sp' ? `Spotify громкость менять не даёт, поэтому другие слышат его вблизи, до ${EARSP} м, и целиком он играет только у тех, кто вошёл в Spotify в этом браузере. ` : ''}<span class="dk">Клавиши: N и B станция, K следующий трек, − и + громкость.</span></p>`; musPlace();
}
function musPlace() { // плеер нельзя переносить по странице, иначе он начнёт сначала; поэтому он лежит поверх своего места во вкладке
  const m = $('mus'), d = $('musd'), on = d && tab === 'rad' && $('panel').classList.contains('on') ? musKind() : ''; if (m.dataset.on !== on) m.dataset.on = on; if (!on) return; const a = d.getBoundingClientRect(), b = m.parentElement.getBoundingClientRect(), s = [a.left - b.left, a.top - b.top, a.width, a.height].map(Math.round).join(); if (s !== m.dataset.s) { m.dataset.s = s; const [x, y, w, h] = s.split(','); Object.assign(m.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' }); }
}
function musClick(b) { if (b.dataset.mus) { const x = S.mus.list[+b.dataset.mus]; if (x) { MUS.prev = 1; musPick(x.k, x.u); } return 1; } if (b.dataset.musx) { const x = S.mus.list[+b.dataset.musx]; if (x) musDel(x.u); return 1; } return 0; }
