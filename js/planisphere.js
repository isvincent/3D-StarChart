// 星座盤：星盤（底盤）、地平盤（上盤）貼圖與可拆解的 3D 模型
import * as T from 'three';
import { S, sky, D2R, meanSunRA, horizToEq, local, bvColor, onChange } from './astro.js';

export const RO = 4.5, RD = 3.98, RM = 3.95, RT = 3.6, K = RT / 168; // 外緣、日期環內緣、上盤外緣、星圖外緣、每度半徑
export const COL = { date: '#f4c04e', time: '#7fd0c8', print: '#e6ecdf', ink: '#0b1c30', ecl: '#e58b6d' };
export const FD = '"Kai Star","LXGW WenKai TC",serif', FB = '"Sans Star","Noto Sans TC",sans-serif';

const mkCanvas = s => { const c = document.createElement('canvas'); c.width = c.height = s; return c; };
function ctxOf(c) { // 座標系：公尺、中心為原點、y 向下
  const g = c.getContext('2d'); g.setTransform(c.width / 9, 0, 0, c.width / 9, c.width / 2, c.width / 2); return g;
}
const pt = (r, deg) => [r * Math.cos(deg * D2R), -r * Math.sin(deg * D2R)];
function textAt(g, str, x, y, rot, size, color, font = FB, weight = '') {
  g.save(); g.translate(x, y); g.rotate(rot * D2R); g.scale(.01, .01);
  g.font = `${weight} ${size * 100}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color;
  g.fillText(str, 0, 0); g.restore();
}
const ringText = (g, str, r, deg, size, color, out, font, w) => { const [x, y] = pt(r, deg); textAt(g, str, x, y, -(deg + 90) + (out ? 180 : 0), size, color, font, w); };
const eqXY = (ra, dec) => pt((90 - dec) * K, -90 - ra);

let mwPolar;
function milkyPolar(img) {
  if (mwPolar || !img) return mwPolar;
  const s = document.createElement('canvas'); s.width = 1024; s.height = 512;
  const sg = s.getContext('2d', { willReadFrequently: true }); sg.drawImage(img, 0, 0, 1024, 512);
  const src = sg.getImageData(0, 0, 1024, 512).data, N = 900, c = mkCanvas(N), g = c.getContext('2d'), o = g.createImageData(N, N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i / N - .5) * 2 * RT, y = (.5 - j / N) * 2 * RT, r = Math.hypot(x, y); if (r > RT) continue;
    const dec = 90 - r / K, ra = (((-90 - Math.atan2(y, x) / D2R) % 360) + 360) % 360;
    const k = (Math.min(511, (90 - dec) / 180 * 512 | 0) * 1024 + (ra / 360 * 1024 | 0)) * 4, q = (j * N + i) * 4;
    const L = src[k] / 255;
    o.data[q] = 158; o.data[q + 1] = 196; o.data[q + 2] = 220; o.data[q + 3] = Math.min(130, L * 210);
  }
  g.putImageData(o, 0, 0); return mwPolar = c;
}

export function drawStarDisc(c, img) {
  const g = ctxOf(c); g.clearRect(-5, -5, 10, 10);
  const bg = g.createRadialGradient(0, 0, 0, 0, 0, RT); bg.addColorStop(0, '#17395a'); bg.addColorStop(1, '#0e2742');
  g.fillStyle = '#d9b14a'; g.beginPath(); g.arc(0, 0, RO, 0, 7); g.fill();
  g.fillStyle = '#132c47'; g.beginPath(); g.arc(0, 0, RO - .035, 0, 7); g.fill();
  g.fillStyle = bg; g.beginPath(); g.arc(0, 0, RD, 0, 7); g.fill();
  const mw = milkyPolar(img); if (mw) g.drawImage(mw, -RT, -RT, RT * 2, RT * 2);
  // 赤緯圈與時圈
  g.lineWidth = .008; g.strokeStyle = 'rgba(170,205,225,.28)';
  for (const d of [60, 30, -30, -60]) { g.beginPath(); g.arc(0, 0, (90 - d) * K, 0, 7); g.stroke(); }
  for (let h = 0; h < 24; h++) { g.beginPath(); g.moveTo(...eqXY(h * 15, 80)); g.lineTo(...eqXY(h * 15, -76)); g.stroke(); ringText(g, h + 'h', 90 * K + .1, -90 - h * 15 + 1.6, .085, 'rgba(170,205,225,.75)'); }
  g.strokeStyle = 'rgba(127,208,200,.75)'; g.lineWidth = .014; g.beginPath(); g.arc(0, 0, 90 * K, 0, 7); g.stroke();
  // 黃道
  g.strokeStyle = COL.ecl; g.lineWidth = .02; g.setLineDash([.09, .05]); g.beginPath();
  for (let l = 0; l <= 360; l += 2) {
    const e = 23.44 * D2R, x = Math.cos(l * D2R), y = Math.sin(l * D2R) * Math.cos(e), z = Math.sin(l * D2R) * Math.sin(e);
    g.lineTo(...eqXY(Math.atan2(y, x) / D2R, Math.asin(z) / D2R));
  }
  g.stroke(); g.setLineDash([]);
  // 星座連線
  g.strokeStyle = 'rgba(214,232,224,.62)'; g.lineWidth = .016; g.lineJoin = 'round';
  for (const c of sky.cons) for (const l of sky.lines[c.id] || []) { g.beginPath(); l.forEach(p => p[1] > -78 && g.lineTo(...eqXY(...p))); g.stroke(); }
  // 恆星：半徑對應亮度
  for (const s of sky.stars) {
    if (s[1] < -78 || s[2] > 5.2) continue;
    const [x, y] = eqXY(s[0], s[1]), r = Math.max(.007, .062 - .0115 * s[2]), k = bvColor(s[3]);
    if (s[2] < 2.2) { g.fillStyle = '#0e2742'; g.beginPath(); g.arc(x, y, r + .016, 0, 7); g.fill(); }
    g.fillStyle = `rgb(${k.map(v => v * 255 | 0)})`; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  // 文字
  g.shadowColor = '#0e2742'; g.shadowBlur = c.width / 400;
  for (const k of sky.cons) if (k.dec > -72 && k.rank < 3) { const [x, y] = eqXY(k.ra, k.dec); textAt(g, k.zh, x, y, k.ra, k.rank === 1 ? .15 : .105, k.rank === 1 ? '#f3f6e8' : 'rgba(225,235,225,.8)', FD); }
  for (const [i, zh] of sky.names) { const s = sky.stars[i]; if (s[2] < 1.7 || zh === '北極星') { const [x, y] = eqXY(s[0], s[1] - 3.6); textAt(g, zh, x, y, s[0], .085, '#ffdf9a'); } }
  g.shadowBlur = 0;
  // 日期環
  const y = local().y, days = [31, new Date(y, 2, 0).getDate(), 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  g.fillStyle = '#132c47'; g.beginPath(); g.arc(0, 0, RO - .035, 0, 7); g.arc(0, 0, RD, 0, 7, true); g.fill('evenodd');
  let n = 0; g.strokeStyle = COL.date;
  days.forEach((len, m) => {
    for (let d = 1; d <= len; d++, n++) {
      const a = -90 - meanSunRA(n), L = d === 1 ? .5 : d % 10 === 0 && d < 30 ? .17 : d % 5 === 0 ? .13 : .075;
      g.lineWidth = d === 1 ? .018 : .009; g.beginPath(); g.moveTo(...pt(RD, a)); g.lineTo(...pt(RD + L, a)); g.stroke();
      if (d % 10 === 0 && d < 30) ringText(g, d, RD + .24, a, .095, COL.date, true);
    }
    ringText(g, `${m + 1}月`, RD + .37, -90 - meanSunRA(n - len / 2 - .5), .2, '#ffe2a0', true, FD);
  });
}

function horizonPath(g, alt, step = 3) { for (let a = 0; a <= 360; a += step) { const q = horizToEq(alt, a); g.lineTo(...pt((90 - q.dec) * K, -90 + q.H)); } }

export function drawMask(c) {
  const g = ctxOf(c); g.clearRect(-5, -5, 10, 10);
  g.save(); g.fillStyle = '#1d4a68'; g.beginPath(); g.arc(0, 0, RM, 0, 7); horizonPath(g, 0); g.closePath(); g.fill('evenodd'); g.restore();
  // 地平線框
  g.beginPath(); horizonPath(g, 0); g.closePath(); g.strokeStyle = COL.print; g.lineWidth = .045; g.stroke();
  // 高度圈、方位線（印在透明片上）
  g.strokeStyle = 'rgba(230,236,223,.4)'; g.lineWidth = .009; g.setLineDash([.05, .05]);
  for (const a of [30, 60]) { g.beginPath(); horizonPath(g, a); g.closePath(); g.stroke(); }
  for (let z = 0; z < 360; z += 45) { g.beginPath(); for (let a = 0; a <= 88; a += 4) { const q = horizToEq(a, z); g.lineTo(...pt((90 - q.dec) * K, -90 + q.H)); } g.stroke(); }
  g.setLineDash([]);
  const Z = pt((90 - S.lat) * K, -90); g.strokeStyle = COL.print; g.lineWidth = .016;
  g.beginPath(); g.moveTo(Z[0] - .08, Z[1]); g.lineTo(Z[0] + .08, Z[1]); g.moveTo(Z[0], Z[1] - .08); g.lineTo(Z[0], Z[1] + .08); g.stroke();
  textAt(g, '天頂', Z[0] + .2, Z[1] - .09, 0, .1, COL.print);
  // 方位字：把該方位朝下拿時是正的
  '北,東北,東,東南,南,西南,西,西北'.split(',').forEach((s, i) => {
    const big = i % 2 === 0, q = horizToEq(s === '南' ? -5.5 : big ? -8 : -6, i * 45), [x, y] = pt((90 - q.dec) * K, -90 + q.H);
    textAt(g, s, x, y, Math.atan2(y - Z[1], x - Z[0]) / D2R - 90, s === '南' ? .2 : big ? .3 : .15, big ? '#fff' : 'rgba(230,236,223,.8)', FD);
  });
  // 時刻環
  g.fillStyle = '#0f3247'; g.beginPath(); g.arc(0, 0, RM, 0, 7); g.arc(0, 0, RT, 0, 7, true); g.fill('evenodd');
  g.fillStyle = 'rgba(127,208,200,.16)'; g.beginPath(); g.arc(0, 0, RM, 0, Math.PI); g.arc(0, 0, RT, Math.PI, 0, true); g.fill();
  g.strokeStyle = COL.time;
  for (let q = 0; q < 144; q++) { const a = -270 + 180 + (q / 6 - 12) * 15, L = q % 6 === 0 ? .15 : q % 3 === 0 ? .1 : .055; g.lineWidth = q % 6 ? .009 : .018; g.beginPath(); g.moveTo(...pt(RM, a)); g.lineTo(...pt(RM - L, a)); g.stroke(); }
  for (let h = 1; h <= 24; h++) ringText(g, h, RM - .24, -90 + (h - 12) * 15, .15, h >= 18 || h <= 6 ? '#c9f3ec' : 'rgba(127,208,200,.7)', true, FB, '700');
  // 上半部印刷文字
  textAt(g, '星座盤', 0, -2.55, 0, .62, COL.print, FD);
  textAt(g, `適用北緯 ${S.lat.toFixed(0)}° 附近`, 0, -2.02, 0, .17, COL.time);
  textAt(g, '先對準日期與時刻，再舉過頭頂', 0, -1.7, 0, .16, COL.print);
  textAt(g, '面向哪一方，就把那一方的字轉到下方', 0, -1.44, 0, .16, COL.print);
  textAt(g, '外圈：日期', -2.35, -1.75, -52, .13, COL.date); textAt(g, '內圈：時刻', 2.35, -1.75, 52, .13, COL.time);
}

export const art = { windowPts: r => { const P = []; for (let a = 0; a < 360; a += 3) { const q = horizToEq(0, a), [x, y] = pt((90 - q.dec) * K, -90 + q.H); P.push([x / RO * r, -y / RO * r]); } return P; } }; // 共用畫布與貼圖
export function initArt(mw, size) {
  art.disc = mkCanvas(size); art.mask = mkCanvas(size); drawStarDisc(art.disc, mw); drawMask(art.mask);
  for (const k of ['disc', 'mask']) { const t = art[k + 'T'] = new T.CanvasTexture(art[k]); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; }
}

const planarUV = (geo, r) => { const p = geo.attributes.position, u = geo.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / (2 * r) + .5, p.getY(i) / (2 * r) + .5); return geo; };
function maskGeo() {
  const s = new T.Shape(); s.absarc(0, 0, RM, 0, Math.PI * 2);
  const h = new T.Path(), P = []; for (let a = 0; a < 360; a += 3) { const q = horizToEq(0, a), [x, y] = pt((90 - q.dec) * K, -90 + q.H); P.push(new T.Vector2(x, -y)); }
  h.setFromPoints(P); s.holes.push(h);
  return new T.ExtrudeGeometry(s, { depth: .07, bevelEnabled: true, bevelSize: .015, bevelThickness: .015, bevelSegments: 2, curveSegments: 96 });
}

/** 展示用大型星座盤。回傳 group，含 discs / explode() */
export function buildPlanisphere() {
  const g = new T.Group(), layers = [];
  const steel = new T.MeshStandardMaterial({ color: 0x8d99a3, metalness: .9, roughness: .32 });
  const base = new T.Group();
  const plate = new T.Mesh(new T.CylinderGeometry(4.78, 4.86, .16, 128), new T.MeshStandardMaterial({ color: 0x24303b, metalness: .75, roughness: .4 })); plate.rotation.x = Math.PI / 2;
  const rim = new T.Mesh(new T.TorusGeometry(4.78, .07, 16, 160), steel); rim.position.z = .1; base.add(plate, rim);
  for (let i = 0; i < 24; i++) { const b = new T.Mesh(new T.CylinderGeometry(.035, .035, .05, 6), steel); b.rotation.x = Math.PI / 2; b.position.set(4.64 * Math.cos(i * 15 * D2R), 4.64 * Math.sin(i * 15 * D2R), .1); base.add(b); }
  g.add(base); layers.push(base);

  const disc = new T.Group();
  const discTop = new T.Mesh(planarUV(new T.CircleGeometry(RO, 160), RO), new T.MeshStandardMaterial({ map: art.discT, emissiveMap: art.discT, emissive: 0xffffff, emissiveIntensity: .62, roughness: .9, envMapIntensity: .2 }));
  discTop.position.z = .051; discTop.name = 'disc'; discTop.userData.drag = 'disc';
  const discEdge = new T.Mesh(new T.CylinderGeometry(RO, RO, .1, 160, 1, true), new T.MeshStandardMaterial({ color: 0xd9b14a, metalness: .6, roughness: .4 })); discEdge.rotation.x = Math.PI / 2;
  const teeth = new T.InstancedMesh(new T.BoxGeometry(.1, .06, .09), new T.MeshStandardMaterial({ color: 0xc09a3c, metalness: .8, roughness: .35 }), 144), M = new T.Matrix4();
  for (let i = 0; i < 144; i++) { const a = i / 144 * Math.PI * 2; M.makeRotationZ(a).setPosition(4.54 * Math.cos(a), 4.54 * Math.sin(a), 0); teeth.setMatrixAt(i, M); }
  disc.add(discTop, discEdge, teeth); disc.position.z = .17; g.add(disc); layers.push(disc);

  const mask = new T.Group();
  const body = new T.Mesh(maskGeo(), new T.MeshStandardMaterial({ color: 0x1d4a68, roughness: .5, metalness: .15 }));
  const print = new T.Mesh(planarUV(new T.CircleGeometry(RO, 160), RO), new T.MeshStandardMaterial({ map: art.maskT, emissiveMap: art.maskT, emissive: 0xffffff, emissiveIntensity: .55, transparent: true, roughness: .9, envMapIntensity: .2, depthWrite: false }));
  print.position.z = .092; print.renderOrder = 3; mask.add(body, print); mask.position.z = .28; g.add(mask); layers.push(mask);

  const film = new T.Group();
  const sheet = new T.Mesh(new T.CircleGeometry(RM, 128), new T.MeshPhysicalMaterial({ color: 0xcfe6ee, transparent: true, opacity: .035, roughness: .25, metalness: 0, envMapIntensity: .3, depthWrite: false }));
  sheet.renderOrder = 4; const fr = new T.Mesh(new T.TorusGeometry(RM, .025, 10, 160), steel); film.add(sheet, fr); film.position.z = .42; g.add(film); layers.push(film);

  const pin = new T.Group();
  const cap = new T.Mesh(new T.SphereGeometry(.075, 24, 12, 0, 7, 0, 1.4), new T.MeshStandardMaterial({ color: 0xf2dca0, metalness: .95, roughness: .2 })); cap.rotation.x = Math.PI / 2;
  const rod = new T.Mesh(new T.CylinderGeometry(.03, .03, .3, 12), steel); rod.rotation.x = Math.PI / 2; rod.position.z = -.15; pin.add(cap, rod); pin.position.z = .44; g.add(pin); layers.push(pin);

  // 日期與時刻的指示光標：落在日期環與時刻環的交會處
  const mark = new T.Mesh(new T.ShapeGeometry(new T.Shape([[-.09, .28], [.09, .28], [0, 0]].map(p => new T.Vector2(...p)))), new T.MeshBasicMaterial({ color: 0xff6a4a, side: T.DoubleSide, toneMapped: false }));
  const pivot = new T.Group(); mark.position.y = RD + .02; pivot.add(mark); pivot.position.z = .5; g.add(pivot);
  // 選取星座的光圈
  const halo = new T.Mesh(new T.RingGeometry(.27, .3, 48), new T.MeshBasicMaterial({ color: 0xff8a5c, toneMapped: false, transparent: true })); halo.position.z = .12; disc.add(halo);

  const z0 = layers.map(l => l.position.z), kx = [0, 1.1, 2.4, 3.4, 4.3];
  Object.assign(g.userData, { disc, mask, body, pivot, halo, base });
  g.userData.explode = v => { layers.forEach((l, i) => l.position.z = z0[i] + kx[i] * v); pivot.visible = v < .05; };
  g.traverse(o => { if (o.isMesh && o !== print && o !== sheet && o !== mark && o !== halo) { o.castShadow = o.receiveShadow = true; } });
  return g;
}
/** 小型手持盤，貼圖共用 */
export function buildHandheld(r = .19) {
  const g = new T.Group(), k = r / RO;
  const d = new T.Mesh(planarUV(new T.CircleGeometry(RO, 48), RO), new T.MeshStandardMaterial({ map: art.discT, emissiveMap: art.discT, emissive: 0xffffff, emissiveIntensity: .35, side: T.DoubleSide }));
  const m = new T.Mesh(planarUV(new T.CircleGeometry(RO, 48), RO), new T.MeshStandardMaterial({ map: art.maskT, transparent: true, emissiveMap: art.maskT, emissive: 0xffffff, emissiveIntensity: .35 })); m.position.z = .1;
  g.add(d, m); g.scale.setScalar(k); g.userData.disc = d; return g;
}
export function redrawMask(ps) {
  drawMask(art.mask); mini.m = null; art.maskT.needsUpdate = true;
  if (ps) { ps.userData.body.geometry.dispose(); ps.userData.body.geometry = maskGeo(); }
}

/** 把點擊盤面的位置換成天球座標 */
export function discToEq(x, y) { const r = Math.hypot(x, y); return { ra: (((-90 - Math.atan2(y, x) / D2R) % 360) + 360) % 360, dec: 90 - r / K, r }; }
export function eqToDisc(ra, dec) { const [x, y] = eqXY(ra, dec); return [x, -y]; }

const mini = {}, shrink = c => { const o = mkCanvas(768), g = o.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, 768, 768); return o; };
/** 2D 小星盤：azDown 是朝下的方位 */
export function drawMini(c, azDown = 180) {
  mini.d ??= shrink(art.disc); mini.m ??= shrink(art.mask);
  const g = c.getContext('2d'), s = c.width; g.imageSmoothingQuality = 'high'; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, s, s); g.translate(s / 2, s / 2);
  // 面向的方位（地平線上該點）轉到正下方
  const q = horizToEq(0, azDown), p = pt((90 - q.dec) * K, -90 + q.H), Z = pt((90 - S.lat) * K, -90);
  g.rotate(Math.PI / 2 - Math.atan2(p[1] - Z[1], p[0] - Z[0]));
  g.save(); g.rotate(-S.lst * D2R); g.drawImage(mini.d, -s / 2, -s / 2, s, s); g.restore();
  g.drawImage(mini.m, -s / 2, -s / 2, s, s);
}
