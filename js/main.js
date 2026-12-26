import * as T from 'three';
import gsap from 'gsap';
import { S, sky, D2R, mod, PLACES, LAT_MIN, LAT_MAX, loadSky, update, onChange, local, fmtDate, fmtTime, pad, setLocal, addMinutes, addDays, setPlace, setLat, select, altaz, riseSet, best9pm, azName, hm, lmt, nearestCon, meanSunRA } from './astro.js';
import { art, initArt, discToEq, drawMini, RO, RT, COL, FB, FD } from './planisphere.js';
import { buildSky, eqMatrix, hzVec } from './sky.js';
import { buildWorld, box, M } from './world.js';
import { buildBoard, buildKiosks, buildGlobe, buildSteles, buildPlanets, buildEarth, BOARD, TILT } from './exhibits.js';
import { makePerson, updatePerson } from './people.js';
import { initScreens, mountScreens, tickScreens, drawScreen, screens, SCREENS, bindWorld } from './screens.js';
import { CONS, PEOPLE, PLACE_INFO, TOUR, MISSIONS, QUIZ } from './content.js';
import { buildSeason, buildMagnitude, buildCraft, buildSkyTools, standScreen, batchStatic, LP, CRAFT, TARGETS, MAGS, SHOWERS, eye } from './extras.js';
import { audio, voice, speak, stopSpeak } from './audio.js';
import { createTour } from './tour.js';

const $ = s => document.querySelector(s), body = document.body, gl = $('#gl');
const params = new URLSearchParams(location.search), coarse = matchMedia('(pointer:coarse)').matches, reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
const saved = (() => { try { return JSON.parse(localStorage.getItem('planisphere') || '{}'); } catch { return {}; } })(), save = o => { Object.assign(saved, o); try { localStorage.setItem('planisphere', JSON.stringify(saved)); } catch { } };
const quality = params.get('q') || saved.quality || (coarse || innerWidth < 820 || (navigator.hardwareConcurrency || 8) < 4 ? 'low' : 'high'), low = quality === 'low';
const fail = m => { $('#load').textContent = m; };

// ---------- 渲染器 ----------
let renderer; try { renderer = new T.WebGLRenderer({ canvas: gl, antialias: true, powerPreference: 'high-performance' }); } catch (e) { fail('這個瀏覽器無法啟動 WebGL。請更新瀏覽器，或開啟硬體加速後重新整理。'); throw e; }
renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.3; renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
const PR = Math.min(devicePixelRatio, low ? 1.5 : 2); let pr = PR;
const scene = new T.Scene(); scene.fog = new T.Fog(0x0a1626, 120, 950);
const cam = new T.PerspectiveCamera(50, 1, .1, 4000); cam.position.set(30, 17, 42);
const ctl = new T.OrbitControls(cam, gl); Object.assign(ctl, { enableDamping: true, dampingFactor: .07, minDistance: 1.6, maxDistance: 120, maxPolarAngle: 1.62, rotateSpeed: .6, zoomSpeed: .8 }); ctl.target.set(0, 4, -2);
let composer, bloom; if (!low) { composer = new T.EffectComposer(renderer, new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 4 })); composer.addPass(new T.RenderPass(scene, cam)); bloom = new T.UnrealBloomPass(new T.Vector2(256, 256), .2, .45, 1); composer.addPass(bloom); composer.addPass(new T.OutputPass()); }

// ---------- 載入 ----------
let SK, ST, W, board, globe, planets, earth, persons = [];
async function boot() {
  await Promise.all([loadSky(), document.fonts.load('40px "Kai Star"', '星座盤'), document.fonts.load('40px "Sans Star"', '日期')]);
  const tl = new T.TextureLoader(), mw = await tl.loadAsync('assets/milkyway.jpg'), land = await (await fetch('data/land.json')).json();
  if (saved.place) Object.assign(S, saved.place); S.t = Date.now(); update(); setLocal({ h: 21, mi: 0 });
  const month = local().m; select(month < 3 || month === 12 ? 'Ori' : month < 6 ? 'Leo' : month < 9 ? 'Sco' : 'Peg');
  const pm = new T.PMREMGenerator(renderer); scene.environment = pm.fromScene(new T.RoomEnvironment(), .04).texture; scene.environmentIntensity = .2;
  initArt(mw.image, low ? 2048 : 3072); SK = buildSky(scene, mw); fail('正在搭建天文台與觀星平台…'); await new Promise(r => setTimeout(r, 30));
  W = buildWorld(scene, { low, shadow: true, shadowSize: low ? 1024 : 2048 }); W.land = land; bindWorld(W); initScreens(); mountScreens(W, { box, M });
  board = buildBoard(scene, W); W.picks.push(...buildKiosks(scene, screens)); globe = buildGlobe(scene, W); buildSteles(scene, W); planets = await buildPlanets(scene, W); earth = buildEarth(W);
  ST = buildSkyTools(SK); buildSeason(scene, W); buildMagnitude(scene, W, SK); buildCraft(scene, W); standScreen(W, W.deck, 7, 1.7, .5, -2.7, 0, { w: 1.7, tilt: .95, cy: 1.05 });
  for (const o of PEOPLE) { const P = makePerson(o); if (o.parent) { W[o.parent].add(P.g); P.g.position.set(...o.at); } else scene.add(P.g); persons.push(P); W.picks.push(P.g); }
  W.merged = batchStatic(W, scene, [W.observatory, W.control, W.deck, W.camp, W.season, W.mag, W.craft]);
  onChange(onState); onState('place'); buildUI(); resize(); goView('home', 0); requestAnimationFrame(loop);
  $('#load').textContent = '準備好了。'; $('#goTour').disabled = $('#goFree').disabled = false;
  window.__app = { S, api, tour, goView, cam, ctl, scene, renderer, planets, persons, W, SK, ST, get pr() { return pr; }, V, look, openPlace, startQuiz };
  const h = readHash(); if (h) $('#goTour').textContent = `從第 ${h[0] + 1} 站開始導覽`;
}

