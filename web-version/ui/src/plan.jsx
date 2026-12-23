import { useState } from "react";
import { motion } from "framer-motion";
import { api, GAME_INFO, CAT_COLOR, CAT_TEXT } from "./data.js";
import { Btn } from "./ui.jsx";
import { sfx } from "./sfx.js";
import { QUESTIONS, buildPlan, planStatus, PLAN_KIND, lifestyleRisk } from "./plan.js";

const LIK = ["Never", "Rarely", "Sometimes", "Often", "Almost constantly"];

export function Intake({ go, reload, existing }) {
  const [a, setA] = useState(existing || {});
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const left = QUESTIONS.filter((q) => a[q.k] == null).length;
  const submit = async () => {
    if (left) { setErr(`Please answer all questions (${left} left).`); sfx.bad(); return; }
    setBusy(true);
    const r = await api.post("/api/profile", QUESTIONS.map((q) => `${q.k}=${a[q.k]}`).join("\n"));
    setBusy(false);
    if (r.error) { setErr(r.error); return; }
    await reload();
    go("test");
  };
  return (
    <div className="page">
      <h1>About your habits</h1>
      <p className="lede">Nine quick questions about study, phone use and sleep. Your answers shape your plan and stay on this computer.</p>
      <ol className="qlist">
        {QUESTIONS.map((q, n) => {
          const opts = q.opts || LIK.map((l, i) => [i + 1, l]);
          return (
            <li key={q.k}>
              <fieldset>
                <legend><span className="qn">{n + 1}</span>{q.t}</legend>
                <div className="optrow">
                  {opts.map(([v, label]) => (
                    <button key={v} type="button" className={`opt ${a[q.k] === v ? "on" : ""}`} aria-pressed={a[q.k] === v} onClick={() => { sfx.click(); setErr(""); setA((p) => ({ ...p, [q.k]: v })); }}>{label}</button>
                  ))}
                </div>
              </fieldset>
            </li>
          );
        })}
      </ol>
      {err && <p className="err" role="alert">{err}</p>}
      <div className="actions"><Btn color="var(--blue)" disabled={busy} onClick={submit}>{existing ? "Save and view plan" : "Continue to the assessment"}</Btn></div>
      <p className="notice">Answers are self-reported and used only to tailor training. This is not a medical or psychological diagnosis.</p>
    </div>
  );
}

const Bar = ({ label, v, color }) => (
  <div className="wbar"><span>{label}</span><i><b style={{ width: Math.round(v) + "%", background: color }} /></i><em>{Math.round(v)}</em></div>
);

