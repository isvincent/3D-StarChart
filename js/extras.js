// 延伸展區：四季公轉台、星等階梯與光害、造盤工坊、目鏡；天空工具：拳頭量角、中國星官、流星雨
import * as T from 'three';
import { S, sky, D2R, R2D, mod, onChange, bvColor, sep, meanSunRA } from './astro.js';
import { art, FD, FB, COL } from './planisphere.js';
import { M, box, cyl, bar, canvasTex, rnd } from './world.js';
import { screens, SCREENS } from './screens.js';
import { eqVec, hzVec, label, ribbons } from './sky.js';

const EPS = 23.44 * D2R, basic = (o) => new T.MeshBasicMaterial({ toneMapped: false, ...o });
/** 赤道座標 → 黃道座標（度） */
export function toEcl(ra, dec) {
  const a = ra * D2R, d = dec * D2R, b = Math.asin(Math.sin(d) * Math.cos(EPS) - Math.cos(d) * Math.sin(EPS) * Math.sin(a));
  return { lon: mod(Math.atan2(Math.sin(a) * Math.cos(EPS) + Math.tan(d) * Math.sin(EPS), Math.cos(a)) * R2D, 360), lat: b * R2D };
}
const lonXZ = (lon, r) => [Math.cos(lon * D2R) * r, -Math.sin(lon * D2R) * r];
const ZOD = ['Ari', 'Tau', 'Gem', 'Cnc', 'Leo', 'Vir', 'Lib', 'Sco', 'Oph', 'Sgr', 'Cap', 'Aqr', 'Psc'];
// 太陽進入各星座的黃經（依國際天文學聯合會邊界，取整數度）
const BOUND = [[29, 'Ari'], [53.5, 'Tau'], [90, 'Gem'], [118, 'Cnc'], [138, 'Leo'], [174, 'Vir'], [218, 'Lib'], [241, 'Sco'], [248, 'Oph'], [266, 'Sgr'], [299.5, 'Cap'], [327.5, 'Aqr'], [351.5, 'Psc']];
export const conAtLon = lon => { let id = 'Psc'; for (const [b, c] of BOUND) if (mod(lon, 360) >= b) id = c; return sky.byId[id]; };

/** 戶外顯示器。tilt 越大越平躺 */
export function standScreen(W, parent, id, x, y, z, ry, { w = 2, tilt = .2, cy = 1.7 } = {}) {
  const g = new T.Group(); g.position.set(x, y, z); g.rotation.y = ry; parent.add(g); const h = w * .625, t = new T.Group(); t.position.y = cy; t.rotation.x = -tilt; g.add(t); box(w + .14, h + .14, .09, M.dark, 0, 0, -.05, t); const p = new T.Mesh(new T.PlaneGeometry(w, h), basic({ map: screens.tex[id] })); p.position.z = .004; t.add(p);
  for (const s of [-1, 1]) bar([s * w * .3, 0, -.06], [s * w * .3, cy - .1, -.08], .04, M.steel, g); box(w * .85, .06, .5, M.dark, 0, .03, 0, g); p.userData.pick = { type: 'screen', id, name: SCREENS[id] }; W.picks.push(p); return g;
}