// ---------- 視角 ----------
const nrm = [0, Math.sin(TILT), Math.cos(TILT)], onBoard = (x, y) => [BOARD.x + x, BOARD.y + y * Math.cos(TILT), BOARD.z - y * Math.sin(TILT)];
const V = {
  home: { n: '全景', t: [0, 4.6, -3], dir: [.42, .2, .9], fit: 17 },
  board: { n: '星座盤', t: onBoard(0, 0), dir: nrm, fit: 5.3 },
  explode: { n: '拆解結構', t: onBoard(0, .4).map((v, i) => v + nrm[i] * 2), dir: [.93, .3, .62], fit: 6.4 },
  boardClose: { t: onBoard(0, -1.2), dir: nrm, fit: 3.3 }, rings: { t: onBoard(0, 3), dir: nrm, fit: 2.2 }, window: { t: onBoard(0, -1.2), dir: nrm, fit: 3.7 },
  sky: { n: '舉盤看天', look: 1, az: 180, alt: 35, fov: 65 },
  globe: { n: '天球儀', t: [-10, 3.2, 7.5], dir: [.3, .12, 1], fit: 3.3 },
  steles: { n: '黃道石柱', t: [10.7, 1.9, 10.7], dir: [-.85, .12, -.45], fit: 2.6 },
  planets: { n: '行星場', t: [8.6, .3, 6.4], dir: [-.3, .85, .75], fit: 4 },
  control: { n: '控制室', t: () => at(W.control, 0, 2.75, -4.5), dir: () => dirOf(W.control, .08), fit: 4.7 },
  earth: { t: () => at(W.control, -5.2, 1.75, 2.2), dir: () => dirOf(W.control, .15), fit: 1.5 },
  dome: { n: '天文台', t: [-27, 5.6, -15], dir: [.72, .16, .75], fit: 8.6 },
  deck: { n: '觀星平台', t: [-22, 1.4, 17], dir: [.7, .42, -.35], fit: 5.6 },
  eye: { t: () => at(W.deck, 1.7, 1.52, -2.72), dir: () => dirOf(W.deck, 1.3), fit: .82 },
  steleB: { t: [-10.7, 1.9, -10.7], dir: [.5, .1, .86], fit: 2.4 },
  season: { n: '四季公轉台', t: [-30, 1.15, 1.5], dir: [.8, .78, .22], fit: 3.95 },
  mag: { n: '星等階梯', t: () => at(W.mag, 0, 1.7, 0), dir: () => dirOf(W.mag, .2), fit: 3.7 },
  craft: { n: '造盤工坊', t: () => at(W.craft, .15, 1.75, -.2), dir: () => dirOf(W.craft, .16), fit: 2 },
  camp: { n: '營地', t: [23, 1.1, 18], dir: [-.7, .32, -.72], fit: 5.4 },
};
const at = (o, x, y, z) => o.localToWorld(new T.Vector3(x, y, z)).toArray(), dirOf = (o, up) => { const d = new T.Vector3(0, 0, 1).applyQuaternion(o.quaternion); d.y = up; return d.toArray(); };
const look = { on: false, az: 180, alt: 35, fov: 65 }, EYE = [-22, 2.35, 17];
let cur = 'home', tw = null;
function safe() { // 畫面中沒有被介面遮住的範圍
  const w = innerWidth, h = innerHeight, p = $('#panel'), c = $('#cap'), flat = matchMedia('(max-height:520px) and (orientation:landscape)').matches, r = { l: 0, r: w, t: w > 900 || flat ? 62 : body.classList.contains('touring') ? 58 : 108, b: h - $('#edge').offsetHeight + 8 };
  if (!p.hidden) { if (w > 900 || flat) r.r = p.offsetLeft; else r.b = Math.min(r.b, p.offsetTop); } if (!c.hidden) { if (flat) r.l = c.offsetLeft + c.offsetWidth; else r.b = Math.min(r.b, h - parseFloat(getComputedStyle(c).bottom) - c.offsetHeight); } return r;
}
function shift() { // 介面遮住的區域不算在畫面中心內
  const w = innerWidth, h = innerHeight; let x = 0, y = 0;
  if (!body.classList.contains('intro')) { const r = safe(); x = w / 2 - (r.l + r.r) / 2; y = h / 2 - (r.t + r.b) / 2; } else if (w > 900) x = -w * .17; else y = h * .2;
  gsap.to(off, { x, y, duration: reduce ? 0 : .7, onUpdate: applyOff });
}
const off = { x: 0, y: 0 }, applyOff = () => cam.setViewOffset(innerWidth, innerHeight, off.x, off.y, innerWidth, innerHeight);
function goView(v, dur = 1.9) {
  shift(); const k = typeof v === 'string' ? v : 'sky'; let d = typeof v === 'string' ? V[v] : { ...v, look: 1 }; if (v === 'sky') { const c = sky.byId[S.sel], q = altaz(c.ra, c.dec); if (q.alt > 12) d = { look: 1, az: q.az, alt: Math.min(70, q.alt), fov: 65 }; } cur = k; markPlace(); if (reduce) dur = 0;
  tw?.kill(); gsap.killTweensOf(look);
  if (d.look) { const was = look.on; look.on = true; ctl.enabled = false; $('#mini').hidden = false; body.classList.add('looking'); SK.compass.visible = true; const da = mod(d.az - look.az + 180, 360) - 180; if (!was) { look.az = d.az - 25; look.alt = d.alt; look.fov = d.fov; tw = gsap.fromTo(cam.position, { x: EYE[0] + 6, y: 5, z: EYE[2] + 5 }, { x: EYE[0], y: EYE[1], z: EYE[2], duration: dur }); } gsap.to(look, { az: was ? look.az + da : d.az, alt: d.alt, fov: d.fov ?? look.fov, duration: Math.max(dur, .01) * 1.2, ease: 'power2.inOut', onUpdate: () => miniDirty = true }); return; }
  const f = x => typeof x === 'function' ? x() : x, t = new T.Vector3(...f(d.t)), dir = new T.Vector3(...f(d.dir)).normalize(), vf = 25 * D2R, hf = Math.atan(Math.tan(vf) * Math.min(cam.aspect, 1.9)), sr = safe(), need = body.classList.contains('intro') || k === 'home' ? 1 : T.MathUtils.clamp(.74 * innerHeight / (sr.b - sr.t), 1, 1.75), hn = innerWidth > 900 ? 1 : Math.min(1.8, innerWidth / (sr.r - sr.l)), dist = d.fit * Math.max(need / Math.tan(vf), hn / Math.tan(hf)) * (innerWidth < 900 ? 1.04 : 1.12), p = t.clone().addScaledVector(dir, dist);
  if (look.on) { look.on = false; ctl.enabled = true; $('#mini').hidden = true; body.classList.remove('looking'); SK.compass.visible = false; ctl.target.copy(cam.position).add(hzVec(look.alt, look.az, 5)); }
  const a = { p: cam.position.clone(), t: ctl.target.clone(), f: cam.fov, k: 0 }, mid = a.p.distanceTo(p) > 14 ? 3.5 : 0;
  const set = () => { cam.position.lerpVectors(a.p, p, a.k); cam.position.y += Math.sin(a.k * Math.PI) * mid; ctl.target.lerpVectors(a.t, t, a.k); cam.fov = a.f + (50 - a.f) * a.k; cam.updateProjectionMatrix(); };
  if (!dur) { a.k = 1; set(); ctl.update(); } else tw = gsap.to(a, { k: 1, duration: dur, ease: 'power2.inOut', onUpdate: set });
  if (k !== 'explode' && ex.v > 0 && !tour?.active) explode(0);
}

// ---------- 動作 API（導覽與介面共用） ----------
const ex = { v: 0 }, explode = (v, d = 1.8) => gsap.to(ex, { v, duration: reduce ? 0 : d, ease: 'power2.inOut', onUpdate: () => board.userData.explode(ex.v) });
let latT = null, tt = null, flowing = false; const setFlow = f => { flowing = f; $('#eFlow').setAttribute('aria-pressed', f); };
function tweenT(to, dur, ease = 'power1.inOut') { tt?.kill(); setFlow(false); const o = { t: S.t }; tt = gsap.to(o, { t: to, duration: dur, ease, onUpdate: () => { S.t = o.t; update(); } }); }
/** 換日期時，日期與時刻分開走：夜晚換到另一個夜晚，中間不會閃過白天 */
function tweenDate(to, dur, ease) {
  const D = 86400000, z = S.tz * 3600000, a = S.t + z, b = to + z, d0 = Math.floor(a / D), m0 = a - d0 * D; let d1 = Math.floor(b / D), m1 = b - d1 * D; if (m1 - m0 > D / 2) { m1 -= D; d1++; } else if (m0 - m1 > D / 2) { m1 += D; d1--; } tt?.kill(); setFlow(false);
  const o = { k: 0 }; tt = gsap.to(o, { k: 1, duration: dur, ease, onUpdate: () => { S.t = o.k >= 1 ? to : Math.round(d0 + (d1 - d0) * o.k) * D + m0 + (m1 - m0) * o.k - z; update(); } });
}
const target = (m, d, h, mi = 0) => Date.UTC(local().y, m - 1, d, h, mi) - S.tz * 3600000;
const api = {
  view: goView, sel: select, explode, look: (az, alt) => goView({ az, alt, fov: look.fov }, 2.6), red: v => setRed(v), ast: k => SK.asterism(k), layer: () => { },
  fist: v => setTool('fist', !!v), official: v => setTool('official', !!v), shower: id => setTool('shower', id), lp: (i, dur = 2) => { W.lp.set(i, dur); chips(); }, craft: i => W.craftApi.set(i), eye: (t, m) => { eye.t = t; eye.m = m; drawScreen(7); },
  go: (m, d, h, mi, dur) => tweenDate(target(m, d, h, mi), dur, 'power2.inOut'), flow: (h, dur) => tweenT(S.t + h * 3600000, dur, 'none'),
  days: (n, dur) => { tt?.kill(); setFlow(false); const s = S.t, o = { n: 0 }; tt = gsap.to(o, { n, duration: dur, ease: 'none', onUpdate: () => { const t = s + Math.round(o.n) * 86400000; if (t !== S.t) { S.t = t; update(); audio.tick(); } } }); },
  lat: (l, dur) => { const o = { l: S.lat }; latT?.kill(); latT = gsap.to(o, { l, duration: dur, onUpdate: () => setLat(o.l), onComplete: () => { if (l === 24.14) setPlace('合歡山', 24.14, 121.27, 8); } }); },
  morph: (m, dur) => gsap.to(globe, { morph: m, duration: dur, ease: 'power2.inOut', onUpdate: () => globe.set(globe.morph) }),
  reset: h => { const n = new Date(); const l = local(n.getTime()); tweenDate(target(l.m, l.d, h), 1.5); },
  clean: () => { SK.asterism(null); setTool('fist', false); setTool('official', false); setTool('shower', null); if (W.lp.i) api.lp(0, 1); if (ex.v > 0) explode(0, 1); setRed(false); if (globe.morph > 0) api.morph(0, 1); latT?.kill(); if (tour?.active && (S.place === '自訂緯度' || S.lat > 26 || S.tz !== 8)) setPlace('合歡山', 24.14, 121.27, 8); closePanel(); },
};
const setRed = v => { body.classList.toggle('red', v); $('#bRed').setAttribute('aria-pressed', v); };

