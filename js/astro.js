// 天文計算與全站共用狀態
import * as A from 'astronomy';

export const D2R = Math.PI / 180, R2D = 180 / Math.PI;
export const mod = (a, n) => ((a % n) + n) % n;
const DAY = 86400000;

export const PLACES = [
  ['台北', 25.04, 121.51, 8], ['桃園', 24.99, 121.31, 8], ['合歡山', 24.14, 121.27, 8], ['台中', 24.15, 120.67, 8],
  ['高雄', 22.63, 120.30, 8], ['恆春', 22.0, 120.74, 8], ['夏威夷', 21.31, -157.86, -10], ['東京', 35.68, 139.69, 9],
  ['紐約', 40.71, -74.0, -5], ['巴黎', 48.86, 2.35, 1],
];
export const LAT_MIN = 20, LAT_MAX = 55;

const listeners = new Set();
export const S = {
  t: 0,               // UTC 毫秒，唯一的時間真值
  lat: 24.14, lon: 121.27, tz: 8, place: '合歡山',
  sel: 'Ori',         // 目前選取的星座
  lst: 0, jd: 0,
  bodies: {},         // 太陽、月亮、行星的赤道與地平座標
};
export const onChange = f => { listeners.add(f); return () => listeners.delete(f); };

const observer = () => new A.Observer(S.lat, S.lon, 3000);
const BODIES = [['Sun', '太陽'], ['Moon', '月亮'], ['Mercury', '水星'], ['Venus', '金星'], ['Mars', '火星'], ['Jupiter', '木星'], ['Saturn', '土星']];

let lastBody = 0;
export function update(kind = 'time') {
  const time = A.MakeTime(new Date(S.t));
  S.jd = time.ut + 2451545;
  S.lst = mod(A.SiderealTime(time) * 15 + S.lon, 360);
  if (Math.abs(S.t - lastBody) > 60000 || kind !== 'time') {
    lastBody = S.t;
    const ob = observer();
    for (const [b, zh] of BODIES) {
      const e = A.Equator(b, time, ob, false, true);
      S.bodies[b] = { zh, ra: e.ra * 15, dec: e.dec };
    }
    S.moonPhase = A.MoonPhase(time);
  }
  for (const k in S.bodies) Object.assign(S.bodies[k], altaz(S.bodies[k].ra, S.bodies[k].dec));
  listeners.forEach(f => f(kind));
}

