// 廣場展件：大型星座盤機座、天球儀（投影攤平）、黃道石柱、行星滾球場、地球儀
import * as T from 'three';
import { S, sky, D2R, select, setLat, bvColor, onChange, lmt, LAT_MIN, LAT_MAX } from './astro.js';
import { buildPlanisphere, redrawMask, eqToDisc, K, FD, FB, COL } from './planisphere.js';
import { M, box, cyl, bar, lamp, canvasTex, rnd } from './world.js';
import { eqVec, eqMatrix } from './sky.js';

export const TILT = .42, BOARD = new T.Vector3(0, 5.7, -4);
const BM = (map) => new T.MeshBasicMaterial({ map, toneMapped: false, transparent: true });

export function buildBoard(scene, W) {
  const st = new T.Group(); scene.add(st);
  cyl(5.6, 5.9, .35, M.conc, 0, .25, -5, st, 72); cyl(4.9, 5.1, .3, M.conc, 0, .55, -5, st, 72);
  const g = buildPlanisphere(); g.position.copy(BOARD); g.rotation.x = -TILT; st.add(g);
  for (const s of [-1, 1]) { bar([s * 3.2, .6, -3.4], [s * 2.8, 7.4, -5.2], .16, M.steel, st, 16); bar([s * 3.6, .6, -8.2], [s * 2.8, 7.4, -5.2], .13, M.steel, st, 16); bar([s * 3.3, 2, -3.8], [s * 3.5, 2, -7.2], .07, M.steel, st, 12); cyl(.32, .4, .16, M.dark, s * 3.2, .75, -3.4, st); cyl(.32, .4, .16, M.dark, s * 3.6, .75, -8.2, st); } bar([-3.4, 2.6, -7], [3.4, 2.6, -7], .07, M.steel, st, 12);
  // 驅動齒輪與馬達
  const gear = (r, n) => { const o = new T.Group(); const c = cyl(r, r, .12, M.brass, 0, 0, 0, o, 40); c.rotation.x = Math.PI / 2; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, b = new T.Mesh(new T.BoxGeometry(.1, .06, .12), M.brass); b.position.set(Math.cos(a) * (r + .04), Math.sin(a) * (r + .04), 0); b.rotation.z = a; o.add(b); } for (let i = 0; i < 5; i++) { const a = i * 1.257, h = cyl(r * .16, r * .16, .14, M.dark, Math.cos(a) * r * .6, Math.sin(a) * r * .6, 0, o, 14); h.rotation.x = Math.PI / 2; } return o; };
  const pin = gear(.42, 14), pin2 = gear(.26, 9), a = -38 * D2R; pin.position.set(Math.cos(a) * 5.0, Math.sin(a) * 5.0, .17); pin2.position.set(Math.cos(a) * 5.0 + .62, Math.sin(a) * 5.0 - .42, .17); g.userData.base.add(pin, pin2); const mt = cyl(.24, .24, .8, M.dark, pin2.position.x, pin2.position.y, -.35, g.userData.base, 24); mt.rotation.x = Math.PI / 2; box(1.6, .14, .12, M.steel, pin.position.x + .1, pin.position.y - .2, -.05, g.userData.base).rotation.z = -.55;
  for (const x of [-4.2, 4.2]) { const h = new T.Group(); h.position.set(x, .3, 1.6); h.rotation.y = x > 0 ? -2.6 : 2.6; st.add(h); cyl(.14, .18, .2, M.dark, 0, 0, 0, h); const c = cyl(.2, .14, .34, M.dark, 0, .24, 0, h); c.rotation.x = .9; } lamp(st, 0xdbe9ff, 9, 12, 0, 2.6, 3.4);
  W.picks.push(g); g.userData.pick = { type: 'board' };
  g.traverse(o => { if (o.userData.drag) W.boardDisc = o; });
  const U = g.userData;
  const sync = kind => { U.disc.rotation.z = S.lst * D2R; pin.rotation.z = -S.lst * D2R * 4.54 / .46; pin2.rotation.z = S.lst * D2R * 4.54 / .3; U.pivot.rotation.z = ((lmt() - 12) * 15 - 180) * D2R; const c = sky.byId[S.sel], [x, y] = eqToDisc(c.ra, Math.max(-76, c.dec)); U.halo.position.set(x, y, .12); if (kind === 'place') { clearTimeout(tm); if (performance.now() - last > 110) redo(); else tm = setTimeout(redo, 120); } }; let tm, last = 0; const redo = () => { last = performance.now(); redrawMask(g); };
  onChange(sync); sync(); W.ticks.push((dt, t) => { U.halo.scale.setScalar(1.15 + Math.sin(t * 2.5) * .12); }); return g;
}