// ---------- 導覽 ----------
const tour = createTour(api, {
  step(s, t) { body.classList.add('touring'); $('#cap').hidden = false; $('#cTitle').textContent = s.t; $('#cNo').textContent = `第 ${t.i + 1} 站，共 ${TOUR.length} 站`; $('#cJump').value = t.i; audio.play(['A4', 'E5']); this.state(t); },
  line(x, t) { $('#cText').textContent = x; history.replaceState(null, '', `#${t.i + 1}-${t.j + 1}`); $('#cProg').style.width = (t.j + 1) / t.steps[t.i].s.length * 100 + '%'; },
  state(t) { $('#cPlay').textContent = t.playing ? '暫停' : '繼續'; },
  stop(done) { history.replaceState(null, '', location.pathname + location.search); body.classList.remove('touring'); $('#cap').hidden = true; shift(); if (done) openMissions(); },
});

// ---------- 資訊面板 ----------
const panel = $('#panel'); let person = null, panelType = '';
const esc = s => String(s);
function openPanel(html, type) { if (tour.playing) tour.toggle(); panel.innerHTML = `<button class="x">關閉</button>${html}`; panel.hidden = false; panel.scrollTop = 0; panelType = type; body.classList.add('haspanel'); panel.querySelector('.x').onclick = closePanel; shift(); }
function closePanel() { panel.hidden = true; panelType = ''; body.classList.remove('haspanel'); if (person) { person.look = null; person = null; } if (!tour.playing) stopSpeak(); shift(); }
const goBtns = `<div class="row"><button data-a="sky">在天空中看</button><button data-a="disc">在星座盤上看</button><button data-a="read">唸給我聽</button></div>`;
function conRows(id) { const c = sky.byId[id], q = altaz(c.ra, c.dec), r = riseSet(c.ra, c.dec), b = best9pm(c.ra); return { q, html: `<dt>目前</dt><dd class="${q.alt > 0 ? 'up' : 'down'}">${q.alt > 0 ? `${azName(q.az)}方，高度 ${q.alt.toFixed(0)}°` : '在地平線下'}</dd><dt>升起</dt><dd>${r.never ? '此緯度看不見' : r.always ? '永不下沉' : hm(r.rise)}</dd><dt>中天</dt><dd>${r.never ? '無' : `${hm(r.transit)}，最高 ${r.maxAlt.toFixed(0)}°`}</dd><dt>落下</dt><dd>${r.never ? '無' : r.always ? '永不下沉' : hm(r.set)}</dd><dt>晚上九點中天</dt><dd>${b.m}月${b.d}日前後</dd>` }; }
function openCon(id) {
  select(id); const c = sky.byId[id], x = CONS[id], stars = sky.names.filter(([i]) => sky.stars[i][4] === id).map(n => n[1]).slice(0, 6), text = x ? x[1] + x[2] : `${c.zh}是國際天文學聯合會劃定的八十八個星座之一。星光較暗，建議先找到附近的亮星，再用星座盤比對連線。`;
  openPanel(`<h2>${c.zh}</h2><p class="sub">${c.la}${x ? `，${x[0] === '全年' ? '全年可見' : x[0] + '季星空'}` : ''}</p>${x ? `<p>${x[1]}</p><p>${x[2]}</p>` : `<p>${text}</p>`}${stars.length ? `<p class="sub">主要恆星：${stars.join('、')}</p>` : ''}<dl id="live">${conRows(id).html}</dl>${goBtns}`, 'con');
  const f = a => panel.querySelector(`[data-a=${a}]`).onclick = () => ACT[a](id, `${c.zh}。${text}`); ['sky', 'disc', 'read'].forEach(f);
}
const ACT = {
  sky(id) { const c = sky.byId[id], r = riseSet(c.ra, c.dec); let q = altaz(c.ra, c.dec); if (r.never) return tip(`在北緯 ${S.lat.toFixed(0)}° 看不見${c.zh}`); if (q.alt < 8) { const d = Math.round(mod(c.ra - S.lst + 180, 360) - 180) * 4; tweenT(S.t + d * 60000, 2); q = altaz(c.ra, c.dec, c.ra); tip(`${c.zh}還沒升起，已把時間轉到它中天的時刻`); } goView({ az: q.az, alt: Math.min(78, q.alt), fov: 58 }, 1.6); if (innerWidth < 900) closePanel(); },
  disc() { goView('board'); if (innerWidth < 900) closePanel(); }, read(id, t) { speak(t); },
};
function talk(P) {
  closePanel(); person = P; P.look = true; P.wave = 1.6; const o = P.o; audio.play(['E5', 'A5']);
  openPanel(`<h2>${o.name}</h2><p class="sub">${o.role}</p><p class="ans">${o.hello}</p><div class="qa">${o.qa.map((q, i) => `<button data-q="${i}">${q[0]}</button>`).join('')}</div>`, 'person'); speak(o.hello);
  panel.querySelectorAll('[data-q]').forEach(b => b.onclick = () => { const a = o.qa[b.dataset.q][1]; panel.querySelector('.ans').textContent = a; panel.scrollTop = 0; speak(a); });
}
const chip = (list, on, key) => `<div class="row pick">${list.map((n, i) => `<button data-${key}="${i}" aria-pressed="${i === on}">${n}</button>`).join('')}</div>`;
const bind = (key, f) => panel.querySelectorAll(`[data-${key}]`).forEach(b => b.onclick = () => { f(+b.dataset[key]); audio.play(['E5']); });
/** 有操作項目的地點面板 */
function openPlace(id) {
  const [n, t] = PLACE_INFO[id] ?? ['造盤工坊', '五個步驟，用紙做出一個真的能用的星座盤。'];
  if (id === 'scope') { const [, zh, dist, tx] = TARGETS[eye.t]; openPanel(`<h2>望遠鏡目鏡</h2><div id="eyeC"></div><p class="sub">選擇目標</p>${chip(TARGETS.map(x => x[1]), eye.t, 't')}<p class="sub">選擇倍率</p>${chip(MAGS.map(x => x[0]), eye.m, 'm')}<p class="ans">${zh}：${tx}</p>`, 'eye'); $('#eyeC').append(screens.cv[7]); drawScreen(7); const re = () => { drawScreen(7); const y = panel.scrollTop; openPlace('scope'); panel.scrollTop = y; }; bind('t', i => { eye.t = i; re(); }); bind('m', i => { eye.m = i; re(); }); return; }
  if (id === 'mag') { openPanel(`<h2>${n}</h2><p>${t}</p>${chip(LP.map(x => x[0]), W.lp.i, 'l')}<p class="ans">${LP[W.lp.i][0]}：大約看得到 ${LP[W.lp.i][2]} 等星。</p><div class="row"><button data-a="look">抬頭看星空</button></div>`, 'mag'); bind('l', i => { api.lp(i); openPlace('mag'); }); panel.querySelector('[data-a=look]').onclick = () => { goView({ az: 180, alt: 45, fov: 72 }); if (innerWidth < 900) closePanel(); }; return; }
  if (id === 'craft') { const i = W.craftApi.step; openPanel(`<h2>造盤工坊</h2>${chip(CRAFT.map((c, k) => `${k + 1}. ${c[0]}`), i, 'c')}<p class="ans">${CRAFT[i][1]}</p><div class="row"><button class="primary" data-a="print">列印星座盤</button><button data-a="read">唸給我聽</button></div><p class="sub">列印版適用${S.place === '自訂緯度' ? '' : S.place + '，'}北緯 ${S.lat.toFixed(0)}° 附近，共兩頁 A4。</p>`, 'craft'); bind('c', k => { W.craftApi.set(k); openPlace('craft'); }); panel.querySelector('[data-a=print]').onclick = printDisc; panel.querySelector('[data-a=read]').onclick = () => speak(CRAFT[i][0] + '。' + CRAFT[i][1]); return; }
  if (id === 'season') { openPanel(`<h2>${n}</h2><p>${t}</p>${chip(['春分', '夏至', '秋分', '冬至'], -1, 's')}<div class="row"><button data-a="year">快轉一年</button></div>`, 'info'); bind('s', i => { const [m, d] = [[3, 20], [6, 21], [9, 23], [12, 22]][i]; api.go(m, d, 21, 0, 2.5); }); panel.querySelector('[data-a=year]').onclick = () => api.days(365, 14); return; }
  openPanel(`<h2>${n}</h2><p>${t}</p>`, 'info');
}
/** 列印：明暗反轉、色相不變，省墨又好寫字 */
function printDisc() {
  const page = (src, name, how) => { const c = document.createElement('canvas'), n = c.width = c.height = 2048, g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(src, 0, 0, n, n); const d = g.getImageData(0, 0, n, n), p = d.data; for (let i = 0; i < p.length; i += 4) { const k = 255 - Math.max(p[i], p[i + 1], p[i + 2]) - Math.min(p[i], p[i + 1], p[i + 2]); p[i] += k; p[i + 1] += k; p[i + 2] += k; } g.putImageData(d, 0, 0); g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#fff'; g.fillRect(0, 0, n, n); return `<section><h1>${name}</h1><p>${how}</p><img src="${c.toDataURL('image/png')}" alt="${name}"></section>`; };
  let e = $('#print'); if (!e) { e = document.createElement('div'); e.id = 'print'; body.append(e); }
  e.innerHTML = page(art.disc, '第一頁：星盤', '沿最外圈剪下。列印時請選「實際大小」，不要縮放。') + page(art.mask, `第二頁：地平盤（北緯 ${S.lat.toFixed(0)}° 附近）`, '沿時刻環外緣剪下，再沿橢圓形的地平線挖空。與星盤中心對齊，用兩腳釘固定。'); Promise.all([...e.querySelectorAll('img')].map(i => i.decode())).then(() => print());
}

// ---------- 天空工具列 ----------
let toolShower = null; const SHOW = [null, 'Per', 'Gem'];
function setTool(k, v) { if (k === 'fist') ST.setFist(v); if (k === 'official') { ST.setOfficial(v); } if (k === 'shower') { toolShower = v; ST.setShower(v); } if (tools) chips(); }
let tools; function chips() { if (!tools) return; const b = tools.children; b[0].setAttribute('aria-pressed', ST.fist); b[1].setAttribute('aria-pressed', ST.official); b[2].setAttribute('aria-pressed', !!toolShower); b[2].textContent = toolShower ? SHOWERS[toolShower][0] : '流星雨'; b[3].setAttribute('aria-pressed', W.lp.i > 0); b[3].textContent = `光害：${LP[W.lp.i][0]}`; }
function buildTools() {
  tools = $('#skytools'); tools.innerHTML = '<button title="伸直手臂，一個拳頭約十度">拳頭量角</button><button title="顯示中國星官">中國星官</button><button title="切換流星雨">流星雨</button><button title="切換光害程度"></button>'; const b = tools.children;
  b[0].onclick = () => { setTool('fist', !ST.fist); if (ST.fist) tip('把畫面中心對準一顆星，就知道它有幾個拳頭高', 4200); }; b[1].onclick = () => setTool('official', !ST.official);
  b[2].onclick = () => { const id = SHOW[(SHOW.indexOf(toolShower) + 1) % SHOW.length]; setTool('shower', id); if (!id) return; const [n, ra, dec, when] = SHOWERS[id]; id === 'Per' ? api.go(8, 13, 2, 0, 2) : api.go(12, 14, 23, 0, 2); goView(id === 'Per' ? { az: 50, alt: 45, fov: 78 } : { az: 95, alt: 60, fov: 78 }, 2.2); tip(`${n}，${when}`, 4500); }; b[3].onclick = () => api.lp((W.lp.i + 1) % LP.length); chips();
}

// ---------- 測驗 ----------
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0;[a[i], a[j]] = [a[j], a[i]]; } return a; };
function startQuiz() {
  if (tour.active) tour.stop(); $('#dlg').close(); mission = -1; const Q = shuffle([...QUIZ]).slice(0, 8), miss = []; let i = 0, ok = 0;
  const ask = () => { const [q, o, why, v] = Q[i], opts = shuffle([...o]); openPanel(`<p class="sub">第 ${i + 1} 題，共 ${Q.length} 題</p><h2 class="q">${q}</h2><div class="qa">${opts.map((x, k) => `<button data-q="${k}">${x}</button>`).join('')}</div><div id="why" aria-live="polite"></div>`, 'quiz'); speak(q);
    bind('q', k => { const right = opts[k] === o[0]; if (panel.dataset.done === '1') return; panel.dataset.done = '1'; if (right) { ok++; audio.ok(); } else miss.push(Q[i]); panel.querySelectorAll('[data-q]').forEach((b, n) => { b.disabled = true; if (opts[n] === o[0]) b.classList.add('right'); else if (n === k) b.classList.add('wrong'); }); $('#why').innerHTML = `<p class="ans">${right ? '答對了。' : `答案是「${o[0]}」。`}${why}</p><div class="row"><button class="primary" data-a="n">${i + 1 < Q.length ? '下一題' : '看成績'}</button><button data-a="v">到現場看</button></div>`; speak((right ? '答對了。' : `答案是${o[0]}。`) + why); panel.querySelector('[data-a=v]').onclick = () => goView(v); const nx = panel.querySelector('[data-a=n]'); nx.onclick = () => { panel.dataset.done = ''; ++i < Q.length ? ask() : end(); }; nx.scrollIntoView({ block: 'nearest' }); });
    panel.dataset.done = ''; };
  const end = () => { const best = Math.max(ok, saved.quiz || 0); save({ quiz: best }); openPanel(`<h2>答對 ${ok} 題，共 ${Q.length} 題</h2><p class="ans">${ok === Q.length ? '全部答對，你可以帶別人認星座了。' : ok >= 6 ? '很好，重要的觀念都掌握了。' : '再聽一次導覽，或到現場動手轉轉看。'}</p>${miss.length ? `<p class="sub">可以再看一次：</p>${miss.map(m => `<p>${m[0]}<br><b class="up">${m[1][0]}</b></p>`).join('')}` : ''}<p class="sub">最佳紀錄 ${best} 題</p><div class="row"><button class="primary" id="qA">再測一次</button></div>`, 'quiz'); $('#qA').onclick = startQuiz; };
  ask();
}
let tipT; function tip(s, ms = 3200) { const e = $('#tip'); e.textContent = s; e.classList.add('on'); clearTimeout(tipT); tipT = setTimeout(() => e.classList.remove('on'), ms); }

