// Assessment tasks and the four training games (imperative engines mounted by React components).
// They only collect raw responses; the C++ server turns them into scores, tiers and difficulty.
import { sfx } from "./sfx.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const PAD_COLORS = ["#0072B2", "#E69F00", "#009E73", "#CC79A7", "#56B4E9", "#D55E00", "#F0E442", "#7a8aa8", "#2c3e75"];

export class Stats {
  constructor() { this.correct = 0; this.total = 0; this.rts = []; this.lastErr = performance.now(); this.best = 0; this.combo = 0; this.bestCombo = 0; }
  ok(rt) { this.correct++; this.total++; this.combo++; this.bestCombo = Math.max(this.bestCombo, this.combo); if (rt > 0) this.rts.push(rt); sfx.good(this.combo); }
  err() { this.total++; this.combo = 0; this.mark(); sfx.bad(); }
  mark() { const n = performance.now(); this.best = Math.max(this.best, (n - this.lastErr) / 1000); this.lastErr = n; }
  end() { this.mark(); }
}

function onPress(stage, fn) {
  const h = (e) => {
    if (e.type === "keydown") { if (e.code !== "Space" || e.repeat) return; e.preventDefault(); }
    fn(performance.now());
  };
  stage.addEventListener("pointerdown", h);
  document.addEventListener("keydown", h);
  return () => { stage.removeEventListener("pointerdown", h); document.removeEventListener("keydown", h); };
}
function flash(stage, ok) {
  stage.classList.remove("flash-ok", "flash-bad");
  void stage.offsetWidth;
  stage.classList.add(ok ? "flash-ok" : "flash-bad");
  setTimeout(() => stage.classList.remove("flash-ok", "flash-bad"), 280);
}

/* ------------------------------------------------------------- assessment */
export async function diagnostic(stage, hud, aborted) {
  const ev = [];
  const fb = (ok) => { flash(stage, ok); ok ? sfx.good(2) : sfx.bad(); };
  stage.innerHTML = `<div class="shape wait" id="sh"></div><div class="prompt" id="pr" aria-live="polite"></div>`;
  const sh = stage.querySelector("#sh"), pr = stage.querySelector("#pr");
  let state = "idle", pressedAt = null, earlyThisTrial = false;
  const unbind = onPress(stage, (t) => {
    if (state === "wait") { if (!earlyThisTrial) { ev.push("EARLY"); earlyThisTrial = true; fb(false); } }
    else if (state === "shown" && pressedAt === null) pressedAt = t;
  });

  let seq;
  do { seq = shuffle([...Array(10).fill("go"), ...Array(4).fill("nogo")]); } while (seq[0] !== "go" || seq[1] !== "go");
  for (let i = 0; i < seq.length; i++) {
    if (aborted()) return unbind(), ev;
    hud.textContent = `Part 1 of 2 · ${i + 1}/${seq.length}`;
    sh.className = "shape wait";
    pr.textContent = "Wait for the signal";
    state = "wait"; earlyThisTrial = false; pressedAt = null;
    await sleep(rand(900, 2200));
    if (aborted()) return unbind(), ev;
    state = "shown";
    sh.className = "shape" + (seq[i] === "nogo" ? " nogo" : "");
    pr.textContent = seq[i] === "go" ? "Tap now" : "Do not tap";
    const t0 = performance.now();
    while (performance.now() - t0 < 1000 && pressedAt === null) await sleep(8);
    state = "idle";
    if (seq[i] === "go") {
      if (pressedAt !== null) { ev.push("GO " + Math.round(pressedAt - t0)); fb(true); } else ev.push("GOMISS");
    } else if (pressedAt !== null) { ev.push("NOGO_ERR"); fb(false); } else { ev.push("NOGO_OK"); sfx.tick(); }
    sh.className = "shape wait"; pr.textContent = "";
    await sleep(350);
  }

  stage.innerHTML = `<div class="big">Part 2: watch the ring.<br><span class="muted" style="font-weight:500;font-size:1.1rem">Tap when it briefly thins out.</span></div>`;
  hud.textContent = "Part 2 of 2";
  await sleep(2800);
  if (aborted()) return unbind(), ev;
  stage.innerHTML = `<div class="ring" id="ring"></div><div class="prompt">Keep watching</div>`;
  const ring = stage.querySelector("#ring");
  let cur = null;
  unbind();
  const unbind2 = onPress(stage, (t) => {
    if (cur && !cur.resp && t - cur.start < 1500) { cur.resp = true; ev.push("VHIT " + Math.round(t - cur.start)); fb(true); }
    else if (!cur) ev.push("EARLY");
  });
  const total = 40000, t0 = performance.now();
  const times = [];
  let t = rand(4000, 6500);
  while (t < total - 3000 && times.length < 5) { times.push(t); t += rand(5500, 8000); }
  const left = () => { hud.textContent = `Part 2 of 2 · ${Math.max(0, Math.round((total - (performance.now() - t0)) / 1000))}s left`; };
  for (const at of times) {
    while (performance.now() - t0 < at) { if (aborted()) return unbind2(), ev; left(); await sleep(100); }
    cur = { start: performance.now(), resp: false };
    ring.classList.add("dim");
    await sleep(800);
    ring.classList.remove("dim");
    await sleep(700);
    if (!cur.resp) ev.push("VMISS");
    cur = null;
  }
  while (performance.now() - t0 < total) { if (aborted()) return unbind2(), ev; left(); await sleep(100); }
  unbind2();
  return ev;
}

