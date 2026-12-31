// Бумер: BMW E38 (car/bmw.bin, собирает models/bmw_e38/scripts/game_export.py). Кузов, руки, снег и развал общие с «семёркой» (car.js), здесь размеры, приборы, экран, свет и щётки. Оси те же: вперёд +z, влево +x, вверх +y, метры.
'use strict';
const BMW = { kind: 2, FA: 1.465, RA: -1.465, WR: .335, TR: .897, XC: -.119, HW: .110, hw: .90, hl: 2.45, lamp: [0, .62, 2.12], tail: [0, .79, -2.62], pipe: [.58, .27, 2.62], ribs: 0, eye: [.406, 1.150, -.235], col: [.406, .885, .349], tilt: .576, spin0: -.0698,
  wp: [[.669, .958, .802], [.051, .964, .903]], tip: [[-.649, .020, .052], [-.655, .029, -.133]], lo: [0, .925, .918], wAxis: [0, .8398, .5429], wAmp: [1.35, 1.20], sweep: [[-.669, .115, -.05, 1.30], [-.051, .034, .20, 1.40]], swR: .65,
  plates: [[0, .413, 2.337, 0, 1], [0, .754, -2.603, 0, -1]], pine: [-.01, 1.245, .180], arm: [.406, .915, -.255], radio: [.060, .792, .296], vol: [.116, .784, .300], key: [.196, .800, .330, -1], knob: [.0245, .694, .240, .022], rim: .0168, stick: [.031, .540, .175],
  mirs: [[.212, .044, [0, 1.280, .1655], [0, 0, -1]], [.142, .111, [.9205, .966, .5685], [0, 0, -1]], [.142, .111, [-.9205, .966, .5685], [0, 0, -1]]],
  fn: { side: '1.146-.39*p.y', sk: '.39', wn: '.8398,.5429', wp: '.925,.878', rn: '.895,-.446', rp: '1.,-1.8', roof: '1.372',
    win: 'bar(.94,1.305,q.y,.012)*smoothstep(.71,.68,abs(q.x)+(q.y-.925)*.30)', rear: '.35*bar(1.,1.295,q.y,.02)*smoothstep(.62,.57,abs(q.x))',
    door: 'float y=bar(.93,1.305,q.y,.012), f=.62-(q.y-.92)*1.05, r=-1.31+(q.y-.94)*.95; return y*(bar(-.262,f,q.z,.014)+.5*bar(r,-.325,q.z,.014));',
    gv: '.34,.955,.37', gc: '.80,.86,1.', rv: '-.055,.813,.20', rc: '.22,.40,1.', strip: 'lp.y>1.29&&lp.y<1.36&&lp.z>.15&&lp.z<.34&&abs(lp.x)<.66', trim: 'lp.y>.55&&lp.y<1.45&&abs(lp.z+.45)<1.27&&dot(ln,vec3(lp.x,(lp.y-1.)*.8,(lp.z+.40)*.50))<0.&&abs(lp.x)<.80', trimC: '.085,.086,.090',
    kit: `vec4 ph=vec4(0.); { vec3 am=abs(normalize(vM)); vec2 a1=vec2((lp.z+2.6)/5.1,(lp.y-.2)/.8),a2=vec2((lp.x+.8)/1.6,1.-(lp.z-.92)/1.3),a3=vec2((lp.x+.64)/1.28,(lp.z+1.22)/1.52);
      vec4 L=texture2D(uPhL,a1),R=texture2D(uPhR,a1),H=texture2D(uPhH,a2),T=texture2D(uPhT,a3); vec2 e1=step(abs(a1-.5),vec2(.5)),e2=step(abs(a2-.5),vec2(.5)),e3=step(abs(a3-.5),vec2(.5));
      ph=(lp.x>0.?L:R)*e1.x*e1.y*step(.45,am.x)*step(.70,abs(lp.x))*(1.-step(.5,lp.z)*step(lp.z,.75)*step(.905,lp.y)); // без зеркала
      ph=mix(ph,H,e2.x*e2.y*step(.55,am.y)*step(.62,lp.y)); ph=mix(ph,T,e3.x*e3.y*step(.5,am.y)*step(1.27,lp.y)); } `, // те же места, что KB в garage.js
    arch: ['.97', '1.97'], back: '-2.42,-2.58', snow: ['1.45,2.30', '.72,.92'] },
  lamps(M, lens, h, brake, rev) { M.Halo.uniforms.uEm.value.set(3.2 * h, 3.2 * h, 2.6 * h); M.Bulb.uniforms.uEm.value.set(5 * h, 5 * h, 4.6 * h); M.LampReflector.uniforms.uEm.value.set(.10 * h, .10 * h, .09 * h); M.Bowl.uniforms.uEm.value.set(.03 * h, .03 * h, .026 * h); lens.uniforms.uOn.value = .04 * h; M.Tail.uniforms.uEm.value.set(.35 * h + 4.2 * brake, .10 * h + 2.4 * rev, 0); },
  lay(g, i, k, ws) { // стекло гнутое: щётка наклоняется, чтобы идти по нему, а не сквозь него
    const at = (x, v) => { const j = clamp((v / ws.h - .03) / .94, 0, 1) * ws.nv, a = Math.min(ws.nv - 1, j | 0), row = r => { const o = r * (ws.nu + 1), x0 = ws.P[o][0], x1 = ws.P[o + ws.nu][0], q = clamp((x0 - x) / (x0 - x1), 0, 1) * ws.nu, b = Math.min(ws.nu - 1, q | 0), D = p => p[1] * ws.out[1] + p[2] * ws.out[2]; return lerp(D(ws.P[o + b]), D(ws.P[o + b + 1]), q - b); }; return lerp(row(a), row(a + 1), j - a); };
    const n = B1.set(...this.wAxis).normalize(), t0 = this.tip[i], L = Math.hypot(...t0), d = B2.set(...t0).applyQuaternion(g.quaternion), P = this.wp[i], lo = this.lo, v = (y, z) => (y - lo[1]) * ws.up[1] + (z - lo[2]) * ws.up[2];
    const up = at(P[0] + d.x, v(P[1] + d.y, P[2] + d.z)) - at(P[0] + t0[0], v(P[1] + t0[1], P[2] + t0[2])); g.quaternion.premultiply(BQ.setFromAxisAngle(d.cross(n).normalize(), Math.asin(clamp(up / L, -.4, .4))));
    // внизу щётка выгнута по стеклу, поднятая почти прямая: выгиб от прямой «ось — конец» убирается линейным сжатием вдоль нормали
    const c = B1.dot(B2.set(...t0)) / (L * L), q = -.85 * k, w = [B1.x - c * t0[0], B1.y - c * t0[1], B1.z - c * t0[2]], N = [B1.x, B1.y, B1.z], e = (a, b) => (a === b ? 1 : 0) + q * N[a] * w[b]; BM.set(e(0, 0), e(0, 1), e(0, 2), 0, e(1, 0), e(1, 1), e(1, 2), 0, e(2, 0), e(2, 1), e(2, 2), 0, 0, 0, 0, 1);
    const u = B2.set(...t0).cross(B1).normalize(), U3 = [u.x, u.y, u.z], z = (a, b) => (a === b ? 1 : 0) - .7 * k * U3[a] * U3[b]; BM2.set(z(0, 0), z(0, 1), z(0, 2), 0, z(1, 0), z(1, 1), z(1, 2), 0, z(2, 0), z(2, 1), z(2, 2), 0, 0, 0, 0, 1); // и выгиб вбок
    g.matrixAutoUpdate = false; g.updateMatrix(); g.matrix.multiply(BM2).multiply(BM); g.matrixWorldNeedsUpdate = true; },
  dash({ body, lit, face, cv, nav, stick }) {
    // стрелки: центры, радиусы и углы шкал взяты из модели (scripts/interior.py, gauge)
    const N = v3(0, .2874, -.9578).normalize(), X = v3(-1, 0, 0), Q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, N.clone().cross(X), N)), RD = Math.PI / 180, white = lit(null, 1.7, '#fff4ec');
    const needle = (x, y, z, r) => { const o = new THREE.Group(), q = new THREE.Group(), b = new THREE.Mesh(new THREE.BoxGeometry(r * .92, r * .034, .0008), white); o.position.set(x, y, z).addScaledVector(N, .0006); o.quaternion.copy(Q); b.position.x = r * .34; q.add(b); o.add(q); body.add(o); return q; };
    const spd = needle(.385, .9343, .4541, .050), tach = needle(.277, .9305, .4529, .050), fuel = needle(.467, .919, .4495, .026), temp = needle(.197, .9132, .4478, .026), s = [0, 0];
    // экран на консоли: навигатор или меню, под ними музыка и часы; на магнитоле название станции
    const n = [.2103, .1592, -.9646], [g, t] = cv(512, 448), radioMesh = face(.1105, .0965, lit(t, 1.25), [-.0552, .8133, .2807], n), [gl, tl] = cv(512, 86); face(.0668, .0112, lit(tl, .9), [.0851, .8117, .3127], n); let name0 = null, navA = [0, 0, 0, 1], navOn = null;
    const F = '"Sofia Sans",Arial', top = () => { navOn = nav.visible; g.save(); g.beginPath(); g.rect(0, 0, 512, 288); g.clip(); if (navOn) { g.scale(4 / 3, 4 / 3); navDraw(g, '#07205c', ...navA); } else { g.fillStyle = '#07205c'; g.fillRect(0, 0, 512, 288); g.textAlign = 'center'; g.fillStyle = '#ff8a5c'; g.font = '700 38px ' + F; g.fillText('MENU', 256, 44); g.textAlign = 'left'; g.fillStyle = '#8f8d6a'; g.fillRect(20, 64, 224, 42); g.fillStyle = '#e8eeff'; g.font = '600 31px ' + F; ['Bordcomputer', 'GPS-Navigation', 'Telefon', 'Code', 'Einstellungen'].forEach((w, i) => g.fillText(w, 30, 96 + i * 44)); ['TV', 'DSP', 'Standheizung'].forEach((w, i) => g.fillText(w, 280, 96 + i * 44)); } g.restore(); t.needsUpdate = true; };
    return { radioMesh,
      drawNav(dir, dist, sp, sharp) { navA = [dir, dist, sp, sharp]; top(); },
      drawRadio(name, sub, bars) { if (navOn !== nav.visible) top(); g.fillStyle = '#041440'; g.fillRect(0, 288, 512, 112); g.textAlign = 'left'; g.save(); g.beginPath(); g.rect(0, 288, 380, 112); g.clip(); g.fillStyle = '#fff'; g.font = '700 42px ' + F; g.fillText(name, 20, 338); g.fillStyle = '#b9c8f5'; g.font = '500 29px ' + F; g.fillText(sub, 20, 380); g.restore();
        for (let i = 0; i < 8; i++) { const h = 6 + bars[i] * 80; g.fillStyle = '#ff9a66'; g.fillRect(396 + i * 13, 392 - h, 9, h); }
        const d = new Date(), p2 = v => String(v).padStart(2, '0'); g.fillStyle = '#d9cf9a'; g.fillRect(0, 400, 512, 48); g.fillStyle = '#1c1a10'; g.font = '600 31px ' + F; g.fillText(`${p2(d.getDate())}.${p2(d.getMonth() + 1)}.${d.getFullYear()}`, 20, 435); g.textAlign = 'right'; g.fillText(`${d.getHours()}:${p2(d.getMinutes())}`, 492, 435); t.needsUpdate = true;
        if (name !== name0) { name0 = name; gl.fillStyle = '#b9b9ea'; gl.fillRect(0, 0, 512, 86); gl.fillStyle = '#15152a'; gl.textAlign = 'center'; gl.font = '600 56px ' + F; gl.fillText(name, 256, 63, 490); tl.needsUpdate = true; } },
      gauges(v, rpm, o) { spd.rotation.z = (222 - 264 * clamp(v / 260, 0, 1.02)) * RD; tach.rotation.z = (222 - 242 * clamp(rpm / 7000, 0, 1.03)) * RD; [.62, rpm > 300 ? .5 : .08].forEach((a, i) => { s[i] += (a - s[i]) * .01; }); fuel.rotation.z = (200 - 220 * s[0]) * RD; temp.rotation.z = (200 - 220 * s[1]) * RD;
        const a = o.gear === 0 ? -.10 : o.run ? -.24 : 0; stick.rotation.x += (a - stick.rotation.x) * .12; } }; } }; // селектор: P на стоянке, R назад, D вперёд
