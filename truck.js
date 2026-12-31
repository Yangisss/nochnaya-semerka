// Грузовики в трафике: КамАЗ с тентом, фура с поворотным прицепом и «Газель» с будкой (car/truck_*.bin, собирает models/trucks/export.py).
// Каждая машина это одна сетка: цвет, шероховатость и свет лежат прямо в вершинах, поэтому грузовик рисуется дешевле легковой. Оси как у всех: вперёд +z, влево +x, вверх +y.
'use strict';
const TRK = { // lf и lb: от начала координат до переднего и заднего края; w и h: половина ширины и высота; m масса; p цвета кабины; rp голос мотора
  3: { f: 'kamaz', lf: 3.2, lb: 4.3, w: 1.25, h: 3.3, m: 9500, RA: -2.58, TR: .93, XC: 0, lamp: [0, .9, 3.1], rp: .52, p: [[.62, .13, .02], [.62, .13, .02], [.05, .14, .34], [.20, .22, .10]] },
  4: { f: 'fura', lf: 3.33, lb: 2.8, w: 1.27, h: 3.7, m: 16000, RA: -1.9, TR: .93, XC: 0, lamp: [0, .8, 3.2], rp: .46, p: [[.035, .09, .26], [.55, .56, .55], [.40, .03, .03]], tl: { half: 6.8, back: 12.1 } }, // back: сколько от шкворня до задних осей с запасом
  5: { f: 'gazel', lf: 2.45, lb: 2.84, w: 1.04, h: 2.75, m: 3200, RA: -1.45, TR: .80, XC: 0, lamp: [0, .8, 2.4], rp: .85, p: [[.62, .62, .58], [.62, .62, .58], [.10, .25, .45], [.60, .42, .06]] } };
const TKSM = { mat: null, job: {} };
function trkMat() {
  return mat(/* glsl */`attribute vec3 col,mp; attribute float ao; varying vec3 vP,vN,vL,vC,vM; varying float vA; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vN=mat3(modelMatrix)*normal; vL=position; vC=col; vM=mp; vA=ao; gl_Position=projectionMatrix*viewMatrix*w; }`, /* glsl */`
    varying vec3 vP,vN,vL,vC,vM; varying float vA; uniform vec3 uPaint; uniform float uOn,uBr,uWh; uniform sampler2D uSnow,uNoise; uniform samplerCube uEnv; uniform float uEnvO;
    void main(){ vec3 n=normalize(vN),V=normalize(cameraPosition-vP); if(dot(n,V)<0.) n=-n; float id=floor(vM.z+.5),r=vM.x,mt=vM.y; vec3 b=id>3.5?uPaint:vC;
      vec2 q=abs(vN.y)>.6?vL.xz:abs(vN.x)+abs(vN.z)>1.2?vL.zy+vL.xx*.3:vL.zy; float n1=texture2D(uNoise,q*.45).r,n2=texture2D(uSnow,q*.8).r;
      if(uWh<.5){ float d=smoothstep(1.55+(n1-.5)*1.3,.35,vL.y)*(.45+.5*n2); b=mix(b,vec3(.20,.185,.168),d*.75); r=mix(r,.85,d); mt*=1.-d; float s=smoothstep(.72,.95,n.y)*smoothstep(1.0,1.5,vL.y)*smoothstep(.22,.42,n1*.6+n2*.4); b=mix(b,vec3(.80,.85,.93)*(.6+.5*n2),s*.92); r=mix(r,.95,s); mt*=1.-s; } /* грязь понизу, снег сверху */
      vec3 l=lamps(vP,n,.10)+head(vP,n,.25)+tail(vP)+AMB*(.75+.45*n.y); vec3 c=b*l*(1.-mt)*mix(.25,1.,vA);
      if(uEnvO>.5){ float f=pow(1.-max(dot(n,V),0.),5.); vec3 F=mix(vec3(.04),b,mt)+(1.-r)*f*.75; c+=min(textureLod(uEnv,reflect(-V,n),r*6.).rgb,vec3(4.))*F*(1.-r*.6)*vA; }
      if(id>.5&&id<1.5) c+=vec3(1.,.88,.66)*4.6*uOn*smoothstep(.1,.6,abs(normalize(vN).z)+.4); else if(id>1.5&&id<2.5) c+=vec3(1.,.035,.02)*(.40*uOn+3.6*uBr); else if(id>2.5&&id<3.5) c+=vec3(1.,.42,.05)*.55*uOn;
      gl_FragColor=vec4(finish(c,vP),1.); }`, { uPaint: { value: v3(1, 1, 1) }, uOn: { value: 1 }, uBr: { value: 0 }, uWh: { value: 0 }, uEnv: UC.uEnv, uEnvO: UC.uEnvO }, { side: THREE.DoubleSide }); }
function trkGeo(p, H, buf, o) {
  const g = new THREE.BufferGeometry(), a = new Int16Array(buf, o + p.p, p.n * 4), b = new Int8Array(buf, o + p.nn, p.n * 4), P = new Float32Array(p.n * 3), N = new Float32Array(p.n * 3), C = new Float32Array(p.n * 3), M = new Float32Array(p.n * 3), A = new Float32Array(p.n);
  for (let i = 0; i < p.n; i++) { const m = H.mats[a[i * 4 + 3]]; for (let k = 0; k < 3; k++) { P[i * 3 + k] = a[i * 4 + k] * H.scale; N[i * 3 + k] = b[i * 4 + k] / 126; C[i * 3 + k] = m[0][k]; M[i * 3 + k] = m[k + 1]; } A[i] = b[i * 4 + 3] / 126; }
  for (const [k, v, n] of [['position', P, 3], ['normal', N, 3], ['col', C, 3], ['mp', M, 3], ['ao', A, 1]]) g.setAttribute(k, new THREE.BufferAttribute(v, n)); g.setIndex(new THREE.BufferAttribute(p.w ? new Uint32Array(buf, o + p.ix, p.i) : new Uint16Array(buf, o + p.ix, p.i), 1)); g.computeBoundingSphere(); return g; }
