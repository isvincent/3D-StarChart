// 程序化人物：骨架關節、衣著、待機與對話動作
import * as T from 'three';
import { M, box, cyl } from './world.js';
import { buildHandheld } from './planisphere.js';

const mat = (c, r = .85) => new T.MeshStandardMaterial({ color: c, roughness: r });
const add = (p, g, m, x = 0, y = 0, z = 0) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; p.add(o); return o; };
const cap = (r, l) => new T.CapsuleGeometry(r, l, 6, 14);
function lathe(pts, sx = 1, sz = 1) { const g = new T.LatheGeometry(pts.map(p => new T.Vector2(...p)), 28); g.scale(sx, 1, sz); return g; }

/** 同一關節上的零件合成一個帶頂點色的網格，一個人從六十多次繪製降到十多次 */
const skinMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: .75 });
function bake(root, keep) {
  root.updateMatrixWorld(true); const joints = []; root.traverse(o => { if (o.isGroup) joints.push(o); });
  for (const j of joints) {
    const L = []; const walk = o => { for (const c of o.children) { if (c.isGroup) continue; const m = c.material; if (c.isMesh && !keep.includes(c) && m.type === 'MeshStandardMaterial' && !m.map && !m.transparent && m.emissive.getHex() === 0) L.push(c); walk(c); } }; walk(j); if (L.length < 2) continue;
    const inv = j.matrixWorld.clone().invert(), gs = L.map(c => { const g = c.geometry.index ? c.geometry.toNonIndexed() : c.geometry.clone(); for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a); g.applyMatrix4(inv.clone().multiply(c.matrixWorld)); const n = g.attributes.position.count, k = new Float32Array(n * 3), q = c.material.color; for (let i = 0; i < n; i++) k.set([q.r, q.g, q.b], i * 3); g.setAttribute('color', new T.BufferAttribute(k, 3)); return g; });
    const geo = T.mergeGeometries(gs); if (!geo) continue; for (const c of L) { for (const x of [...c.children]) if (!L.includes(x)) j.attach(x); c.removeFromParent(); c.geometry.dispose(); } const m = new T.Mesh(geo, skinMat); m.castShadow = true; j.add(m);
  }
}