export function Plan({ data, go }) {
  const [sel, setSel] = useState(null);
  if (!data.profile || !data.hasDiagnostic)
    return (
      <div className="page"><h1>Your plan</h1>
        <p className="lede">Your plan is built from two things: your habits and your attention assessment. {!data.profile ? "Start with the habit questions." : "Now take the short assessment."}</p>
        <div className="actions"><Btn color="var(--blue)" onClick={() => go(!data.profile ? "intake" : "test")}>{!data.profile ? "Answer the questions" : "Start the assessment"}</Btn></div></div>
    );
  const plan = buildPlan(data.profile, data.diagnostic);
  const st = planStatus(plan, data.diagnostic, data.sessions);
  const kind = PLAN_KIND[plan.kind];
  const viewIdx = sel ?? st.cycle;
  const day = st.days[viewIdx];
  const isToday = viewIdx === st.cycle;
  const cells = plan.kind === "monthly" ? 28 : 7;
  return (
    <div className="page">
      <h1>Your {kind.label.toLowerCase()}</h1>
      <p className="lede">{kind.blurb}</p>
      <div className="results">
        <div style={{ background: CAT_COLOR[plan.level], color: "#0f1c33" }}><dt>Overall level (assessment + habits)</dt><dd>{plan.level}</dd></div>
        <div><dt>Assessment score</dt><dd className="num">{Math.round(data.diagnostic.score)}</dd></div>
        <div><dt>Habit risk score</dt><dd className="num">{Math.round(plan.life)}</dd></div>
        <div><dt>{plan.kind === "monthly" ? "Day" : "Round"}</dt><dd className="num">{plan.kind === "monthly" ? (st.over ? "28+" : st.dayIdx + 1) + " / 28" : st.round}</dd></div>
      </div>

      <h2 className="mt">{isToday ? "Today" : `Day ${viewIdx + 1}`}</h2>
      {day.rest ? <p className="notice">Rest day. No games. Go for a walk, sleep well and let the training settle.</p> : (
        <div className="todo">
          {day.items.map((it, i) => {
            const info = GAME_INFO[it.game];
            return (
              <motion.div key={i} className={`todoitem ${it.done ? "done" : ""}`} style={{ "--g": info.color }} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}>
                <span className="check" aria-hidden="true">{it.done ? "✓" : i + 1}</span>
                <span><strong>{info.name}</strong><small>{info.skill} · about {it.minutes} min · tier {data.tiers[it.game]}</small></span>
                {isToday && !it.done ? <Btn color={info.color} on={info.on} onClick={() => go("play/" + it.game)}>Play</Btn> : <em>{it.done ? "Done" : ""}</em>}
              </motion.div>
            );
          })}
        </div>
      )}

      <h2 className="mt">{plan.kind === "monthly" ? "Four-week calendar" : "This week"}</h2>
      <div className={`cal ${plan.kind === "monthly" ? "m" : ""}`} role="group" aria-label="Plan calendar">
        {Array.from({ length: cells }, (_, i) => {
          const d = st.days[i];
          const total = d.items.length;
          const state = d.rest ? "rest" : d.done >= total && total ? "done" : d.done ? "part" : i < st.cycle ? "missed" : "todo";
          return (
            <button key={i} className={`calcell cc-${state} ${i === st.cycle ? "cc-today" : ""} ${i === viewIdx ? "cc-sel" : ""}`} onClick={() => { sfx.click(); setSel(i); }} aria-label={`Day ${i + 1}: ${state}`}>
              <b>{i + 1}</b><small>{d.rest ? "rest" : `${d.done}/${total}`}</small>
            </button>
          );
        })}
      </div>
      <p className="muted">{plan.kind === "monthly" ? "Week 1 starts with one game a day, then adds one more game each week. Retake the assessment on day 28 to see how far you have come." : plan.kind === "weekly" ? "Repeat this week for 4 weeks, then retake the assessment." : "Repeat daily. Retake the assessment after a week to confirm your level."}</p>

      <h2 className="mt">What to work on</h2>
      <div className="wbars">
        {plan.order.map((g) => <Bar key={g} label={`${GAME_INFO[g].name} (${GAME_INFO[g].skill})`} v={plan.wk[g]} color={GAME_INFO[g].color} />)}
      </div>
      <p className="muted">The game at the top needs the most practice, so it appears most often. Difficulty tiers adjust by themselves as you improve.</p>

      <h2 className="mt">Habit tips for you</h2>
      <ul className="tips">{plan.tips.map((t) => <li key={t}>{t}</li>)}</ul>
      <div className="actions"><Btn variant="outline" color="var(--ink)" onClick={() => go("intake")}>Update my habit answers</Btn><Btn variant="outline" color="var(--ink)" onClick={() => go("test")}>Retake the assessment</Btn></div>
    </div>
  );
}

export function PlanCard({ data, go }) {
  if (!data.profile) return <div className="notice plancard"><span>Answer a few questions about your study and phone habits to get a personal plan.</span><Btn color="var(--blue)" onClick={() => go("intake")}>Answer questions</Btn></div>;
  const plan = buildPlan(data.profile, data.diagnostic);
  const st = planStatus(plan, data.diagnostic, data.sessions);
  const t = st.today;
  return (
    <div className="notice plancard">
      <span><strong>{PLAN_KIND[plan.kind].label}:</strong> {t.rest ? "rest day today." : `${t.done} of ${t.items.length} games done today.`}</span>
      <Btn color="var(--blue)" onClick={() => go("plan")}>Open my plan</Btn>
    </div>
  );
}
