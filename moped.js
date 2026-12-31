// Мопед и водитель: модель (moped/*), посадка, езда, стант на заднем колесе. Оси те же, что у машины: вперёд +z, влево +x, вверх +y, метры.
'use strict';
const MOTO = { base: .585, rf: .235, rr: .244, hw: .30, hl: .92, bal: .90, max: 1.32 }; // bal: угол, на котором мопед сам стоит на заднем колесе; max: дальше задевает снег хвостом

async function loadMoped(progress = () => { }) {
  const r = await fetch('moped/moped.bin'); if (!r.ok) throw Error('moped.bin ' + r.status); const buf = await r.arrayBuffer(), n = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), o = 4 + n; progress(.7);
  const tl = new THREE.TextureLoader(), [map, nrm] = await Promise.all(['rider', 'rider_n'].map(k => tl.loadAsync('moped/' + k + '.webp'))); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = nrm.anisotropy = 8;
  const geo = d => {
    const p = new Int16Array(buf, o + d.p, d.n * 4), q = new Int8Array(buf, o + d.nn, d.n * 4), P = new Float32Array(d.n * 3), N = new Float32Array(d.n * 3), T = new Float32Array(d.n), A = new Float32Array(d.n);
    for (let i = 0; i < d.n; i++) { for (let k = 0; k < 3; k++) { P[i * 3 + k] = p[i * 4 + k] * d.scale; N[i * 3 + k] = q[i * 4 + k] / 126; } T[i] = p[i * 4 + 3]; A[i] = q[i * 4 + 3] / 126; }
    const at = { position: new THREE.BufferAttribute(P, 3), normal: new THREE.BufferAttribute(N, 3), kind: new THREE.BufferAttribute(T, 1), ao: new THREE.BufferAttribute(A, 1) };
    if (d.uv !== undefined) Object.assign(at, { uv: new THREE.BufferAttribute(new Uint16Array(buf, o + d.uv, d.n * 2), 2, true), bi: new THREE.BufferAttribute(new Uint8Array(buf, o + d.bi, d.n * 4), 4), bw: new THREE.BufferAttribute(new Uint8Array(buf, o + d.bw, d.n * 4), 4, true), bl: new THREE.BufferAttribute(new Int8Array(buf, o + d.bl, d.n * 4), 4, true) });
    const ix = new THREE.BufferAttribute(d.w ? new Uint32Array(buf, o + d.ix, d.i) : new Uint16Array(buf, o + d.ix, d.i), 1);
    return d.g.map(([s, c]) => { const g = new THREE.BufferGeometry(); for (const k in at) g.setAttribute(k, at[k]); g.setIndex(ix); g.setDrawRange(s, c); return g; });
  };
  progress(1); return { h, map, nrm, moped: geo(h.moped), rider: geo(h.rider) };
}

