import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { api, GAME_INFO, TIER_NAME, CAT_COLOR, CAT_TEXT, mins } from "./data.js";
import { ENGINES, Stats, diagnostic } from "./engines.js";
import { Btn, CountUp, Confetti } from "./ui.jsx";
import { sfx } from "./sfx.js";

const hudProxy = (set) => ({ set textContent(v) { set(v); } });

function Countdown({ onDone, color }) {
  const [n, setN] = useState(3);
  useEffect(() => {
    sfx.tick();
    if (n === 0) { sfx.win(); const t = setTimeout(onDone, 450); return () => clearTimeout(t); }
    const t = setTimeout(() => { setN(n - 1); sfx.tick(); }, 800);
    return () => clearTimeout(t);
  }, [n]);
  return (
    <div className="stage center-stage">
      <AnimatePresence mode="wait">
        <motion.div key={n} className="count" style={{ color }} initial={{ scale: 0.3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 1.6, opacity: 0 }} transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}>
          {n === 0 ? "Go!" : n}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

/* ------------------------------------------------------------ Assessment */
export function Assess({ go, reload }) {
  const [phase, setPhase] = useState("count");
  const [hud, setHud] = useState("");
  const [res, setRes] = useState(null);
  const stageRef = useRef(null);
  const abort = useRef(false);

  useEffect(() => () => { abort.current = true; }, []);
  useEffect(() => {
    if (phase !== "run") return;
    (async () => {
      const ev = await diagnostic(stageRef.current, hudProxy(setHud), () => abort.current);
      if (abort.current) return;
      const d = await api.post("/api/diagnostic", ev.join("\n"));
      await reload();
      setRes(d); setPhase("done"); sfx.win();
    })();
  }, [phase]);

  if (phase === "done") return <AssessResult d={res} go={go} />;
  return (
    <div className="page">
      <h1 className="h-sm">Assessment</h1>
      <div className="hud"><span className="hud-text num">{hud || "Get ready"}</span><span className="grow" /><Btn variant="ghost" color="var(--ink)" onClick={() => go("test")}>End</Btn></div>
      {phase === "count" ? <Countdown color="var(--blue)" onDone={() => setPhase("run")} /> : <div ref={stageRef} className="stage" style={{ "--g": "#0072B2" }} />}
    </div>
  );
}

function AssessResult({ d, go }) {
  const parts = [
    ["Reaction consistency", d.consistency, "#0072B2", `Average ${d.meanRt} ms, variation ${(d.cv * 100).toFixed(0)}%`],
    ["Impulse control", d.impulse, "#E69F00", "Taps on red squares or before the signal"],
    ["Sustained vigilance", d.vigilance, "#009E73", "Missed or slow noticing of the ring change"],
  ];
  const msg = d.category === "High" ? "Your attention looked fragmented today, so you start with brief, low-distraction exercises." : d.category === "Moderate" ? "Your attention was partly steady, so you start at a medium tier." : "Your attention held steady, so you start at the top tier.";
  return (
    <motion.div className="page" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}>
      <Confetti run />
      <h1>Your attention severity</h1>
      <div className="verdict">
        <div className="score" style={{ color: CAT_TEXT[d.category] }}><CountUp to={d.score} /></div>
        <div><div className="cat" style={{ color: CAT_TEXT[d.category] }}>{d.category} attention difficulty</div><p className="muted">Scored 0 to 100. Lower means steadier focus.</p></div>
      </div>
      <div className="scale"><motion.b initial={{ left: "0%" }} animate={{ left: `${Math.min(99, d.score)}%` }} transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }} /></div>
      <div className="scale-labels"><span>Mild</span><span>Moderate</span><span>High</span></div>
      <div className="parts">
        {parts.map(([label, v, c, note], i) => (
          <div className="part" key={label} title={note}>
            <span>{label}</span>
            <div className="bar"><motion.i style={{ background: c }} initial={{ width: 0 }} animate={{ width: `${v}%` }} transition={{ delay: 0.2 + i * 0.15, duration: 0.9, ease: [0.16, 1, 0.3, 1] }} /></div>
            <span className="num">{v.toFixed(0)}</span>
            <small className="note">{note}</small>
          </div>
        ))}
      </div>
      <div className="plan" style={{ "--c": CAT_COLOR[d.category] }}>
        <h2>Your starting plan</h2>
        <p>{msg} Games begin at tier {d.tier} ({TIER_NAME[d.tier].toLowerCase()}), in sessions of about {mins(d.sessionSeconds)}. You move up only when accuracy and steadiness hold.</p>
        <div className="actions"><Btn color="var(--blue)" onClick={() => go("train")}>Start training</Btn><Btn variant="outline" color="var(--ink)" onClick={() => go("progress")}>See progress</Btn></div>
      </div>
      <p className="notice">This is an educational attention check, not a clinical diagnosis. Tiredness, stress and slow devices all affect the result.</p>
    </motion.div>
  );
}