/** 廣場立牌 */
export function buildKiosks(scene, screens) {
  const mk = (tex, x, z, ry, w = 2.2, h = 1.375) => { const g = new T.Group(); g.position.set(x, .1, z); g.rotation.y = ry; scene.add(g); box(w + .16, h + .16, .1, M.dark, 0, 1.75, 0, g).rotation.x = -.18; const p = new T.Mesh(new T.PlaneGeometry(w, h), BM(tex)); p.rotation.x = -.18; p.position.set(0, 1.76, .058); g.add(p); for (const s of [-1, 1]) cyl(.04, .05, 1.2, M.steel, s * w * .3, .6, -.05, g, 12); box(w * .9, .06, .5, M.dark, 0, .03, 0, g); return p; };
  const steps = canvasTex(1024, 640, (g, w, h) => {
    g.fillStyle = '#e6ecdf'; g.fillRect(0, 0, w, h); g.fillStyle = '#1d4a68'; g.fillRect(0, 0, w, 116); g.fillStyle = '#e6ecdf'; g.font = `64px ${FD}`; g.textBaseline = 'middle'; g.fillText('星座盤怎麼用', 44, 60);
    [['轉', '轉動底盤，讓今天的日期對齊現在的時刻'], ['讀', '橢圓窗裡就是此刻地平線以上的星星'], ['舉', '舉過頭頂，把面向方位的字轉到下方'], ['找', '先認最亮的星，再沿連線認出星座']].forEach(([a, b], i) => { const y = 188 + i * 116; g.fillStyle = ['#b7791b', '#1d4a68', '#2c7f78', '#b54a2f'][i]; g.beginPath(); g.arc(88, y, 42, 0, 7); g.fill(); g.fillStyle = '#fff'; g.font = `52px ${FD}`; g.textAlign = 'center'; g.fillText(a, 88, y + 3); g.textAlign = 'left'; g.fillStyle = '#14283a'; g.font = `39px ${FB}`; g.fillText(b, 160, y); });
  });
  const a = mk(steps, -6.4, 2.2, .42), b = mk(screens.tex[0], 6.4, 1.4, -.42); b.userData.pick = { type: 'screen', id: 0, name: '恆星時鐘' }; a.userData.pick = { type: 'place', id: 'steps', name: '使用步驟立牌' };
  return [a, b];
}

