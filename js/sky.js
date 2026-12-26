// 實際星空：依日期、時間、緯度計算，與星座盤完全同步
import * as T from 'three';
import { S, sky, D2R, onChange, bvColor } from './astro.js';
import { FD, FB } from './planisphere.js';

const R = 1500;
export const eqVec = (ra, dec, r = 1) => new T.Vector3(Math.cos(dec * D2R) * Math.cos(ra * D2R), Math.cos(dec * D2R) * Math.sin(ra * D2R), Math.sin(dec * D2R)).multiplyScalar(r);
export const hzVec = (alt, az, r = 1) => new T.Vector3(Math.cos(alt * D2R) * Math.sin(az * D2R), Math.sin(alt * D2R), -Math.cos(alt * D2R) * Math.cos(az * D2R)).multiplyScalar(r);

export function eqMatrix(lst = S.lst, lat = S.lat) {
  const p = lat * D2R, l = lst * D2R, M = new T.Vector3(0, Math.cos(p), Math.sin(p)), E = new T.Vector3(1, 0, 0), P = new T.Vector3(0, Math.sin(p), -Math.cos(p));
  return new T.Matrix4().makeBasis(M.clone().multiplyScalar(Math.cos(l)).addScaledVector(E, -Math.sin(l)), M.clone().multiplyScalar(Math.sin(l)).addScaledVector(E, Math.cos(l)), P);
}
export function label(text, { size = 40, color = '#e6ecdf', font = FD, h = 30, depthTest = true } = {}) {
  const c = document.createElement('canvas'), g = c.getContext('2d'); g.font = `${size}px ${font}`;
  c.width = Math.ceil(g.measureText(text).width) + 24; c.height = size * 1.5; g.font = `${size}px ${font}`; g.textBaseline = 'middle'; g.textAlign = 'center';
  g.shadowColor = 'rgba(5,12,24,.9)'; g.shadowBlur = 7; g.fillStyle = color; g.fillText(text, c.width / 2, c.height / 2);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
  const s = new T.Sprite(new T.SpriteMaterial({ map: t, transparent: true, depthWrite: false, depthTest, fog: false, toneMapped: false }));
  s.scale.set(h * c.width / c.height, h, 1); return s;
}
export function ribbons(segs, w, trim = .008) { // 天球上的帶狀連線，避免 1px 細線
  const pos = [];
  for (const [a, b] of segs) {
    const A = eqVec(...a), B = eqVec(...b), n = A.clone().cross(B); if (n.length() < 1e-5) continue; n.normalize().multiplyScalar(w);
    const ang = A.angleTo(B), k = Math.min(.3, trim / ang), N = Math.max(1, Math.ceil(ang / .1)), P = [];
    for (let i = 0; i <= N; i++) P.push(A.clone().lerp(B, k + (1 - 2 * k) * i / N).normalize());
    for (let i = 0; i < N; i++) { const p = P[i], q = P[i + 1], v = [p.clone().add(n), p.clone().sub(n), q.clone().add(n), q.clone().sub(n)].map(x => x.multiplyScalar(R)); for (const j of [0, 1, 2, 2, 1, 3]) pos.push(v[j].x, v[j].y, v[j].z); }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); return g;
}
const conSegs = id => (sky.lines[id] || []).flatMap(l => l.slice(1).map((p, i) => [l[i], p]));
const lineMat = (color, opacity) => new T.MeshBasicMaterial({ color, transparent: true, opacity, side: T.DoubleSide, depthWrite: false, fog: false, toneMapped: false });

export const ASTERISMS = {
  summer: ['織女星', '牛郎星', '天津四'], winter: ['天狼星', '南河三', '參宿四'],
  spring: ['大角', '角宿一', '五帝座一'], autumn: ['室宿一', '室宿二', '壁宿二', '壁宿一'],
};

