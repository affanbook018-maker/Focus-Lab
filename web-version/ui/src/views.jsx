import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { api, GAME_INFO, GAME_ORDER, CAT_COLOR, CAT_TEXT, fmtDate, fmtDateTime, mins } from "./data.js";
import { Btn, Tier, CountUp, GameArt } from "./ui.jsx";
import { sfx } from "./sfx.js";
import { PlanCard } from "./plan.jsx";

const Disclaimer = () => <p className="notice">This is an educational attention check, not a clinical diagnosis. Tiredness, stress and slow devices all affect the result.</p>;

function GameTile({ g, tier, secs, go, i }) {
  const info = GAME_INFO[g];
  return (
    <motion.article className="tile" style={{ "--g": info.color, "--on": info.on, "--soft": info.soft }} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.07, duration: 0.5, ease: [0.16, 1, 0.3, 1] }} whileHover={{ y: -4 }} onMouseEnter={() => sfx.hover()}>
      <div className="tile-art"><GameArt game={g} /></div>
      <div className="tile-body">
        <h3>{info.name}</h3>
        <p>{info.blurb}</p>
        <Tier t={tier} color="currentColor" />
        <Btn color="#fff" on="#0f1c33" onClick={() => go("play/" + g)} aria-label={`Play ${info.name}`}>Play · {mins(secs)}</Btn>
      </div>
    </motion.article>
  );
}

export function Home({ data, go }) {
  if (!data.hasDiagnostic) return <Welcome go={go} />;
  const d = data.diagnostic;
  const today = data.sessions.filter((s) => new Date(s.ts * 1000).toDateString() === new Date().toDateString()).length;
  return (
    <div className="page">
      <div className="greet">
        <div>
          <h1>Today's focus plan</h1>
          <p className="lede">Your last assessment ({fmtDateTime(d.ts)}) came out <strong style={{ color: CAT_TEXT[d.category] }}>{d.category}</strong> ({d.score.toFixed(0)}/100). Sessions run about {mins(d.sessionSeconds)}.</p>
          {data.lastLogin ? <p className="muted">Last time you signed in: {fmtDateTime(data.lastLogin)}</p> : null}
        </div>
        <div className="today"><CountUp to={today} /><span>sessions today</span></div>
      </div>
      <PlanCard data={data} go={go} />
      <div className="tiles">{GAME_ORDER.map((g, i) => <GameTile key={g} g={g} i={i} tier={data.tiers[g]} secs={data.sessionSeconds} go={go} />)}</div>
      <div className="actions"><Btn variant="outline" color="var(--ink)" onClick={() => go("test")}>Retake the assessment</Btn><Btn variant="outline" color="var(--ink)" onClick={() => go("progress")}>See progress</Btn></div>
    </div>
  );
}

function Welcome({ go }) {
  const steps = [
    ["#0072B2", "#fff", "Tell us about your habits", "Nine quick questions on study, phone use and sleep. Answers stay on this computer."],
    ["#E69F00", "#0f1c33", "Take the assessment", "Two short tasks: tap on green, and watch a ring for a subtle change."],
    ["#009E73", "#0f1c33", "Get your plan and train", "A daily, weekly or monthly plan matched to your level. The four games adapt as you improve."],
  ];
  const [open, setOpen] = useState(0);
  return (
    <div className="page">
      <section className="hero">
        <div className="hero-copy">
          <h1>Find your focus baseline, then build on it.</h1>
          <p className="lede">A 75-second assessment measures how steady, controlled and watchful your attention is right now. Then four colourful games train it at exactly your level.</p>
          <div className="actions"><Btn color="var(--blue)" onClick={() => go("intake")}>Get started</Btn><Btn variant="outline" color="var(--ink)" onClick={() => go("train")}>Peek at the games</Btn></div>
        </div>
        <div className="hero-art" aria-hidden="true">
          {[["#0072B2", 120, 8, 6, 0], ["#E69F00", 80, 62, 14, 0.4], ["#009E73", 64, 20, 58, 0.8], ["#CC79A7", 96, 70, 52, 1.2], ["#56B4E9", 52, 44, 30, 0.2], ["#D55E00", 44, 4, 70, 1.0], ["#F0E442", 36, 86, 12, 0.6]].map(([c, s, x, y, d], i) => (
            <motion.span key={i} className="blob" style={{ background: c, width: s, height: s, left: x + "%", top: y + "%", borderRadius: i % 3 === 2 ? "22%" : "50%" }} animate={{ y: [0, -14, 0], rotate: i % 3 === 2 ? [0, 12, 0] : 0 }} transition={{ repeat: Infinity, duration: 4 + i * 0.4, delay: d, ease: "easeInOut" }} whileHover={{ scale: 1.25 }} onHoverStart={() => sfx.pad(i)} />
          ))}
        </div>
      </section>
      <ol className="steps">
        {steps.map(([c, on, t, d], i) => (
          <li key={t}>
            <button className={`step ${open === i ? "open" : ""}`} onClick={() => { setOpen(i); sfx.click(); }} onMouseEnter={() => setOpen(i)} aria-expanded={open === i}>
              <span className="badge" style={{ background: c, color: on }}>{i + 1}</span>
              <span><strong>{t}</strong><AnimatePresence initial={false}>{open === i && <motion.span className="step-d" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}>{d}</motion.span>}</AnimatePresence></span>
            </button>
          </li>
        ))}
      </ol>
      <Disclaimer />
    </div>
  );
}