// ---------- 四季公轉台 ----------
export function buildSeason(scene, W) {
  const g = new T.Group(); g.position.set(-30, 0, 1.5); g.rotation.y = Math.PI / 2; scene.add(g); W.season = g; const Y = 1.02, R = 3.9, RE = 2.25;
  cyl(4.5, 4.65, .22, M.conc, 0, .13, 0, g, 72); cyl(4.1, 4.2, .62, M.dark, 0, .55, 0, g, 72); cyl(4.16, 4.16, .06, M.brass, 0, .87, 0, g, 72);
  const floor = canvasTex(1024, 1024, (x, w) => {
    const c = w / 2, k = c / 4.05; x.fillStyle = '#0c1b2e'; x.fillRect(0, 0, w, w); for (let i = 0; i < 700; i++) { x.fillStyle = `rgba(210,230,255,${rnd() * .4})`; x.fillRect(rnd() * w, rnd() * w, 2, 2); }
    x.strokeStyle = 'rgba(127,208,200,.6)'; x.lineWidth = 4; x.beginPath(); x.arc(c, c, RE * k, 0, 7); x.stroke();
    x.textAlign = 'center'; x.textBaseline = 'middle';
    for (let m = 0; m < 12; m++) { // 地球在每月一日的位置
      const day = Math.round((Date.UTC(2026, m, 1) - Date.UTC(2026, 0, 1)) / 864e5), l = meanSunRA(day) + 180, [u, v] = lonXZ(l, 1); x.strokeStyle = COL.date; x.lineWidth = 4; x.beginPath(); x.moveTo(c + u * (RE - .13) * k, c + v * (RE - .13) * k); x.lineTo(c + u * (RE + .13) * k, c + v * (RE + .13) * k); x.stroke();
      const [p, q] = lonXZ(l + 14.8, 1); x.save(); x.translate(c + p * 1.62 * k, c + q * 1.62 * k); x.rotate(Math.atan2(q, p) + Math.PI / 2 + Math.PI); x.fillStyle = '#ffe2a0'; x.font = `44px ${FD}`; x.fillText(`${m + 1}月`, 0, 0); x.restore();
    }
  });
  const fl = new T.Mesh(new T.CircleGeometry(4.05, 72).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ map: floor, emissiveMap: floor, emissive: 0xffffff, emissiveIntensity: .55, roughness: .6 })); fl.position.y = .905; g.add(fl);
  // 黃道環幕：真實星點，依黃經排列
  const HH = 1.15, CW = 4096, CH = Math.round(CW * HH / (2 * Math.PI * R)) , band = canvasTex(CW, CH, (x, w, h) => {
    const q = x.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#12304e'); q.addColorStop(1, '#0a1b30'); x.fillStyle = q; x.fillRect(0, 0, w, h); const kx = w / 360, X = l => mod(l, 360) * kx, Yy = b => h * .43 - b * kx;
    x.strokeStyle = 'rgba(229,139,109,.7)'; x.setLineDash([14, 10]); x.lineWidth = 3; x.beginPath(); x.moveTo(0, Yy(0)); x.lineTo(w, Yy(0)); x.stroke(); x.setLineDash([]);
    for (const c of ZOD) { x.strokeStyle = 'rgba(170,220,225,.75)'; x.lineWidth = 2.5; for (const l of sky.lines[c] || []) l.slice(1).forEach((p, i) => { const a = toEcl(...l[i]), b = toEcl(...p); if (Math.abs(a.lon - b.lon) > 180) return; x.beginPath(); x.moveTo(X(a.lon), Yy(a.lat)); x.lineTo(X(b.lon), Yy(b.lat)); x.stroke(); }); }
    for (const s of sky.stars) { if (s[2] > 4.6) break; const e = toEcl(s[0], s[1]); if (Math.abs(e.lat) > 16) continue; x.fillStyle = `rgb(${bvColor(s[3]).map(v => v * 255 | 0)})`; x.beginPath(); x.arc(X(e.lon), Yy(e.lat), Math.max(1.4, 6.5 - s[2] * 1.2), 0, 7); x.fill(); }
    x.textAlign = 'center'; x.textBaseline = 'middle'; BOUND.forEach(([a, id], i) => { const b = i < 12 ? BOUND[i + 1][0] : BOUND[0][0] + 360, zh = sky.byId[id].zh, m = (a + b) / 2; x.fillStyle = 'rgba(127,208,200,.4)'; x.fillRect(X(a) - 1, 0, 2, h); x.fillStyle = '#ffe2a0'; x.font = `${b - a < 10 ? 27 : 42}px ${FD}`; for (const o of [0, -360]) { x.save(); x.translate((m + o) * kx, h - 27); x.scale(-1, 1); x.fillText(zh, 0, 0); x.restore(); } });
  });
  // CylinderGeometry 的 u 由 +z 起逆時針（由上往下看），換成黃經 0 在 +x
  const cg = new T.CylinderGeometry(R, R, HH, 120, 1, true), p = cg.attributes.position, uv = cg.attributes.uv; for (let i = 0; i < p.count; i++) uv.setX(i, uv.getX(i) - .25); band.wrapS = T.RepeatWrapping;
  const ring = new T.Mesh(cg, basic({ map: band, side: T.BackSide })); ring.position.y = .9 + HH / 2; g.add(ring);
  const back = new T.Mesh(new T.CylinderGeometry(R + .03, R + .03, HH, 120, 1, true), new T.MeshPhysicalMaterial({ color: 0x9fc4d8, transparent: true, opacity: .13, roughness: .2, depthWrite: false })); back.position.copy(ring.position); g.add(back);
  for (const y of [.92, .9 + HH]) { const t = new T.Mesh(new T.TorusGeometry(R + .02, .03, 8, 120), M.brass); t.rotation.x = Math.PI / 2; t.position.y = y; g.add(t); }
  // 太陽、地球
  const sun = new T.Mesh(new T.SphereGeometry(.42, 32, 24), basic({ color: 0xffd27a })); sun.position.y = Y + .5; g.add(sun);
  const gl = new T.Sprite(new T.SpriteMaterial({ map: canvasTex(128, 128, x => { const r = x.createRadialGradient(64, 64, 8, 64, 64, 64); r.addColorStop(0, 'rgba(255,214,130,.9)'); r.addColorStop(1, 'rgba(255,170,60,0)'); x.fillStyle = r; x.fillRect(0, 0, 128, 128); }), transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending, toneMapped: false })); gl.scale.setScalar(1.6); gl.position.copy(sun.position); g.add(gl); cyl(.05, .09, .5, M.brass, 0, Y + .02, 0, g, 16);
  const land = canvasTex(1024, 512, (x, w, h) => { x.fillStyle = '#2f77ad'; x.fillRect(0, 0, w, h); x.fillStyle = '#c8bd84'; for (const L of W.land) { x.beginPath(); L.forEach(([a, b]) => x.lineTo((a + 180) / 360 * w, (90 - b) / 180 * h)); x.fill(); } x.fillStyle = 'rgba(255,255,255,.85)'; x.fillRect(0, 0, w, 14); x.fillRect(0, h - 34, w, 34); });
  const eu = { map: { value: land }, sun: { value: new T.Vector3(1, 0, 0) } }, ER = .4;
  const eg = new T.Group(), tilt = new T.Group(), earth = new T.Mesh(new T.SphereGeometry(ER, 48, 32), new T.ShaderMaterial({ uniforms: eu, vertexShader: 'varying vec2 u;varying vec3 n;void main(){u=uv;n=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform sampler2D map;uniform vec3 sun;varying vec2 u;varying vec3 n;void main(){float d=smoothstep(-.08,.16,dot(normalize(n),sun));vec3 c=texture2D(map,u).rgb;gl_FragColor=vec4(mix(c*vec3(.10,.15,.30),c*1.25,d),1.);\n#include <colorspace_fragment>\n}' }));
  eg.position.y = Y + .5; g.add(eg); eg.add(tilt); tilt.add(earth); const ax = cyl(.014, .014, 1.12, M.brass, 0, 0, 0, tilt, 8); ax.castShadow = false; const NP = label('北', { h: .2, size: 48, color: '#ffe2a0' }); NP.position.y = .66; tilt.add(NP);
  tilt.rotation.x = -EPS; // 北極傾向黃經 90°（本地 −z 方向）
  const halo = new T.Mesh(new T.TorusGeometry(ER + .1, .018, 8, 48).rotateX(Math.PI / 2), basic({ color: 0xffc46b })); eg.add(halo);
  // 夜側扇形、此刻正南方指針
  const fan = new T.Mesh(new T.CircleGeometry(1, 40, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2), basic({ color: 0x5a86d8, transparent: true, opacity: .2, depthWrite: false, side: T.DoubleSide })); fan.position.y = .93; g.add(fan);
  const arrow = new T.Group(); arrow.add(new T.Mesh(new T.BoxGeometry(1, .02, .045).translate(.5, 0, 0), basic({ color: 0xff7a55 })), new T.Mesh(new T.ConeGeometry(.09, .22, 16).rotateZ(-Math.PI / 2).translate(1, 0, 0), basic({ color: 0xff7a55 }))); g.add(arrow); arrow.position.y = Y + .5;
  const st = { lon: 0, meridian: 0 }; W.seasonState = st; const wv = new T.Vector3();
  const f = () => {
    const s = S.bodies.Sun; st.lon = toEcl(s.ra, s.dec).lon; const e = st.lon + 180, [x, z] = lonXZ(e, RE); eg.position.x = x; eg.position.z = z; fan.position.x = x; fan.position.z = z;
    st.meridian = toEcl(S.lst, Math.atan(Math.tan(EPS) * Math.sin(S.lst * D2R)) * R2D).lon; // 正在中天的黃道點
    const [ax2, az2] = lonXZ(st.meridian, R - .16), dx = ax2 - x, dz = az2 - z; // 恆星其實無限遠；模型裡地球不在中心，所以直接瞄準環幕上的正確黃經
    arrow.position.x = x; arrow.position.z = z; arrow.rotation.y = Math.atan2(-dz, dx); const L = Math.hypot(dx, dz); arrow.children[0].scale.x = L - .1; arrow.children[1].position.x = L - 1.05;
    fan.rotation.y = e * D2R; fan.scale.setScalar(1.35);
    earth.rotation.y = (S.lst - S.lon) * D2R; g.updateMatrixWorld(true); eu.sun.value.copy(g.localToWorld(wv.set(0, 0, 0)).sub(g.localToWorld(new T.Vector3(x, 0, z)))).normalize();
  };
  onChange(f); f(); W.ticks.push((dt, t) => { halo.scale.setScalar(1 + Math.sin(t * 2.4) * .06); });
  eg.userData.pick = { type: 'seasonEarth', name: '拖曳地球繞太陽，改變日期' }; W.picks.push(eg); W.seasonDrag = (pt) => { const l = g.worldToLocal(pt.clone()); return mod(-Math.atan2(l.z, l.x) * R2D, 360); };
  g.userData.pick = { type: 'place', id: 'season', name: '四季公轉台' }; W.picks.push(g); standScreen(W, g, 6, 4.7, 0, 3.4, -.62, { tilt: .4, cy: 1.5 }); return g;
}