/** 天球儀：morph 0 = 球面，1 = 攤平成星座盤 */
export function buildGlobe(scene, W) {
  const g = new T.Group(); g.position.set(-10, 0, 7.5); scene.add(g); const R = 1.85, C = 3.1;
  cyl(1.15, 1.35, .3, M.conc, 0, .2, 0, g, 48); cyl(.14, .3, .85, M.brass, 0, .75, 0, g, 24); const hr = new T.Mesh(new T.TorusGeometry(R + .16, .045, 10, 90), M.brass); hr.rotation.x = Math.PI / 2; hr.position.y = C; g.add(hr); const mr = new T.Mesh(new T.TorusGeometry(R + .16, .035, 10, 90), M.brass); mr.rotation.y = Math.PI / 2; mr.position.y = C; g.add(mr); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + .78; bar([Math.cos(a) * .8, .35, Math.sin(a) * .8], [Math.cos(a) * (R + .16), C, Math.sin(a) * (R + .16)], .035, M.brass, g); }
  const ground = new T.Mesh(new T.CircleGeometry(R + .13, 64).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: 0x4c6b45, transparent: true, opacity: .55, side: T.DoubleSide, depthWrite: false })); ground.position.y = C; g.add(ground); const man = new T.Mesh(new T.CapsuleGeometry(.05, .13, 4, 10), M.warm); man.position.y = C + .12; g.add(man);
  const eq = new T.Group(); eq.position.y = C; g.add(eq);
  const shell = new T.Mesh(new T.SphereGeometry(R, 48, 32), new T.MeshPhysicalMaterial({ color: 0x17395a, transparent: true, opacity: .3, roughness: .1, side: T.DoubleSide, depthWrite: false, clearcoat: .6 })); eq.add(shell);
  const pts = sky.stars.filter(s => s[2] < 4.6), segs = sky.cons.filter(c => c.rank < 3).flatMap(c => (sky.lines[c.id] || []).flatMap(l => l.slice(1).flatMap((p, i) => [l[i], p])));
  const circ = [90, 60, 120, 30].flatMap(z => Array.from({ length: 72 }, (_, i) => [[i * 5, 90 - z], [i * 5 + 5, 90 - z]]).flat()), dots = canvasTex(64, 64, c => { const r = c.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(.4, 'rgba(255,255,255,.8)'); r.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = r; c.fillRect(0, 0, 64, 64); });
  const mkGeo = list => { const a = new T.BufferGeometry(); a.setAttribute('position', new T.BufferAttribute(new Float32Array(list.length * 3), 3)); return a; };
  const groups = [2, 3.4, 4.6].map((mx, i) => { const L = pts.filter(s => s[2] < mx && s[2] >= [-9, 2, 3.4][i]), geo = mkGeo(L); geo.setAttribute('color', new T.Float32BufferAttribute(L.flatMap(s => bvColor(s[3])), 3)); const p = new T.Points(geo, new T.PointsMaterial({ size: [.17, .1, .06][i], map: dots, vertexColors: true, transparent: true, depthWrite: false, toneMapped: false })); eq.add(p); return [geo, L]; });
  const lg = mkGeo(segs), cg = mkGeo(circ); eq.add(new T.LineSegments(lg, new T.LineBasicMaterial({ color: 0x9fd0dc, transparent: true, opacity: .7, toneMapped: false })), new T.LineSegments(cg, new T.LineBasicMaterial({ color: 0x7fd0c8, transparent: true, opacity: .4, toneMapped: false }))); groups.push([lg, segs], [cg, circ]);
  const flatK = 2.6 / 168, tmp = new T.Vector3(), q0 = new T.Quaternion(), q1 = new T.Quaternion();
  const api = { g, morph: 0, set(m) { api.morph = m; for (const [geo, L] of groups) { const a = geo.attributes.position; L.forEach((s, i) => { eqVec(s[0], s[1], R).toArray(a.array, i * 3); if (m > 0) { const rho = (90 - s[1]) * flatK, j = i * 3; tmp.set(rho * Math.cos(s[0] * D2R), rho * Math.sin(s[0] * D2R), 0); a.array[j] += (tmp.x - a.array[j]) * m; a.array[j + 1] += (tmp.y - a.array[j + 1]) * m; a.array[j + 2] += (tmp.z - a.array[j + 2]) * m; } }); a.needsUpdate = true; geo.computeBoundingSphere(); } shell.visible = m < .02; ground.visible = man.visible = m < .4; hr.visible = mr.visible = m < .5; api.orient(); },
    orient() { q0.setFromRotationMatrix(eqMatrix()); const l = S.lst * D2R, X = new T.Vector3(Math.sin(l), -Math.cos(l), 0), Yv = new T.Vector3(-Math.cos(l), -Math.sin(l), 0); q1.setFromRotationMatrix(new T.Matrix4().makeBasis(X, Yv, new T.Vector3(0, 0, -1))); eq.quaternion.slerpQuaternions(q0, q1, api.morph); eq.position.y = C + api.morph * .7; } };
  api.set(0); onChange(api.orient); W.picks.push(g); g.userData.pick = { type: 'globe', name: '天球儀' }; return api;
}

