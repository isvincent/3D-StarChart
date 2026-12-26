// 場景：山頂地形、天文台、控制室、觀星平台、營地、電波天線、氣象站
import * as T from 'three';
import { S, sky, D2R, mod } from './astro.js';
import { FD, FB, COL } from './planisphere.js';

// ---- 可重現的亂數與雜訊 ----
let seed = 11; export const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
export function noise(x, y) { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; }
const fbm = (x, y, o = 4) => { let s = 0, a = .5; for (let i = 0; i < o; i++) { s += a * noise(x, y); x *= 2.03; y *= 2.03; a *= .5; } return s; };

// ---- 程序貼圖 ----
export function canvasTex(w, h, draw, { srgb = true, repeat } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...repeat); } return t;
}
function grain(g, w, h, amt, n = 9000) { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${rnd() > .5 ? '255,255,255' : '0,0,0'},${rnd() * amt})`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2); } }
const woodTex = (base, rep) => canvasTex(512, 512, (g, w, h) => {
  for (let i = 0; i < 6; i++) { const y = i * h / 6; g.fillStyle = base; g.fillRect(0, y, w, h / 6); g.fillStyle = `rgba(${rnd() > .5 ? '255,220,170' : '20,8,0'},${rnd() * .16})`; g.fillRect(0, y, w, h / 6); for (let k = 0; k < 26; k++) { g.strokeStyle = `rgba(30,12,0,${.05 + rnd() * .16})`; g.beginPath(); let q = y + rnd() * h / 6; g.moveTo(0, q); for (let x = 0; x <= w; x += 32) g.lineTo(x, q + Math.sin(x * .01 + k) * 4); g.stroke(); } g.fillStyle = 'rgba(10,4,0,.75)'; g.fillRect(0, y, w, 3); }
}, { repeat: rep });

const M = {};
function mats() {
  const std = (o) => new T.MeshStandardMaterial(o);
  const conc = canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#9a9f9f'; g.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) { const r = 20 + rnd() * 90, x = rnd() * w, y = rnd() * h, q = g.createRadialGradient(x, y, 0, x, y, r), k = rnd() > .5 ? '255,255,255' : '40,50,60'; q.addColorStop(0, `rgba(${k},.10)`); q.addColorStop(1, `rgba(${k},0)`); g.fillStyle = q; g.fillRect(0, 0, w, h); } grain(g, w, h, .13); }, { repeat: [2, 2] });
  Object.assign(M, {
    white: std({ color: 0xd9dfe2, roughness: .55, map: conc }), conc: std({ map: conc, roughness: .85, bumpMap: conc, bumpScale: 1 }), dark: std({ color: 0x1b2630, roughness: .55, metalness: .5 }),
    steel: std({ color: 0x97a3ad, roughness: .3, metalness: .92 }), brass: std({ color: 0xc79a4a, roughness: .28, metalness: .95 }), black: std({ color: 0x11161b, roughness: .5, metalness: .3 }),
    wood: std({ map: woodTex('#7a5232', [2, 1]), roughness: .75 }), wood2: std({ map: woodTex('#4d3524', [1, 1]), roughness: .8 }), bark: std({ color: 0x3c2c21, roughness: 1 }),
    glass: new T.MeshPhysicalMaterial({ color: 0xa8cbd6, transparent: true, opacity: .16, roughness: .05, metalness: .1, depthWrite: false }),
    warm: std({ color: 0xffdfa8, emissive: 0xffb765, emissiveIntensity: 1.6 }), cool: std({ color: 0xe6f4ff, emissive: 0xcfe8ff, emissiveIntensity: 1.5 }), red: std({ color: 0xff5030, emissive: 0xff2a12, emissiveIntensity: 2.2 }), cyan: std({ color: 0x9fe8e0, emissive: 0x4fd0c8, emissiveIntensity: 1.6 }),
    fabric: std({ color: 0x35506a, roughness: .95 }), rust: std({ color: 0xa3492e, roughness: .9 }), rubber: std({ color: 0x20242a, roughness: .95 }), dome: std({ color: 0xe8edef, roughness: .34, metalness: .45 }),
  });
}
export { M };
export const box = (w, h, d, m, x = 0, y = 0, z = 0, p) => { const o = new T.Mesh(w < .05 || h < .05 || d < .05 ? new T.BoxGeometry(w, h, d) : new T.RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * .12), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; p?.add(o); return o; };
export const cyl = (a, b, h, m, x = 0, y = 0, z = 0, p, s = 32) => { const o = new T.Mesh(new T.CylinderGeometry(a, b, h, s), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; p?.add(o); return o; };
export const bar = (a, b, r, m, p, s = 8) => { const A = new T.Vector3(...a), B = new T.Vector3(...b), o = new T.Mesh(new T.CylinderGeometry(r, r, A.distanceTo(B), s), m); o.position.copy(A).lerp(B, .5); o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), B.clone().sub(A).normalize()); o.castShadow = true; p?.add(o); return o; };
export const lamp = (p, c, i, d, x, y, z) => { const l = new T.PointLight(c, i, d, 1.8); l.position.set(x, y, z); p.add(l); return l; };

export const groundY = (x, z) => { const r = Math.hypot(x, z), e = 47 + 9 * (noise(x * .03 + 5, z * .03 + 9) - .5) * 2, k = T.MathUtils.smoothstep(r, e, e + 75); return -34 * k + (fbm(x * .05, z * .05) - .47) * (T.MathUtils.smoothstep(r, 24, 50) * 1.5 + k * 9); };

export function buildWorld(scene, q) {
  mats();
  const W = { ticks: [], picks: [], solids: [] }, tick = f => W.ticks.push(f);
  const pick = (o, d) => { o.userData.pick = d; W.picks.push(o); return o; };

  // ---- 光 ----
  const hemi = new T.HemisphereLight(0x8fb4de, 0x3a4138, .85), key = new T.DirectionalLight(0xbdd4f5, 1.5);
  key.castShadow = q.shadow; key.shadow.mapSize.set(q.shadowSize, q.shadowSize); Object.assign(key.shadow.camera, { left: -44, right: 44, top: 44, bottom: -44, near: 10, far: 220 }); key.shadow.bias = -.0006; key.shadow.normalBias = .05;
  scene.add(hemi, key, key.target); W.key = key; W.hemi = hemi;

  // ---- 地形 ----
  const grass = canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#4a5a3e'; g.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { g.strokeStyle = `hsla(${70 + rnd() * 50},${20 + rnd() * 25}%,${12 + rnd() * 24}%,.5)`; const x = rnd() * w, y = rnd() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + rnd() * 8 - 4, y - 4 - rnd() * 8); g.stroke(); } }, { repeat: [60, 60] });
  const tg = new T.PlaneGeometry(300, 300, 150, 150); tg.rotateX(-Math.PI / 2); const tp = tg.attributes.position, tc = [];
  for (let i = 0; i < tp.count; i++) { const x = tp.getX(i), z = tp.getZ(i), y = groundY(x, z); tp.setY(i, y - .03); const k = T.MathUtils.clamp(-y / 14 + fbm(x * .1, z * .1) - .5, 0, 1); tc.push(1 - k * .3, 1 - k * .33, 1 - k * .2); }
  tg.setAttribute('color', new T.Float32BufferAttribute(tc, 3)); tg.computeVertexNormals();
  const terr = new T.Mesh(tg, new T.MeshStandardMaterial({ map: grass, bumpMap: grass, bumpScale: 2, vertexColors: true, roughness: 1 })); terr.receiveShadow = true; scene.add(terr);

  // 遠山
  const rg = new T.PlaneGeometry(1, 1, 360, 40), rp = rg.attributes.position;
  for (let i = 0; i < rp.count; i++) { const a = (rp.getX(i) + .5) * Math.PI * 2, r = 280 + (rp.getY(i) + .5) * 620, X = Math.cos(a), Z = Math.sin(a), e = Math.sin((rp.getY(i) + .5) * Math.PI); const v = 1 - Math.abs(2 * fbm(X * r * .009 + 20, Z * r * .009 + 7, 5) - 1); rp.setXYZ(i, X * r, -52 + e * (Math.pow(v, 2) * 74 + 6), Z * r); }
  rg.computeVertexNormals(); const mts = new T.Mesh(rg, new T.MeshStandardMaterial({ color: 0x24384e, roughness: 1, side: T.DoubleSide })); scene.add(mts);
  // 雲海
  const cu = { t: { value: 0 }, col: { value: new T.Color() }, sh: { value: new T.Color() } };
  const clouds = new T.Mesh(new T.PlaneGeometry(2400, 2400).rotateX(-Math.PI / 2), new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: cu,
    vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 p;uniform float t;uniform vec3 col,sh;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    float fb(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n(p);p=p*2.03+7.;a*=.5;}return s;}
    void main(){vec2 q=p.xz*.011+vec2(t*.006,0.);float a=fb(q+fb(q*1.7+t*.004)*.9),b=fb(q+vec2(.12,-.1)+fb(q*1.7+t*.004)*.9);float l=clamp((a-b)*4.+.5,0.,1.);
    float e=1.-smoothstep(700.,1180.,length(p.xz));gl_FragColor=vec4(mix(sh,col,l*.6+a*.5),smoothstep(.2,.52,a)*e*.97);\n#include <colorspace_fragment>\n}` })); clouds.position.y = -21; clouds.renderOrder = 1; scene.add(clouds);
  tick((dt, t) => cu.t.value = t);

  // ---- 樹、草 ----
  const cone = (() => { const L = []; for (let i = 0; i < 10; i++) { const g = new T.ConeGeometry(1.3 - i * .118, 1.05, 14, 1, true), p = g.attributes.position; for (let k = 0; k < p.count; k++) if (p.getY(k) < 0) { const j = (k % 14 % 2 ? .62 : 1) * (.85 + .3 * hash(k % 14, i)); p.setX(k, p.getX(k) * j); p.setZ(k, p.getZ(k) * j); p.setY(k, p.getY(k) - (k % 14 % 2 ? 0 : .3) * hash(k % 14, i + 4)); } g.rotateY(i * .9); g.translate(0, 1.25 + i * .43, 0); L.push(g); } return T.mergeGeometries(L); })(); cone.computeVertexNormals();
  const avoid = [[-27, -15, 11], [27, -13, 13], [-22, 17, 10], [23, 18, 10], [6, -36, 9], [38, 5, 4], [0, 0, 25], [-30, 1.5, 8], [-11.5, 28.5, 9], [12, 29, 7.5]], NT = q.low ? 170 : 330, tr = new T.InstancedMesh(new T.CylinderGeometry(.12, .22, 2, 7).translate(0, .9, 0), M.bark, NT), lf = new T.InstancedMesh(cone, new T.MeshStandardMaterial({ color: 0xffffff, roughness: .95, side: T.DoubleSide }), NT);
  const m4 = new T.Matrix4(), qt = new T.Quaternion(), Y = new T.Vector3(0, 1, 0), col = new T.Color(); let n = 0;
  for (let guard = 0; n < NT && guard < 9999; guard++) { const a = rnd() * 7, r = 26 + Math.pow(rnd(), .7) * 62, x = Math.cos(a) * r, z = Math.sin(a) * r; if (avoid.some(v => Math.hypot(x - v[0], z - v[1]) < v[2]) || (z > 20 && Math.abs(x) < 9 && r < 60) || (r < 44 && rnd() > .35)) continue; const s = .75 + rnd() * .95; m4.compose(new T.Vector3(x, groundY(x, z) - .1, z), qt.setFromAxisAngle(Y, rnd() * 7), new T.Vector3(s, s * (.9 + rnd() * .5), s)); tr.setMatrixAt(n, m4); lf.setMatrixAt(n, m4); lf.setColorAt(n, col.setHSL(.36 + rnd() * .07, .3 + rnd() * .12, .07 + rnd() * .06)); n++; }
  tr.count = lf.count = n; tr.castShadow = lf.castShadow = true; lf.receiveShadow = true; scene.add(tr, lf);
  const blade = (() => { const L = []; for (let i = 0; i < 5; i++) { const g = new T.PlaneGeometry(.05, .34 + .2 * rnd(), 1, 2), p = g.attributes.position; for (let k = 0; k < p.count; k++) { const u = p.getY(k) + .2; p.setX(k, p.getX(k) * (1 - u)); p.setZ(k, u * u * .5); } g.translate(0, .16, 0); g.rotateY(i * 1.3); g.translate(rnd() * .3 - .15, 0, rnd() * .3 - .15); L.push(g); } return T.mergeGeometries(L); })();
  const NG = q.low ? 900 : 3200, tuft = new T.InstancedMesh(blade, new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: 1 }), NG); n = 0;
  while (n < NG) { const a = rnd() * 7, r = 17 + rnd() * 32, x = Math.cos(a) * r, z = Math.sin(a) * r; if (avoid.some((v, i) => i !== 6 && Math.hypot(x - v[0], z - v[1]) < v[2] * .75)) continue; const s = .6 + rnd() * 1.1; m4.compose(new T.Vector3(x, groundY(x, z), z), qt.setFromAxisAngle(Y, rnd() * 7), new T.Vector3(s, s, s)); tuft.setMatrixAt(n, m4); tuft.setColorAt(n++, col.setHSL(.22 + rnd() * .08, .3, .1 + rnd() * .1)); } scene.add(tuft);
  // 石塊
  const rk = new T.IcosahedronGeometry(1, 1), kp = rk.attributes.position; for (let i = 0; i < kp.count; i++) { const f = .75 + .4 * hash(Math.round(kp.getX(i) * 9), Math.round(kp.getY(i) * 9 + kp.getZ(i) * 31)); kp.setXYZ(i, kp.getX(i) * f, kp.getY(i) * f * .65, kp.getZ(i) * f); } rk.computeVertexNormals();
  const rocks = new T.InstancedMesh(rk, new T.MeshStandardMaterial({ color: 0x7e868a, roughness: .95, flatShading: true }), 70); for (let i = 0; i < 70; i++) { const a = rnd() * 7, r = 24 + rnd() * 50, x = Math.cos(a) * r, z = Math.sin(a) * r, s = avoid.some(v => Math.hypot(x - v[0], z - v[1]) < v[2]) ? .001 : .25 + rnd() * rnd() * 1.6; m4.compose(new T.Vector3(x, groundY(x, z), z), qt.setFromAxisAngle(Y, rnd() * 7), new T.Vector3(s, s, s)); rocks.setMatrixAt(i, m4); } rocks.castShadow = rocks.receiveShadow = true; scene.add(rocks);

  // ---- 廣場：鑲嵌方位羅盤的石鋪面 ----
  const plaza = canvasTex(q.low ? 1024 : 2048, q.low ? 1024 : 2048, (g, w) => {
    const c = w / 2; g.fillStyle = '#6f7a80'; g.fillRect(0, 0, w, w); g.translate(c, c); const u = c / 17;
    for (let r = 17; r > 1; r -= 1.25) { const k = Math.max(8, Math.round(r * 4.4)); for (let i = 0; i < k; i++) { const a = i / k * 7 * .8976, L = 40 + rnd() * 13; g.fillStyle = `hsl(${200 + rnd() * 14},8%,${L}%)`; g.beginPath(); g.arc(0, 0, r * u, a, a + 6.2832 / k); g.arc(0, 0, (r - 1.25) * u, a + 6.2832 / k, a, true); g.fill(); g.strokeStyle = 'rgba(15,22,30,.65)'; g.lineWidth = u * .05; g.stroke(); } }
    grain(g, 0, 0, 0, 0); g.save(); g.translate(-c, -c); grain(g, w, w, .09, 30000); g.restore();
    g.strokeStyle = '#c9a352'; g.lineWidth = u * .12; for (const r of [8.6, 16.6]) { g.beginPath(); g.arc(0, 0, r * u, 0, 7); g.stroke(); }
    for (let i = 0; i < 72; i++) { const a = i * 5 * D2R; g.lineWidth = u * (i % 6 ? .04 : .1); g.beginPath(); g.moveTo(Math.cos(a) * 8.6 * u, Math.sin(a) * 8.6 * u); g.lineTo(Math.cos(a) * (i % 6 ? 9 : 9.4) * u, Math.sin(a) * (i % 6 ? 9 : 9.4) * u); g.stroke(); }
    for (let i = 0; i < 8; i++) { g.save(); g.rotate(i * Math.PI / 4 + (i > 3 ? Math.PI / 4 : 0) * 0); const L = i % 2 ? 5 : 8.2; g.fillStyle = '#c9a352'; g.beginPath(); g.moveTo(0, -L * u); g.lineTo(u * .9, -u * 1.4); g.lineTo(0, 0); g.fill(); g.fillStyle = '#22405a'; g.beginPath(); g.moveTo(0, -L * u); g.lineTo(-u * .9, -u * 1.4); g.lineTo(0, 0); g.fill(); g.restore(); }
    '北東南西'.split('').forEach((s, i) => { g.save(); g.rotate(i * Math.PI / 2); g.fillStyle = '#e8d6a4'; g.font = `${u * 1.7}px ${FD}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, 0, -10.6 * u); g.restore(); });
  });
  const pz = new T.Mesh(new T.CircleGeometry(17, 96).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ map: plaza, roughness: .62, metalness: .08 })); pz.position.y = .1; pz.receiveShadow = true; scene.add(pz); cyl(17, 17.15, .22, M.conc, 0, -.02, 0, scene, 96).castShadow = false;
  // 步道
  const gravel = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#8b8578'; g.fillRect(0, 0, w, h); grain(g, w, h, .3, 6000); }, { repeat: [1, 6] });
  for (const [x0, z0, x1, z1, w] of [[-13, -9, -21, -12, 3], [14, -8, 21.5, -10.5, 3.4], [-13, 10, -18, 14, 2.6], [13, 10, 19, 15, 2.6], [0, 16, 0, 46, 4], [4, -16, 6, -31, 2.4], [16, 3, 37, 4.5, 2], [-17, .6, -25, 1.3, 2.4], [-2, 25, -8, 26, 2], [2, 25, 9.5, 26, 2]]) {
    const L = Math.hypot(x1 - x0, z1 - z0), o = new T.Mesh(new T.PlaneGeometry(w, L, 4, 20).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ map: gravel, roughness: 1 })); o.position.set((x0 + x1) / 2, .035, (z0 + z1) / 2); o.rotation.y = Math.atan2(x1 - x0, z1 - z0); o.receiveShadow = true; scene.add(o);
    for (let i = 0; i <= L / 5; i++) for (const s of [-1, 1]) { const k = i / Math.max(1, Math.floor(L / 5)), a = Math.atan2(x1 - x0, z1 - z0), px = x0 + (x1 - x0) * k + Math.cos(a) * s * (w / 2 + .3), pz = z0 + (z1 - z0) * k - Math.sin(a) * s * (w / 2 + .3); if (Math.hypot(px, pz) < 17.4) continue; const y = groundY(px, pz); cyl(.05, .06, .55, M.dark, px, y + .27, pz, scene, 10); cyl(.075, .075, .1, M.warm, px, y + .58, pz, scene, 12); }
  }

  // ---- 天文台 ----
  const ob = new T.Group(); ob.position.set(-27, 0, -15); ob.rotation.y = Math.atan2(27, 15); scene.add(ob); W.observatory = ob;
  cyl(7.1, 7.4, .5, M.conc, 0, .2, 0, ob, 64); cyl(6, 6.15, 5.2, M.white, 0, 3, 0, ob, 64); cyl(6.7, 6.7, .3, M.conc, 0, 3.6, 0, ob, 64); cyl(6.25, 6.25, .4, M.steel, 0, 5.75, 0, ob, 64);
  for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2; cyl(.025, .025, .95, M.steel, Math.cos(a) * 6.6, 4.2, Math.sin(a) * 6.6, ob, 6); } for (const h of [4.2, 4.65]) { const r = new T.Mesh(new T.TorusGeometry(6.6, .035, 8, 96), M.steel); r.rotation.x = Math.PI / 2; r.position.y = h; ob.add(r); }
  box(1.7, 2.5, .2, M.wood2, 0, 1.65, 6.05, ob); box(2.1, .16, 1.3, M.dark, 0, 3.05, 6.5, ob); cyl(.05, .05, .3, M.brass, .55, 1.6, 6.2, ob, 8).rotation.x = Math.PI / 2; for (let i = 0; i < 3; i++) box(3, .16, .5, M.conc, 0, .36 - i * .14, 7.3 + i * .45, ob);
  for (const a of [-2.3, -1.2, -.62, .62, 1.2, 2.3]) for (const y of [1.9, 4.75]) { const w = box(1, y > 3 ? .7 : 1.3, .12, M.warm, Math.sin(a) * 6.14, y, Math.cos(a) * 6.14, ob); w.rotation.y = a; const f = box(1.16, y > 3 ? .86 : 1.46, .08, M.dark, Math.sin(a) * 6.09, y, Math.cos(a) * 6.09, ob); f.rotation.y = a; }
  const sign = new T.Mesh(new T.PlaneGeometry(3.6, .7), new T.MeshBasicMaterial({ transparent: true, toneMapped: false, map: canvasTex(720, 140, (g) => { g.font = `96px ${FD}`; g.fillStyle = '#ffe2a0'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('星盤天文台', 360, 72); }) })); sign.position.set(0, 3.78, 6.95); ob.add(sign);
  const dome = new T.Group(); dome.position.y = 5.95; ob.add(dome); const gap = 34 * D2R;
  const shell = new T.Mesh(new T.SphereGeometry(6, 64, 24, gap / 2, Math.PI * 2 - gap, 0, Math.PI / 2), M.dome), inner = new T.Mesh(new T.SphereGeometry(5.9, 48, 16, gap / 2, Math.PI * 2 - gap, 0, Math.PI / 2), new T.MeshStandardMaterial({ color: 0x33404a, side: T.BackSide, roughness: .9 })); shell.castShadow = true; dome.add(shell, inner);
  for (let i = 1; i < 12; i++) { const a = gap / 2 + (Math.PI * 2 - gap) * i / 12, r = new T.Mesh(new T.TorusGeometry(6.02, .035, 6, 24, Math.PI / 2), M.steel); r.rotation.y = -(a + Math.PI) ; dome.add(r); }
  for (const s of [-1, 1]) { const r = new T.Mesh(new T.TorusGeometry(6.06, .1, 8, 32, Math.PI / 2), M.steel); r.rotation.y = -(s * gap / 2 + Math.PI); dome.add(r); }
  const ringG = new T.Mesh(new T.TorusGeometry(6.05, .14, 8, 80), M.steel); ringG.rotation.x = Math.PI / 2; dome.add(ringG);
  // 望遠鏡（指向 -x，隨圓頂旋轉）
  cyl(.6, .9, 5.2, M.conc, 0, 3, 0, ob); const fork = new T.Group(); fork.position.y = -.1; dome.add(fork); cyl(1, 1, .3, M.dark, 0, .1, 0, fork); for (const s of [-1, 1]) box(.5, 2, .25, M.dark, 0, 1.2, s * .95, fork);
  const tube = new T.Group(); tube.position.y = 1.9; fork.add(tube); const tb = cyl(.75, .75, 4.6, M.white, -1.1, 0, 0, tube, 40); tb.rotation.z = Math.PI / 2; const mo = cyl(.8, .8, .3, M.dark, -3.3, 0, 0, tube, 40); mo.rotation.z = Math.PI / 2; const len = cyl(.68, .68, .05, new T.MeshPhysicalMaterial({ color: 0x3a6f9a, metalness: .3, roughness: .03, clearcoat: 1 }), -3.46, 0, 0, tube, 40); len.rotation.z = Math.PI / 2; const fd = cyl(.13, .13, 2.2, M.black, -.8, .92, 0, tube, 16); fd.rotation.z = Math.PI / 2; const ey = cyl(.16, .22, .7, M.steel, 1.45, 0, 0, tube, 20); ey.rotation.z = Math.PI / 2;
  lamp(ob, 0xff5a30, 14, 12, 0, 7.4, 0); lamp(ob, 0xffc27a, 22, 14, 0, 2.7, 8);
  pick(ob, { type: 'place', id: 'dome', name: '天文台' });
  W.dome = { az: 180, alt: 45, taz: 180, talt: 45, moving: false };
  const domeRot = az => Math.atan2(-Math.cos(az * D2R), -Math.sin(az * D2R)) - ob.rotation.y;
  tick(dt => { const d = W.dome, e = mod(d.taz - d.az + 180, 360) - 180, f = d.talt - d.alt; d.moving = Math.abs(e) > .4 || Math.abs(f) > .4; d.az = mod(d.az + T.MathUtils.clamp(e, -14 * dt, 14 * dt), 360); d.alt += T.MathUtils.clamp(f, -9 * dt, 9 * dt); dome.rotation.y = domeRot(d.az); tube.rotation.z = -d.alt * D2R; });

  // ---- 控制室（開放式星空教室） ----
  const cr = new T.Group(); cr.position.set(27, 0, -13); cr.rotation.y = Math.atan2(-27, 14); scene.add(cr); W.control = cr;
  box(15, .4, 10, M.conc, 0, .1, 0, cr); box(14.6, .06, 9.6, M.wood, 0, .33, 0, cr); box(15, 4.4, .3, M.white, 0, 2.5, -4.8, cr); box(.3, 4.4, 7, M.white, -7.35, 2.5, -1.4, cr); box(.3, 4.4, 7, M.white, 7.35, 2.5, -1.4, cr);
  box(16.4, .35, 11.6, M.dark, 0, 4.85, .2, cr); box(16.6, .12, 11.8, M.wood2, 0, 4.64, .2, cr); for (const x of [-7.2, 7.2]) box(.28, 4.4, .28, M.dark, x, 2.5, 4.6, cr);
  for (const x of [-5.6, 5.6]) { const g = new T.Mesh(new T.BoxGeometry(3, 3.9, .05), M.glass); g.position.set(x, 2.4, 4.6); cr.add(g); box(.08, 4, .1, M.dark, x + (x < 0 ? 1.5 : -1.5), 2.4, 4.6, cr); }
  for (const x of [-4.4, 0, 4.4]) box(.14, .06, 7, M.cool, x, 4.54, -.3, cr); lamp(cr, 0xdcecff, 20, 15, 0, 3, 1.4);
  const nameplate = new T.Mesh(new T.PlaneGeometry(5, .8), new T.MeshBasicMaterial({ transparent: true, toneMapped: false, map: canvasTex(1000, 160, g => { g.font = `104px ${FD}`; g.fillStyle = '#bfeee7'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('星空控制室', 500, 82); }) })); nameplate.position.set(0, 5.5, 5.9); cr.add(nameplate); for (const x of [-2, 2]) cyl(.03, .03, .5, M.steel, x, 5.25, 5.85, cr, 6);
  // 主控台
  W.consoleLeds = []; for (const x of [-2.9, 0, 2.9]) { const d = new T.Group(); d.position.set(x, .36, -1.7 + Math.abs(x) * .16); d.rotation.y = -x * .11; cr.add(d); box(2.8, .1, 1, M.dark, 0, .82, 0, d); box(2.6, .78, .1, M.steel, 0, .4, -.35, d); for (const s of [-1, 1]) box(.08, .8, .8, M.dark, s * 1.3, .4, 0, d); const pn = box(2.4, .05, .5, M.black, 0, .92, -.12, d); pn.rotation.x = .22;
    for (let i = 0; i < 16; i++) { const b = cyl(.028, .028, .03, [M.cyan, M.warm, M.red][i % 3].clone(), -1.05 + (i % 8) * .3, .965 + (i > 7 ? -.02 : .02), i > 7 ? .02 : -.2, d, 10); W.consoleLeds.push(b); } for (let i = 0; i < 3; i++) { const kb = cyl(.07, .08, .05, M.steel, -.6 + i * .6, .95, .2, d, 18); tick((dt, t) => kb.rotation.y = Math.sin(t * .4 + i + x) * 2); } }
  for (const x of [-2.4, 1.1]) { const c = new T.Group(); c.position.set(x, .36, -.1); cr.add(c); cyl(.3, .32, .05, M.black, 0, .05, 0, c, 20); cyl(.035, .035, .42, M.steel, 0, .26, 0, c, 10); box(.5, .09, .5, M.fabric, 0, .5, 0, c); const bk = box(.48, .6, .08, M.fabric, 0, .88, .24, c); bk.rotation.x = .12; c.rotation.y = x > 0 ? .5 : 0; }
  // 機櫃
  W.leds = []; for (const x of [-6.5, -5.5]) { box(.85, 2.3, .8, M.black, x, 1.5, -4.1, cr); for (let i = 0; i < 9; i++) { box(.74, .17, .03, M.dark, x, .6 + i * .23, -3.69, cr); for (let k = 0; k < 3; k++) { const l = box(.03, .03, .02, (k ? M.cyan : M.warm).clone(), x - .28 + k * .07, .6 + i * .23, -3.665, cr); l.castShadow = false; W.leds.push(l); } } }
  // 書櫃
  box(1.9, 2.4, .1, M.wood2, 5.9, 1.55, -4.55, cr); for (let r = 0; r < 5; r++) { box(1.9, .05, .42, M.wood2, 5.9, .42 + r * .55, -4.3, cr); if (r < 4) for (let x = 0, i = 0; x < 1.65; i++) { const w = .05 + rnd() * .06, h = .3 + rnd() * .15; const b = box(w, h, .26, new T.MeshStandardMaterial({ color: new T.Color().setHSL([.58, .1, .02, .5][i % 4], .45, .25 + rnd() * .25), roughness: .85 }), 5.05 + x + w / 2, .45 + r * .55 + h / 2, -4.3, cr); b.castShadow = false; x += w + .008; } }
  // 植栽
  const pl = new T.Group(); pl.position.set(6.4, .36, 3.6); cr.add(pl); cyl(.32, .24, .5, M.rust, 0, .25, 0, pl); for (let i = 0; i < 22; i++) { const a = i * 2.4, g = new T.PlaneGeometry(.13, 1, 1, 5), p = g.attributes.position; for (let k = 0; k < p.count; k++) { const u = p.getY(k) + .5; p.setX(k, p.getX(k) * Math.sin(u * 2.9 + .2)); p.setZ(k, u * u * .5); } const o = new T.Mesh(g, new T.MeshStandardMaterial({ color: 0x3f7a4c, side: T.DoubleSide, roughness: .7 })); o.position.y = .95 + (i % 3) * .1; o.rotation.y = a; pl.add(o); }
  let lt = 0; tick(dt => { if ((lt += dt) > .16) { lt = 0; for (const a of [W.leds, W.consoleLeds]) for (let i = 0; i < 7; i++) { const l = a[Math.random() * a.length | 0]; l.material.emissiveIntensity = Math.random() > .45 ? 2.4 : .15; } } });

  // ---- 觀星平台 ----
  const dk = new T.Group(); dk.position.set(-22, 0, 17); dk.rotation.y = Math.atan2(22, -17); scene.add(dk); W.deck = dk;
  box(11, .5, 8.5, M.wood2, 0, .2, 0, dk); box(11.1, .08, 8.6, M.wood, 0, .47, 0, dk); for (let i = 0; i < 3; i++) box(2.6, .15, .4, M.wood2, 0, .4 - i * .14, 4.5 + i * .38, dk);
  for (const [a, b] of [[[-5.4, -4.1], [5.4, -4.1]], [[-5.4, -4.1], [-5.4, 4.1]], [[5.4, -4.1], [5.4, 4.1]]]) { for (let i = 0; i <= 6; i++) cyl(.04, .04, .95, M.dark, a[0] + (b[0] - a[0]) * i / 6, .95, a[1] + (b[1] - a[1]) * i / 6, dk, 8); for (const h of [.95, 1.42]) bar([a[0], h, a[1]], [b[0], h, b[1]], .03, M.wood, dk); }
  for (const x of [-3.6, -1.9]) { const l = new T.Group(); l.position.set(x, .5, -1.4); dk.add(l); box(.75, .09, 1.2, M.fabric, 0, .38, .45, l); const b = box(.75, .09, 1.1, M.fabric, 0, .72, -.55, l); b.rotation.x = .72; for (const s of [-1, 1]) { bar([s * .4, 0, -.7], [s * .4, .4, 1], .025, M.steel, l); bar([s * .4, 0, .7], [s * .4, .95, -.85], .025, M.steel, l); } }
  const tp3 = new T.Group(); tp3.position.set(3.2, .5, -1.6); dk.add(tp3); W.scope = tp3; for (let i = 0; i < 3; i++) { const a = i * 2.094 + .5; bar([Math.cos(a) * .55, 0, Math.sin(a) * .55], [0, 1.15, 0], .03, M.black, tp3); } const sc = new T.Group(); sc.position.y = 1.35; tp3.add(sc); bar([0, -.2, 0], [0, 0, 0], .07, M.dark, tp3).position.y = 1.2; const st = cyl(.12, .12, 1.1, M.white, 0, 0, -.2, sc, 28); st.rotation.x = Math.PI / 2; const sd = cyl(.14, .14, .28, M.dark, 0, 0, -.8, sc, 28); sd.rotation.x = Math.PI / 2; const se = cyl(.04, .05, .25, M.black, 0, .1, .4, sc, 12); se.rotation.x = .5; sc.rotation.x = .75; pick(tp3, { type: 'place', id: 'scope', name: '折射望遠鏡' });
  const tbl = new T.Group(); tbl.position.set(-.4, .5, -1.9); dk.add(tbl); cyl(.42, .42, .05, M.wood, 0, .62, 0, tbl); cyl(.04, .04, .6, M.dark, 0, .3, 0, tbl, 8); cyl(.25, .25, .03, M.dark, 0, .02, 0, tbl); cyl(.05, .045, .11, M.rust, .18, .7, .1, tbl, 16); const rl = cyl(.06, .08, .16, M.red, -.12, .73, 0, tbl, 16); rl.castShadow = false; lamp(dk, 0xff4a28, 9, 8, -.5, 1.7, -1.6); for (const x of [-5.4, 5.4]) for (const z of [-4.1, 4.1]) { const r = cyl(.06, .06, .09, M.red, x, 1.48, z, dk, 12); r.castShadow = false; }

  // ---- 營地 ----
  const cp = new T.Group(); cp.position.set(23, 0, 18); cp.rotation.y = Math.atan2(-23, -18); scene.add(cp); W.camp = cp;
  const tent = (x, z, r, c, k) => { const g = new T.Group(); g.position.set(x, .02, z); g.rotation.y = k; cp.add(g); const m = new T.Mesh(new T.SphereGeometry(r, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), new T.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: .42, roughness: .85, side: T.DoubleSide })); m.scale.y = .78; m.castShadow = true; g.add(m); for (const a of [.78, -.78]) { const p = new T.Mesh(new T.TorusGeometry(r * 1.01, .03, 6, 40, Math.PI), M.dark); p.scale.y = .78; p.rotation.y = a; g.add(p); } const d = new T.Mesh(new T.SphereGeometry(r * 1.012, 16, 12, Math.PI / 2 - .4, .8, .62, Math.PI / 2 - .64), new T.MeshStandardMaterial({ color: 0xffe2ad, emissive: 0xffb45e, emissiveIntensity: .9, side: T.DoubleSide })); d.scale.y = .78; g.add(d); };
  tent(-3.8, -3.2, 2, 0xc9622f, .7); tent(3.4, -3.8, 1.8, 0x2f7f8c, -.6);
  const fire = new T.Group(); cp.add(fire); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28, r = new T.Mesh(rk, M.conc); r.position.set(Math.cos(a) * .75, .1, Math.sin(a) * .75); r.scale.setScalar(.2 + rnd() * .06); r.castShadow = true; fire.add(r); } for (let i = 0; i < 5; i++) { const a = i * 1.257; bar([Math.cos(a) * .5, .08, Math.sin(a) * .5], [-Math.cos(a) * .08, .5, -Math.sin(a) * .08], .06, M.bark, fire); }
  const NF = 60, fp = new Float32Array(NF * 3), fs = new Float32Array(NF); for (let i = 0; i < NF; i++) fs[i] = Math.random(); const fg = new T.BufferGeometry(); fg.setAttribute('position', new T.BufferAttribute(fp, 3)); fg.setAttribute('s', new T.BufferAttribute(fs, 1)); const fu = { t: { value: 0 }, px: { value: 1 } }; W.fireU = fu;
  const flame = new T.Points(fg, new T.ShaderMaterial({ uniforms: fu, transparent: true, depthWrite: false, blending: T.AdditiveBlending, vertexShader: 'attribute float s;uniform float t,px;varying float k;void main(){k=fract(t*(.55+s*.5)+s*17.);float a=s*61.;vec3 p=vec3(cos(a+t)*.3*(1.-k)*fract(s*7.),.15+k*1.35,sin(a*1.7)*.3*(1.-k)*fract(s*13.));vec4 m=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;gl_PointSize=px*420.*(1.-k*.75)/-m.z;}', fragmentShader: 'varying float k;void main(){float r=length(gl_PointCoord-.5)*2.;float a=smoothstep(1.,0.,r)*(1.-k)*.5;gl_FragColor=vec4(mix(vec3(1.,.72,.25),vec3(1.,.2,.03),k),a);}' })); flame.frustumCulled = false; fire.add(flame);
  const fl = lamp(cp, 0xff8b3d, 46, 17, 0, 1.3, 0); tick((dt, t) => { fu.t.value = t; fl.intensity = 42 + Math.sin(t * 11) * 6 + Math.sin(t * 23.7) * 5; });
  pick(fire, { type: 'place', id: 'fire', name: '營火' });
  for (const [x, z, r] of [[-2, .8, 1.9], [2.1, .6, -1.85], [.3, 2.3, 3.05]]) { const c = new T.Group(); c.position.set(x, 0, z); c.rotation.y = r; cp.add(c); box(.62, .06, .55, M.fabric, 0, .42, 0, c); const b = box(.62, .62, .05, M.fabric, 0, .76, -.3, c); b.rotation.x = -.18; for (const s of [-1, 1]) { bar([s * .33, 0, .28], [s * .33, .66, -.2], .02, M.steel, c); bar([s * .33, 0, -.28], [s * .33, .64, .28], .02, M.steel, c); box(.05, .03, .5, M.wood, s * .34, .65, .02, c); } }
  box(.8, .45, .5, M.dome, -1.4, .24, -1.9, cp); box(.82, .08, .52, M.rust, -1.4, .5, -1.9, cp);
  const poles = [[-6, 1.6], [-1.6, -5.8], [5.6, -.6]]; poles.forEach(([x, z]) => cyl(.05, .07, 3.6, M.wood2, x, 1.8, z, cp, 10)); const bulbs = []; for (let i = 0; i < 2; i++) { const [a, b] = [poles[i], poles[i + 1]], P = []; for (let k = 0; k <= 14; k++) { const u = k / 14, v = new T.Vector3(a[0] + (b[0] - a[0]) * u, 3.5 - Math.sin(u * Math.PI) * .75, a[1] + (b[1] - a[1]) * u); P.push(v); if (k && k < 14) bulbs.push(v); } cp.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(P), 40, .012, 5), M.black)); } const bi = new T.InstancedMesh(new T.SphereGeometry(.06, 12, 8), M.warm, bulbs.length); bulbs.forEach((v, i) => bi.setMatrixAt(i, m4.makeTranslation(v.x, v.y - .08, v.z))); cp.add(bi);

  // ---- 電波天線 ----
  const rd = new T.Group(); rd.position.set(6, groundY(6, -36), -36); scene.add(rd); cyl(1.6, 2.1, 1, M.conc, 0, .4, 0, rd); cyl(.6, .9, 4.4, M.white, 0, 3, 0, rd); const rh = new T.Group(); rh.position.y = 5.4; rd.add(rh); box(1.5, 1, 1.2, M.white, 0, 0, 0, rh); const di = new T.Group(); di.rotation.x = -.85; di.position.y = .5; rh.add(di);
  const prof = Array.from({ length: 16 }, (_, i) => { const r = i / 15 * 4.6; return new T.Vector2(r, r * r * .055 + .4); }), dish = new T.Mesh(new T.LatheGeometry(prof, 56), new T.MeshStandardMaterial({ color: 0xdfe6ea, side: T.DoubleSide, roughness: .5, metalness: .2 })); dish.castShadow = true; di.add(dish); for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8; bar([Math.cos(a) * .4, 0, Math.sin(a) * .4], [Math.cos(a) * 4.5, 1.4, Math.sin(a) * 4.5], .04, M.steel, di, 5); } for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + .78; bar([Math.cos(a) * 3.4, 1.04, Math.sin(a) * 3.4], [0, 4.6, 0], .04, M.steel, di, 5); } cyl(.28, .2, .6, M.dark, 0, 4.5, 0, di, 18); const bc = new T.Mesh(new T.SphereGeometry(.14, 12, 10), M.red.clone()); bc.position.y = 5; di.add(bc); tick((dt, t) => { rh.rotation.y = Math.sin(t * .06) * 1.6; bc.material.emissiveIntensity = Math.sin(t * 3) > .3 ? 4 : .2; }); pick(rd, { type: 'place', id: 'dish', name: '電波天線' });

  // ---- 氣象站 ----
  const ws = new T.Group(); ws.position.set(38, groundY(38, 5), 5); scene.add(ws); cyl(.06, .08, 6, M.steel, 0, 3, 0, ws, 12); box(.5, .7, .3, M.white, 0, 1.6, .2, ws); const sp = box(1, .05, .7, new T.MeshStandardMaterial({ color: 0x15305c, metalness: .6, roughness: .2 }), 0, 2.7, .45, ws); sp.rotation.x = .6; bar([-1, 5.2, 0], [1, 5.2, 0], .035, M.steel, ws); const an = new T.Group(); an.position.set(-1, 5.45, 0); ws.add(an); for (let i = 0; i < 3; i++) { const a = i * 2.094; bar([0, 0, 0], [Math.cos(a) * .45, 0, Math.sin(a) * .45], .015, M.steel, an, 5); const c = new T.Mesh(new T.SphereGeometry(.13, 14, 8, 0, 6.3, 0, 1.6), M.dark); c.position.set(Math.cos(a) * .45, 0, Math.sin(a) * .45); c.rotation.set(Math.PI / 2, 0, a); an.add(c); } const vn = new T.Group(); vn.position.set(1, 5.5, 0); ws.add(vn); bar([0, 0, -.5], [0, 0, .5], .02, M.steel, vn, 5); box(.02, .3, .35, M.rust, 0, 0, .5, vn); cyl(0, .07, .2, M.rust, 0, 0, -.55, vn, 8).rotation.x = -Math.PI / 2;
  W.weather = { wind: 3.2, dir: 40, temp: 6.4, hum: 58, press: 703 }; tick((dt, t) => { const w = W.weather; w.wind = 3.2 + Math.sin(t * .13) * 1.4 + Math.sin(t * .51) * .7; w.dir = 40 + Math.sin(t * .07) * 25; w.temp = 6.4 + Math.sin(t * .02) * .6; w.hum = 58 + Math.sin(t * .035) * 6; an.rotation.y -= dt * w.wind * 2.4; vn.rotation.y = -w.dir * D2R; }); pick(ws, { type: 'place', id: 'weather', name: '氣象站' });

  W.light = (day, sun, moon) => { // 依太陽高度調整場景光
    const night = 1 - day; hemi.intensity = .42 + day * 1.5; hemi.color.setHSL(.58, .5 - day * .2, .68 + day * .12); key.intensity = .85 + day * 2.4; key.color.set(day > .4 ? 0xfff0d8 : 0xbdd4f5);
    const v = day > .4 ? sun : new T.Vector3(.45, .75, .5); key.position.copy(v).multiplyScalar(90); if (key.position.y < 25) key.position.y = 25;
    cu.col.value.setRGB(.13 + day * .82, .19 + day * .78, .30 + day * .7); cu.sh.value.setRGB(.035 + day * .5, .06 + day * .56, .115 + day * .56);
    scene.fog.color.setRGB(.035 + day * .5, .062 + day * .58, .11 + day * .68);
    M.warm.emissiveIntensity = 1.6 * (.35 + night * .65);
  };
  return W;
}