// 當地時區的日曆欄位
export function local(t = S.t) {
  const d = new Date(t + S.tz * 3600000);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes(), min: d.getUTCHours() * 60 + d.getUTCMinutes() + d.getUTCSeconds() / 60 };
}
export const pad = n => String(n).padStart(2, '0');
export const fmtDate = (t = S.t) => { const l = local(t); return `${l.m}月${l.d}日`; };
export const fmtTime = (t = S.t) => { const l = local(t); return `${pad(l.h)}:${pad(l.mi)}`; };
export const hm = h => { const m = Math.round(mod(h, 24) * 60) % 1440; return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`; };
/** 地方平時（小時）：星座盤時刻環真正對應的時間 */
export const lmt = () => mod(S.t / 3600000 + S.lon / 15, 24);

export function setLocal({ m, d, h, mi = 0 }) {
  const l = local();
  S.t = Date.UTC(l.y, (m ?? l.m) - 1, d ?? l.d, h ?? l.h, h === undefined ? l.mi : mi) - S.tz * 3600000;
  update();
}
export function addMinutes(x) { S.t += x * 60000; update(); }
export function addDays(x) { S.t += x * DAY; update(); }
export function setPlace(name, lat, lon, tz) {
  const l = local();
  Object.assign(S, { place: name, lat, lon, tz });
  S.t = Date.UTC(l.y, l.m - 1, l.d, l.h, l.mi) - tz * 3600000;
  update('place');
}
export function setLat(lat) { S.lat = Math.min(LAT_MAX, Math.max(LAT_MIN, lat)); S.place = '自訂緯度'; update('place'); }
export function select(id) { S.sel = id; update('select'); }

export function altaz(ra, dec, lst = S.lst, lat = S.lat) {
  const H = (lst - ra) * D2R, d = dec * D2R, p = lat * D2R;
  const alt = Math.asin(Math.sin(p) * Math.sin(d) + Math.cos(p) * Math.cos(d) * Math.cos(H));
  const az = Math.atan2(-Math.cos(d) * Math.sin(H), Math.sin(d) * Math.cos(p) - Math.cos(d) * Math.cos(H) * Math.sin(p));
  return { alt: alt * R2D, az: mod(az * R2D, 360) };
}
/** 地平座標 → 時角 / 赤緯（度），用來畫地平線窗 */
export function horizToEq(alt, az, lat = S.lat) {
  const a = alt * D2R, z = az * D2R, p = lat * D2R;
  const dec = Math.asin(Math.sin(p) * Math.sin(a) + Math.cos(p) * Math.cos(a) * Math.cos(z));
  const H = Math.atan2(-Math.cos(a) * Math.sin(z), Math.sin(a) * Math.cos(p) - Math.cos(a) * Math.cos(z) * Math.sin(p));
  return { H: H * R2D, dec: dec * R2D };
}
/** 平太陽赤經（度）：日期環每一天的刻度位置 */
export const meanSunRA = dayFromJan1 => {
  const y = local().y;
  const n = (Date.UTC(y, 0, 1, 12) - Date.UTC(2000, 0, 1, 12)) / DAY + dayFromJan1;
  return mod(280.46062 + 0.98564737 * n, 360);
};
/** 升、中天、落（當地時區小時）；永不下沉或永不升起時回傳旗標 */
export function riseSet(ra, dec) {
  const toClock = lst => mod(local().min / 60 + mod(lst - S.lst + 180, 360) / 15.0411 - 180 / 15.0411, 24);
  const c = -Math.tan(S.lat * D2R) * Math.tan(dec * D2R);
  const out = { transit: toClock(ra), maxAlt: 90 - Math.abs(S.lat - dec) };
  if (c <= -1) out.always = true; else if (c >= 1) out.never = true;
  else { const H = Math.acos(c) * R2D; out.rise = toClock(ra - H); out.set = toClock(ra + H); }
  return out;
}
/** 晚上九點中天的日期 */
export function best9pm(ra) {
  const y = local().y;
  for (let i = 0, b = 1e9, bi = 0; i <= 365; i++) {
    const e = Math.abs(mod(meanSunRA(i) + 135 - ra + 180, 360) - 180);
    if (e < b) { b = e; bi = i; }
    if (i === 365) { const d = new Date(Date.UTC(y, 0, 1 + bi)); return { m: d.getUTCMonth() + 1, d: d.getUTCDate() }; }
  }
}
export const azName = az => ['北', '東北', '東', '東南', '南', '西南', '西', '西北'][Math.round(mod(az, 360) / 45) % 8];

// 星表
export const sky = { stars: [], names: [], cons: [], lines: {}, byId: {} };
export async function loadSky() {
  Object.assign(sky, await (await fetch('data/sky.json')).json());
  sky.cons = sky.cons.filter((c, i, a) => a.findIndex(x => x[0] === c[0]) === i)
    .map(([id, zh, la, ra, dec, rank]) => ({ id, zh, la, ra, dec, rank }));
  for (const c of sky.cons) {
    const L = (sky.lines[c.id] || []).flat();
    if (L.length) { // 以連線頂點的平均方向作為星座中心
      let x = 0, y = 0, z = 0;
      for (const [r, d] of L) { x += Math.cos(d * D2R) * Math.cos(r * D2R); y += Math.cos(d * D2R) * Math.sin(r * D2R); z += Math.sin(d * D2R); }
      c.ra = mod(Math.atan2(y, x) * R2D, 360); c.dec = Math.atan2(z, Math.hypot(x, y)) * R2D;
    }
    c.pts = L; sky.byId[c.id] = c;
  }
  for (const [i, zh, en] of sky.names) sky.stars[i].zh = zh, sky.stars[i].en = en;
  sky.star = zh => { const [i] = sky.names.find(n => n[1] === zh); return { ra: sky.stars[i][0], dec: sky.stars[i][1], zh }; };
}
export const sep = (a, b, c, d) => Math.acos(Math.min(1, Math.sin(b * D2R) * Math.sin(d * D2R) + Math.cos(b * D2R) * Math.cos(d * D2R) * Math.cos((a - c) * D2R))) * R2D;
/** 找出最靠近某天球座標的星座 */
export function nearestCon(ra, dec) {
  let b = 14, id = null;
  for (const c of sky.cons) {
    let m = sep(ra, dec, c.ra, c.dec);
    for (const p of c.pts) m = Math.min(m, sep(ra, dec, p[0], p[1]) * 1.05);
    if (m < b) { b = m; id = c.id; }
  }
  return id;
}
export const bvColor = bv => bv < 0 ? [.68, .79, 1] : bv < .3 ? [.86, .91, 1] : bv < .6 ? [1, .98, .94] : bv < 1 ? [1, .91, .74] : bv < 1.4 ? [1, .79, .55] : [1, .64, .42];
