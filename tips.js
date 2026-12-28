// Подсказки в начале игры: по одной, следующая приходит, когда водитель сделал то, о чём просили.
'use strict';
const kb = s => `<kbd>${s}</kbd>`, TIP = { i: -1, t: 0, ok: 0, cam: 0 };
const how = (keys, mouse, touch, pad) => padOn ? pad : matchMedia('(pointer:coarse)').matches ? touch : byMouse() ? mouse : keys; // чем сейчас рулят
const TIPS = [ // текст, выполнено ли, сколько держать условие и сколько ждать самое большее, с
  [() => how(`${kb('W')} газ, ${kb('S')} тормоз`, `${kb('W')} газ, колёсико его меняет, ${kb('Shift')} полный. ${kb('S')} тормоз`, 'Кнопка «Газ» справа внизу, рядом «Тормоз»', 'Правый курок газ, левый тормоз'), () => car.vf > 6, .3, 30],
  [() => how(`${kb('A')} и ${kb('D')} поворачивают руль`, 'Ведите мышь вбок: руль стоит там, где крестик', 'Рулите кнопками «Влево» и «Вправо»', 'Рулите левым стиком'), () => Math.abs(I.steer) > .2 && car.sp > 3, .5, 20],
  [() => `Сорвите машину в занос: на скорости поверните и дёрните ручник, ${how(kb('Пробел'), kb('Пробел'), 'кнопка «Ручник»', 'кнопка A')}`, () => I.hb > .5 && car.sp > 5, .1, 30],
  [() => 'Ловите занос: руль против заноса, газ не бросайте. Чем дольше едете боком, тем больше очков', () => G.drT > 1.5 || G.pts > 0, 0, 30],
  [() => how(`${kb('C')} меняет камеру. Снаружи колёсико двигает её ближе и дальше`, `${kb('C')} меняет камеру. Снаружи колёсико без газа двигает её ближе и дальше`, 'Значок камеры вверху меняет вид', 'Кнопка Y меняет камеру'), () => G.cam !== TIP.cam, 0, 14],
  [() => how(`${kb('R')} вернёт на дорогу, ${kb('O')} фоторежим, ${kb('Esc')} пауза и настройки`, `${kb('R')} вернёт на дорогу, ${kb('O')} фоторежим, ${kb('Esc')} пауза и настройки`, 'Вверху фоторежим и пауза. В паузе настройки', 'Back вернёт на дорогу, Start пауза и настройки'), () => false, 0, 9],
];
function tipShow() { const t = TIPS[TIP.i]; if (!t) return; TIP.html = t[0](); $('tipt').innerHTML = TIP.html; $('tipn').textContent = `${TIP.i + 1} из ${TIPS.length}`; $('tip').hidden = false; }
function tipNext() { TIP.i++; TIP.t = TIP.ok = 0; TIP.cam = G.cam; if (TIP.i >= TIPS.length) return tipEnd(); tipShow(); }
function tipStart() { if (S.tips && TIP.i < 0) tipNext(); }
function tipEnd() { TIP.i = -1; $('tip').hidden = true; S.tips = 0; save(); }
function tipStop() { TIP.i = -1; $('tip').hidden = true; } // вышли в меню: в следующий раз начнутся сначала
function tipTick(dt) {
  if (TIP.i < 0) return; const t = TIPS[TIP.i]; TIP.t += dt; if (t[1]()) { if ((TIP.ok += dt) >= t[2] && TIP.t > 1.6) return tipNext(); } if (TIP.t > t[3]) return tipNext();
  if (t[0]() !== TIP.html) tipShow(); // сменили руль на ходу
}
function tipInit() { $('tips').onclick = () => { tipEnd(); $('tips').blur(); }; }
