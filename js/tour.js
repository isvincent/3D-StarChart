// 自動導覽：逐句語音 + 字幕 + 場景動作。可逐句前進、後退，也可從任一站、任一句開始
import { TOUR } from './content.js';
import { speak, stopSpeak } from './audio.js';
export function createTour(api, view) {
  const T = { i: -1, j: 0, playing: false, active: false, steps: TOUR };
  const step = () => TOUR[T.i], act = j => { try { step().s[j][1]?.(api); } catch (e) { console.warn(e); } };
  const talk = () => speak(step().s[T.j][0], () => { if (T.playing) next(); });
  function say() { act(T.j); view.line(step().s[T.j][0], T); if (T.playing) talk(); else stopSpeak(); }
  function next() { if (++T.j < step().s.length) say(); else if (T.i + 1 < TOUR.length) T.go(T.i + 1); else T.stop(true); }
  // 重新佈置場景，並補做這一句之前的動作，跳著看也會是正確的畫面
  function enter(j) { api.clean(); view.step(step(), T); view.line(step().s[j][0], T); api.view(step().v); for (let k = 0; k < j; k++) act(k); T.j = j; say(); }
  T.go = (i, j = 0, play = true) => { T.active = true; T.playing = play; T.i = Math.max(0, Math.min(TOUR.length - 1, i)); T.j = Math.max(0, Math.min(step().s.length - 1, j)); enter(T.j); };
  T.line = d => { if (!T.active) return; const n = T.j + d; if (n >= step().s.length) { if (T.i + 1 < TOUR.length) T.go(T.i + 1, 0, T.playing); } else if (n >= 0) { if (d > 0) { T.j = n; say(); } else T.go(T.i, n, T.playing); } else if (T.i > 0) T.go(T.i - 1, TOUR[T.i - 1].s.length - 1, T.playing); };
  T.toggle = () => { if (!T.active) return T.go(0); T.playing = !T.playing; if (T.playing) talk(); else stopSpeak(); view.state(T); };
  T.stop = done => { stopSpeak(); T.playing = false; api.clean(); T.active = false; view.stop(done, T); };
  return T;
}