// ---------- 星等階梯與光害 ----------
export const LP = [['高山暗空', 0, 6.5], ['鄉間', .3, 5.3], ['市郊', .62, 4.0], ['市中心', 1, 2.5]];
export function buildMagnitude(scene, W, SK) {
  const g = new T.Group(); g.position.set(-11.5, 0, 28.5); g.rotation.y = -2.75; scene.add(g); W.mag = g; box(11.4, .16, 3.6, M.conc, 0, .1, 0, g);
  const glow = canvasTex(128, 128, x => { const r = x.createRadialGradient(64, 64, 2, 64, 64, 64); r.addColorStop(0, '#fff'); r.addColorStop(.18, 'rgba(255,248,225,.85)'); r.addColorStop(1, 'rgba(255,235,190,0)'); x.fillStyle = r; x.fillRect(0, 0, 128, 128); });
  const lamps = [], NUM = [1, 2.5, 6.3, 16, 40, 100];
  for (let i = 0; i < 6; i++) {
    const x = -4.5 + i * 1.8, h = 2.35 - i * .22, q = new T.Group(); q.position.x = x; g.add(q); box(1.25, h, .8, M.conc, 0, h / 2 + .15, 0, q); box(1.33, .08, .88, M.brass, 0, h + .19, 0, q); cyl(.16, .2, .14, M.dark, 0, h + .3, 0, q, 20);
    const b = new T.Mesh(new T.SphereGeometry(.15, 24, 16), basic({ color: 0xffffff })); b.position.y = h + .5; q.add(b); const s = new T.Sprite(new T.SpriteMaterial({ map: glow, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false })); s.position.copy(b.position); s.position.z = .12; q.add(s);
    const t = canvasTex(400, 520, (c, w, H) => { c.fillStyle = '#12304a'; c.fillRect(0, 0, w, H); c.strokeStyle = '#c9a352'; c.lineWidth = 5; c.strokeRect(10, 10, w - 20, H - 20); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ffe2a0'; c.font = `92px ${FD}`; c.fillText(`${i + 1} 等`, w / 2, 80);
      const n = Math.round(NUM[i]), col = Math.ceil(Math.sqrt(n * 1.5)), gap = Math.min(46, 330 / col), rows = Math.ceil(n / col); for (let k = 0; k < n; k++) { const X = w / 2 + (k % col - (Math.min(col, n) - 1) / 2) * gap, Y = 250 + (Math.floor(k / col) - (rows - 1) / 2) * gap; c.fillStyle = '#fff3cf'; c.beginPath(); c.arc(X, Y, Math.max(4, gap * .26), 0, 7); c.fill(); }
      c.fillStyle = '#e6ecdf'; c.font = `33px ${FB}`; c.fillText(i ? `約 ${NUM[i]} 顆才等於` : '亮度的基準', w / 2, 408); c.fillText(i ? '一顆 1 等星' : '1 等星', w / 2, 452); }), pn = new T.Mesh(new T.PlaneGeometry(1.04, 1.352), basic({ map: t })); pn.position.set(0, .22 + .68, .409); q.add(pn); lamps.push({ b, s, m: i + 1 });
  }
  // 三盞路燈：代表光害
  const heads = [], cone = basic({ color: 0xffd9a0, transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending }), hm = basic({ color: 0x3a3a34 });
  for (const x of [-6.6, 0, 6.6]) { cyl(.07, .11, 5, M.dark, x, 2.5, -2.6, g, 14); bar([x, 5, -2.6], [x, 5.25, -1.7], .05, M.dark, g); const h = new T.Mesh(new T.SphereGeometry(.2, 20, 10, 0, 7, 0, 1.6).rotateX(Math.PI), hm); h.position.set(x, 5.22, -1.6); g.add(h); const c = new T.Mesh(new T.ConeGeometry(2.1, 5, 32, 1, true), cone); c.position.set(x, 2.7, -1.6); g.add(c); heads.push(h); }
  const con = new T.Group(); con.position.set(5.2, .18, 1.35); g.add(con); box(.5, 1, .4, M.dark, 0, .5, 0, con); const lever = new T.Group(); lever.position.set(0, 1, 0); con.add(lever); cyl(.025, .025, .42, M.steel, 0, .2, 0, lever, 10); const kn = cyl(.06, .06, .1, M.red, 0, .44, 0, lever, 16); kn.castShadow = false;
  const api = { i: 0, v: 0, set(i, dur = 1.4) { api.i = i; api.to = LP[i][1]; api.rate = dur ? 1 / dur : 1e3; } }; api.to = 0; api.rate = 1; let shown = -1;
  W.ticks.push((dt, t) => {
    if (api.v !== api.to) { const d = api.to - api.v, s = api.rate * dt; api.v = Math.abs(d) <= s ? api.to : api.v + Math.sign(d) * s; } if (shown !== api.v) { shown = api.v; SK.lightPollution(api.v); cone.opacity = .1 * api.v; hm.color.setRGB(.2 + 3 * api.v, .19 + 2.5 * api.v, .16 + 1.8 * api.v); lever.rotation.z = .7 - api.v * 1.4; }
    const lim = SK.limit; for (const { b, s, m } of lamps) { const f = Math.pow(2.512, 1 - m), vis = T.MathUtils.clamp((lim - m) / .8 + .35, 0, 1), tw = 1 + Math.sin(t * 5 + m * 9) * .05; b.material.color.setScalar(Math.max(.05, Math.pow(f, .42) * 1.5 * vis)); s.scale.setScalar(.25 + 1.9 * Math.pow(f, .36) * vis * tw); s.material.opacity = vis * Math.min(1, .16 + Math.pow(f, .4)); }
  });
  g.userData.pick = { type: 'place', id: 'mag', name: '星等階梯' }; W.picks.push(g); W.lp = api; standScreen(W, g, 8, 7.1, 0, .9, -.2); return api;
}

