// Plan engine: turns the lifestyle questionnaire + the attention assessment into a personal plan.
// Everything here runs in the browser from data stored on this computer. Nothing is sent anywhere.
import { GAME_ORDER } from "./data.js";

const c01 = (v) => Math.max(0, Math.min(1, v));

export const QUESTIONS = [
  { k: "study_hours", t: "How many hours do you study on a normal day?", opts: [[0, "None"], [1, "About 1"], [2, "About 2"], [4, "3 to 4"], [6, "5 to 6"], [8, "7 or more"]] },
  { k: "phone_hours", t: "How many hours a day are you on your phone (screen time)?", opts: [[1, "Under 2"], [2, "2 to 3"], [4, "4 to 5"], [6, "6 to 7"], [8, "8 or more"]] },
  { k: "pickups", t: "Roughly how many times do you pick up your phone in a day?", opts: [[20, "Under 30"], [50, "30 to 70"], [90, "70 to 110"], [130, "110 to 160"], [200, "160 or more"]] },
  { k: "social_hours", t: "How long do you spend on social media or short videos each day?", opts: [[0, "Almost none"], [1, "About 1 hour"], [2, "About 2 hours"], [3, "3 to 4 hours"], [5, "5 or more"]] },
  { k: "phone_study", t: "While studying, how often do you check your phone?", likert: ["Never", "Rarely", "Sometimes", "Often", "Almost constantly"] },
  { k: "notify", t: "How often do notifications pull you away from what you are doing?", likert: ["Never", "Rarely", "Sometimes", "Often", "Almost constantly"] },
  { k: "drift", t: "How often does your mind wander when you read or listen to a lecture?", likert: ["Never", "Rarely", "Sometimes", "Often", "Almost constantly"] },
  { k: "sleep_hours", t: "How many hours do you usually sleep at night?", opts: [[5, "5 or less"], [6, "About 6"], [7, "About 7"], [8, "About 8"], [9, "9 or more"]] },
  { k: "exercise", t: "On how many days a week do you exercise or walk for 20+ minutes?", opts: [[0, "None"], [1, "1 day"], [3, "2 to 3 days"], [5, "4 to 5 days"], [7, "Almost daily"]] },
];

const lik = (v) => c01((v - 1) / 4);

// 0..100, higher = more daily-life habits that work against attention.
export function lifestyleRisk(p) {
  const parts = [
    [20, c01(p.phone_hours / 8)],
    [10, c01((p.pickups - 20) / 130)],
    [10, c01(p.social_hours / 5)],
    [15, lik(p.phone_study)],
    [5, lik(p.notify)],
    [15, lik(p.drift)],
    [15, c01((7 - p.sleep_hours) / 3)],
    [5, c01((3 - p.exercise) / 3)],
  ];
  const w = parts.reduce((a, [x]) => a + x, 0);
  return (100 * parts.reduce((a, [x, v]) => a + x * v, 0)) / w;
}

// Per-game weakness (0..100). Higher = this skill needs more work.
function weakness(d, p) {
  const distract = (lik(p.phone_study) + lik(p.notify) + c01((p.pickups - 20) / 130)) / 3;
  const rested = (c01((7 - p.sleep_hours) / 3) + lik(p.drift)) / 2;
  return {
    tracking: 0.5 * d.consistency + 0.5 * d.vigilance,
    filter: 0.5 * d.vigilance + 0.5 * 100 * distract,
    recall: 0.5 * d.consistency + 0.5 * 100 * rested,
    impulse: d.impulse,
  };
}

export const PLAN_KIND = {
  daily: { label: "Daily routine", len: 7, blurb: "Your attention is in good shape, so a short routine every day keeps it that way." },
  weekly: { label: "Weekly plan", len: 7, blurb: "A 7-day schedule you repeat for 4 weeks, with a rest day to let the gains settle." },
  monthly: { label: "Monthly programme", len: 28, blurb: "A gradual 4-week build-up. You start light and add games each week so it never overwhelms you." },
};

