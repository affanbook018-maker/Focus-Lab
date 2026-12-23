// Tiny WebAudio sound effects. Off switch persisted in localStorage.
let ctx = null;
let on = true;
try { on = localStorage.getItem("fl-sound") !== "off"; } catch {}

function ac() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}
function tone(freq, dur = 0.12, type = "sine", vol = 0.06, when = 0) {
  if (!on) return;
  const c = ac();
  if (!c) return;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.value = freq;
  const t = c.currentTime + when;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination);
  o.start(t); o.stop(t + dur + 0.02);
}
const SCALE = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99];

export const sfx = {
  get enabled() { return on; },
  set(v) { on = v; try { localStorage.setItem("fl-sound", v ? "on" : "off"); } catch {} if (v) tone(660, 0.1); },
  click() { tone(520, 0.06, "triangle", 0.04); },
  hover() { tone(880, 0.03, "sine", 0.012); },
  good(combo = 0) { tone(523.25 * Math.pow(1.0595, Math.min(combo, 12)), 0.12, "triangle", 0.06); },
  bad() { tone(160, 0.22, "sawtooth", 0.05); },
  pad(i) { tone(SCALE[i % SCALE.length], 0.28, "sine", 0.08); },
  win() { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.22, "triangle", 0.07, i * 0.09)); },
  tick() { tone(700, 0.05, "square", 0.03); },
};