export const ZODIAC = [['Ari', '牡羊宮', '白羊'], ['Tau', '金牛宮'], ['Gem', '雙子宮'], ['Cnc', '巨蟹宮'], ['Leo', '獅子宮'], ['Vir', '室女宮'], ['Lib', '天秤宮'], ['Sco', '天蠍宮'], ['Sgr', '人馬宮'], ['Cap', '摩羯宮'], ['Aqr', '寶瓶宮'], ['Psc', '雙魚宮']];
export function buildSteles(scene, W) {
  W.steles = {};
  ZODIAC.forEach(([id], i) => {
    const c = sky.byId[id], a = (i * 30 + 15) * D2R, g = new T.Group(); g.position.set(Math.sin(a) * 15.2, .1, -Math.cos(a) * 15.2); g.rotation.y = Math.PI - a; scene.add(g);
    const h = 2.7; box(1.3, h, .34, M.conc, 0, h / 2, 0, g); box(1.6, .2, .7, M.dark, 0, .1, 0, g); box(1.36, .08, .4, M.brass, 0, h + .03, 0, g);
    const t = canvasTex(420, 800, (x, w, H) => {
      const q = x.createLinearGradient(0, 0, 0, H); q.addColorStop(0, '#0f2742'); q.addColorStop(1, '#1d4a68'); x.fillStyle = q; x.fillRect(0, 0, w, H); x.strokeStyle = '#c9a352'; x.lineWidth = 6; x.strokeRect(12, 12, w - 24, H - 24);
      const f = 1 / Math.cos(c.dec * D2R), P = p => { let d = p[0] - c.ra; d = ((d + 540) % 360) - 180; return [-d * Math.cos(c.dec * D2R), -(p[1] - c.dec)]; }, L = c.pts.map(P), m = Math.max(...L.map(p => Math.max(Math.abs(p[0]), Math.abs(p[1])))), k = 165 / m, cy = 330;
      x.strokeStyle = 'rgba(170,220,225,.85)'; x.lineWidth = 3.5; for (const l of sky.lines[id]) { x.beginPath(); l.forEach(p => { const [u, v] = P(p); x.lineTo(w / 2 + u * k, cy + v * k); }); x.stroke(); }
      for (const s of sky.stars) { if (s[2] > 5) continue; const [u, v] = P(s), X = w / 2 + u * k, Yy = cy + v * k; if (X < 24 || X > w - 24 || Yy < 60 || Yy > 570) continue; const own = s[4] === id; x.globalAlpha = own ? 1 : .35; x.fillStyle = `rgb(${bvColor(s[3]).map(z => z * 255 | 0)})`; x.beginPath(); x.arc(X, Yy, Math.max(1.5, 11 - s[2] * 2), 0, 7); x.fill(); } x.globalAlpha = 1;
      x.textAlign = 'center'; x.fillStyle = '#f3ecd2'; x.font = `92px ${FD}`; x.fillText(c.zh, w / 2, 680); x.fillStyle = '#8fd4cd'; x.font = `34px ${FB}`; x.fillText(c.la, w / 2, 738);
    });
    const p = new T.Mesh(new T.PlaneGeometry(1.12, 2.13), new T.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: .75, roughness: .4 })); p.position.set(0, 1.5, .178); g.add(p); const p2 = p.clone(); p2.rotation.y = Math.PI; p2.position.z = -.178; g.add(p2);
    g.userData.pick = { type: 'con', id, name: c.zh }; W.picks.push(g); W.steles[id] = p;
  });
  const f = () => { for (const k in W.steles) W.steles[k].material.emissiveIntensity = k === S.sel ? 1.25 : .7; }; onChange(f); f();
}