const B1 = v3(), B2 = v3(), BQ = new THREE.Quaternion(), BM = new THREE.Matrix4(), BM2 = new THREE.Matrix4();

let bmwJob = null, bmwMir = null;
async function loadBmw(progress = () => { }) {
  const r = await fetchTry('car/bmw.bin?v=1'), buf = await r.arrayBuffer(), n = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), o = 4 + n; progress(.7);
  const tl = new THREE.TextureLoader(), [tail, wood] = await Promise.all(['tail', 'wood'].map(k => tl.loadAsync(`car/bmw_${k}.webp`))); for (const t of [tail, wood]) { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  for (const k in h.mats) CMAT[k] = h.mats[k][0]; for (const p of h.parts) p.geo = carGeo(p, buf, h.scale, o); const c = garCv(1000, 215); garPlateUa(c, 'FLY 464'); progress(1);
  return { h, parts: h.parts, tex: { tail, wood, plate: garTex(c) } };
}
function needBmw(progress) { // собирается один раз: своя машина и образец для чужих
  return bmwJob || (bmwJob = loadBmw(progress).then(async d => { const v = VEH[2] = buildCar(d, bmwMir, BMW); v.plate0 = d.tex.plate; v.car.visible = false; VEH[2] = null; await warm(v.car, cam, main); main.add(v.car); return VEH[2] = v; }).catch(e => { bmwJob = null; throw e; })); }
function garPlateUa(c, txt) { // украинский номер, как на модели
  const g = c.getContext('2d'), W = c.width, H = c.height; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#e9eaec'; g.fillRect(0, 0, W, H); g.fillStyle = '#0b3fa8'; g.fillRect(0, 0, 92, H); g.fillStyle = '#1f6fe0'; g.fillRect(20, 34, 52, 20); g.fillStyle = '#f2c21a'; g.fillRect(20, 54, 52, 20); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.font = '700 46px "Sofia Sans",Arial'; g.fillText('UA', 46, 160);
  g.strokeStyle = '#101113'; g.lineWidth = 10; g.strokeRect(5, 5, W - 10, H - 10); g.fillStyle = '#101113'; g.font = '700 186px "Sofia Sans",Arial'; g.fillText(txt, 92 + (W - 92) / 2, H / 2 + 12, W - 150); }