// ---------- 造盤工坊 ----------
export const CRAFT = [['印出兩張圖', '一張是星盤，外圈有日期；一張是地平盤，外圈有時刻。兩張要用同樣比例列印，不要勾選「符合頁面大小」。'], ['沿外框剪圓', '星盤沿最外圈剪，地平盤沿自己的外緣剪。剪的時候轉動紙，不是轉動剪刀，邊緣會比較平順。'], ['挖出橢圓窗', '用美工刀沿地平線割下窗子。這個窗的形狀只適用於列印時設定的緯度。'], ['中心打洞疊合', '兩張紙的北天極對齊，在同一點打洞。這一點沒有對準，整個星盤就會偏心。'], ['裝上兩腳釘', '星盤在下、地平盤在上，用兩腳釘穿過去，在背面撥開。轉得順、不晃動，就完成了。']];
export function buildCraft(scene, W) {
  const g = new T.Group(); g.position.set(12, 0, 29); g.rotation.y = Math.PI + .42; scene.add(g); W.craft = g; box(6.4, .16, 4.6, M.wood, 0, .1, 0, g);
  for (const x of [-3, 3]) for (const z of [-2.1, 2.1]) box(.16, 3.1, .16, M.wood2, x, 1.7, z, g); box(6.6, .16, .16, M.wood2, 0, 3.2, 2.1, g); box(6.6, .16, .16, M.wood2, 0, 3.2, -2.1, g);
  for (const s of [-1, 1]) { const r = box(7, .08, 2.75, M.dark, 0, 3.75, s * 1.18, g); r.rotation.x = s * .42; } for (let i = 0; i < 9; i++) box(.05, .1, 4.3, M.wood2, -3 + i * .75, 3.24, 0, g);
  const bk = box(6, 2.1, .08, M.wood2, 0, 1.75, -2.08, g); // 工具牆
  const sign = new T.Mesh(new T.PlaneGeometry(2.6, .52), basic({ transparent: true, map: canvasTex(800, 160, x => { x.font = `112px ${FD}`; x.fillStyle = '#ffe2a0'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('造盤工坊', 400, 84); }) })); sign.position.set(0, 3.36, 2.6); g.add(sign);
  // 工作桌
  box(4.6, .09, 1.5, M.wood, 0, 1, .35, g); for (const x of [-2.1, 2.1]) for (const z of [-.25, .95]) box(.1, .84, .1, M.wood2, x, .57, z, g); box(1.5, .02, .95, new T.MeshStandardMaterial({ color: 0x2f7f68, roughness: .8 }), -1.2, 1.06, .4, g);
  const sc = new T.Group(); sc.position.set(-1.65, 1.085, .55); sc.rotation.y = .5; g.add(sc); for (const s of [-1, 1]) { const b = box(.34, .012, .035, M.steel, .15, 0, s * .012, sc); b.rotation.y = s * .22; const r = new T.Mesh(new T.TorusGeometry(.055, .014, 8, 22).rotateX(Math.PI / 2), M.red); r.position.set(-.08, 0, s * -.06); sc.add(r); }
  const ru = box(.9, .012, .07, new T.MeshStandardMaterial({ color: 0xe8d59a }), -.9, 1.08, .82, g); ru.rotation.y = .06; const kf = box(.3, .025, .035, M.warm, -.65, 1.085, .2, g); kf.rotation.y = -.7; cyl(.075, .06, .2, M.rust, 1.9, 1.15, -.1, g, 20); for (let i = 0; i < 5; i++) { const p = cyl(.011, .011, .3, [M.brass, M.red, M.cyan, M.wood2, M.steel][i], 1.9 + Math.cos(i * 1.3) * .035, 1.3, -.1 + Math.sin(i * 1.3) * .035, g, 8); p.rotation.set(Math.sin(i) * .15, 0, Math.cos(i) * .15); }
  cyl(.06, .06, .22, new T.MeshStandardMaterial({ color: 0xf2f2ee }), 1.55, 1.16, -.05, g, 16); for (let i = 0; i < 6; i++) cyl(.03, .012, .02, M.brass, 1.35 + (i % 3) * .1, 1.06, .72 + (i / 3 | 0) * .09, g, 12); for (let i = 0; i < 4; i++) { const b = box(.62, .012, .44, new T.MeshStandardMaterial({ color: 0xf3efe2 }), 1.55, 1.055 + i * .012, .4, g); b.rotation.y = .1 - i * .05; }
  bar([2.1, 1.05, -.2], [2.1, 1.8, -.2], .02, M.black, g); bar([2.1, 1.8, -.2], [1.6, 2.05, .1], .02, M.black, g); const sh = cyl(.06, .17, .16, M.rust, 1.55, 2, .13, g, 24); sh.rotation.z = -.3; const bulb = new T.Mesh(new T.SphereGeometry(.06, 16, 10), M.warm); bulb.position.set(1.57, 1.93, .13); g.add(bulb);
  for (let i = 0; i < 5; i++) { const x = -2.4 + i * .5; cyl(.012, .012, .3, M.steel, x, 2.2, -1.99, g, 8); box(.05, .2, .03, [M.red, M.wood, M.cyan, M.rust, M.brass][i], x, 2.0, -1.99, g); }
  // 大紙樣：立在桌後的畫架上，依步驟組裝
  const pa = new T.Group(); pa.userData.drag = 'paper'; pa.position.set(.5, 1.95, -.55); pa.rotation.x = -.2; g.add(pa); const r = .82, sheet = new T.MeshStandardMaterial({ color: 0xf6f2e6, roughness: .95, side: T.DoubleSide }), uvP = (geo, k) => { const p = geo.attributes.position, u = geo.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / (2 * k) + .5, p.getY(i) / (2 * k) + .5); return geo; };
  const mk = (tex, rr, base) => { const o = new T.Group(), pg = new T.Mesh(new T.PlaneGeometry(1.8, 2.05), sheet), bs = base && new T.Mesh(new T.CircleGeometry(rr, 72), new T.MeshStandardMaterial({ color: 0x1d4a68, roughness: .8, side: T.DoubleSide })), c = new T.Mesh(uvP(new T.CircleGeometry(r, 72), r), new T.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: .5, transparent: true, depthWrite: !base, roughness: .9 })); pg.position.z = -.004; c.position.z = .004; pg.castShadow = true; o.add(pg, c); if (bs) { bs.position.z = .001; o.add(bs); } pa.add(o); return { o, pg, c, bs }; };
  const disc = mk(art.discT, r), mask = mk(art.maskT, r * .878, 1); mask.c.renderOrder = 3; const hole = new T.Mesh(new T.CircleGeometry(.018, 16), M.black); hole.position.z = .009; pa.add(hole);
  const cutG = () => { const s = new T.Shape(); s.absarc(0, 0, r * .878, 0, Math.PI * 2); const h = new T.Path(); h.setFromPoints(art.windowPts(r).map(p => new T.Vector2(...p))); s.holes.push(h); return new T.ShapeGeometry(s, 64); };
  const cut = new T.Mesh(cutG(), mask.bs.material); mask.o.add(cut); onChange(k => { if (k === 'place') { cut.geometry.dispose(); cut.geometry = cutG(); } }); const brad = cyl(.035, .035, .03, M.brass, 0, 0, .04, pa, 20); brad.rotation.x = Math.PI / 2;
  const api = { step: 0, p: 0, set(i) { api.step = i; } }, L = T.MathUtils.lerp, sm = (a, b) => T.MathUtils.smoothstep(api.p, a, b);
  W.ticks.push((dt, t) => { const d = api.step - api.p; if (d) api.p = Math.abs(d) < dt * .8 ? api.step : api.p + Math.sign(d) * dt * .8; const cutc = sm(.1, .9), win = api.p > 1.55, join = sm(2.1, 3), pin = sm(3.1, 3.9);
    for (const q of [disc, mask]) { q.pg.visible = cutc < 1; q.pg.scale.setScalar(1 - cutc * .06); q.pg.position.z = -.004 - cutc * .25; q.pg.material.transparent = false; } disc.o.position.set(L(-.95, 0, join), 0, 0); mask.o.position.set(L(.98, 0, join), 0, L(.02, .03, join)); mask.bs.visible = !win; cut.visible = win; hole.visible = api.p > 2.6 && pin < .5; brad.visible = pin > 0; brad.position.z = L(.5, .05, pin); disc.c.rotation.z = pin > .98 ? S.lst * D2R + Math.sin(t * .5) * .5 : 0; });
  g.userData.pick = { type: 'craft', name: '造盤工坊' }; W.picks.push(g); W.craftApi = api; return api;
}