export function makePerson(o) {
  const g = new T.Group(), s = o.h / 1.72; g.scale.setScalar(s);
  const skin = mat(o.skin ?? 0xd9a27c, .6), top = mat(o.top), pants = mat(o.pants ?? 0x2a323c), hair = mat(o.hair ?? 0x17120f, .55), shoe = mat(o.shoe ?? 0x3a2a20, .7), white = mat(0xf4f1ea, .3), iris = mat(0x1a120c, .15), lip = mat(0xa9604e, .6), trim = mat(o.trim ?? 0xe6ecdf);
  const hips = new T.Group(); hips.position.y = .9; g.add(hips);
  add(hips, lathe([[0, -.1], [.12, -.1], [.165, -.02], [.15, .05], [.11, .1]], 1.02, .7), pants);
  const chest = new T.Group(); chest.position.y = .1; hips.add(chest);
  add(chest, lathe([[.155, -.06], [.165, 0], [.158, .1], [.18, .24], [.19, .34], [.165, .42], [.09, .47], [.055, .485]], 1.12, .72), top);
  add(chest, new T.TorusGeometry(.165, .018, 8, 28).rotateX(Math.PI / 2).scale(1.1, 1, .74), trim, 0, -.055, 0);
  if (o.jacket) { add(chest, new T.BoxGeometry(.012, .42, .012), trim, 0, .16, .128).rotation.x = .04; for (const k of [-1, 1]) { const f = add(chest, new T.RoundedBoxGeometry(.1, .012, .02, 2, .005), trim, k * .1, .08, .125); f.rotation.z = k * .3; } }
  if (o.badge) add(chest, new T.RoundedBoxGeometry(.05, .07, .01, 2, .004), trim, .09, .27, .135);
  add(chest, new T.TorusGeometry(.075, .032, 10, 22).rotateX(Math.PI / 2), o.scarf ? mat(o.scarf) : top, 0, .475, 0);
  if (o.pack) { const b = add(chest, new T.RoundedBoxGeometry(.28, .4, .15, 4, .05), mat(o.pack), 0, .2, -.2); add(b, new T.RoundedBoxGeometry(.2, .15, .06, 3, .02), mat(o.pack), 0, -.08, -.09); for (const k of [-1, 1]) add(chest, new T.TorusGeometry(.17, .017, 8, 20, 2.6).rotateY(Math.PI / 2), mat(o.pack), k * .12, .26, -.03); }
  const neck = add(chest, new T.CylinderGeometry(.05, .058, .12, 16), skin, 0, .52, 0);
  const head = new T.Group(); head.position.set(0, .67, .005); chest.add(head);
  add(head, new T.SphereGeometry(.108, 32, 24).scale(.92, 1.12, .98), skin); add(head, new T.SphereGeometry(.072, 20, 14).scale(.95, .84, .88), skin, 0, -.064, .012);
  for (const k of [-1, 1]) {
    add(head, new T.SphereGeometry(.0165, 14, 10).scale(1.25, .8, .6), white, k * .037, .012, .096); add(head, new T.SphereGeometry(.0115, 14, 10).scale(1, 1.05, .5), iris, k * .037, .0105, .1052);
    add(head, new T.CapsuleGeometry(.0042, .026, 4, 8).rotateZ(Math.PI / 2 + k * .12), hair, k * .038, .04, .1); add(head, new T.SphereGeometry(.022, 12, 10).scale(.45, 1, .75), skin, k * .1, 0, 0);
  }
  add(head, new T.ConeGeometry(.013, .04, 10).rotateX(-.25), skin, 0, -.012, .112); const mouth = add(head, new T.CapsuleGeometry(.005, .026, 4, 8).rotateZ(Math.PI / 2), lip, 0, -.054, .0955);
  if (o.glasses) for (const k of [-1, 1]) { add(head, new T.TorusGeometry(.024, .0032, 6, 22), M.black, k * .037, .012, .114); add(head, new T.BoxGeometry(.004, .004, .1), M.black, k * .07, .014, .062); }
  const hc = new T.SphereGeometry(.118, 28, 18, 0, 6.3, 0, 1.75).scale(.95, 1.12, 1.02); const hm = add(head, hc, hair, 0, .014, -.014); hm.rotation.x = -.42; add(head, new T.SphereGeometry(.1, 24, 16).scale(1.06, 1.02, .82), hair, 0, .012, -.036); if (!o.beanie) for (let i = -3; i <= 3; i++) { const b = add(head, new T.CapsuleGeometry(.017, .03, 4, 8), hair, i * .024, .088 - Math.abs(i) * .007, .083 - Math.abs(i) * .008); b.rotation.set(-.5, 0, i * .16 + .22); }
  if (o.long) { add(head, new T.CapsuleGeometry(.075, .17, 6, 18).scale(1.2, 1, .6), hair, 0, -.1, -.075); } if (o.bun) add(head, new T.SphereGeometry(.05, 16, 12), hair, 0, .1, -.1);
  if (o.beanie) { const b = mat(o.beanie, 1); add(head, new T.SphereGeometry(.126, 28, 14, 0, 6.3, 0, 1.45).scale(.96, 1.1, 1.02), b, 0, .03, -.008); add(head, new T.TorusGeometry(.115, .017, 10, 28).rotateX(Math.PI / 2).scale(.96, 1.6, 1.02), b, 0, .05, -.008); add(head, new T.SphereGeometry(.028, 12, 10), trim, 0, .185, -.008); }
  if (o.lamp) { add(head, new T.TorusGeometry(.12, .009, 6, 30).rotateX(Math.PI / 2 - .15), M.black, 0, .065, -.005); add(head, new T.CylinderGeometry(.018, .018, .025, 14).rotateX(Math.PI / 2), M.red, 0, .078, .122); }
  const arm = k => { const sh = new T.Group(); sh.position.set(k * .19, .38, 0); chest.add(sh); add(sh, new T.SphereGeometry(.061, 18, 14), top); add(sh, cap(.0535, .2), top, 0, -.14, 0); const el = new T.Group(); el.position.y = -.28; sh.add(el); add(el, new T.SphereGeometry(.05, 16, 12), top); add(el, new T.CylinderGeometry(.049, .037, .2, 16), top, 0, -.11, 0); add(el, cap(.036, .18), top, 0, -.11, 0); add(el, new T.TorusGeometry(.037, .009, 8, 16).rotateX(Math.PI / 2), trim, 0, -.215, 0); const hand = new T.Group(); hand.position.y = -.265; el.add(hand); add(hand, new T.SphereGeometry(.036, 14, 12).scale(.7, 1.15, 1), skin); for (let i = 0; i < 4; i++) add(hand, new T.CapsuleGeometry(.0085, .035, 3, 6), skin, 0, -.052, -.024 + i * .016); const th = add(hand, new T.CapsuleGeometry(.0095, .026, 3, 6), skin, 0, -.02, .042); th.rotation.x = -.7; sh.rotation.z = k * .1; return { sh, el, hand }; };
  const leg = k => { const hp = new T.Group(); hp.position.set(k * .09, -.05, 0); hips.add(hp); add(hp, cap(.074, .3), pants, 0, -.2, 0); const kn = new T.Group(); kn.position.y = -.41; hp.add(kn); add(kn, cap(.056, .3), pants, 0, -.18, 0); const f = add(kn, new T.RoundedBoxGeometry(.095, .085, .25, 4, .035), shoe, 0, -.4, .045); add(f, new T.BoxGeometry(.098, .02, .25), M.black, 0, -.04, 0); return { hp, kn }; };
  const L = arm(1), R = arm(-1), l = leg(1), r = leg(-1);
  let disc; if (o.disc) { disc = buildHandheld(.19); (o.disc === 'up' ? chest : R.hand).add(disc); }
  bake(g, [mouth]);
  const P = { g, o, head, chest, hips, L, R, l, r, disc, phase: Math.random() * 9, wave: 0, talk: 0, look: null, base: o.ry ?? 0 };
  g.position.set(...o.pos); g.rotation.y = P.base; g.userData.pick = { type: 'person', id: o.id, name: o.name }; g.userData.person = P;
  if (o.pose === 'sit') { hips.position.y = (o.seat ?? .47) + .1; for (const q of [l, r]) { q.hp.rotation.x = -1.5; q.kn.rotation.x = 1.45; } }
  return P;
}