/* ------------------------------------------------------------------ Game */
export function GameRun({ game, go, reload }) {
  const info = GAME_INFO[game];
  const [cfg, setCfg] = useState(null);
  const [phase, setPhase] = useState("count");
  const [hud, setHud] = useState("");
  const [live, setLive] = useState({ left: 1, combo: 0, acc: 100 });
  const [res, setRes] = useState(null);
  const stageRef = useRef(null);
  const stats = useRef(new Stats());
  const killed = useRef(false);

  useEffect(() => { api.get("/api/progress").then(setCfg); return () => { killed.current = true; }; }, []);

  useEffect(() => {
    if (phase !== "play" || !cfg) return;
    const secs = cfg.sessionSeconds, params = cfg.params[game], tier = cfg.tiers[game];
    const s = stats.current; s.lastErr = performance.now();
    const t0 = performance.now();
    let over = false, stop = () => {}, iv;
    const finish = async (early) => {
      if (over) return; over = true; clearInterval(iv); stop(); s.end();
      if (killed.current) return;
      if (early && s.total < 3) { go("train"); return; }
      const body = `game=${game}\ntier=${tier}\nduration=${Math.round((performance.now() - t0) / 1000)}\ncorrect=${s.correct}\ntotal=${s.total}\nstreak=${s.best.toFixed(1)}\nrts=${s.rts.map(Math.round).join(",")}`;
      const r = await api.post("/api/session", body);
      await reload();
      setRes({ ...r, combo: s.bestCombo }); setPhase("done");
      r.tierAfter > r.tierBefore ? sfx.win() : sfx.tick();
    };
    quit.current = () => finish(true);
    stop = ENGINES[game]({ stage: stageRef.current, hud: hudProxy(setHud), params, stats: s, alive: () => !over && !killed.current });
    iv = setInterval(() => {
      const left = Math.max(0, secs - (performance.now() - t0) / 1000);
      setLive({ left: left / secs, combo: s.combo, acc: s.total ? Math.round((100 * s.correct) / s.total) : 100 });
      if (left <= 0) finish(false);
    }, 150);
    return () => { over = true; clearInterval(iv); stop(); };
  }, [phase, cfg]);
  const quit = useRef(() => {});

  if (!cfg) return <div className="page"><p className="muted">Loading</p></div>;
  if (phase === "done") return <SessionResult game={game} r={res} go={go} again={() => { stats.current = new Stats(); setPhase("count"); setRes(null); api.get("/api/progress").then(setCfg); }} />;
  return (
    <div className="page" style={{ "--g": info.color, "--g-deep": info.deep, "--g-soft": info.soft }}>
      <h1 className="h-sm">{info.name} <span className="tag" style={{ background: info.soft, color: info.deep }}>Tier {cfg.tiers[game]}</span></h1>
      <div className="hud">
        <span className="hud-text num">{hud || "Get ready"}</span>
        <motion.span key={live.combo} className="pill" style={{ background: info.color, color: info.on }} initial={{ scale: live.combo ? 1.35 : 1 }} animate={{ scale: 1 }}>Combo ×{live.combo}</motion.span>
        <span className="pill soft num">{live.acc}% accurate</span>
        <span className="grow" />
        <Btn variant="ghost" color="var(--ink)" onClick={() => (phase === "count" ? go("train") : quit.current())}>End</Btn>
      </div>
      <div className="timer" aria-hidden="true"><i style={{ transform: `scaleX(${phase === "play" ? live.left : 1})`, background: info.color }} /></div>
      {phase === "count" ? <Countdown color={info.color} onDone={() => setPhase("play")} /> : <div ref={stageRef} className={`stage s-${game}`} />}
    </div>
  );
}

function SessionResult({ game, r, go, again }) {
  const info = GAME_INFO[game];
  const up = r.tierAfter > r.tierBefore, down = r.tierAfter < r.tierBefore;
  const msg = up ? `You held accuracy and steadiness, so ${info.name} moves up to tier ${r.tierAfter}.` : down ? `That one was tough. ${info.name} steps back to tier ${r.tierAfter} so you can rebuild.` : `Staying at tier ${r.tierAfter}. Reach 85% accuracy with steady timing to move up.`;
  return (
    <motion.div className="page" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} style={{ "--g": info.color }}>
      <Confetti run={up || r.focus >= 80} />
      <h1>{info.name}</h1>
      <div className="results">
        <div style={{ background: info.color, color: info.on }}><dt>Focus score</dt><dd><CountUp to={r.focus} /></dd></div>
        <div><dt>Accuracy</dt><dd><CountUp to={r.accuracy} suffix="%" /></dd></div>
        <div><dt>Longest unbroken focus</dt><dd><CountUp to={r.streak} suffix=" s" /></dd></div>
        <div><dt>Best combo</dt><dd><CountUp to={r.combo} /></dd></div>
        {r.meanRt ? <div><dt>Average response</dt><dd><CountUp to={r.meanRt} suffix=" ms" /></dd></div> : null}
      </div>
      <motion.p className={`banner ${up ? "up" : down ? "down" : ""}`} initial={{ scale: 0.96 }} animate={{ scale: 1 }}>{msg}</motion.p>
      <div className="actions">
        <Btn color={info.color} on={info.on} onClick={again}>Play again</Btn>
        <Btn variant="outline" color="var(--ink)" onClick={() => go("train")}>Other games</Btn>
        <Btn variant="outline" color="var(--ink)" onClick={() => go("progress")}>Progress</Btn>
      </div>
    </motion.div>
  );
}