// ---------- 目鏡 ----------
export const TARGETS = [
  ['moon', '月球', '38 萬公里', '明暗交界線附近的坑洞影子最長，最有立體感。滿月反而平淡。', .52], ['jup', '木星', '約 6 億公里起', '四顆伽利略衛星排成一線，隔幾小時再看，位置就變了。', .012], ['sat', '土星', '約 12 億公里起', '約 30 倍以上就看得出光環。光環傾角每年改變，約每 15 年會側面朝向我們一次。', .006],
  ['m45', '昴宿星團', '約 440 光年', '用低倍率或雙筒最漂亮。倍率太高，整個星團反而放不進視野。', 1.8], ['m42', '獵戶座大星雲', '約 1,300 光年', '肉眼看是灰綠色的霧，中央四顆星稱為「四合星」。', 1], ['m31', '仙女座星系', '約 250 萬光年', '看得到的多半只有明亮的核心。它的全長約是滿月直徑的六倍。', 3], ['m13', '武仙座球狀星團', '約 2 萬多光年', '小望遠鏡裡像毛球，口徑大一點，邊緣就會散成一顆顆星。', .33], ['alb', '輦道增七', '約 400 光年', '一顆金黃、一顆藍，是最受歡迎的雙星。約 30 倍即可分開。', .01],
];
export const MAGS = [['肉眼', 1, 50], ['雙筒 10 倍', 10, 6.5], ['望遠鏡 50 倍', 50, 1], ['望遠鏡 150 倍', 150, .33]];
export const eye = { t: 0, m: 2 };
const rr = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
export function drawEye(g, W, H, T_, head, C) {
  const [id, zh, dist, , size] = TARGETS[eye.t], [mn, mag, fov] = MAGS[eye.m]; head(g, '望遠鏡目鏡', '示意圖，非實拍'); const cx = 300, cy = 342, R = 226, px = 2 * R / fov, q = rr(97 + eye.t); // px：每度像素
  g.save(); g.beginPath(); g.arc(cx, cy, R, 0, 7); g.clip(); g.fillStyle = '#04090f'; g.fillRect(cx - R, cy - R, R * 2, R * 2);
  const dot = (x, y, r, c = '255,250,240', a = 1) => { const b = g.createRadialGradient(x, y, 0, x, y, r * 2.4); b.addColorStop(0, `rgba(255,255,255,${a})`); b.addColorStop(.3, `rgba(${c},${a * .8})`); b.addColorStop(1, `rgba(${c},0)`); g.fillStyle = b; g.fillRect(x - r * 2.4, y - r * 2.4, r * 4.8, r * 4.8); };
  const fog = (x, y, a, b, rot, c, al) => { g.save(); g.translate(x, y); g.rotate(rot); g.scale(1, b / a); const z = g.createRadialGradient(0, 0, 0, 0, 0, a); z.addColorStop(0, `rgba(${c},${al})`); z.addColorStop(.35, `rgba(${c},${al * .4})`); z.addColorStop(1, `rgba(${c},0)`); g.fillStyle = z; g.fillRect(-a, -a, a * 2, a * 2); g.restore(); };
  for (let i = 0; i < 46; i++) dot(cx - R + q() * 2 * R, cy - R + q() * 2 * R, .8 + q() * 1.6, '215,228,255', .35 + q() * .4);
  const D = size * px;
  if (id === 'moon') { const r = Math.max(4, D / 2), p0 = S.moonPhase ?? 90, ph = p0 < 25 || p0 > 335 ? 90 : p0; g.save(); g.beginPath(); g.arc(cx, cy, r, 0, 7); g.clip(); g.fillStyle = '#c9c3b4'; g.fillRect(cx - r, cy - r, r * 2, r * 2); for (let i = 0; i < 9; i++) { g.fillStyle = 'rgba(96,94,96,.42)'; g.beginPath(); g.ellipse(cx + (q() - .62) * r * 1.2, cy + (q() - .68) * r * 1.2, r * (.12 + q() * .2), r * (.1 + q() * .15), q() * 3, 0, 7); g.fill(); } for (let i = 0; i < 90; i++) { const x = cx + (q() - .5) * 2 * r, y = cy + (q() - .5) * 2 * r, k = r * (.008 + q() * q() * .055); g.fillStyle = 'rgba(70,66,62,.45)'; g.beginPath(); g.arc(x, y, k, 0, 7); g.fill(); g.fillStyle = 'rgba(240,235,222,.5)'; g.beginPath(); g.arc(x + k * .25, y + k * .2, k * .78, 0, 7); g.fill(); }
    const kx = Math.cos(ph * D2R), wax = ph < 180; g.fillStyle = 'rgba(3,6,12,.94)'; g.beginPath(); for (let a = -90; a <= 90; a += 4) g.lineTo(cx + (wax ? -1 : 1) * Math.cos(a * D2R) * r * 1.02, cy + Math.sin(a * D2R) * r * 1.02); for (let a = 90; a >= -90; a -= 4) g.lineTo(cx + (wax ? 1 : -1) * kx * Math.cos(a * D2R) * r, cy + Math.sin(a * D2R) * r); g.fill(); g.restore(); }
  else if (id === 'jup' || id === 'sat') { const r = Math.max(3.2, D * 1.6), y = cy; if (mag < 40) dot(cx, y, 4.5, '255,236,200'); else { if (id === 'jup') { [-7.5, -4.2, 3, 9.5].forEach((k, i) => dot(cx + k * r * 1.5, y + (i % 2 ? 2 : -2), 2.6)); } if (id === 'sat') { g.strokeStyle = '#d9c38d'; g.lineWidth = r * .42; g.beginPath(); g.ellipse(cx, y, r * 1.95, r * .52, -.12, Math.PI, Math.PI * 2); g.stroke(); } const b = g.createLinearGradient(0, y - r, 0, y + r); (id === 'jup' ? ['#cdb08a', '#f3e3c4', '#a8744c', '#f5ead2', '#b98a62', '#e9d4b0', '#c4a27c'] : ['#cfb47c', '#f0dcaa', '#dcc28a', '#f3e2b6', '#c9ab72']).forEach((c, i, a) => b.addColorStop(i / (a.length - 1), c)); g.fillStyle = b; g.beginPath(); g.arc(cx, y, r, 0, 7); g.fill(); if (id === 'jup' && mag > 100) { g.fillStyle = '#b5553a'; g.beginPath(); g.ellipse(cx + r * .35, y + r * .32, r * .2, r * .11, 0, 0, 7); g.fill(); } if (id === 'sat') { g.beginPath(); g.ellipse(cx, y, r * 1.95, r * .52, -.12, 0, Math.PI); g.stroke(); } } }
  else if (id === 'm45') { const P = [[0, 0, 2.9], [-.37, -.26, 3.9], [-.52, -.36, 4.3], [-.26, .16, 4.2], [-.6, 0, 3.7], [.38, .05, 3.6], [.38, -.03, 5.1], [-.6, -.18, 5.4], [-.42, -.44, 5.7]]; P.forEach(([x, y, m]) => { dot(cx - x * px, cy + y * px, Math.max(1.5, (8.5 - m) * (mag > 1 ? 1.7 : .55)), '190,212,255'); }); if (mag > 5) for (let i = 0; i < 40; i++) dot(cx + (q() - .5) * 1.7 * px, cy + (q() - .5) * 1.4 * px, 1.4 + q() * 1.6, '205,220,255', .7); }
  else if (id === 'm42') { const k = Math.max(D, 16); fog(cx, cy, k * .55, k * .42, .5, '150,190,178', .75); fog(cx - k * .12, cy + k * .05, k * .4, k * .16, 1, '150,190,178', .5); fog(cx + k * .2, cy - k * .1, k * .34, k * .13, -.5, '150,190,178', .4); if (mag > 20) [[-1, .3], [.2, -.9], [1, .1], [.1, .8]].forEach(([a, b]) => dot(cx + a * .0035 * px, cy + b * .0035 * px, 3)); else dot(cx, cy, 2.4); }
  else if (id === 'm31') { fog(cx, cy, Math.max(12, D * .5), Math.max(4, D * .13), -.7, '205,205,215', .55); fog(cx, cy, Math.max(4, D * .07), Math.max(3, D * .045), -.7, '255,246,225', .95); if (mag > 5) { fog(cx + .4 * px, cy + .12 * px, .09 * px, .07 * px, 0, '205,205,215', .6); } }
  else if (id === 'm13') { const k = Math.max(5, D / 2); fog(cx, cy, k, k, 0, '225,220,205', .85); if (mag > 20) for (let i = 0; i < 260; i++) { const a = q() * 7, r = k * Math.pow(q(), 1.7) * 1.05; dot(cx + Math.cos(a) * r, cy + Math.sin(a) * r, .7 + q() * (mag > 100 ? 1.7 : .9), '255,240,215', .8); } }
  else { const d = 34.6 / 3600 * px; if (mag < 20) dot(cx, cy, 5, '255,214,150'); else { dot(cx, cy, 9, '255,190,96'); dot(cx + d * .8 + 6, cy - d * .6 - 4, 5.5, '120,170,255'); } }
  g.restore(); g.strokeStyle = '#27313b'; g.lineWidth = 16; g.beginPath(); g.arc(cx, cy, R + 7, 0, 7); g.stroke(); g.strokeStyle = 'rgba(127,208,200,.5)'; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.stroke();
  T_(g, zh, 580, 146, 50, C.date, 'left', FD); [['觀看方式', mn], ['視野寬度', fov < 1 ? `${(fov * 60).toFixed(0)} 角分` : `${fov} 度`], ['約等於', `${(fov / .52).toFixed(fov < 1 ? 1 : 0)} 個滿月寬`], ['目標距離', dist]].forEach(([a, b], i) => { const y = 226 + i * 66; T_(g, a, 580, y, 27, C.dim); T_(g, b, W - 36, y, 30, C.ink, 'right'); g.strokeStyle = C.line; g.lineWidth = 2; g.beginPath(); g.moveTo(580, y + 33); g.lineTo(W - 36, y + 33); g.stroke(); });
  if (id === 'moon' && (S.moonPhase < 25 || S.moonPhase > 335)) T_(g, '今天接近新月，看不到月亮，改畫上弦月', 580, 560, 22, C.dim);
  T_(g, size > fov ? '目標比視野大，換低倍率' : size * px < 9 ? '看起來只是一個小點' : '大小剛好，適合觀察', 580, 512, 32, size > fov ? C.hot : C.time, 'left', FD);
}

