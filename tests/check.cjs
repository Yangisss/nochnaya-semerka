// Быстрая проверка перед выкладкой: node tests/check.cjs. Без браузера и без установки пакетов.
// Ловит то, что ломает сайт целиком: ошибку в коде, забытый файл, одинаковые имена, испорченные правила базы, сбой в деньгах и письмах про гонку.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), ROOT = path.join(__dirname, '..'), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\r/g, ''); let bad = 0; const late = [];
const ok = (c, s) => { if (!c) { bad++; console.log('ОШИБКА: ' + s); } }, is = (a, b, s) => ok(JSON.stringify(a) === JSON.stringify(b), `${s}: вышло ${JSON.stringify(a)}, ждали ${JSON.stringify(b)}`);
// файлы страницы на месте, скрипты читаются и не спорят за имена
const html = rd('index.html'), src = [...html.matchAll(/<script src="([^":]+?)(?:\?v=\d+)?"/g)].map(m => m[1]), refs = [...src, ...[...html.matchAll(/(?:href)="((?:img\/|style)[^"?]+)/g)].map(m => m[1]), 'img/preview.jpg'];
for (const f of refs) ok(fs.existsSync(path.join(ROOT, f)), 'нет файла ' + f); ok(src.length > 15, 'в index.html мало скриптов');
for (const f of src) try { new vm.Script(rd(f), { filename: f }); } catch (e) { ok(0, `${f}: ${e.message}`); }
try { new vm.Script(src.map(f => rd(f).replace(/^'use strict';/m, '')).join('\n;')); } catch (e) { ok(0, 'одно имя в двух файлах: ' + e.message); }
for (const f of src) for (const m of rd(f).replace(/^\s*\/\/.*$/gm, '').matchAll(/['"`]((?:car|moped|tex|snd|bmw)\/[\w.-]+\.(?:bin|json|webp|png|js|ogg|mp3))/g)) ok(fs.existsSync(path.join(ROOT, m[1])), `${f} грузит ${m[1]}, а такого файла нет`);
for (const k of ['city', 'places', 'parked']) ok(fs.existsSync(path.join(ROOT, `car/${k}.bin`)), 'нет моделей ' + k);
for (const k of ['kamaz', 'fura', 'gazel', 'uaz', 'paz', 'niva']) ok(fs.existsSync(path.join(ROOT, `car/truck_${k}.bin`)), 'нет грузовика ' + k);
for (const f of src) for (const m of rd(f).matchAll(/(?:\bmat\(|fragmentShader: |vertexShader: )'[^'\n]*'/g)) ok(!/\/\/(?!\/)/.test(m[0]), `${f}: комментарий // в однострочном шейдере съест код`);
// правила базы
let R; try { R = JSON.parse(rd('database.rules.json')).rules; } catch (e) { ok(0, 'database.rules.json: ' + e.message); }
if (R) { ok(R['.read'] === false && R['.write'] === false, 'база открыта целиком'); for (const k of ['drift', 'save', 'online']) ok(R[k], 'в правилах нет ' + k); ok(/auth\.uid === \$uid/.test(R.drift.$uid['.write']), 'чужую строку топа можно менять'); }
// деньги, задания и письма: код игры с заглушками вместо браузера и графики
const stub = () => { const f = function () { }; return new Proxy(f, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : k === 'length' ? 0 : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : k === 'prototype' ? t.prototype : box, apply: () => box, construct: () => box, set: () => true }); }, box = stub();
const store = {}, C = vm.createContext({ console, Math, Date, JSON, performance, setTimeout: () => 0, clearTimeout() { }, THREE: box, localStorage: { getItem: k => k in store ? store[k] : null, setItem: (k, v) => store[k] = v }, out: [] });
C.window = C; const cut = (f, a, b) => { const s = rd(f), i = s.indexOf(a), j = s.indexOf(b, i); if (i < 0 || j < 0) { ok(0, `${f}: не нашёл «${a}»`); return ''; } return s.slice(i, j) + '\n'; };
try {
  vm.runInContext(cut('world.js', 'const ROAD =', '\n') + cut('world.js', 'const clamp', '\n') + cut('world.js', 'const lerp', '\n') + cut('world.js', 'const smooth', '\n') + cut('world.js', 'function rng', '\n}')+'}' + `
    const toast=s=>out.push(s),num=n=>String(n),km=m=>m/1000,esc=String,snd={tock(){},thump(){},knock(){}},G={mode:'drive',t:0,dr:0},car={kind:0,sp:0,s:100},view={},FT={on:0},RD={on:0},NET={on:1,id:'me-0000',all:new Map()},SKY={day:0},CMAT={},UI={res:null},BRD={},TALK={hide:new Set()},uidOf=id=>id.split('-')[0],srv=()=>1e6,SMAX=1e6,RIMS=[...'01234567'].map(i=>['д'+i,[1,1,1]]),draw=()=>{},best=()=>{},lbSend=()=>{},garS=()=>S,garK=k=>k,garApply=()=>{},setVeh=()=>{},from='menu',tab='',trCars=()=>[];
    const E=()=>({hidden:true,textContent:'',children:[]}),EL={},$=i=>EL[i]||(EL[i]=E());
    const S={uid:'',cash:0,earn:0,own:[],neon:0,rim:0,q:{day:0,t:[],all:0},jobs:{},routes:{},fruit:0,tun:{0:{},1:{},2:{}},gm:1,goal:'',tot:0,km:0,sp:0,sk:0,best:0,sent:0,sb:0,bestDrift:0,bestAng:0,traf:1,sky:{cl:30,fog:100}},KEY='k';
    ` + cut('game.js', 'const PSUM', '\n') + cut('game.js', 'const save =', '\n') + ['quest.js', 'tune.js', 'route.js'].map(f => rd(f).replace("'use strict';", '')).join('\n'), C);
  const t = q => vm.runInContext(q, C);
  t('globalThis.uiCash=()=>{};tunApply=()=>{}'); // экран и 3D здесь не нужны
  t(`buy('v2')`); is(t('S.own'), [], 'купили бумер без денег'); t(`S.cash=30000;buy('v2');buy('v2')`); is(t('[S.cash,S.own]'), [5000, ['v2']], 'покупка бумера'); is(t(`[has('v0'),has('v1'),has('v2'),has('r0')]`), [true, false, true, true], 'что куплено');
  is(t('new Set(dayTasks().map(q=>q.id)).size'), 3, 'три разных задания дня'); is(t('JSON.stringify(dayTasks())===JSON.stringify((S.q.day=0,dayTasks()))'), true, 'задания дня одинаковы весь день');
  t(`S.cash=S.earn=0;S.q={day:today(),t:[{id:'one',l:0,v:0,ok:0},{id:'sum',l:0,v:0,ok:0},{id:'km',l:0,v:0,ok:0}],all:0};qGot('one',700);qGot('sum',2000);qGot('sum',1500);qGot('km',3);qGot('km',2);qGot('one',9999)`); is(t('[S.cash,S.q.all]'), [400 + 500 + 400 + 1000 + t('lvPay(2)+lvPay(3)'), 1], 'награда за задания и два новых уровня, один раз');
  is(t('JOBS.filter(jobOpen).map(j=>j.id)'), ['t1', 'd1', 'c1'], 'открыты только первые заказы'); ok(t('JOBS.every(j=>j.pay>0&&j.len>=500&&(j.k==="drift"?j.goal>0:j.len/j.lim<25))'), 'заказ с невозможным временем');
  // маршруты, уровни, тюнинг
  is(t('ROUTES.length+":"+new Set(ROUTES.map(r=>r.id)).size+":"+new Set(ROUTES.map(r=>r.m)).size'), '20:20:4', 'по пять маршрутов на карту'); is(t('ROUTES.filter(rtOpen).map(r=>r.id)'), ['00', '10', '20', '30'], 'открыты только первые маршруты'); ok(t('ROUTES.every(r=>r.lim>0&&r.len/r.lim<20&&r.pay>0&&r.dr>0)'), 'маршрут с невозможным временем');
  is(t('[lvOf(0),lvOf(lvNeed(5)),lvOf(lvNeed(5)-1),lvOf(1e9)]'), [1, 5, 4, 50], 'уровни'); ok(t('[...Array(49)].every((_,i)=>lvNeed(i+2)>lvNeed(i+1))'), 'уровни не по порядку');
  is(t("rtJoin({'00':[1,80,500]},{'00':[6,70,300],'01':[7,0,9],'xx':[1,1,1],'02':'взлом'})"), { '00': [7, 70, 500], '01': [7, 0, 9] }, 'звёзды двух устройств складываются');
  delete store.k; t(`S.cash=1e6;S.earn=0;S.own=[];S.tun={0:{},1:{},2:{}};buy('p0s3')`); is(t('S.own'), [], 'крыло куплено без нужного уровня'); t(`S.earn=1e6;buy('p0s3')`); is(t('[S.own,S.tun[0].s,1e6-S.cash]'), [['p0s3'], 3, 9000], 'покупка тюнинга');
  is(t('tunPack()'), '300000000000' + '70', 'набор одной строкой'); is(t("(o=>[o.s,o.y,o.q])(tunParse('30000900000070',0))"), [3, 0, 0], 'чужой набор читается, лишнее отброшено'); is(t("tunParse('<script>',0).s"), 0, 'чужая строка тюнинга'); delete store.k; t(`S.own=[];`); is(t('tunPack()'), '', 'некупленная деталь не уходит в сеть'); ok(t("Object.keys(PRICE).filter(k=>k[0]==='p').every(k=>PRICE[k]>0&&goods(k))"), 'деталь без цены');
  delete store.k; t(`S.cash=100;S.earn=900;S.own=['v1'];wTake({cash:700,earn:2000,own:['r1','взлом'],neon:99,q:null,jobs:{}})`); is(t('[S.cash,S.earn,S.own,S.neon]'), [700, 2000, ['v1', 'r1'], 7], 'два кошелька складываются'); is(t('wTake({cash:"1",own:5})'), false, 'битый кошелёк не принят');
  store.k = JSON.stringify({ uid: '', tot: 500, km: 0, sp: 0, sk: 0, cash: 50, earn: 50, best: 5000, sent: 0, sb: 0, bestDrift: 0, own: ['n1'] }); t(`S.tot=100;S.cash=10;S.earn=10;S.best=1;snap();saved.tot=saved.cash=saved.earn=0;S.own=['v1'];save()`); is(t('[S.tot,S.cash,S.best,S.own]'), [600, 60, 5000, ['v1', 'n1']], 'две вкладки не затирают друг друга');
  t(`NET.all.set('друг-0001',{id:'друг-0001',name:'Друг',n:{s:100,t:1e6,f:0}})`); const call = o => { t('RUN.ask=null;RUN.on=0'); t(`runMail('друг-0001',${JSON.stringify({ t: 'g', a: 'call', id: 'abcd1234', k: 'race', s: 500, at: 1e6 + 12000, ...o })})`); return !!t('RUN.ask'); };
  ok(call({}), 'приглашение на гонку не дошло'); ok(!call({ s: 1e12 }), 'принят старт за тысячи километров'); ok(!call({ s: 'NaN' }), 'принят старт не числом'); ok(!call({ at: 1e6 + 9e9 }), 'принят старт через месяц'); ok(!call({ k: 'x' }), 'принят неизвестный заезд'); ok(!t(`runMail('друг-0001',{t:'q'})`), 'гонка съела чужое письмо'); ok(!t(`runMail('друг-0001',null)`), 'пустое письмо');
  t(`S.q={day:today(),t:[{id:'fast',l:1,v:0,ok:0}],all:0};qk.sp=0;for(const v of [94,94.6]){car.sp=v/3.6;qFrame(.016)}`); is(t('[kmh(car.sp),S.q.t[0].ok]'), [95, 1], 'на спидометре 95, а задание «разогнаться до 95» не засчитано');
  t(`Object.assign(BRD,{url:'x',user:{uid:'u',getIdToken:()=>Promise.reject(Error('нет сети'))}})`); late.push(t('wCloud()').then(() => 0, () => ok(0, 'кошелёк без сети роняет вход')));
  // друг заговорил: метка не должна портить вид его машины (o.tk), иначе грузовик из ничего и падение игры
  ok(!/\.tk\s*=\s*\w+\.talk/.test(rd('net.js')), 'голос друга записан поверх вида грузовика'); const enter = cut('net.js', 'async function netEnter', '\n}'); ok(/runStop\(\)/.test(enter) && enter.indexOf('runStop()') < enter.indexOf('NET.on = 1'), 'заказ из одиночной поездки попадает в комнату');
} catch (e) { ok(0, 'проверка логики упала: ' + e.stack.split('\n').slice(0, 3).join(' ')); }
Promise.all(late).then(() => { console.log(bad ? `Ошибок: ${bad}` : 'Всё в порядке'); process.exit(bad ? 1 : 0); });