// ---------- 指標互動 ----------
const ray = new T.Raycaster(), nd = new T.Vector2(), ptrs = new Map(); let down = null, drag = null, skyPick = null, dragMode = 'time', dayAcc = 0;
ray.params.Points.threshold = .01;
function cast(e) { nd.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(nd, cam); }
function hit(e) { cast(e); if (look.on) return null; const h = ray.intersectObjects(W.picks, true).find(h => h.object.visible && !h.object.isSprite && !h.object.isLine && !h.object.isPoints); if (!h) return null; let o = h.object; while (o && !o.userData.pick) o = o.parent; return o ? { o, p: h.point, d: o.userData.pick, ob: h.object } : null; }
const plane = new T.Plane(), pv = new T.Vector3();
function boardXY() { plane.setFromNormalAndCoplanarPoint(new T.Vector3(...nrm), BOARD.clone().addScaledVector(new T.Vector3(...nrm), .22 + ex.v * 1.1)); return ray.ray.intersectPlane(plane, pv) ? board.worldToLocal(pv.clone()) : null; }
function skyEq() { const d = ray.ray.direction.clone(); if (d.y < .02) return null; d.applyMatrix4(eqMatrix().invert()); return { ra: mod(Math.atan2(d.y, d.x) / D2R, 360), dec: Math.asin(d.z) / D2R }; }
function turn(deg) { tt?.kill(); setFlow(false); audio.tick(); if (dragMode === 'time') addMinutes(deg * 3.98905); else { dayAcc += deg / .98565; const n = Math.trunc(dayAcc); if (n) { dayAcc -= n; addDays(n); } } }