export function Train({ data, go }) {
  if (!data.hasDiagnostic)
    return <div className="page"><h1>Train</h1><p className="lede">Games are tuned to your score, so take the short assessment first.</p><div className="actions"><Btn color="var(--blue)" onClick={() => go("test")}>Start the assessment</Btn></div></div>;
  return (
    <div className="page">
      <h1>Focus games</h1>
      <p className="lede">Each game moves up a tier only when you stay accurate and steady, and drops back if it gets too hard.</p>
      <div className="tiles">{GAME_ORDER.map((g, i) => <GameTile key={g} g={g} i={i} tier={data.tiers[g]} secs={data.sessionSeconds} go={go} />)}</div>
    </div>
  );
}

/* Practice tap on the assessment intro. */
function Practice() {
  const [s, setS] = useState("idle"); // idle | wait | go
  const [msg, setMsg] = useState("Try a practice tap");
  const t0 = useRef(0), to = useRef(0);
  useEffect(() => () => clearTimeout(to.current), []);
  const click = () => {
    if (s === "idle") { setS("wait"); setMsg("Wait for green..."); to.current = setTimeout(() => { setS("go"); t0.current = performance.now(); setMsg("Tap now!"); }, 900 + Math.random() * 1500); }
    else if (s === "wait") { clearTimeout(to.current); setS("idle"); setMsg("Too early! Tap to try again."); sfx.bad(); }
    else { const rt = Math.round(performance.now() - t0.current); setS("idle"); setMsg(`${rt} ms. Tap to go again.`); sfx.good(4); }
  };
  return (
    <motion.button className={`practice ${s}`} onClick={click} whileTap={{ scale: 0.96 }} whileHover={{ scale: 1.03 }}>
      <span className="dot" /> <span>{msg}</span>
    </motion.button>
  );
}

export function TestIntro({ go }) {
  return (
    <div className="page">
      <h1>Attention assessment</h1>
      <p className="lede">Find a quiet spot and close other tabs. It takes about 75 seconds. Click, tap or press the space bar.</p>
      <ol className="steps plain">
        <li><span className="badge" style={{ background: "#0072B2", color: "#fff" }}>1</span><span><strong>Tap on green</strong><br /><span className="muted">A green circle means tap fast. A red square means do not tap. Wait for the signal.</span></span></li>
        <li><span className="badge" style={{ background: "#E69F00", color: "#0f1c33" }}>2</span><span><strong>Watch the ring</strong><br /><span className="muted">For 40 seconds a ring turns. Now and then it thins out for a moment. Tap when you notice.</span></span></li>
      </ol>
      <Practice />
      <div className="actions"><Btn color="var(--blue)" onClick={() => go("assess")}>Begin</Btn></div>
      <Disclaimer />
    </div>
  );
}