const v = new T.Vector3(), damp = (a, b, k) => a + (b - a) * k;
export function updatePerson(P, dt, t, cam) {
  const { o, L, R, l, r, head, chest, g } = P, ph = t + P.phase, k = 1 - Math.exp(-dt * 6);
  chest.scale.set(1 + Math.sin(ph * 1.5) * .006, 1, 1 + Math.sin(ph * 1.5) * .014);
  P.wave = Math.max(0, P.wave - dt);
  let T1 = { ls: 0, le: -.18, rs: 0, re: -.18, lz: .1, rz: -.1, hx: 0, hy: Math.sin(ph * .37) * .25, cx: 0 };
  if (o.pose === 'walk' && !P.look) {
    const w = o.walk; w.a += dt * w.v / w.r; g.position.set(Math.cos(w.a) * w.r, w.y ?? .1, Math.sin(w.a) * w.r); g.rotation.y = -w.a + (w.v > 0 ? 0 : Math.PI); const c = ph * 5.2 * Math.abs(w.v), S = Math.sin(c); l.hp.rotation.x = -S * .5; r.hp.rotation.x = S * .5; l.kn.rotation.x = Math.max(0, Math.cos(c)) * .75; r.kn.rotation.x = Math.max(0, -Math.cos(c)) * .75; P.hips.position.y = .9 + Math.abs(Math.cos(c)) * .02; T1.ls = S * .42; T1.rs = -S * .42; T1.le = T1.re = -.4; T1.hy = 0;
  } else if (o.pose === 'walk') for (const q of [l, r]) { q.hp.rotation.x *= .85; q.kn.rotation.x *= .85; }
  if (o.pose === 'raise') { T1 = { ...T1, ls: -2.62, rs: -2.62, le: -.42, re: -.42, lz: -.16, rz: .16, hx: -.72, hy: 0, cx: -.1 }; if (P.disc) { P.disc.position.set(0, .98, .28); P.disc.rotation.set(1.18, 0, 0); } }
  if (o.pose === 'guide') { T1.rs = -.75; T1.re = -1.25; T1.rz = .12; T1.ls = Math.sin(ph * .5) > .1 ? -1.5 + Math.sin(ph * 1.4) * .1 : -.1; T1.lz = Math.sin(ph * .5) > .1 ? .75 : .1; if (P.disc) { P.disc.position.set(.05, -.08, .16); P.disc.rotation.set(1.2, 0, .3); } }
  if (o.pose === 'point') { T1.rs = -2.45 + Math.sin(ph * .8) * .06; T1.re = -.08; T1.rz = -.18; T1.hx = -.5; T1.hy = -.15; }
  if (o.pose === 'type') { T1.ls = T1.rs = -.62; T1.le = -1.05 + Math.sin(ph * 7) * .05; T1.re = -1.05 + Math.sin(ph * 8.3 + 1) * .05; T1.lz = -.05; T1.rz = .05; T1.hx = .08; T1.hy = Math.sin(ph * .4) * .4; }
  if (o.pose === 'scope') { T1.rs = -.9; T1.re = -1; T1.cx = .42; T1.hx = -.1; T1.hy = 0; }
  if (o.pose === 'sit') { T1.ls = T1.rs = -.6; T1.le = T1.re = -.75; T1.hx = -.28 + Math.sin(ph * .3) * .12; }
  // 對話中：轉身面向鏡頭
  let ry = o.pose === 'walk' ? g.rotation.y : P.base;
  if (P.look) { g.getWorldPosition(v); const a = Math.atan2(cam.position.x - v.x, cam.position.z - v.z) - (g.parent?.rotation.y ?? 0); if (o.pose === 'sit') { T1.hy = T.MathUtils.clamp(Math.atan2(Math.sin(a - ry), Math.cos(a - ry)), -1.1, 1.1); T1.hx = -.05; } else { ry += Math.atan2(Math.sin(a - ry), Math.cos(a - ry)); if (o.pose !== 'raise') T1.hx = 0; T1.hy = 0; } head.rotation.z = Math.sin(t * 1.7) * .04; if (o.pose !== 'raise' && o.pose !== 'sit') { T1.ls = -.55 + Math.sin(t * 2.1) * .22; T1.le = -.95 + Math.sin(t * 2.9) * .25; T1.lz = .22; T1.cx = 0; } }
  if (P.wave > 0) { T1.ls = -2.7; T1.lz = .35 + Math.sin(t * 9) * .28; T1.le = -.35; }
  if (o.pose !== 'walk' || P.look) { const d = Math.atan2(Math.sin(ry - g.rotation.y), Math.cos(ry - g.rotation.y)); g.rotation.y += d * k; }
  L.sh.rotation.x = damp(L.sh.rotation.x, T1.ls, k); R.sh.rotation.x = damp(R.sh.rotation.x, T1.rs, k); L.el.rotation.x = damp(L.el.rotation.x, T1.le, k); R.el.rotation.x = damp(R.el.rotation.x, T1.re, k); L.sh.rotation.z = damp(L.sh.rotation.z, T1.lz, k); R.sh.rotation.z = damp(R.sh.rotation.z, T1.rz, k); head.rotation.x = damp(head.rotation.x, T1.hx, k); head.rotation.y = damp(head.rotation.y, T1.hy, k); chest.rotation.x = damp(chest.rotation.x, T1.cx, k);
}