gl.addEventListener('pointerdown', e => {
  ptrs.set(e.pointerId, e); if (ptrs.size > 1) { drag = null; planets.hold = null; down = null; look.pinch = null; return; } tw?.kill(); gsap.killTweensOf(look);
  const h = hit(e); down = { x: e.clientX, y: e.clientY, h, moved: false }; if (look.on) { drag = { k: 'look', x: e.clientX, y: e.clientY }; } else if (h?.d.type === 'board' && cam.position.distanceTo(BOARD) < 19) { const p = boardXY(); if (p && Math.hypot(p.x, p.y) < RO + .1) drag = { k: 'disc', a: Math.atan2(p.y, p.x) }; }
  else if (h?.o.userData.ball !== undefined) { drag = { k: 'ball' }; plane.setFromNormalAndCoplanarPoint(new T.Vector3(0, 1, 0), h.p); drag.y = h.p.y; planets.hold = h.o.userData.ball; moveBall(); } else if (h?.d.type === 'seasonEarth') { drag = { k: 'season', y: h.p.y, acc: 0 }; tt?.kill(); setFlow(false); } else if (h?.ob.userData.drag === 'earth') drag = { k: 'earth', x: e.clientX, y: e.clientY };
  if (drag) { ctl.enabled = false; gl.classList.add('drag'); gl.setPointerCapture(e.pointerId); }
}, true);
function moveBall() { plane.set(new T.Vector3(0, 1, 0), -drag.y); if (ray.ray.intersectPlane(plane, pv)) { planets.g.worldToLocal(pv); const r = Math.hypot(pv.x, pv.z), k = r > 5 ? 5 / r : 1; planets.target.set(pv.x * k, .9, pv.z * k); } }
let hoverT = 0;
gl.addEventListener('pointermove', e => {
  if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, e); if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) down.moved = true;
  if (look.on && ptrs.size === 2) { const [a, b] = [...ptrs.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); if (look.pinch) look.fov = T.MathUtils.clamp(look.fov * look.pinch / d, 22, 85); look.pinch = d; return; }
  if (!drag) { if (e.pointerType === 'mouse' && !down && performance.now() - hoverT > 90) { hoverT = performance.now(); const h = hit(e); gl.classList.toggle('hot', !!h); gl.title = h?.d.name || (h?.d.type === 'board' ? '拖曳圓盤轉動，點選星座看解說' : ''); } return; }
  if (drag.k === 'look') { const k = look.fov / innerHeight; look.az = mod(look.az - (e.clientX - drag.x) * k, 360); look.alt = T.MathUtils.clamp(look.alt + (e.clientY - drag.y) * k, -12, 89); drag.x = e.clientX; drag.y = e.clientY; miniDirty = true; return; }
  if (drag.k === 'disc') { if (!down?.moved) return; cast(e); const p = boardXY(); if (!p) return; const a = Math.atan2(p.y, p.x), d = Math.atan2(Math.sin(a - drag.a), Math.cos(a - drag.a)); drag.a = a; turn(d / D2R); }
  if (drag.k === 'season') { cast(e); plane.set(new T.Vector3(0, 1, 0), -drag.y); if (ray.ray.intersectPlane(plane, pv)) { drag.acc = (mod(W.seasonDrag(pv) - 180 - W.seasonState.lon + 180, 360) - 180) / .98565; const n = Math.trunc(drag.acc); if (n) { addDays(n); audio.tick(); } } return; }
  if (drag.k === 'ball') { cast(e); moveBall(); } if (drag.k === 'earth') { earth.spin.rotation.y += (e.clientX - drag.x) * .006; if (Math.abs(e.clientY - drag.y) > 1) setLat(S.lat - (e.clientY - drag.y) * .12); drag.x = e.clientX; drag.y = e.clientY; }
});
const up = e => {
  ptrs.delete(e.pointerId); look.pinch = null; const d = down; if (drag) { if (drag.k === 'ball') planets.hold = null; if (drag.k === 'earth') tip(`北緯 ${S.lat.toFixed(1)}°，北極星高度約 ${S.lat.toFixed(0)}°`); drag = null; gl.classList.remove('drag'); } if (!look.on) ctl.enabled = true; down = null;
  if (e.type === 'pointerup' && d && !d.moved) click(e, d.h);
};
gl.addEventListener('pointerup', up); gl.addEventListener('pointercancel', up);
gl.addEventListener('wheel', e => { e.preventDefault(); tw?.kill(); if (look.on) look.fov = T.MathUtils.clamp(look.fov * Math.exp(e.deltaY * .001), 22, 85); }, { passive: false });
function click(e, h) {
  cast(e); if (!h) { const q = skyEq(); if (q && SK.night > .1) { const id = nearestCon(q.ra, q.dec); if (id) { skyPick = id; audio.star(1); openCon(id); checkMission(); } } return; }
  const d = h.d; audio.play(['A5']);
  if (d.type === 'board') { if (cam.position.distanceTo(BOARD) > 19) return goView('board'); const p = boardXY(); if (!p) return; const r = Math.hypot(p.x, p.y); if (r > RT) return tip(r > RT + .38 ? '這是日期環。拖曳圓盤，讓日期對準時刻' : '這是時刻環，數字是二十四小時制'); const w = S.lst * D2R, x = p.x * Math.cos(w) + p.y * Math.sin(w), y = -p.x * Math.sin(w) + p.y * Math.cos(w), q = discToEq(x, y); if (ex.v < .1 && altaz(q.ra, q.dec).alt < 0) return tip('這裡被地平盤遮住，代表還在地平線下'); const id = nearestCon(q.ra, q.dec); if (id) openCon(id); }
  else if (d.type === 'person') talk(h.o.userData.person);
  else if (d.type === 'con') { openCon(d.id); audio.star(2); }
  else if (d.type === 'planet') openPanel(`<h2>${d.name}</h2><p>${d.text}</p><p class="sub">用手拖曳行星可以把它拋出去，放開後它會慢慢回到軌道。大小與距離不是真實比例。</p><div class="row"><button id="orb">${planets.orbit ? '停止公轉' : '開始公轉'}</button></div>`, 'info'), $('#orb').onclick = ev => { planets.orbit = !planets.orbit; ev.target.textContent = planets.orbit ? '停止公轉' : '開始公轉'; };
  else if (d.type === 'screen') { const o = h.o, n = new T.Vector3(0, 0, 1).applyQuaternion(o.getWorldQuaternion(new T.Quaternion())); V._s = { t: o.getWorldPosition(new T.Vector3()).toArray(), dir: n.toArray(), fit: 1.05 }; goView('_s', 1.3); const link = { 6: 'season', 7: 'scope', 8: 'mag' }[d.id]; if (link) openPlace(link); }
  else if (d.type === 'globe') { api.morph(globe.morph > .5 ? 0 : 1, 3); openPanel('<h2>天球儀</h2><p>天空像一個包住地球的大球。中間發光的小人就是你，綠色圓面是地平面。</p><p>點一下天球儀，它會以北天極為中心展開成平面，這就是星座盤的由來。再點一次會收回球面。</p>', 'info'); }
  else if (d.type === 'earth') openPanel('<h2>地球儀</h2><p>紅圈是目前的緯度。在球面上往上或往下拖曳，可以改變觀測緯度，星座盤的橢圓窗會跟著變形。</p>', 'info');
  else if (d.type === 'craft') openPlace('craft'); else if (d.type === 'seasonEarth') openPlace('season');
  else if (d.type === 'place') openPlace(d.id);
}