export function buildSky(scene, mwTex) {
  const root = new T.Group(), eq = new T.Group(); eq.matrixAutoUpdate = false; scene.add(root); root.add(eq);
  const u = { sun: { value: new T.Vector3(0, -1, 0) }, day: { value: 0 }, tw: { value: 0 }, red: { value: 0 }, lp: { value: 0 } };
  const dome = new T.Mesh(new T.SphereGeometry(R * 1.2, 48, 32), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, uniforms: u, vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;uniform vec3 sun;uniform float day,tw,red,lp;
    void main(){vec3 v=normalize(d);float h=max(v.y,0.);
    vec3 n=mix(vec3(.016,.034,.066),vec3(.0016,.0042,.0125),pow(h,.5));
    vec3 b=mix(vec3(.55,.70,.85),vec3(.10,.27,.60),pow(h,.55));
    float s=max(dot(v,normalize(sun)),0.);
    n+=lp*(vec3(.36,.24,.13)*pow(1.-h,3.2)+vec3(.045,.036,.03))*.55;vec3 c=mix(n,b,day);
    c+=tw*vec3(1.,.38,.14)*pow(1.-h,7.)*(.12+.88*pow(max(dot(normalize(vec3(v.x,0.,v.z)+1e-4),normalize(vec3(sun.x,0.,sun.z)+1e-4))*.5+.5,0.),3.))*.75;
    c+=day*vec3(1.,.9,.7)*(pow(s,900.)*3.+pow(s,14.)*.18);
    gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}` }));
  dome.renderOrder = -10; root.add(dome);

  // 銀河
  mwTex.colorSpace = T.SRGBColorSpace; mwTex.wrapS = T.RepeatWrapping;
  const mg = new T.SphereGeometry(R * 1.1, 96, 48), mp = mg.attributes.position, uv = mg.attributes.uv;
  for (let i = 0; i < mp.count; i++) { const ra = uv.getX(i) * 360, dec = uv.getY(i) * 180 - 90, v = eqVec(ra, dec, R * 1.1); mp.setXYZ(i, v.x, v.y, v.z); }
  const mw = new T.Mesh(mg, new T.MeshBasicMaterial({ map: mwTex, side: T.DoubleSide, transparent: true, opacity: .5, blending: T.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false })); mw.renderOrder = -9; eq.add(mw);

  // 恆星
  const n = sky.stars.length, p = new Float32Array(n * 3), c = new Float32Array(n * 3), m = new Float32Array(n);
  sky.stars.forEach((s, i) => { eqVec(s[0], s[1], R).toArray(p, i * 3); bvColor(s[3]).forEach((v, k) => c[i * 3 + k] = v); m[i] = s[2]; });
  const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.BufferAttribute(p, 3)); sg.setAttribute('c', new T.BufferAttribute(c, 3)); sg.setAttribute('m', new T.BufferAttribute(m, 1));
  const su = { time: { value: 0 }, vis: { value: 1 }, px: { value: 1 }, lim: { value: 7.5 } };
  const stars = new T.Points(sg, new T.ShaderMaterial({
    uniforms: su, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: `attribute vec3 c;attribute float m;uniform float time,px,vis,lim;varying vec3 vc;varying float va;
    void main(){vec4 w=modelMatrix*vec4(position,1.);vec3 d=normalize(w.xyz-cameraPosition);float h=d.y;
    float tw=1.+.22*sin(time*(3.+fract(m*37.)*4.)+m*91.+position.x)*(1.-smoothstep(0.,.8,h));
    float f=pow(10.,-.16*(m-1.));va=clamp(f*2.4,.22,1.)*tw*vis*smoothstep(-.02,.09,h)*smoothstep(lim+.35,lim-.65,m);vc=c;
    gl_PointSize=px*clamp(2.2+5.6*f,2.4,14.);gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: `varying vec3 vc;varying float va;void main(){float r=length(gl_PointCoord-.5)*2.;float a=smoothstep(1.,.0,r);a=a*a*.75+smoothstep(.45,.2,r);gl_FragColor=vec4(mix(vc,vec3(1.),smoothstep(.4,0.,r)*.5),a*va);}` }));
  stars.frustumCulled = false; stars.renderOrder = -8; eq.add(stars);

  // 連線、選取、星群
  const lines = new T.Mesh(ribbons(sky.cons.flatMap(c => conSegs(c.id)), .0009), lineMat(0x9fd0dc, .42)), sel = new T.Mesh(new T.BufferGeometry(), lineMat(0xffc46b, .95)), ast = new T.Mesh(new T.BufferGeometry(), lineMat(0xff7a55, .9));
  [lines, sel, ast].forEach((o, i) => { o.frustumCulled = false; o.renderOrder = -7 + i; eq.add(o); });
  const ecl = new T.Mesh(ribbons(Array.from({ length: 120 }, (_, i) => [0, 1].map(k => { const l = (i + k * .6) * 3 * D2R, e = 23.44 * D2R; return [Math.atan2(Math.sin(l) * Math.cos(e), Math.cos(l)) / D2R, Math.asin(Math.sin(l) * Math.sin(e)) / D2R]; })), .001, 0), lineMat(0xe58b6d, .6)); ecl.frustumCulled = false; eq.add(ecl);
  const names = new T.Group(), starNames = new T.Group(); eq.add(names, starNames);
  for (const c of sky.cons) { if (c.rank > 2) continue; const s = label(c.zh, { h: c.rank === 1 ? 62 : 46 }); s.position.copy(eqVec(c.ra, c.dec, R * .99)); s.userData.id = c.id; s.userData.o = c.rank === 1 ? .9 : .6; names.add(s); }
  for (const [i, zh] of sky.names) { const st = sky.stars[i]; if (st[2] > 2.3) continue; const s = label(zh, { h: 36, font: FB, color: '#ffdf9a', size: 32 }); s.position.copy(eqVec(st[0], st[1] - 1.6, R * .99)); s.userData.o = .85; starNames.add(s); }

  // 方位與地平座標網格
  const compass = new T.Group(); root.add(compass);
  '北,東北,東,東南,南,西南,西,西北'.split(',').forEach((t, i) => { const s = label(t, { h: i % 2 ? 60 : 105, color: '#7fd0c8', size: 64, depthTest: false }); s.position.copy(hzVec(2.6, i * 45, R * .95)); compass.add(s); });
  for (const a of [30, 60]) { const s = label(`高度 ${a}°`, { h: 58, font: FB, color: '#7fd0c8', size: 40 }); for (const z of [0, 90, 180, 270]) { const k = s.clone(); k.position.copy(hzVec(a, z + 3, R * .95)); compass.add(k); } }
  const gp = []; for (const a of [0, 30, 60]) for (let z = 0; z < 360; z += 3) gp.push(hzVec(a, z, R), hzVec(a, z + 3, R)); for (let z = 0; z < 360; z += 90) for (let a = 0; a < 90; a += 3) gp.push(hzVec(a, z, R), hzVec(a + 3, z, R));
  const grid = new T.LineSegments(new T.BufferGeometry().setFromPoints(gp), new T.LineBasicMaterial({ color: 0x7fd0c8, transparent: true, opacity: .22, depthWrite: false, fog: false })); compass.add(grid); compass.visible = false;

  // 日、月、行星
  const bodies = {}, bg = new T.Group(); root.add(bg);
  const glow = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(.25, 'rgba(255,255,255,.75)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c); })();
  for (const [k, col, s] of [['Mercury', 0xd8cbb8, 14], ['Venus', 0xfff6da, 30], ['Mars', 0xff8a5a, 20], ['Jupiter', 0xffeccb, 27], ['Saturn', 0xf3dc9a, 20]]) {
    const o = new T.Group(), sp = new T.Sprite(new T.SpriteMaterial({ map: glow, color: col, transparent: true, depthWrite: false, fog: false, toneMapped: false })); sp.scale.setScalar(s); const L = label(S.bodies[k].zh, { h: 38, font: FB, color: '#ffb59a', size: 32 }); L.position.y = -30; o.add(sp, L); bg.add(o); bodies[k] = o;
  }
  const mu = { sun: { value: new T.Vector3() }, k: { value: 1 } };
  const moon = new T.Mesh(new T.SphereGeometry(16, 32, 24), new T.ShaderMaterial({ uniforms: mu, fog: false,
    vertexShader: 'varying vec3 n,q;void main(){n=normalize(position);q=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 n,q;uniform vec3 sun;uniform float k;float h(vec3 p){return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5);}
    float ns(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
    void main(){float l=smoothstep(-.03,.25,dot(n,normalize(sun)));float a=ns(q*.16)*.6+ns(q*.5)*.25;gl_FragColor=vec4(vec3(1.,.97,.9)*(l*(1.15-a*.75)+.025),1.);\n#include <colorspace_fragment>\n}` }));
  const mL = label('月亮', { h: 38, font: FB, color: '#ffb59a', size: 32 }); mL.position.y = -34; const mo = new T.Group(); mo.add(moon, mL); bg.add(mo); bodies.Moon = mo;

  const api = { root, eq, lines, names, starNames, compass, bodies, bg, ecl, day: 0, look: false, pinned: null, limit: 6.5,
    lightPollution(v) { u.lp.value = v; api.lp = v; api.limit = 6.5 - 4 * v; su.lim.value = v < .01 ? 7.5 : api.limit; mw.material.opacity = .44 * (api.night ?? 1) * Math.max(0, 1 - v * 1.9); },
    asterism(k) { ast.geometry.dispose(); const a = ASTERISMS[k]; ast.geometry = a ? ribbons(a.map((s, i) => { const p = sky.star(s), q = sky.star(a[(i + 1) % a.length]); return [[p.ra, p.dec], [q.ra, q.dec]]; }), .0022, .02) : new T.BufferGeometry(); },
    refresh() {
      eq.matrix.copy(eqMatrix()); eq.matrixWorldNeedsUpdate = true;
      const sb = S.bodies.Sun, sv = hzVec(sb.alt, sb.az); u.sun.value.copy(sv); mu.sun.value.copy(sv);
      api.day = T.MathUtils.smoothstep(sb.alt, -9, 6); u.day.value = api.day; u.tw.value = Math.max(0, 1 - Math.abs(sb.alt + 3) / 13);
      const night = 1 - T.MathUtils.smoothstep(sb.alt, -15, -3); api.night = night;
      su.vis.value = night; mw.material.opacity = .44 * night * Math.max(0, 1 - (api.lp || 0) * 1.9); mw.visible = night > .02;
      for (const k in bodies) { const b = S.bodies[k]; bodies[k].position.copy(hzVec(b.alt, b.az, R * .97)); bodies[k].visible = b.alt > -3 && (night > .15 || k === 'Moon' || k === 'Venus'); }
      const v = new T.Vector3(), dim = .25 + .75 * night;
      for (const g of [names, starNames]) for (const s of g.children) { v.copy(s.position).applyMatrix4(eq.matrix); s.visible = v.y > R * .03; s.material.opacity = s.userData.o * dim; }
      lines.material.opacity = .42 * dim;
    },
    reselect() { sel.geometry.dispose(); sel.geometry = ribbons(conSegs(S.sel), .0021); },
    frame(t, cam, px) { root.position.copy(cam.position); su.time.value = t; su.px.value = px; const k = cam.fov / 50; for (const g of [names, starNames]) for (const s of g.children) { const a = s.userData.a ??= s.scale.clone(); s.scale.copy(a).multiplyScalar(.55 + .45 * k); } },
  };
  onChange(k => { api.refresh(); if (k === 'select') api.reselect(); });
  api.reselect(); api.refresh(); return api;
}
