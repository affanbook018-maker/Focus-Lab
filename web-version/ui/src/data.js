// Colours follow the Okabe-Ito colour-blind-safe set. Shapes and labels always back colour up.
export const GAME_ORDER = ["tracking", "filter", "recall", "impulse"];
export const GAME_INFO = {
  tracking: { name: "Visual Tracking", blurb: "Follow the glowing dots as they drift among identical ones, then pick them out.", skill: "Sustained attention", color: "#0072B2", deep: "#005a8e", soft: "#dcecf7", on: "#ffffff" },
  filter: { name: "Selective Attention", blurb: "Find the one orange square while other shapes flicker around it.", skill: "Distraction filtering", color: "#E69F00", deep: "#9a6700", soft: "#fbefd2", on: "#0f1c33" },
  recall: { name: "Pattern Recall", blurb: "Watch pads light up and sing, then repeat the sequence in order.", skill: "Working memory", color: "#CC79A7", deep: "#a4457a", soft: "#f6e3ee", on: "#0f1c33" },
  impulse: { name: "Impulse Control", blurb: "Tap green circles fast. Hold back completely for red squares.", skill: "Response inhibition", color: "#009E73", deep: "#007a58", soft: "#d3efe6", on: "#0f1c33" },
};
export const TIER_NAME = ["", "Gentle start", "Steady", "Demanding"];
export const CAT_COLOR = { Mild: "#009E73", Moderate: "#E69F00", High: "#D55E00" };
export const CAT_TEXT = { Mild: "#007a58", Moderate: "#8a5d00", High: "#b04a00" };

export const fmtDate = (ts) => new Date(ts * 1000).toLocaleDateString(undefined, { month: "short", day: "numeric" });
// Exact moment, in the user's own time zone, e.g. "12 Dec 2026, 05:26:20 pm"
export const fmtDateTime = (ts) => new Date(ts * 1000).toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" });
export const mins = (sec) => (sec >= 120 ? Math.round(sec / 60) + " min" : sec + " sec");

const unpack = async (r) => {
  const d = await r.json();
  if (r.status === 401 && d.error === "auth") window.dispatchEvent(new Event("fl-auth-lost"));
  return d;
};
const OFFLINE = "Can't reach the Focus Lab program. Make sure start.bat is running, then try again.";
const guard = (req) => req.then(unpack).catch(() => ({ error: OFFLINE, offline: true }));
export const api = {
  get: (p) => guard(fetch(p, { cache: "no-store" })),
  post: (p, body = "") => guard(fetch(p, { method: "POST", body })),
};