// ---------- 刻度尺：把星座盤邊緣攤平 ----------
const rc = $('#ruler canvas'), rg = rc.getContext('2d'); let rDirty = true, miniDirty = true; const PX = () => innerWidth < 900 ? 6.4 : 8.6;
function drawRuler() {
  const w = rc.clientWidth, h = rc.clientHeight, d = Math.min(2, devicePixelRatio); if (rc.width !== (w * d | 0)) { rc.width = w * d; rc.height = h * d; } rg.setTransform(d, 0, 0, d, 0, 0); rg.clearRect(0, 0, w, h);
  const px = PX(), cx = w / 2, R = w * 7, dy = x => (x - cx) ** 2 / 2 / R, l = local(), mid = h * .5, y0 = 3; const band = (a, b, c) => { rg.fillStyle = c; rg.beginPath(); for (let x = 0; x <= w; x += 24) rg.lineTo(x, a + dy(x)); rg.lineTo(w, a + dy(w)); rg.lineTo(w, b + dy(w)); for (let x = w; x >= 0; x -= 24) rg.lineTo(x, b + dy(x)); rg.lineTo(0, b + dy(0)); rg.fill(); }; band(y0, mid, '#132c47'); band(mid, h + 4, '#0f3b4d');
  rg.textAlign = 'center'; rg.textBaseline = 'middle'; const N = Math.ceil(cx / px) + 16, day = Date.UTC(l.y, l.m - 1, l.d);
  for (let i = -N; i <= N; i++) { const x = cx + i * px * .98565, D = new Date(day + i * 86400000), k = D.getUTCDate(), y = dy(x); const f = k === 1; rg.strokeStyle = COL.date; rg.lineWidth = f ? 2 : 1; rg.beginPath(); rg.moveTo(x, mid + y); rg.lineTo(x, mid + y - (f ? mid - y0 : k % 5 ? 7 : 12)); rg.stroke(); if (k % 10 === 0 && k < 30) { rg.fillStyle = COL.date; rg.font = `13px ${FB}`; rg.fillText(k, x, mid + y - 21); } if (k === 15) { rg.fillStyle = '#ffe2a0'; rg.font = `21px ${FD}`; rg.fillText(`${D.getUTCMonth() + 1}月`, x, mid + y - 27); } }
  const m0 = l.min; for (let q = Math.floor((m0 - N * 4) / 10) * 10; q <= m0 + N * 4; q += 10) { const x = cx - (q - m0) / 4 * px, y = dy(x), H = q % 60 === 0; if (x < -30 || x > w + 30) continue; rg.strokeStyle = COL.time; rg.lineWidth = H ? 2 : 1; rg.beginPath(); rg.moveTo(x, mid + y); rg.lineTo(x, mid + y + (H ? 14 : q % 30 ? 6 : 10)); rg.stroke(); if (H) { const n = mod(q / 60, 24); rg.fillStyle = n >= 18 || n < 6 ? '#d3f6f0' : 'rgba(127,208,200,.75)'; rg.font = `700 16px ${FB}`; rg.fillText(n === 0 ? 24 : n, x, mid + y + 27); } }
  rg.strokeStyle = '#ff6a4a'; rg.lineWidth = 2; rg.beginPath(); rg.moveTo(cx, 0); rg.lineTo(cx, mid + 13); rg.stroke(); rg.fillStyle = '#ff6a4a'; rg.beginPath(); rg.moveTo(cx - 8, 0); rg.lineTo(cx + 8, 0); rg.lineTo(cx, 11); rg.fill();
}
function ruler(el, kind) {
  let x = null, acc = 0; el.addEventListener('pointerdown', e => { x = e.clientX; acc = 0; el.setPointerCapture(e.pointerId); tt?.kill(); setFlow(false); });
  el.addEventListener('pointermove', e => { if (x === null) return; const d = e.clientX - x; x = e.clientX; if (kind === 'd') { acc -= d / PX() / .98565; const n = Math.trunc(acc); if (n) { acc -= n; addDays(n); audio.tick(); } } else { addMinutes(d / PX() * 4); audio.tick(); } });
  const e = () => { x = null; }; el.addEventListener('pointerup', e); el.addEventListener('pointercancel', e);
  el.addEventListener('keydown', e => { const s = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 6, PageDown: -6 }[e.key]; if (!s) return; e.preventDefault(); kind === 'd' ? addDays(s * (Math.abs(s) > 1 ? 5 : 1)) : addMinutes(s * 10); audio.tick(); });
  el.addEventListener('wheel', e => { e.preventDefault(); const s = Math.sign(e.deltaY + e.deltaX); kind === 'd' ? addDays(s) : addMinutes(s * 10); }, { passive: false });
}

// ---------- 狀態同步 ----------
function onState(kind) {
  rDirty = miniDirty = true; if (!W) return; const sb = S.bodies.Sun, mb = S.bodies.Moon; W.light(SK.day, hzVec(sb.alt, sb.az), hzVec(mb.alt, mb.az)); const c = sky.byId[S.sel], q = altaz(c.ra, c.dec); W.dome.taz = q.az; W.dome.talt = Math.max(12, Math.min(86, q.alt)); W.night = SK.night;
  if (kind === 'place') { $('#placeBtn').textContent = `${S.place}，北緯 ${S.lat.toFixed(1)}°`; if (S.place !== '自訂緯度') save({ place: { place: S.place, lat: S.lat, lon: S.lon, tz: S.tz } }); }
}
function syncUI() {
  const l = local(); $('#oDate').textContent = `${l.m}月${l.d}日`; $('#oTime').textContent = `${pad(l.h)}:${pad(l.mi)}`; $('#iDate').value = `${l.y}-${pad(l.m)}-${pad(l.d)}`; $('#iTime').value = `${pad(l.h)}:${pad(l.mi)}`;
  const a = S.bodies.Sun.alt; $('#oSky').textContent = a > -1 ? '白天，星星被陽光蓋過' : a > -12 ? '曙暮光，只看得見亮星' : S.bodies.Moon.alt > 0 && Math.abs(S.moonPhase - 180) < 60 ? '夜晚，月光明亮' : '夜晚，適合觀星';
  $('#rDate').setAttribute('aria-valuetext', fmtDate()); $('#rTime').setAttribute('aria-valuetext', fmtTime()); if (panelType === 'con') { const e = $('#live'); if (e) e.innerHTML = conRows(S.sel).html; } drawRuler(); checkMission();
}