/* ---------------------------------------------------------------- Progress */
export function Progress({ data, go, reload }) {
  const [hide, setHide] = useState({});
  const [hover, setHover] = useState(null);
  const [confirm, setConfirm] = useState(false);
  if (!data.hasDiagnostic) return <div className="page"><h1>Progress</h1><p className="empty">Nothing here yet. <button className="link" onClick={() => go("test")}>Take the assessment</button> to begin.</p></div>;
  const all = data.sessions;
  const s = all.filter((x) => !hide[x.game]);
  const diags = data.diagnostics;
  const delta = diags[diags.length - 1].score - diags[0].score;
  const best = all.reduce((m, x) => Math.max(m, x.streak), 0);
  const avgAcc = all.length ? all.reduce((a, x) => a + x.accuracy, 0) / all.length : 0;
  const stats = [
    ["Sessions played", all.length, "", "#0072B2", "#fff"],
    ["Longest unbroken focus", best, " s", "#E69F00", "#0f1c33"],
    ["Average accuracy", avgAcc, "%", "#009E73", "#0f1c33"],
  ];
  return (
    <div className="page">
      <h1>Your progress</h1>
      <div className="results">
        {stats.map(([l, v, sx, c, on]) => <div key={l} style={{ background: c, color: on }}><dt>{l}</dt><dd><CountUp to={v} suffix={sx} /></dd></div>)}
        <div><dt>Severity score change</dt><dd>{diags.length > 1 ? (delta <= 0 ? "" : "+") + delta.toFixed(0) : "n/a"}</dd></div>
      </div>
      <h2 className="mt">Focus score per session</h2>
      <div className="chips" role="group" aria-label="Filter by game">
        {GAME_ORDER.map((g) => (
          <button key={g} className={`chip ${hide[g] ? "off" : ""}`} aria-pressed={!hide[g]} style={{ "--g": GAME_INFO[g].color }} onClick={() => { setHide({ ...hide, [g]: !hide[g] }); sfx.click(); }}>
            <i />{GAME_INFO[g].name}
          </button>
        ))}
      </div>
      {s.length ? <Chart sessions={s} hover={hover} setHover={setHover} /> : <p className="empty">Play a game and your sessions will chart here.</p>}
      <h2 className="mt">Assessments</h2>
      <table><thead><tr><th>Date and time</th><th>Severity score</th><th>Level</th></tr></thead><tbody>
        {diags.slice().reverse().map((d) => <tr key={d.ts}><td>{fmtDateTime(d.ts)}</td><td className="num">{d.score.toFixed(0)}</td><td><span className="dotl" style={{ background: CAT_COLOR[d.category] }} />{d.category}</td></tr>)}
      </tbody></table>
      {all.length ? <>
        <h2 className="mt">Recent sessions</h2>
        <table><thead><tr><th>Played at</th><th>Game</th><th>Tier</th><th>Accuracy</th><th>Focus</th><th>Streak</th></tr></thead><tbody>
          {all.slice().reverse().slice(0, 25).map((x, i) => <tr key={i}><td>{fmtDateTime(x.ts)}</td><td><span className="dotl" style={{ background: GAME_INFO[x.game]?.color }} />{GAME_INFO[x.game]?.name}</td><td className="num">{x.tier}{x.tierAfter !== x.tier ? ` → ${x.tierAfter}` : ""}</td><td className="num">{x.accuracy.toFixed(0)}%</td><td className="num">{x.focus.toFixed(0)}</td><td className="num">{x.streak.toFixed(0)} s</td></tr>)}
        </tbody></table></> : null}
      <Btn variant="outline" color="var(--vermil)" className="mt" onClick={() => setConfirm(true)}>Erase my data</Btn>
      <AnimatePresence>
        {confirm && (
          <motion.div className="scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setConfirm(false)}>
            <motion.div className="dialog" role="alertdialog" aria-labelledby="dlg" initial={{ scale: 0.92, y: 12 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95 }} onClick={(e) => e.stopPropagation()}>
              <h2 id="dlg">Erase everything?</h2>
              <p>Every assessment and session saved on this computer will be deleted. This cannot be undone.</p>
              <div className="actions"><Btn color="var(--vermil)" onClick={async () => { await api.post("/api/reset"); setConfirm(false); await reload(); go("home"); }}>Erase data</Btn><Btn variant="outline" color="var(--ink)" autoFocus onClick={() => setConfirm(false)}>Keep it</Btn></div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Chart({ sessions, hover, setHover }) {
  const W = 700, H = 230, pl = 34, pb = 26, pt = 14, pr = 12, n = sessions.length;
  const x = (i) => pl + (n === 1 ? (W - pl - pr) / 2 : (i * (W - pl - pr)) / (n - 1));
  const y = (v) => pt + (1 - v / 100) * (H - pt - pb);
  const h = hover != null && sessions[hover] ? sessions[hover] : null;
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Focus score across ${n} sessions`} onMouseLeave={() => setHover(null)}>
      {[0, 50, 100].map((v) => <g key={v}><line x1={pl} x2={W - pr} y1={y(v)} y2={y(v)} stroke="var(--line)" /><text x={pl - 8} y={y(v) + 4} textAnchor="end">{v}</text></g>)}
      {n > 1 && <polyline points={sessions.map((s, i) => `${x(i)},${y(s.focus)}`).join(" ")} fill="none" stroke="var(--ink)" strokeOpacity=".25" strokeWidth="2.5" strokeLinejoin="round" />}
      {sessions.map((s, i) => (
        <circle key={i} cx={x(i)} cy={y(s.focus)} r={hover === i ? 10 : 6.5} fill={GAME_INFO[s.game]?.color} stroke="#fff" strokeWidth="2" tabIndex={0} onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} aria-label={`${GAME_INFO[s.game]?.name}, focus ${s.focus.toFixed(0)}`} style={{ cursor: "pointer", transition: "r .15s" }} />
      ))}
      {h && <g transform={`translate(${Math.min(Math.max(x(hover), 104), W - 104)},${Math.max(y(h.focus) - 60, 18)})`}><rect x="-98" y="-14" width="196" height="48" rx="8" fill="#0f1c33" /><text x="0" y="4" textAnchor="middle" style={{ fill: "#fff" }}>{GAME_INFO[h.game]?.name} · focus {h.focus.toFixed(0)}</text><text x="0" y="24" textAnchor="middle" style={{ fill: "#b9c9e6" }}>{fmtDateTime(h.ts)}</text></g>}
      <text x={pl} y={H - 4}>Oldest</text><text x={W - pr} y={H - 4} textAnchor="end">Latest</text>
    </svg>
  );
}