/* -------------------------------------------------------- 1. Visual Tracking */
export function tracking({ stage, hud, params, stats, alive }) {
  const cv = document.createElement("canvas");
  stage.innerHTML = "";
  stage.appendChild(cv);
  const pr = document.createElement("div"); pr.className = "prompt"; pr.setAttribute("aria-live", "polite"); stage.appendChild(pr);
  const ctx = cv.getContext("2d");
  let W = 0, H = 0;
  const resize = () => { const dpr = window.devicePixelRatio || 1; W = stage.clientWidth; H = stage.clientHeight; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
  resize(); window.addEventListener("resize", resize);
  const R = 18;
  let balls = [], phase = "show", phaseAt = 0, picks = 0, lastPick = 0, round = 0, raf = 0, last = performance.now();
  const css = (v) => getComputedStyle(stage).getPropertyValue(v).trim();
  const DOTS = ["#2c3e75"]; // identical dots: colour must never give the targets away
  function newRound() {
    round++; picks = 0; hud.textContent = `Round ${round}`;
    balls = [];
    for (let i = 0; i < params.balls; i++) {
      let x, y, ok;
      do { x = rand(R + 6, W - R - 6); y = rand(R + 6, H - R - 6); ok = balls.every((b) => Math.hypot(b.x - x, b.y - y) > R * 2.4); } while (!ok);
      const a = rand(0, Math.PI * 2);
      balls.push({ x, y, vx: Math.cos(a) * params.speed, vy: Math.sin(a) * params.speed, t: i < params.targets, picked: false });
    }
    phase = "show"; phaseAt = performance.now(); pr.textContent = `Remember the ${params.targets} glowing dots`;
  }
  function frame(now) {
    if (!alive()) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (phase === "show" && now - phaseAt > 1800) { phase = "track"; phaseAt = now; pr.textContent = "Keep your eyes on them"; }
    else if (phase === "track") {
      for (const b of balls) {
        b.x += b.vx * dt; b.y += b.vy * dt;
        if (b.x < R || b.x > W - R) { b.vx *= -1; b.x = Math.max(R, Math.min(W - R, b.x)); }
        if (b.y < R || b.y > H - R) { b.vy *= -1; b.y = Math.max(R, Math.min(H - R, b.y)); }
      }
      if (now - phaseAt > params.trackSec * 1000) { phase = "pick"; phaseAt = now; lastPick = now; pr.textContent = `Click the ${params.targets} dots you followed`; }
    } else if (phase === "reveal" && now - phaseAt > 1100) newRound();
    ctx.clearRect(0, 0, W, H);
    const acc = css("--g") || "#0072B2";
    const pulse = 1 + Math.sin(now / 160) * 0.12;
    balls.forEach((b, i) => {
      let fill = DOTS[i % DOTS.length], r = R;
      if (phase === "show" && b.t) { fill = acc; r = R * pulse; ctx.shadowColor = acc; ctx.shadowBlur = 18; }
      if (phase === "reveal") { if (b.t) fill = "#009E73"; else if (b.picked) fill = "#D55E00"; }
      ctx.beginPath(); ctx.arc(b.x, b.y, r, 0, 7);
      ctx.fillStyle = fill; ctx.globalAlpha = phase === "show" && !b.t ? 0.5 : 1; ctx.fill(); ctx.globalAlpha = 1; ctx.shadowBlur = 0;
      if (phase === "pick" && b.picked) { ctx.lineWidth = 5; ctx.strokeStyle = acc; ctx.stroke(); }
      if (phase === "reveal" && b.t && !b.picked) { ctx.lineWidth = 4; ctx.strokeStyle = "#0f1c33"; ctx.stroke(); }
    });
    raf = requestAnimationFrame(frame);
  }
  const down = (e) => {
    if (phase !== "pick") return;
    const rc = cv.getBoundingClientRect(), x = e.clientX - rc.left, y = e.clientY - rc.top;
    let best = null, bd = R + 16;
    for (const b of balls) { const d = Math.hypot(b.x - x, b.y - y); if (d < bd && !b.picked) { bd = d; best = b; } }
    if (!best) return;
    best.picked = true; picks++;
    const now = performance.now();
    if (best.t) stats.ok(now - lastPick); else stats.err();
    lastPick = now;
    if (picks >= params.targets) { phase = "reveal"; phaseAt = now; pr.textContent = "Green dots were the targets"; }
  };
  cv.addEventListener("pointerdown", down);
  newRound(); raf = requestAnimationFrame(frame);
  return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", resize); };
}

/* ------------------------------------------ 2. Selective Attention Filtering */
export function filter({ stage, hud, params, stats, alive }) {
  let timer = 0, round = 0, roundAt = 0, done = false;
  const n = params.side;
  function newRound() {
    if (!alive() || done) return;
    round++; hud.textContent = `Round ${round}`;
    const cells = [];
    const tIdx = Math.floor(Math.random() * n * n);
    for (let i = 0; i < n * n; i++) {
      let col, shape;
      if (i === tIdx) { col = "orange"; shape = "sq"; }
      else { const k = pick([["blue", "sq"], ["blue", "c"], ["orange", "c"]]); col = k[0]; shape = k[1]; }
      const flick = i !== tIdx && Math.random() < params.noise;
      const fl = flick ? ` flick" style="--fl:${rand(0.5, 1.4).toFixed(2)}s;animation-delay:${rand(0, 1).toFixed(2)}s` : "";
      cells.push(`<button class="cell${fl}" data-t="${i === tIdx ? 1 : 0}" aria-label="${col} ${shape === "sq" ? "square" : "circle"}"><span class="${shape} ${col}"></span></button>`);
    }
    const size = Math.min(stage.clientHeight - 60, stage.clientWidth - 40, n * 78);
    stage.innerHTML = `<div class="grid" style="grid-template-columns:repeat(${n},1fr);width:${size}px;height:${size}px;margin:auto">${cells.join("")}</div><div class="prompt">Find the orange square</div>`;
    roundAt = performance.now();
    clearTimeout(timer);
    timer = setTimeout(() => { if (alive()) { stats.err(); flash(stage, false); newRound(); } }, 12000);
  }
  const click = (e) => {
    const c = e.target.closest(".cell");
    if (!c) return;
    const ok = c.dataset.t === "1";
    if (ok) stats.ok(performance.now() - roundAt); else stats.err();
    flash(stage, ok);
    newRound();
  };
  stage.addEventListener("click", click);
  newRound();
  return () => { done = true; clearTimeout(timer); stage.removeEventListener("click", click); };
}

/* ------------------------------------------------------- 3. Pattern Recall */
export function recall({ stage, hud, params, stats, alive }) {
  const n = params.side;
  let L = params.start, seq = [], idx = 0, input = false, done = false, tapAt = 0, resolveRound = null;
  stage.innerHTML = `<div class="pads" style="grid-template-columns:repeat(${n},1fr)">${Array.from({ length: n * n }, (_, i) => `<button class="pad" style="--pc:${PAD_COLORS[i]}" data-i="${i}" aria-label="Pad ${i + 1}"></button>`).join("")}</div><div class="prompt" id="pr" aria-live="polite"></div>`;
  const pads = [...stage.querySelectorAll(".pad")], pr = stage.querySelector("#pr");
  const lit = async (i, cls, ms) => { pads[i].classList.add(cls); if (cls === "lit") sfx.pad(i); await sleep(ms); pads[i].classList.remove(cls); };
  async function play() {
    while (alive() && !done) {
      hud.textContent = `Length ${L}`;
      seq = Array.from({ length: L }, () => Math.floor(Math.random() * n * n));
      input = false; pr.textContent = "Watch the pattern";
      await sleep(700);
      for (const i of seq) { if (!alive() || done) return; await lit(i, "lit", params.showMs); await sleep(220); }
      idx = 0; input = true; tapAt = performance.now(); pr.textContent = "Your turn";
      await new Promise((res) => { resolveRound = res; });
      input = false;
      await sleep(700);
    }
  }
  const click = (e) => {
    const p = e.target.closest(".pad");
    if (!p || !input) return;
    const i = +p.dataset.i, now = performance.now();
    if (i === seq[idx]) {
      stats.ok(now - tapAt); tapAt = now; idx++;
      lit(i, "lit", 180);
      if (idx >= seq.length) { L = Math.min(9, L + 1); pr.textContent = "Nice"; resolveRound && resolveRound(); }
    } else {
      stats.err(); lit(i, "bad", 380); L = Math.max(params.start - 1, L - 1); pr.textContent = "Not quite. New pattern next.";
      resolveRound && resolveRound();
    }
  };
  stage.addEventListener("click", click);
  play();
  return () => { done = true; stage.removeEventListener("click", click); resolveRound && resolveRound(); };
}

/* ----------------------------------------------- 4. Timed Impulse Control */
export function impulse({ stage, hud, params, stats, alive }) {
  stage.innerHTML = `<div class="shape wait" id="sh"></div><div class="prompt">Tap for green circles. Hold back for red squares.</div>`;
  const sh = stage.querySelector("#sh");
  let state = "blank", pressedAt = null, quietUntil = 0, done = false, n = 0;
  const unbind = onPress(stage, (t) => {
    if (state === "shown") { if (pressedAt === null) pressedAt = t; }
    else if (t > quietUntil) { stats.err(); flash(stage, false); quietUntil = t + 400; }
  });
  (async () => {
    while (alive() && !done) {
      await sleep(Math.max(150, params.isi - params.stimMs) + rand(0, 350));
      if (!alive() || done) return;
      const isGo = Math.random() >= params.nogo;
      state = "shown"; pressedAt = null; n++; hud.textContent = `Trial ${n}`;
      sh.className = "shape" + (isGo ? "" : " nogo");
      const t0 = performance.now();
      while (performance.now() - t0 < params.stimMs && pressedAt === null) await sleep(6);
      state = "blank"; quietUntil = performance.now() + 250;
      if (isGo) { if (pressedAt !== null) { stats.ok(pressedAt - t0); flash(stage, true); } else { stats.err(); flash(stage, false); } }
      else if (pressedAt !== null) { stats.err(); flash(stage, false); } else stats.ok(0);
      sh.className = "shape wait";
    }
  })();
  return () => { done = true; unbind(); };
}

export const ENGINES = { tracking, filter, recall, impulse };