// ---------- 任務 ----------
let mission = -1; const done = new Set(saved.done || []);
const ctxM = () => ({ local: local(), look: look.on, az: mod(look.az, 360), lat: S.lat, skyPick, H: id => mod(S.lst - sky.byId[id].ra + 180, 360) - 180, altaz: id => altaz(sky.byId[id].ra, sky.byId[id].dec) });
function checkMission() { if (mission < 0 || !MISSIONS[mission].check(ctxM())) return; const m = MISSIONS[mission]; done.add(mission); save({ done: [...done] }); audio.ok(); const n = MISSIONS.findIndex((_, i) => !done.has(i)); mission = -1; openPanel(`<h2>完成</h2><p class="ans">${m.ok}</p><p class="sub">已完成 ${done.size} 個，共 ${MISSIONS.length} 個</p><div class="row">${n >= 0 ? '<button class="primary" id="mN">下一個任務</button>' : '<p>七個任務全部完成。今晚就帶著星座盤出門吧。</p>'}</div>`, 'mission'); if (n >= 0) $('#mN').onclick = () => startMission(n); speak(m.ok); }
function startMission(i) { if (tour.active) tour.stop(); $('#dlg').close(); skyPick = null; const m = MISSIONS[i]; setFlow(false); tt?.kill(); if (i === 6) setLocal({ m: 3, d: 1, h: 21, mi: 0 }); if (i === 2 || i === 3) goView({ az: 180, alt: 32, fov: 65 }); else if (i === 4) goView('earth'); else goView('board'); openPanel(`<h2>${m.t}</h2><p>${m.h}</p>`, 'mission'); speak(m.t + '。' + m.h); if (m.check(ctxM())) { if (i === 0 || i === 1) setLocal({ m: 5, d: 10, h: 20, mi: 0 }); if (i === 4) setLat(24.1); if (i === 5) addMinutes(300); } mission = i; }
function dialog(html, narrow) { const d = $('#dlg'); d.classList.toggle('nar', !!narrow); $('#dBody').innerHTML = html; if (!d.open) d.showModal(); d.scrollTop = 0; }
function openMissions() { dialog(`<h2>挑戰</h2><p>做得到，才算真的會用星座盤。</p><div class="row"><button class="primary" id="qGo">開始測驗（隨機 8 題）</button>${saved.quiz ? `<span class="sub">最佳紀錄 ${saved.quiz} 題</span>` : ''}</div><ul class="mis">${MISSIONS.map((m, i) => `<li><span class="${done.has(i) ? 'done' : ''}">${m.t}</span><button data-m="${i}">${done.has(i) ? '再做一次' : '開始'}</button></li>`).join('')}</ul>`, 1); document.querySelectorAll('[data-m]').forEach(b => b.onclick = () => startMission(+b.dataset.m)); $('#qGo').onclick = startQuiz; }

// ---------- 介面 ----------
const LAY = [['lines', '星座連線', () => SK.lines], ['names', '星座名稱', () => SK.names], ['stars', '恆星名稱', () => SK.starNames], ['ecl', '黃道', () => SK.ecl], ['bodies', '月亮與行星', () => SK.bg]];
function markPlace() { document.querySelectorAll('#places button').forEach(b => b.setAttribute('aria-current', b.dataset.v === cur)); }
let installEvt; addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });
function openSettings() {
  dialog(`<h2>設定</h2><div class="set"><label for="sPlace">觀測地點</label><select id="sPlace"><option value="">自訂緯度</option>${PLACES.map((p, i) => `<option value="${i}" ${p[0] === S.place ? 'selected' : ''}>${p[0]}（北緯 ${p[1].toFixed(1)}°）</option>`).join('')}</select>
  <label for="sLat">緯度 <b id="oLat">${S.lat.toFixed(0)}°</b></label><input id="sLat" type="range" min="${LAT_MIN}" max="${LAT_MAX}" step="1" value="${S.lat}"><span>天空顯示</span><div class="chk">${LAY.map((l, i) => `<button data-l="${i}" aria-pressed="${l[2]().visible}">${l[1]}</button>`).join('')}</div>
  <label for="sVoice">導覽語音</label><select id="sVoice">${voice.list.length ? voice.list.map(v => `<option ${v.name === (voice.name || voice.list[0].name) ? 'selected' : ''}>${v.name}</option>`).join('') : '<option>此裝置沒有中文語音，將只顯示字幕</option>'}</select>
  <label for="sRate">語速</label><input id="sRate" type="range" min=".7" max="1.5" step=".1" value="${voice.rate}"><label for="sQ">畫質</label><select id="sQ"><option value="high" ${low ? '' : 'selected'}>高（光暈、細緻陰影）</option><option value="low" ${low ? 'selected' : ''}>順暢（適合手機）</option></select>
  <span>離線使用</span><div><button id="sIns">${installEvt ? '安裝到這台裝置' : '如何安裝'}</button></div></div><p class="fine" style="margin-top:1rem">操作：拖曳旋轉、滾輪或雙指縮放。靠近星座盤時，在圓盤上拖曳會轉動圓盤。鍵盤：空白鍵暫停導覽，導覽中左右鍵換句，H 回到全景。點刻度尺後，方向鍵調整日期與時刻。</p>`, 1);
  $('#sPlace').onchange = e => { const p = PLACES[e.target.value]; if (p) { setPlace(...p); $('#sLat').value = S.lat; $('#oLat').textContent = S.lat.toFixed(0) + '°'; } }; $('#sLat').oninput = e => { setLat(+e.target.value); $('#oLat').textContent = S.lat.toFixed(0) + '°'; $('#sPlace').value = ''; };
  document.querySelectorAll('[data-l]').forEach(b => b.onclick = () => { const o = LAY[b.dataset.l][2](); o.visible = !o.visible; b.setAttribute('aria-pressed', o.visible); }); $('#sVoice').onchange = e => { voice.name = e.target.value; save({ voice: voice.name }); speak('你好，這是導覽語音。'); }; $('#sRate').onchange = e => { voice.rate = +e.target.value; save({ rate: voice.rate }); speak('語速調整好了。'); };
  $('#sQ').onchange = e => { save({ quality: e.target.value }); location.reload(); }; $('#sIns').onclick = async () => { if (installEvt) { installEvt.prompt(); installEvt = null; } else tip('請從瀏覽器選單選「加入主畫面」或「安裝應用程式」', 5000), $('#dlg').close(); };
}
function openDash() { dialog(`<h2>儀表板</h2><div class="screens"></div>`); const g = $('.screens'); screens.cv.forEach((c, i) => { c.setAttribute('role', 'img'); c.setAttribute('aria-label', SCREENS[i]); g.append(c); }); }
const readHash = () => { const m = location.hash.match(/^#(\d+)(?:-(\d+))?$/); return m && +m[1] >= 1 && +m[1] <= TOUR.length ? [m[1] - 1, (m[2] || 1) - 1] : null; };
function start(withTour) { audio.start(); body.classList.remove('intro'); $('#welcome').classList.add('off'); shift(); if (withTour) { const h = readHash(); tour.go(...(h ?? [0])); } else { goView('board', 2.4); setTimeout(() => tip('拖曳圓盤轉動它，或點選盤上的星座', 5000), 2500); } }
function buildUI() {
  voice.rate = saved.rate || 1; voice.name = saved.voice || '';
  for (const [k, v] of Object.entries(V)) if (v.n) { const b = document.createElement('button'); b.textContent = v.n; b.dataset.v = k; b.onclick = () => { if (tour.playing) tour.toggle(); goView(k); if (k === 'explode') explode(1); if (panelType !== 'mission' && !panel.hidden) closePanel(); }; $('#places').append(b); }
  TOUR.forEach((s, i) => $('#cJump').add(new Option(`${i + 1}. ${s.t}`, i))); $('#cJump').onchange = e => tour.go(+e.target.value);
  $('#goTour').onclick = () => start(true); $('#goFree').onclick = () => start(false); $('#bTour').onclick = () => tour.active ? tour.toggle() : tour.go(0); $('#cPlay').onclick = tour.toggle; $('#cPrev').onclick = () => tour.go(tour.i - 1); $('#cNext').onclick = () => tour.i + 1 < TOUR.length ? tour.go(tour.i + 1) : tour.stop(true); $('#cEnd').onclick = () => tour.stop(); $('#cBack').onclick = () => tour.line(-1); $('#cFwd').onclick = () => tour.line(1); buildTools();
  $('#bMission').onclick = () => { if (tour.playing) tour.toggle(); openMissions(); }; $('#bDash').onclick = openDash; $('#bSet').onclick = $('#placeBtn').onclick = openSettings; $('#bRed').onclick = () => setRed(!body.classList.contains('red')); $('#bSound').onclick = () => { const on = audio.toggle(); $('#bSound').setAttribute('aria-pressed', on); tip(on ? '聲音已開啟' : '聲音已關閉，導覽只顯示字幕'); if (tour.playing) { tour.toggle(); tour.toggle(); } };
  $('#dX').onclick = () => $('#dlg').close(); $('#dlg').addEventListener('click', e => e.target === $('#dlg') && $('#dlg').close());
  $('#eNow').onclick = () => tweenT(Date.now(), 1.2); $('#eTonight').onclick = () => { const l = local(Date.now()); tweenDate(target(l.m, l.d, 21), 1.2); }; $('#eFlow').onclick = () => { tt?.kill(); setFlow(!flowing); }; $('#eMode').onclick = () => { dragMode = dragMode === 'time' ? 'date' : 'time'; const b = $('#eMode b'); b.textContent = dragMode === 'time' ? '時刻' : '日期'; b.className = dragMode === 'date' ? 'd' : ''; };
  $('#iDate').onchange = e => { if (!e.target.value) return; const [y, m, d] = e.target.value.split('-').map(Number), l = local(); tt?.kill(); S.t = Date.UTC(y, m - 1, d, l.h, l.mi) - S.tz * 3600000; update(); }; $('#iTime').onchange = e => { if (!e.target.value) return; const [h, mi] = e.target.value.split(':').map(Number); tt?.kill(); setLocal({ h, mi }); }; for (const i of ['#iDate', '#iTime']) $(i).onclick = e => { try { e.target.showPicker(); } catch { } };
  ruler($('#rDate'), 'd'); ruler($('#rTime'), 't');
  addEventListener('keydown', e => { if (e.target.closest?.('input,select,dialog,[role=slider]') || body.classList.contains('intro')) return; if (e.key === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); tour.toggle(); } if (tour.active && !e.ctrlKey && !e.altKey && !e.metaKey && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); tour.line(e.key === 'ArrowRight' ? 1 : -1); } if (e.key === 'h' || e.key === 'H') goView('home'); if (e.key === 'Escape' && !panel.hidden) closePanel(); });
}