// 行星：半徑為展示比例，並非真實比例
export const PLANETS = [['水星', .17, 1.15, '#9c9288', '最靠近太陽的行星，只在日出前或日落後的低空短暫可見。'], ['金星', .26, 1.6, '#e8cf94', '夜空中最亮的行星。黎明見到稱「啟明」，黃昏見到稱「長庚」。'], ['地球', .27, 2.05, '#3f78b5', '我們就站在這顆球上轉動，所以看見整片星空東升西落。'], ['火星', .21, 2.5, '#c4603a', '表面富含氧化鐵而呈紅色，古人稱它「熒惑」，常被拿來和心宿二相比。'], ['木星', .5, 3.15, '#d2ab82', '太陽系最大的行星，用小型望遠鏡就能看到四顆伽利略衛星。'], ['土星', .43, 3.95, '#dcc38a', '用小型望遠鏡就能看見光環，是許多人第一次看望遠鏡時最難忘的目標。'], ['天王星', .33, 4.6, '#9fd4d8', '亮度約 5.7 等，已接近肉眼極限，通常需要雙筒望遠鏡。'], ['海王星', .32, 5.15, '#4c6fd0', '肉眼看不見，1846 年由數學計算預測位置後才被發現。']];
export async function buildPlanets(scene, W) {
  const g = new T.Group(), cx = 8.6, cz = 6.4; g.position.set(cx, .1, cz); g.scale.setScalar(.64); scene.add(g); const RR = 5.6, k = 1; // 物理在未縮放座標計算
  const floor = canvasTex(1024, 1024, (x, w) => { x.fillStyle = '#12243a'; x.fillRect(0, 0, w, w); for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(210,230,255,${rnd() * .5})`; x.fillRect(rnd() * w, rnd() * w, 2, 2); } x.strokeStyle = 'rgba(127,208,200,.65)'; x.lineWidth = 3; for (const p of PLANETS) { x.beginPath(); x.arc(w / 2, w / 2, p[2] / 5.5 * w / 2, 0, 7); x.stroke(); } });
  const fl = new T.Mesh(new T.CircleGeometry(RR, 72).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ map: floor, roughness: .5 })); fl.position.y = .03; fl.receiveShadow = true; g.add(fl); const rim = new T.Mesh(new T.TorusGeometry(RR + .08, .11, 12, 90), M.brass); rim.rotation.x = Math.PI / 2; rim.position.y = .08; rim.castShadow = true; g.add(rim);
  const sun = new T.Mesh(new T.SphereGeometry(.55, 36, 24), new T.MeshStandardMaterial({ color: 0xffd27a, emissive: 0xffa02e, emissiveIntensity: 2.2 })); sun.position.y = .58; sun.userData.pick = { type: 'planet', name: '太陽', text: '太陽在星座間每天向東移動約 1 度，日期環上的每一格就是它當天的方向。一年剛好繞完一圈黃道。' }; W.picks.push(sun); g.add(sun); lamp(g, 0xffb257, 12, 8, 0, 1.2, 0);
  const balls = PLANETS.map(([zh, r, d, col, text], i) => {
    const t = canvasTex(512, 256, (x, w, h) => { x.fillStyle = col; x.fillRect(0, 0, w, h); if (i >= 4) for (let y = 0; y < h; y += 7) { x.fillStyle = `rgba(${rnd() > .5 ? '255,245,220' : '90,50,20'},${rnd() * (i < 6 ? .38 : .12)})`; x.fillRect(0, y, w, 7 + rnd() * 10); } else for (let n = 0; n < 240; n++) { x.fillStyle = `rgba(${rnd() > .5 ? '255,240,220' : '30,20,15'},${rnd() * .16})`; x.beginPath(); x.ellipse(rnd() * w, rnd() * h, 4 + rnd() * 34, 3 + rnd() * 12, 0, 0, 7); x.fill(); } if (i === 2) { x.fillStyle = '#5b8a4e'; for (const L of W.land) { x.beginPath(); L.forEach(([a, b]) => x.lineTo((a + 180) / 360 * w, (90 - b) / 180 * h)); x.fill(); } } if (i === 4) { x.fillStyle = '#b0532f'; x.beginPath(); x.ellipse(330, 165, 30, 16, 0, 0, 7); x.fill(); } });
    const m = new T.Group(), b = new T.Mesh(new T.SphereGeometry(r, 36, 24), new T.MeshStandardMaterial({ map: t, roughness: .55, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: .16 })); b.castShadow = true; m.add(b); if (i === 5) { const s = new T.Mesh(new T.RingGeometry(r * 1.3, r * 2, 60), new T.MeshStandardMaterial({ color: 0xd9c79a, side: T.DoubleSide, transparent: true, opacity: .8 })); s.rotation.x = 1.25; m.add(s); }
    m.userData.pick = { type: 'planet', name: zh, text }; m.userData.ball = i; g.add(m); W.picks.push(m); const a = i * 2.2; return { m, r, d: d * k, a, x: Math.cos(a) * d * k, z: Math.sin(a) * d * k, free: 0, w: .62 / Math.sqrt(d) / d * 1.3 };
  });
  const api = { g, balls, orbit: true, hold: null, target: new T.Vector3(), ready: false }; let world;
  import('../vendor/rapier.js').then(async ({ default: d, ...m }) => {
    const Rp = m.init ? m : d; await Rp.init(); world = new Rp.World({ x: 0, y: -9.81, z: 0 }); world.createCollider(Rp.ColliderDesc.cuboid(8, .1, 8).setTranslation(0, -.07, 0).setFriction(.9)); world.createCollider(Rp.ColliderDesc.ball(.55).setTranslation(0, .58, 0));
    for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2; world.createCollider(Rp.ColliderDesc.cuboid(.15, 1.2, .6).setTranslation(Math.cos(a) * (RR + .1), 1, Math.sin(a) * (RR + .1)).setRotation(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), -a))); }
    for (const b of balls) { b.body = world.createRigidBody(Rp.RigidBodyDesc.dynamic().setTranslation(b.x, b.r + .05, b.z).setLinearDamping(.25).setAngularDamping(.3).setCcdEnabled(true)); world.createCollider(Rp.ColliderDesc.ball(b.r).setRestitution(.55).setFriction(.8), b.body); } api.ready = true;
  }).catch(e => console.warn('Rapier 無法載入，行星改用運動學動畫', e));
  let acc = 0;
  W.ticks.push((dt, t) => {
    if (!world || !api.ready) { for (const b of balls) { if (api.orbit) b.a += b.w * dt; b.m.position.set(Math.cos(b.a) * b.d, b.r + .04, Math.sin(b.a) * b.d); b.m.rotation.y += dt; } return; }
    acc = Math.min(acc + dt, .1); while (acc > 1 / 60) {
      acc -= 1 / 60; balls.forEach((b, i) => {
        const p = b.body.translation(), v = b.body.linvel(); if (api.hold === i) { const d = api.target; b.body.setLinvel({ x: (d.x - p.x) * 9, y: (d.y - p.y) * 9, z: (d.z - p.z) * 9 }, true); b.free = 4; return; }
        b.free = Math.max(0, b.free - 1 / 60); if (!api.orbit || b.free > 0) return; const r = Math.hypot(p.x, p.z) || 1, sp = b.w * b.d, e = T.MathUtils.clamp((b.d - r) * 1.6, -1.4, 1.4), vx = -p.z / r * sp + p.x / r * e, vz = p.x / r * sp + p.z / r * e; b.body.setLinvel({ x: v.x + (vx - v.x) * .08, y: v.y, z: v.z + (vz - v.z) * .08 }, true); if (p.y < -2) b.body.setTranslation({ x: b.x, y: 1, z: b.z }, true);
      }); world.timestep = 1 / 60; world.step();
    }
    for (const b of balls) { b.m.position.copy(b.body.translation()); b.m.quaternion.copy(b.body.rotation()); }
  });
  return api;
}

/** 控制室地球儀：拖曳上下改變緯度 */
export function buildEarth(W) {
  const g = new T.Group(); g.position.set(-5.2, .36, 2.2); W.control.add(g); cyl(.4, .46, .08, M.wood2, 0, .04, 0, g); cyl(.05, .07, .85, M.brass, 0, .48, 0, g, 16); const ax = new T.Group(); ax.position.y = 1.65; g.add(ax);
  const tex = canvasTex(2048, 1024, (x, w, h) => { x.fillStyle = '#24577c'; x.fillRect(0, 0, w, h); x.strokeStyle = 'rgba(220,235,240,.25)'; x.lineWidth = 2; for (let i = 0; i < 24; i++) { x.beginPath(); x.moveTo(i * w / 24, 0); x.lineTo(i * w / 24, h); x.stroke(); } for (let i = 1; i < 12; i++) { x.beginPath(); x.moveTo(0, i * h / 12); x.lineTo(w, i * h / 12); x.stroke(); } x.fillStyle = '#d8c48e'; x.strokeStyle = '#6d5b34'; for (const L of W.land) { x.beginPath(); L.forEach(([a, b]) => x.lineTo((a + 180) / 360 * w, (90 - b) / 180 * h)); x.fill(); x.stroke(); } });
  const e = new T.Mesh(new T.SphereGeometry(.72, 64, 40), new T.MeshStandardMaterial({ map: tex, roughness: .45, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: .25 })); e.castShadow = true; const spin = new T.Group(); spin.add(e); ax.add(spin); const mr = new T.Mesh(new T.TorusGeometry(.8, .022, 8, 60, Math.PI), M.brass); mr.rotation.z = -Math.PI / 2; mr.rotation.y = 1.2; ax.add(mr); ax.rotation.x = .3;
  const ring = new T.Mesh(new T.TorusGeometry(1, .012, 8, 80), new T.MeshBasicMaterial({ color: 0xff6a4a, toneMapped: false })); ring.rotation.x = Math.PI / 2; spin.add(ring); const pin = new T.Mesh(new T.SphereGeometry(.035, 14, 10), new T.MeshBasicMaterial({ color: 0xff6a4a, toneMapped: false })); spin.add(pin);
  const f = () => { const a = S.lat * D2R, l = S.lon * D2R; ring.position.y = .725 * Math.sin(a); ring.scale.setScalar(.735 * Math.cos(a)); ring.scale.z = 1; pin.position.set(Math.cos(a) * Math.cos(l), Math.sin(a), -Math.cos(a) * Math.sin(l)).multiplyScalar(.74); }; onChange(k => k === 'place' && f()); f(); spin.rotation.y = -121 * D2R - Math.PI / 2 + .1;
  e.userData.drag = 'earth'; g.userData.pick = { type: 'earth', name: '地球儀' }; W.picks.push(g); return { g, spin, e };
}