function trkNeed(kind) { // модель догружается уже в поездке, шейдер собирается до того, как машина появится
  const T = TRK[kind]; if (T.d || TKSM.job[kind]) return; TKSM.job[kind] = (async () => { const r = await fetchTry(`car/truck_${T.f}.bin?v=2`), buf = await r.arrayBuffer(), n = new DataView(buf).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), G = {}; for (const k in H.parts) G[k] = trkGeo(H.parts[k], H, buf, 4 + n);
    T.d = { G, M: H.meta, cen: H.cen }; if (!NET.root) netScene(); ghostPrep(kind); T.ok = 1; })().catch(e => { console.warn(T.f, e); setTimeout(() => delete TKSM.job[kind], 20000); }); }
function ghostTruck(kind) {
  const T = TRK[kind], { G, M, cen } = T.d, root = new THREE.Group(), car = new THREE.Group(), body = new THREE.Group(), m = trkMat(), wm = trkMat(), W = []; wm.uniforms.uWh.value = 1; root.add(car); car.add(body); const mesh = (g, q, p) => { const e = new THREE.Mesh(g, q); p.add(e); return e; }; mesh(G.body, m, body);
  const wheel = (g, x, z, p, st) => { for (const s of [1, -1]) { const a = new THREE.Group(), b = new THREE.Group(); a.position.set(-s * x, M.WR, z); if (s < 0) b.rotation.y = Math.PI; a.add(b); p.add(a); W.push({ a, w: mesh(g, wm, b), s, st }); } };
  wheel(G.wheel, M.TF, M.FA, car, 1); for (const z of M.RA) wheel(G.wheelr, M.TR, z, car, 0); let tr = null;
  if (G.trailer) { tr = new THREE.Group(); tr.position.z = M.kp; const q = new THREE.Group(); q.position.z = cen.trailer - M.kp; tr.add(q); mesh(G.trailer, m, q); for (const z of M.ta) wheel(G.twheel, M.tt, z - cen.trailer, q, 0); const s = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), netSh()); s.scale.set(3.3, 1, 14.4); s.position.y = .03; q.add(s); car.add(tr); }
  return { moto: 0, kind, root, car, body, small: [], fr: body, wear() { }, own: { uCarInv: { value: new THREE.Matrix4() }, uCarC: { value: v3() }, uTint: m.uniforms.uPaint, uAmb: { value: v3() } }, lights(br) { m.uniforms.uBr.value += (br - m.uniforms.uBr.value) * .4; m.uniforms.uOn.value = .35 + .65 * (1 - SKY.day); },
    pose(o, dt) { body.rotation.set(o.px * .5, 0, o.rz * .55); for (const q of W) { if (q.st) q.a.rotation.y = o.steer; q.w.rotation.x = q.s * o.rf * WRAD / M.WR; }
      if (tr) { // прицеп: шкворень едет с тягачом, задние оси идут по той же полосе позади
        const sh = Math.sin(o.h), ch = Math.cos(o.h), px = o.x + sh * M.kp, pz = o.z + ch * M.kp; if (!o.free || o.ty === undefined) { const p = world.road.pos(Math.max(4, o.s - o.L.dir * (T.tl.back - M.kp)), o.u), y = Math.atan2(px - p.x, pz - p.z) - o.h; o.ty = clamp(Math.atan2(Math.sin(y), Math.cos(y)), -.9, .9); } o.tr = o.tr === undefined || o.cut ? o.ty : o.tr + (o.ty - o.tr) * (1 - Math.exp(-dt * 8)); tr.rotation.y = o.tr;
        const h = o.h + o.tr, z = cen.trailer - M.kp + .16; o.tx = px + Math.sin(h) * z; o.tz = pz + Math.cos(h) * z; o.th = h; } } };
}
function trSolid() { // всё твёрдое из трафика коробками: легковые как есть, грузовик с настоящими размерами, прицеп отдельно
  const L = []; for (const o of trCars()) { const T = TRK[o.tk]; if (!T) { L.push(o); continue; } if (!o.v) continue; const z = (T.lf - T.lb) / 2, q = { v: o.v, n: o.n, sp: o.sp, npc: 1, id: o.id, h: o.h }; L.push({ ...q, x: o.x + Math.sin(o.h) * z, z: o.z + Math.cos(o.h) * z, box: [T.w, (T.lf + T.lb) / 2, T.h] }); if (T.tl && o.tx !== undefined) L.push({ ...q, h: o.th, x: o.tx, z: o.tz, box: [1.27, T.tl.half, 3.8] }); } return L; }
function trkCirc(o) { // круги вдоль кузова и прицепа для ударов машины
  const T = TRK[o.tk], L = [], add = (x, z, h, a, b, w) => { const n = Math.ceil((b - a - 2 * w) / (w * 1.25)), s = Math.sin(h), c = Math.cos(h); for (let i = 0; i <= n; i++) { const d = lerp(a + w, b - w, i / n); L.push([x + s * d, z + c * d, w]); } }; add(o.x, o.z, o.h, -T.lb, T.lf, T.w); if (T.tl && o.tx !== undefined) add(o.tx, o.tz, o.th, -T.tl.half, T.tl.half, 1.27); return L; }
