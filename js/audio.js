// Tone.js 環境音與互動音效；Web Speech API 語音導覽
let Tn, on = true, wind, pad, blip, tick, master, ready = false;
export const audio = {
  async start() {
    if (ready) return; try {
      if (!window.Tone) await new Promise((r, j) => { const s = document.createElement('script'); s.src = 'vendor/Tone.js'; s.onload = r; s.onerror = j; document.head.append(s); });
      Tn = window.Tone; await Tn.start(); ready = true;
      master = new Tn.Volume(on ? -6 : -Infinity).toDestination(); const rev = new Tn.Freeverb({ roomSize: .85, dampening: 2600, wet: .45 }).connect(master);
      wind = new Tn.Noise('brown').start(); const f = new Tn.AutoFilter({ frequency: .07, baseFrequency: 160, octaves: 2.4 }).start(), g = new Tn.Gain(.09).connect(master); wind.chain(f, g);
      pad = new Tn.PolySynth(Tn.Synth, { oscillator: { type: 'sine' }, envelope: { attack: 3.5, decay: 1, sustain: .6, release: 6 }, volume: -25 }).connect(rev);
      blip = new Tn.PolySynth(Tn.Synth, { oscillator: { type: 'triangle' }, envelope: { attack: .004, decay: .5, sustain: 0, release: 1.2 }, volume: -17 }).connect(rev);
      tick = new Tn.MembraneSynth({ pitchDecay: .008, octaves: 2, envelope: { attack: .001, decay: .05, sustain: 0, release: .02 }, volume: -20 }).connect(master);
      const ch = [['D3', 'A3', 'E4', 'F#4'], ['B2', 'F#3', 'D4', 'A4'], ['G2', 'D3', 'B3', 'F#4'], ['A2', 'E3', 'C#4', 'B4']]; let i = 0;
      new Tn.Loop(t => pad.triggerAttackRelease(ch[i++ % 4], 7, t), 10).start(1); Tn.getTransport().start();
    } catch (e) { console.warn('Tone.js 無法啟動', e); }
  },
  get on() { return on; },
  toggle() { on = !on; if (master) master.volume.rampTo(on ? -6 : -80, .3); if (!on) speechSynthesis?.cancel(); return on; },
  duck(d) { if (master && on) master.volume.rampTo(d ? -15 : -6, .6); },
  star(mag = 2) { const s = ['D6', 'B5', 'A5', 'F#5', 'E5', 'D5', 'B4', 'A4']; this.play([s[Math.max(0, Math.min(7, Math.round(mag + 1.5)))]]); },
  play(n, d = '8n') { try { if (ready && on) blip.triggerAttackRelease(n, d); } catch { } },
  ok() { try { if (ready && on) ['D5', 'F#5', 'A5', 'D6'].forEach((n, i) => blip.triggerAttackRelease(n, '8n', Tn.now() + i * .11)); } catch { } },
  tick() { const n = performance.now(); if (n - (this._t || 0) < 45) return; this._t = n; try { if (ready && on) tick.triggerAttackRelease('A4', .02); } catch { } },
};

export const voice = { rate: 1, name: '', list: [], timer: 0, id: 0, resume: null };
const synth = window.speechSynthesis;
const load = () => { voice.list = (synth?.getVoices() ?? []).filter(v => /^(zh|cmn)/i.test(v.lang) && !/HK|yue/i.test(v.lang)).sort((a, b) => /TW|Hant/i.test(b.lang) - /TW|Hant/i.test(a.lang)); voice.onlist?.(); };
if (synth) { load(); synth.addEventListener?.('voiceschanged', load); }
/** 唸一句；沒有中文語音或靜音時，依字數計時，字幕照常前進 */
export function speak(text, done) {
  stopSpeak(); const id = ++voice.id, fin = () => { if (id !== voice.id) return; clearTimeout(voice.timer); voice.id++; audio.duck(false); done?.(); }, est = (text.length / 4.3 / voice.rate + .9) * 1000;
  if (!synth || !on || !voice.list.length) { voice.timer = setTimeout(fin, est); return; }
  const u = voice.u = new SpeechSynthesisUtterance(text); u.voice = voice.list.find(v => v.name === voice.name) ?? voice.list[0]; u.lang = u.voice.lang; u.rate = voice.rate; let started = false;
  u.onstart = () => { started = true; audio.duck(true); }; u.onend = () => setTimeout(fin, 260); u.onerror = e => { if (e.error !== 'interrupted' && e.error !== 'canceled') { clearTimeout(voice.timer); voice.timer = setTimeout(fin, started ? 300 : est); } };
  setTimeout(() => id === voice.id && synth.speak(u), 40); voice.timer = setTimeout(() => { synth.cancel(); fin(); }, est * 2.4 + 5000);
}
export function stopSpeak() { voice.id++; clearTimeout(voice.timer); synth?.cancel(); audio.duck(false); }