// ---------- 天空工具 ----------
const FIST_D = 3.2;
function fistMesh() { // 伸直手臂看到的拳頭：寬約 10 度，這裡把 10 度做成拳高
  const g = new T.Group(), skin = new T.MeshStandardMaterial({ color: 0xd9a27c, roughness: .65, emissive: 0xd9a27c, emissiveIntensity: .22 }), sl = new T.MeshStandardMaterial({ color: 0x35506a, roughness: .95, emissive: 0x35506a, emissiveIntensity: .3 }), add = (geo, m, x, y, z, rx = 0, rz = 0) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); g.add(o); return o; };
  add(new T.RoundedBoxGeometry(.8, .94, .5, 4, .16), skin, .06, 0, -.06); for (let i = 0; i < 4; i++) { add(new T.CapsuleGeometry(.108, .5, 6, 14), skin, -.02, .345 - i * .23, .2, 0, Math.PI / 2 + .04); add(new T.SphereGeometry(.12, 14, 10), skin, -.33, .345 - i * .23, .12); }
  add(new T.CapsuleGeometry(.12, .34, 6, 14), skin, .2, .5, .2, 0, 1.2); add(new T.CylinderGeometry(.3, .34, .5, 24), skin, .62, -.06, -.12, 0, Math.PI / 2 - .1); add(new T.CylinderGeometry(.42, .46, .62, 28), sl, 1.1, -.1, -.14, 0, Math.PI / 2 - .1); return g;
}
export const OFFICIALS = [
  ['北斗', [[165.93, 61.75], [165.46, 56.38], [178.46, 53.69], [183.86, 57.03], [193.51, 55.96], [200.98, 54.93], [206.89, 49.31]]], ['織女', [[281.08, 39.67], [279.23, 38.78], [281.19, 37.61], [281.08, 39.67]]], ['河鼓', [[296.56, 10.61], [297.70, 8.87], [298.83, 6.41]]],
  ['房宿', [[241.36, -19.81], [240.08, -22.62], [239.71, -26.11], [239.22, -29.21]]], ['心宿', [[245.30, -25.59], [247.35, -26.43], [248.97, -28.22]]], ['尾宿', [[252.54, -34.29], [252.97, -38.05], [253.65, -42.36], [258.04, -43.24], [264.33, -43.00], [266.90, -40.13], [265.62, -39.03], [263.40, -37.10], [262.69, -37.30]]],
  ['箕宿', [[271.45, -30.42], [275.25, -29.83], [276.04, -34.38], [274.41, -36.76], [271.45, -30.42]]], ['斗宿（南斗）', [[273.44, -21.06], [276.99, -25.42], [281.41, -26.99], [283.82, -26.30], [286.73, -27.67], [285.65, -29.88]]],
  ['室宿', [[346.19, 15.21], [345.94, 28.08]]], ['壁宿', [[3.31, 15.18], [2.10, 29.09]]], ['王良', [[2.29, 59.15], [10.13, 56.54], [12.28, 57.82], [8.25, 62.93]]], ['昴宿', [[56.22, 24.11], [56.87, 24.11], [57.29, 24.05]]],
  ['畢宿', [[67.15, 19.18], [65.73, 17.54], [64.95, 15.63], [67.17, 15.87], [68.98, 16.51]]], ['參宿', [[88.79, 7.41], [85.19, -1.94], [86.94, -9.67], [78.63, -8.20], [83.00, -.30], [81.28, 6.35], [88.79, 7.41]]], ['參宿', [[83.00, -.30], [84.05, -1.20], [85.19, -1.94]], 1],
  ['軒轅', [[152.09, 11.97], [151.83, 16.76], [154.99, 19.84], [154.17, 23.42], [148.19, 26.01], [146.46, 23.77], [142.93, 22.97]]], ['角宿', [[201.30, -11.16], [203.67, -.60]]],
];
export const SHOWERS = { Per: ['英仙座流星雨', 48, 58, '每年八月十二、十三日前後'], Gem: ['雙子座流星雨', 112, 33, '每年十二月十三、十四日前後'], Leo: ['獅子座流星雨', 152, 22, '每年十一月十七日前後'] };
export function buildSkyTools(SK) {
  // 拳頭
  const fg = new T.Group(); fg.visible = false; SK.root.add(fg); const F = Array.from({ length: 9 }, () => { const o = fistMesh(); o.scale.setScalar(FIST_D * Math.tan(5 * D2R) * 2); fg.add(o); return o; });
  const fists = (az, alt) => F.forEach((o, i) => { const a = i * 10 + 5; o.visible = alt >= a - 4.9 && a < 90; o.position.copy(hzVec(a, az, FIST_D)); o.lookAt(o.parent.getWorldPosition(new T.Vector3())); });
  // 中國星官
  const cg = new T.Group(); cg.visible = false; SK.eq.add(cg); const snap = ([ra, dec]) => { let b = .5, r = [ra, dec]; for (const s of sky.stars) { const d = Math.abs(s[1] - dec) < .5 ? sep(ra, dec, s[0], s[1]) : 9; if (d < b && s[2] < 5) { b = d; r = [s[0], s[1]]; } } return r; }, segs = [];
  for (const [n, P, no] of OFFICIALS) { const L = P.map(snap); L.slice(1).forEach((p, i) => segs.push([L[i], p])); if (no) continue; const v = L.reduce((a, p) => a.add(eqVec(...p)), new T.Vector3()).normalize(), o = label(n, { h: 60, color: '#ffc46b' }); o.position.copy(v.multiplyScalar(1480)); o.position.z -= 62; cg.add(o); }
  const cm = new T.Mesh(ribbons(segs, .0016), basic({ color: 0xffc46b, transparent: true, opacity: .95, side: T.DoubleSide, depthWrite: false, fog: false })); cm.frustumCulled = false; cg.add(cm);
  // 流星雨：每顆流星都沿著遠離輻射點的大圓飛行
  const N = 12, pos = new Float32Array(N * 9), col = new Float32Array(N * 9), mg = new T.BufferGeometry(); mg.setAttribute('position', new T.BufferAttribute(pos, 3)); mg.setAttribute('color', new T.BufferAttribute(col, 3)); const mm = new T.Mesh(mg, basic({ vertexColors: true, transparent: true, blending: T.AdditiveBlending, side: T.DoubleSide, depthWrite: false, fog: false })); mm.frustumCulled = false; mm.visible = false; SK.eq.add(mm);
  const mk = new T.Group(); mk.visible = false; SK.eq.add(mk); const ringT = canvasTex(256, 256, x => { x.strokeStyle = '#ff8a5c'; x.lineWidth = 7; x.beginPath(); x.arc(128, 128, 70, 0, 7); x.stroke(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; x.beginPath(); x.moveTo(128 + Math.cos(a) * 88, 128 + Math.sin(a) * 88); x.lineTo(128 + Math.cos(a) * 118, 128 + Math.sin(a) * 118); x.stroke(); } }), rs = new T.Sprite(new T.SpriteMaterial({ map: ringT, transparent: true, depthWrite: false, fog: false, toneMapped: false })); rs.scale.setScalar(150); const rl = label('輻射點', { h: 56, color: '#ffb59a' }); mk.add(rs, rl);
  const ms = Array.from({ length: N }, () => ({ k: 9, w: Math.random() * 2 })); let sh = null; const R0 = new T.Vector3(), ax = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(), n = new T.Vector3();
  const api = {
    fist: false, official: false, get shower() { return sh; }, setFist(v) { api.fist = fg.visible = v; }, fists,
    setOfficial(v) { api.official = cg.visible = v; SK.lines.material.color.set(v ? 0x4a6f80 : 0x9fd0dc); SK.names.visible = !v; },
    setShower(id) { sh = id; mm.visible = mk.visible = !!id; if (id) { const [, ra, dec] = SHOWERS[id]; R0.copy(eqVec(ra, dec)); rs.position.copy(R0).multiplyScalar(1470); rl.position.copy(eqVec(ra, dec - 4.6, 1470)); ms.forEach(m => m.k = 9); } },
    frame(dt) {
      if (cg.visible) for (const o of cg.children) if (o.isSprite) { a.copy(o.position).applyMatrix4(SK.eq.matrix); o.visible = a.y > 30; }
      if (!sh) return; mm.material.opacity = SK.night;
      ms.forEach((m, i) => { if (m.k > 1.3) { if ((m.w -= dt) > 0) { pos.fill(0, i * 9, i * 9 + 9); return; } m.k = 0; m.w = .4 + Math.random() * 3.4; ax.set(Math.random() - .5, Math.random() - .5, Math.random() - .5).cross(R0).normalize(); m.ax = ax.clone(); m.s = 8 + Math.random() * 48; m.l = 5 + m.s * .28 * (.6 + Math.random()); m.v = .9 + Math.random() * .8; m.b = .5 + Math.random() * .8; }
        m.k += dt * m.v; const h = Math.min(1, m.k), t = Math.max(0, m.k - .4), f = Math.max(0, 1 - Math.max(0, m.k - .75) / .55) * m.b; a.copy(R0).applyAxisAngle(m.ax, (m.s + m.l * h) * D2R); b.copy(R0).applyAxisAngle(m.ax, (m.s + m.l * t) * D2R); n.copy(m.ax).multiplyScalar(.0017 * m.b + .0008); const j = i * 9; pos[j] = b.x * 1480; pos[j + 1] = b.y * 1480; pos[j + 2] = b.z * 1480; for (const [o, s] of [[3, 1], [6, -1]]) { pos[j + o] = (a.x + n.x * s) * 1480; pos[j + o + 1] = (a.y + n.y * s) * 1480; pos[j + o + 2] = (a.z + n.z * s) * 1480; } col.set([0, .02, .05, f, f, f, f * .9, f * .95, f], j); });
      mg.attributes.position.needsUpdate = mg.attributes.color.needsUpdate = true;
    },
  };
  return api;
}