const MOTO_FS = 'varying vec3 vP,vN; varying vec2 vT;' + CAR_FN;
function buildMoped(data, man = 0) { // man: только человек, без мопеда (foot.js)
  const { h } = data, car = new THREE.Group(), body = new THREE.Group(), ln = new THREE.Group(), wl = new THREE.Group(), eyeO = new THREE.Object3D(); car.add(body); body.add(ln, eyeO); ln.add(wl);
  const V = a => v3(a[0], a[1], a[2]), Qn = () => new THREE.Quaternion();
  // ---- мопед: один материал, цвет берётся из таблицы по номеру
  const mc = h.mats.map(m => new THREE.Vector4(m[1], m[2], m[3], m[4])), id = n => h.mats.findIndex(m => m[0] === n), mU = { uMC: { value: mc }, uOn: { value: 1 }, uTl: { value: .2 }, ...UC };
  const mM = mat(/* glsl */`attribute float kind,ao; uniform vec4 uMC[${mc.length}]; varying vec3 vP,vN,vO,vM; varying vec2 vT,vB; varying vec4 vC; varying float vK;
    void main(){ int i=int(kind+.5); vC=uMC[i]; vK=kind; vO=position; vM=normal; vB=vec2(.12,ao); vT=vec2(0.); vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vN=mat3(modelMatrix)*normal; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    MOTO_FS + /* glsl */`uniform float uOn,uTl; varying vec4 vC; varying float vK; bool is(int k){ return int(vK+.5)==k; }
    void main(){ vec3 lp=(uCarInv*vec4(vP,1.)).xyz,V=normalize(cameraPosition-vP),n=normalize(vN)*(gl_FrontFacing?1.:-1.),base=vC.rgb; float rough=vC.a,me=${h.mats.map((m, i) => m[5] > 0 ? `is(${i})?${m[5].toFixed(2)}:` : '').join('')}0.;
      if(is(${id('Paint_White')})) base*=.86*uTint; if(is(${id('Seat_Vinyl')})||is(${id('Plastic_Black')})){ float k=fade(.0032); if(k>0.) base*=mix(1.,.72+.5*leather(flatuv()*520.),k); }
      { float d=smoothstep(.62,.12,lp.y)*.5*(.55+.45*texture2D(uSnow,(abs(vM.x)>.6?vO.zy:vO.xz)*2.3).r); base=mix(base,vec3(.200,.182,.165),d*.55); rough=mix(rough,.85,d); } // зимняя грязь по низу
      vec3 c=shade(base,rough,me,n,V,lp,0.)*mix(.22,1.,vB.y); if(is(${id('Lens')})||is(${id('Reflector')})) c+=vec3(1.,.90,.72)*uOn*(is(${id('Lens')})?7.:2.6)*(.35+.65*max(dot(n,V),0.)); if(is(${id('Tail_Red')})) c+=vec3(1.,.02,.012)*uTl;
      gl_FragColor=vec4(c,1.); }`, mU, { side: THREE.DoubleSide });
  const add = (g, m, p, at) => { const o = new THREE.Mesh(g, m); if (at) o.position.copy(at); p.add(o); return o; }, st = new THREE.Group(), PV = h.piv.map(V), AX = V(h.axis).normalize(); st.position.copy(PV[1]); wl.add(st);
  add(data.moped[0], mM, wl); add(data.moped[1], mM, st); const fw = add(data.moped[2], mM, st, PV[2].clone().sub(PV[1])), rw = add(data.moped[3], mM, wl, PV[3]);

  // ---- водитель: кости стоят по миру, поэтому поза это положение и поворот каждой кости относительно стойки
  const B = h.bones, NB = B.length, ix = Object.fromEntries(B.map((b, i) => [b[0], i])), rest = B.map(b => v3(b[2], b[3], b[4])), tail = B.map(b => v3(b[5], b[6], b[7])), pos = B.map(() => v3()), rot = B.map(Qn), off = B.map((b, i) => b[1] < 0 ? v3() : rest[i].clone().sub(rest[b[1]])), uB = Array.from({ length: NB * 3 }, () => new THREE.Vector4()), jk = { value: new THREE.Vector4(0, 0, 0, 0) }; if (man) wl.clear(); // jk: цвет куртки и сколько его
  const rM = mat(/* glsl */`attribute float kind; attribute vec4 bi,bw,bl; uniform vec4 uB[${NB * 3}]; uniform float uBl; varying vec2 vAr; varying vec3 vP,vN,vO,vM; varying vec2 vT,vB; varying float vK;
    void main(){ vAr=vec2(0.); for(int i=0;i<4;i++){ int k=int(bi[i]+.5); ${[['x', 'upperarm_'], ['y', 'hand_']].map(([c, b]) => `if(${['l', 'r'].map(s => `k>=${ix[b + s]}&&k<${s === 'l' ? ix.clavicle_r : ix.neck_01}`).join('||')}) vAr.${c}+=bw[i];`).join(' ')} } vec4 a=vec4(position+bl.xyz*(uBl*${(h.bs * 127).toFixed(5)}),1.),X=vec4(0.),Y=X,Z=X; for(int i=0;i<4;i++){ int k=int(bi[i]+.5)*3; X+=uB[k]*bw[i]; Y+=uB[k+1]*bw[i]; Z+=uB[k+2]*bw[i]; }
      vec3 p=vec3(dot(X,a),dot(Y,a),dot(Z,a)),n=vec3(dot(X.xyz,normal),dot(Y.xyz,normal),dot(Z.xyz,normal)); vK=kind; vO=position; vM=normal; vB=vec2(.12,1.); vT=uv; vec4 w=modelMatrix*vec4(p,1.); vP=w.xyz; vN=mat3(modelMatrix)*n; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
    MOTO_FS + /* glsl */`uniform sampler2D uMap,uNrm; uniform vec4 uJk; uniform float uAr,uIn; varying float vK; varying vec2 vAr;
    void main(){ if(uAr>2.5?vO.y>1.485&&vAr.x<.5:uAr>1.5?vAr.y>.55:uAr>.5&&(vAr.x>.62||vO.y>1.485)) discard; /* uAr: 1 сам себе из глаз, без рук и капюшона; 2 без кистей, вместо них руки из hands.js; 3 из глаз пассажира, с руками */  vec3 lp=(uCarInv*vec4(vP,1.)).xyz,V=normalize(cameraPosition-vP),n=normalize(vN)*(gl_FrontFacing?1.:-1.),base=texture2D(uMap,vT).rgb,t=texture2D(uNrm,vT).rgb; if(uJk.a>0.&&vK<.5&&vO.y>.98) base=mix(base,uJk.rgb*(.55+4.*base.r),uJk.a*smoothstep(.98,1.0,vO.y)*smoothstep(.10,.05,max(base.r,max(base.g,base.b))));
      vec3 dx=dFdx(vP),dy=dFdy(vP); vec2 u=dFdx(vT),v=dFdy(vT); vec3 a=cross(dy,n),b=cross(n,dx),T=a*u.x+b*v.x,Bt=a*u.y+b*v.y; float q=max(dot(T,T),dot(Bt,Bt)); vec2 m=t.rg*2.-1.; if(q>1e-12&&vK!=2.) n=normalize(T*inversesqrt(q)*m.x+Bt*inversesqrt(q)*m.y+n*sqrt(max(1.-dot(m,m),.05)));
      vec3 c=shade(base,clamp(t.b,.06,1.),0.,n,V,lp,uIn); if(vK>2.5&&vK<3.5){ float r=1.-max(dot(n,V),0.); c+=base*vec3(1.,.42,.28)*(uAmb*.08+AMB*.6)*(.3+r*r*r); } // кожа чуть просвечивает
      if(vK>3.5) c+=base*smoothstep(.55,.8,dot(base,vec3(.333)))*vec3(3.4,3.7,4.2); gl_FragColor=vec4(c,1.); }`, { uB: { value: uB }, uJk: jk, uAr: { value: 0 }, uIn: { value: 0 }, uBl: { value: 0 }, uMap: { value: data.map }, uNrm: { value: data.nrm }, ...UC }, { side: THREE.DoubleSide });
  const rm = data.rider.map(g => add(g, rM, wl)); car.traverse(o => { o.frustumCulled = false; });

  // ---- поза
  const mA = new THREE.Matrix4(), X_ = v3(), Z_ = v3(), basis = (q, y, n) => { X_.copy(n).addScaledVector(y, -n.dot(y)).normalize(); Z_.crossVectors(X_, y); return q.setFromRotationMatrix(mA.makeBasis(X_, y, Z_)); }; // y вдоль кости, n ось сгиба
  const dirR = (a, b) => rest[ix[b]].clone().sub(rest[ix[a]]).normalize(), inv = (y, n) => basis(Qn(), y, n).invert();
  const LIMB = {}; for (const [k, a, b, c] of [['arm', 'upperarm', 'lowerarm', 'hand'], ['leg', 'thigh', 'calf', 'foot']]) for (const s of ['l', 'r']) { const A = `${a}_${s}`, M = `${b}_${s}`, C = `${c}_${s}`, u = dirR(A, M), w = dirR(M, C), n = v3().crossVectors(u, w).normalize(); LIMB[k + s] = { a: ix[A], b: ix[M], c: ix[C], l1: rest[ix[A]].distanceTo(rest[ix[M]]), l2: rest[ix[M]].distanceTo(rest[ix[C]]), ia: inv(u, n), ib: inv(w, n) }; }
  const FING = ['index', 'middle', 'ring', 'pinky', 'thumb'], HAND = {}; for (const [s, sx] of [['l', 1], ['r', -1]]) { const d = dirR(`hand_${s}`, `middle_01_${s}`), a = dirR(`index_01_${s}`, `pinky_01_${s}`).multiplyScalar(sx); HAND[s] = { iq: inv(d, a), len: rest[ix[`hand_${s}`]].distanceTo(rest[ix[`middle_01_${s}`]]), f: FING.map(f => [1, 2, 3].map(k => { const i = ix[`${f}_0${k}_${s}`], e = k < 3 ? rest[ix[`${f}_0${k + 1}_${s}`]] : tail[i]; return { i, d: e.clone().sub(rest[i]).normalize() }; })) }; }
  const GR = { l: [V(h.grip.L[0]).sub(PV[1]), V(h.grip.L[1])], r: [V(h.grip.R[0]).sub(PV[1]), V(h.grip.R[1])] };
  const SEAT = { y: .838, ys: .848 }; // высота таза над сиденьем: в езде и в станте
  const t1 = v3(), t2 = v3(), t3 = v3(), t4 = v3(), e1 = new THREE.Euler(0, 0, 0, 'YXZ'), q2 = Qn(), q3 = Qn(), pv = v3(), hold = i => pos[i].copy(off[i]).applyQuaternion(rot[B[i][1]]).add(pos[B[i][1]]), turn = (n, p, y, r) => { rot[ix[n]].setFromEuler(e1.set(p, y, r)); if (B[ix[n]][1] >= 0) hold(ix[n]); };
  function limb(L, tgt, pole) { // две кости тянутся к точке, сгиб смотрит в сторону pole
    hold(L.a); const A = pos[L.a], d = t1.copy(tgt).sub(A), D = clamp(d.length(), .12, L.l1 + L.l2 - .003); d.normalize(); const c = (L.l1 * L.l1 + D * D - L.l2 * L.l2) / (2 * D), hh = Math.sqrt(Math.max(0, L.l1 * L.l1 - c * c)); t2.copy(pole).addScaledVector(d, -pole.dot(d)).normalize();
    t3.copy(d).multiplyScalar(c).addScaledVector(t2, hh); t4.copy(d).multiplyScalar(D).sub(t3); const n = pv.crossVectors(t3, t4).normalize(); basis(rot[L.a], t3.normalize(), n).multiply(L.ia); basis(rot[L.b], t4.normalize(), n).multiply(L.ib); hold(L.b); hold(L.c);
  }
  const w1 = { l: v3(), r: v3() }, qh = { l: Qn(), r: Qn() }, dd = v3(), uu = v3(), aa = v3(), CURL = [.95, 2.2, 3.2], THUMB = [[-.55, .55, -.45], [-.15, .55, -.8], [.1, .8, -.55]];
  const F = { lean: 0, lv: 0, foot: 1, dr: 0, st: 0, leg: 0, one: 0, hy: 0, tp: 0, bl: 0, bt: 2, sd: 1, br: 0, hyT: 0, ayS: 0 }, go = (k, v, sp, dt) => { F[k] += (v - F[k]) * (1 - Math.exp(-dt * sp)); return F[k]; }, mix3 = (o, a, b, k) => o.set(lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)), foot = { l: v3(), r: v3() }, up = v3(0, 1, 0), eye = v3(), hw = v3();
  function fist(n, sx, op) { // пальцы: op 0 кулак, 1 ладонь раскрыта
    const H = HAND[n], iw = LIMB['arm' + n].c; dd.copy(dirH[n]).applyQuaternion(rot[iw]); aa.copy(axH[n]).applyQuaternion(rot[iw]); uu.crossVectors(dd, aa);
    H.f.forEach((b, j) => b.forEach((e, m) => { hold(e.i); t2.copy(e.d).applyQuaternion(rot[iw]); if (j < 4) { const a = CURL[m]; t3.copy(dd).multiplyScalar(Math.cos(a)).addScaledVector(uu, -Math.sin(a)); } else { const u = THUMB[m]; t3.copy(aa).multiplyScalar(u[0] * sx).addScaledVector(dd, u[1]).addScaledVector(uu, u[2]).normalize(); } t3.lerp(t2, op).normalize(); rot[e.i].setFromUnitVectors(t2, t3).multiply(rot[iw]); }));
  }
  function flush(dt) { // кости уходят в видеокарту
    for (let i = 0; i < NB; i++) { mA.makeRotationFromQuaternion(rot[i]); const m = mA.elements, r = rest[i], p = pos[i]; for (let j = 0; j < 3; j++) uB[i * 3 + j].set(m[j], m[4 + j], m[8 + j], p.getComponent(j) - (m[j] * r.x + m[4 + j] * r.y + m[8 + j] * r.z)); }
    // моргание
    if ((F.bt -= dt) < 0) { F.br = .16; F.bt = 1.8 + Math.random() * 3.6; } F.br = Math.max(0, F.br - dt); rM.uniforms.uBl.value = F.br > 0 ? Math.sin((1 - F.br / .16) * Math.PI) : 0;
  }
  function pose(dt, c, live, look) { // c: физика, live: едем ли, look: куда повёрнута камера в меню
    const th = c.wl || 0, k = smooth(.12, .7, th), sp = c.sp, dr = live && Math.abs(c.beta) > .14 && sp > 5 && th < .1 ? smooth(.14, .35, Math.abs(c.beta)) : 0; F.t = (F.t || 0) + dt;
    // наклон в поворот: сколько нужно, чтобы не упасть
    go('ayS', live ? clamp(c.ay, -9, 9) : 0, 9, dt); const tl = live && sp > 1 ? clamp(Math.atan(F.ayS / 9.81) * 1.08, -.62, .62) * smooth(1, 6, sp) * (1 - .45 * k) + Math.sin(F.t * 1.7) * .02 * k : 0; F.lv += ((tl - F.lean) * 90 - F.lv * 16) * dt; F.lean += F.lv * dt; const L = F.lean;
    go('foot', sp < 1.6 && th < .05 ? 1 : 0, sp < 1.6 ? 7 : 5, dt); go('dr', dr, 8, dt); if (dr > .3) F.sd = Math.sign(F.ayS) || F.sd; go('st', k, 7, dt); const wt = c.wt || 0; go('leg', k > .6 && wt > 1.5 ? 1 : 0, 4, dt); go('one', k > .6 && wt > 4.5 && Math.abs(c.steer) < .12 ? 1 : 0, 4, dt);
    const lean = .20 + .012 * Math.min(sp, 22) + clamp(-c.ax * .012, -.05, .08), s = F.st, f = F.foot, tp = go('tp', lerp(lean, .10 + th * .62, s), 9, dt), breath = Math.sin(F.t * 1.9) * .008 * (1 - smooth(0, 6, sp)), bump = clamp(c.hz * .3, -.012, .006);
    ln.rotation.z = F.off ? .16 : -L + f * .015; wl.position.set(0, MOTO.rr, -MOTO.base); wl.rotation.x = -th; t1.set(0, -MOTO.rr, MOTO.base).applyEuler(wl.rotation); wl.position.add(t1); // поворот вокруг задней оси
    const d = clamp(c.steer * .85, -.5, .5) * (1 - .5 * s); st.quaternion.setFromAxisAngle(AX, d); fw.rotation.x = (c.rf * WRAD / MOTO.rf) % 6.2832; rw.rotation.x = (c.rr * WRAD / MOTO.rr) % 6.2832;
    // кисти на ручках
    for (const [n, sx] of [['l', 1], ['r', -1]]) { const g = GR[n]; aa.copy(g[1]).applyQuaternion(st.quaternion).normalize(); dd.set(0, -.30 + .25 * s, 1).addScaledVector(aa, -aa.dot(dd)).normalize(); uu.crossVectors(dd, aa).normalize(); basis(qh[n], dd, aa).multiply(HAND[n].iq);
      w1[n].copy(g[0]).applyQuaternion(st.quaternion).add(PV[1]).addScaledVector(uu, .034).addScaledVector(dd, .030 - HAND[n].len);
      if (n === 'l' && F.one > .001) { const e = smooth(0, 1, F.one); w1.l.lerp(t2.set(.74, 1.50 + .05 * Math.sin(F.t * 3), -.18), e); dd.set(.9, .35, .1).normalize(); basis(q2, dd, t2.set(.2, 0, 1)).multiply(HAND.l.iq); qh.l.slerp(q2, e); } }
    // таз: всегда на сиденье, в станте сдвинут назад; если руки не достают, водитель скользит по сиденью к рулю
    const P = pos[0]; mix3(P, [0, SEAT.y, -.34], [0, SEAT.ys, -.44], s); P.x = L * .10 + F.dr * F.sd * .03; P.y += bump + breath * .3; const hd = clamp(c.beta * .5 + c.steer * .5, -.7, .7), tw = d * .18, ro = L * .30;
    for (let it = 0; it < 4; it++) {
      turn('pelvis', tp * .35 - .10 * (1 - s), tw * .3, ro * .3); turn('spine_01', tp * .6, tw * .5, ro * .5); turn('spine_02', tp * .85 + breath, tw * .8, ro * .8); turn('spine_03', tp * 1.05 + breath, tw, ro); let ex = 0;
      for (const n of ['l', 'r']) { const i = ix['clavicle_' + n], L_ = LIMB['arm' + n]; rot[i].copy(rot[ix.spine_03]); hold(i); hold(L_.a); if (n === 'l' && F.one > .3) continue; const q = pos[L_.a].distanceTo(w1[n]) - (L_.l1 + L_.l2) * .985; if (q > ex) { ex = q; t1.copy(w1[n]).sub(pos[L_.a]).normalize(); } } if (ex <= 0) break; P.z += ex * 1.1 / Math.max(t1.z, .35);
    }
    // голова смотрит на дорогу и держится ровно
    const hy = go('hy', look ? look[0] : hd, look ? 3 : 7, dt), hp = th * .86 + (look ? look[1] : .03) + breath, i3 = ix.spine_03, iN = ix.neck_01, iH = ix.head; rot[iH].setFromEuler(e1.set(hp, hy, L * .72)); rot[iN].copy(rot[i3]).slerp(rot[iH], .5); hold(iN); hold(iH);
    for (const [n, sx] of [['l', 1], ['r', -1]]) {
      t4.set(sx * .75, -.55, -.35); limb(LIMB['arm' + n], w1[n], hw.copy(t4)); rot[LIMB['arm' + n].c].copy(qh[n]); fist(n, sx, n === 'l' ? F.one : 0);
      // ступни: на полу, на снегу, в заносе внутренняя вперёд, в станте правая в сторону
      const T = foot[n], a = f, g = n === (F.sd > 0 ? 'l' : 'r') ? F.dr : 0, e = n === 'r' ? F.leg : 0; mix3(T, [sx * .098, .487, .045], [sx * .30, .108, .03], a); T.lerp(t1.set(sx * .43, .25 + .02 * Math.sin(F.t * 9), .16), g); T.lerp(t1.set(sx * .62, .60 + .05 * Math.sin(F.t * 2.3), .02), e);
      if (f > .01) T.y += Math.sin(-L + f * .015) * T.x * -f; t4.set(sx * lerp(.62, .35, a), .5, .75); limb(LIMB['leg' + n], T, hw.copy(t4)); const iF = LIMB['leg' + n].c, iB = ix['ball_' + n]; rot[iF].setFromEuler(e1.set(g * -.15 + e * .35, sx * (.14 + .22 * a + .3 * g + .3 * e), -sx * .25 * e)); hold(iB); rot[iB].copy(rot[iF]);
    }
    flush(dt);
    // глаза: отсюда смотрит вид от первого лица. Горизонт наклоняется меньше, чем мопед
    eye.set(0, 1.73 - rest[iH].y, -.09).applyQuaternion(rot[iH]).add(pos[iH]).applyEuler(wl.rotation).add(wl.position).applyEuler(ln.rotation); eyeO.position.copy(eye); eyeO.rotation.set(.27 - th * .35, 0, -L * .55);
  }
  const dirH = {}, axH = {}; for (const [s, sx] of [['l', 1], ['r', -1]]) { dirH[s] = dirR(`hand_${s}`, `middle_01_${s}`); axH[s] = dirR(`index_01_${s}`, `pinky_01_${s}`).multiplyScalar(sx); axH[s].addScaledVector(dirH[s], -axH[s].dot(dirH[s])).normalize(); }

  const none = () => { }, u = v => ({ value: v });
  return {
    moto: 1, car, body, fr: wl, rider(on) { F.off = !on; for (const m of rm) m.visible = !!on; }, rig: { all: rm, skin: rm.slice(0, 2), ix, pos, rot, rest, LIMB, limb, hold, turn, fist, flush, wl, ln, jk, F }, eyeO, eye: v3(), nav: {}, pine: new THREE.Object3D(), mirs: [], wsM: { uniforms: { uS: u(v3()), uW: u(0), uL: u(v3()) } }, pose, F, SEAT, lamp: [0, .675, .50], tail: [0, .73, -.86], dent: none, fix: none, plates: none, hands: none, gauges: none, wipe: none, wheels: none, drawNav: none, drawRadio: none,
    view(cock) { UC.uCock.value = 0; rm[1].visible = rm[2].visible = !cock && !F.off; }, lights(on, brake) { mU.uOn.value = on ? 1 : 0; mU.uTl.value = .25 + 2.6 * brake; },
  };
}