// ---------- 主迴圈 ----------
function setPR(v) { pr = v; renderer.setPixelRatio(pr); composer?.setPixelRatio(pr); }
function resize() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(pr); renderer.setSize(w, h, false); if (composer) { composer.setPixelRatio(pr); composer.setSize(w, h); } cam.aspect = w / h; applyOff(); cam.updateProjectionMatrix(); rDirty = true; shift(); }
addEventListener('resize', () => { resize(); if (!look.on && V[cur]) goView(cur, .4); });
let last = performance.now(), time = 0, fSum = 0, fN = 0, good = 0, cap = 9, capT = 0, lastHud = '', uiT = 0, met = null, metT = 6;
function meteor(dt) { // 偶發流星
  metT -= dt; if (metT < 0 && SK.night > .5 && !met) { const az = Math.random() * 360, alt = 28 + Math.random() * 45, a = hzVec(alt, az, 1300), b = hzVec(alt - 9 - Math.random() * 9, az + 10 + Math.random() * 14, 1300), g = new T.BufferGeometry().setFromPoints([a, a.clone()]); g.setAttribute('color', new T.Float32BufferAttribute([1, 1, 1, .1, .16, .3], 3)); met = { a, b, k: 0, o: new T.Line(g, new T.LineBasicMaterial({ vertexColors: true, transparent: true, blending: T.AdditiveBlending, fog: false, depthWrite: false })) }; met.o.frustumCulled = false; SK.root.add(met.o); metT = 9 + Math.random() * 16; }
  if (met) { met.k += dt * 1.7; const p = met.o.geometry.attributes.position, h = met.a.clone().lerp(met.b, Math.min(1, met.k)), t = met.a.clone().lerp(met.b, Math.max(0, met.k - .45)); p.setXYZ(0, h.x, h.y, h.z); p.setXYZ(1, t.x, t.y, t.z); p.needsUpdate = true; met.o.material.opacity = Math.max(0, 1.45 - met.k); if (met.k > 1.45) { SK.root.remove(met.o); met.o.geometry.dispose(); met = null; } }
}
function loop() {
  requestAnimationFrame(loop); if (document.hidden) return; const now = performance.now(), raw = (now - last) / 1000; last = now; const  dt = Math.min(raw, .05); time += dt;
  if (flowing) { S.t += dt * 420000; update(); }
  if (look.on) { cam.fov = look.fov; cam.updateProjectionMatrix(); cam.lookAt(cam.position.clone().add(hzVec(look.alt, look.az))); } else { ctl.update(); if (cam.position.y < 1.1) cam.position.y = 1.1; }
  for (const f of W.ticks) f(dt, time); for (const P of persons) updatePerson(P, dt, time, cam); tickScreens(dt); meteor(dt); ST.frame(dt); if (ST.fist && look.on) { ST.fists(look.az, look.alt); const t = `畫面中心高度 ${Math.max(0, look.alt).toFixed(0)}°，約 ${Math.max(0, look.alt / 10).toFixed(1)} 個拳頭`; if (t !== lastHud) $('#skyhud').textContent = lastHud = t; } $('#skyhud').hidden = !(ST.fist && look.on); SK.frame(time, cam, pr); W.fireU.px.value = pr * innerHeight / 900;
  if (rDirty && (uiT += dt) > .03) { uiT = 0; rDirty = false; syncUI(); } if (look.on && miniDirty) { miniDirty = false; drawMini($('#mini canvas'), look.az); $('#mini figcaption').textContent = `面向${azName(look.az)}方`; checkMission(); }
  composer ? composer.render() : renderer.render(scene, cam);
  // 依實際幀率調整解析度：太慢就降，持續順暢再升回來。載入卡頓與切換分頁的長間隔不列入
  if (!params.has('q') && raw < .25 && !body.classList.contains('intro')) { fSum += raw; if (++fN >= 70) { const a = fSum / fN; fSum = fN = 0; if (a > .033 && pr > .75) { cap = pr; capT = time + 60; good = 0; setPR(Math.max(.75, pr * .84)); } else if (a < .0205 && pr < PR) { if (++good >= 3 && (time > capT || pr * 1.15 < cap * .99)) { good = 0; setPR(Math.min(PR, pr * 1.15)); } } else good = 0; } }
}
if (!params.has('nosw') && 'serviceWorker' in navigator && location.protocol.startsWith('http')) addEventListener('load', () => { const had = navigator.serviceWorker.controller; navigator.serviceWorker.register('sw.js').catch(() => { }); navigator.serviceWorker.addEventListener('controllerchange', () => had && tip('網站已更新，重新整理就能看到新內容', 6000)); });
boot().catch(e => { console.error(e); fail('載入失敗。請確認網路連線，並以網頁伺服器開啟（不能直接雙擊 index.html）。'); });