// ---------- 合併靜態網格，減少繪製次數 ----------
export function batchStatic(W, scene, roots) {
  const skipPick = new Set(['earth', 'screen', 'person', 'globe', 'planet', 'seasonEarth', 'con']), list = [], key = new Map();
  const collect = (o, root, pick, top) => { if (o.userData.person || skipPick.has(o.userData.pick?.type) || o.userData.drag || !o.visible) return; if (o.userData.pick) pick = o; const m = o.material; if (o.isMesh && !o.isInstancedMesh && !Array.isArray(m) && !m.transparent && m.type.startsWith('MeshSt') && !o.children.length && o.geometry.attributes.uv && !o.renderOrder) list.push({ o, root, pick, w: null }); if (!top || o !== scene) for (const c of o.children) collect(c, root, pick); };
  for (const r of roots) collect(r, r, r.userData.pick ? r : null); for (const c of scene.children) if (c.isMesh) collect(c, scene, null, true);
  scene.updateMatrixWorld(true); for (const l of list) l.w = l.o.matrixWorld.clone(); const d = W.dome, keep = { ...d }; d.taz += 120; d.talt = 80; for (let i = 0; i < 6; i++) for (const f of W.ticks) f(.4, i * 3.7 + 1); scene.updateMatrixWorld(true);
  const moved = l => l.w.elements.some((v, i) => Math.abs(v - l.o.matrixWorld.elements[i]) > 1e-5); Object.assign(d, keep); let n = 0;
  for (const l of list) { if (moved(l)) continue; const k = `${(l.pick ?? l.root).uuid}|${l.o.material.uuid}|${l.o.castShadow}|${l.o.receiveShadow}`; (key.get(k) ?? key.set(k, []).get(k)).push(l); }
  for (const L of key.values()) { if (L.length < 2) continue; const host = L[0].pick ?? L[0].root, inv = host.matrixWorld.clone().invert(), gs = L.map(({ o, w }) => { const s = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); for (const a of Object.keys(s.attributes)) if (!['position', 'normal', 'uv'].includes(a)) s.deleteAttribute(a); s.morphAttributes = {}; return s.applyMatrix4(inv.clone().multiply(w)); }), geo = T.mergeGeometries(gs); if (!geo) continue; const a = L[0].o, m = new T.Mesh(geo, a.material); m.castShadow = a.castShadow; m.receiveShadow = a.receiveShadow; host.add(m); for (const { o } of L) { o.removeFromParent(); o.geometry.dispose(); } n += L.length - 1; }
  return n;
}