export function buildPlan(profile, diag) {
  const life = lifestyleRisk(profile);
  const combined = 0.65 * diag.score + 0.35 * life;
  const level = combined < 33 ? "Mild" : combined < 66 ? "Moderate" : "High";
  const kind = level === "Mild" ? "daily" : level === "Moderate" ? "weekly" : "monthly";
  const wk = weakness(diag, profile);
  const order = [...GAME_ORDER].sort((a, b) => wk[b] - wk[a]);
  // heavy studiers get slightly shorter sessions so training does not eat into study time
  const base = kind === "daily" ? 5 : kind === "weekly" ? 6 : 4;
  const minutes = Math.max(3, base - (profile.study_hours >= 6 ? 1 : 0));
  const days = [];
  const item = (g) => ({ game: g, minutes });
  if (kind === "daily") {
    for (let i = 0; i < 7; i++) days.push({ rest: false, items: [order[0], order[1 + (i % 3)]].map(item) });
  } else if (kind === "weekly") {
    for (let i = 0; i < 7; i++) {
      if (i === 6) days.push({ rest: true, items: [] });
      else if (i === 5) days.push({ rest: false, items: order.map(item) });
      else {
        const rest = order.slice(1), r = i % 3;
        days.push({ rest: false, items: [order[0], ...rest.slice(r).concat(rest.slice(0, r))].slice(0, 2 + (i % 2)).map(item) });
      }
    }
  } else {
    for (let i = 0; i < 28; i++) {
      const wkn = Math.floor(i / 7), dow = i % 7;
      if (dow === 6) { days.push({ rest: true, items: [] }); continue; }
      const n = [1, 2, 3, 3][wkn];
      // always lead with the weakest game, then rotate the rest
      const lead = order[0], rest = order.slice(1);
      const picked = [lead, ...rest.slice(dow % 3).concat(rest.slice(0, dow % 3))].slice(0, n);
      days.push({ rest: false, items: picked.map(item) });
    }
  }
  const tips = [];
  if (profile.phone_study >= 4 || profile.notify >= 4) tips.push("Put your phone in another room (not just face down) while you study. Check it only at planned breaks.");
  if (profile.phone_hours >= 6 || profile.social_hours >= 3) tips.push("Set a daily app limit for social media and keep it off your home screen. Cut it by 30 minutes this week.");
  if (profile.sleep_hours <= 6) tips.push("Sleep is your biggest lever. Aim for 7 to 8 hours: attention drops sharply when you are short on sleep.");
  if (profile.drift >= 4) tips.push("Study in 25-minute blocks with a 5-minute break (Pomodoro) so your mind never has to hold focus for too long.");
  if (profile.exercise <= 1) tips.push("A 20-minute walk before studying improves focus. Try it on 3 days this week.");
  if (!tips.length) tips.push("Your habits look healthy. Keep your sleep and phone boundaries steady and the games will do the rest.");
  return { level, kind, combined, life, wk, order, days, tips, minutes, reassessDay: PLAN_KIND[kind].len };
}

const dayStart = (ms) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };

// Where are we in the plan today, and what has been done? Progress is read from saved sessions.
export function planStatus(plan, diag, sessions) {
  const start = dayStart(diag.ts * 1000);
  const dayIdx = Math.floor((dayStart(Date.now()) - start) / 86400000);
  const len = plan.days.length;
  const cycle = dayIdx % len; // daily and weekly plans repeat
  const over = plan.kind === "monthly" && dayIdx >= len;
  const doneOn = (i) => {
    const day = plan.days[i];
    const t0 = start + (plan.kind === "monthly" ? i : dayIdx - cycle + i) * 86400000;
    const played = new Set(sessions.filter((s) => s.ts * 1000 >= t0 && s.ts * 1000 < t0 + 86400000).map((s) => s.game));
    const items = day.items.map((it) => ({ ...it, done: played.has(it.game) }));
    return { ...day, items, done: items.filter((x) => x.done).length, dayStart: t0 };
  };
  const days = plan.days.map((_, i) => doneOn(i));
  return { dayIdx, cycle, over, days, today: days[cycle], round: Math.floor(dayIdx / len) + 1 };
}