// Стант: колёсико мыши или E поднимает мопед на заднее колесо, I.lv — как высоко. Газ задирает выше, тормоз опускает. Чем меньше помощь в заносе, тем больше равновесие держит сам водитель.
function wheelie(c, I, dt, as) {
  const go = I.wh > .1 && c.sp > 2.2 && !c.air && I.hb < .2 && c.gear > 0 && !c.ds && c.bank < .5, th = c.wl || 0; if (!th && !go) { c.wt = 0; return 0; }
  const b = MOTO.bal, up = go ? I.wh : 0, thr = I.thr, tgt = b * (.54 + .40 * (I.lv || .5) + .12 * thr - .5 * I.brk); let a = -10 * (1 - th / b) + 3.5 * thr * (th < b * 1.3 ? 1 : 0) - 16 * I.brk - 2.2 * (c.wv || 0); // тяжесть тянет вниз, пока не прошли равновесие, дальше опрокидывает
  a += up * (th < b * .9 ? 17 * (1 - .75 * th / b) : 0); if (up) a += as * (34 * (tgt - th) - 7.5 * c.wv) * smooth(.15, .6, th); else a -= 7 + 12 * as; // помощь ловит угол сама
  a += (Math.sin(c.s * .9) + Math.sin(c.s * 2.3)) * .5; c.wv += a * dt; c.wl = th + c.wv * dt; let hit = 0; if (c.wl <= 0) { hit = c.wl < 0 && c.wv < -.8 ? -c.wv : 0; c.wl = c.wv = 0; } else if (c.wl > MOTO.max) { c.wl = MOTO.max; c.wv = -2.4; hit = -1; const q = .55; c.vx *= q; c.vz *= q; }
  c.wt = c.wl > .35 ? (c.wt || 0) + dt : 0; return hit;
}
