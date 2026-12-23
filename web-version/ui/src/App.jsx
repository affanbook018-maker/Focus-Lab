import { useCallback, useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { api } from "./data.js";
import { Home, Train, TestIntro, Progress } from "./views.jsx";
import { Assess, GameRun } from "./run.jsx";
import { sfx } from "./sfx.js";
import { AuthView } from "./auth.jsx";
import { Intake, Plan } from "./plan.jsx";

const NAV = [
  ["home", "Today", "#0072B2", <path key="a" d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z" />],
  ["test", "Assessment", "#E69F00", <g key="a"><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="4" /></g>],
  ["plan", "My plan", "#56B4E9", <g key="a"><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M9 3v4M15 3v4" /></g>],
  ["train", "Train", "#009E73", <path key="a" d="M4 18h3V9H4zM10.5 18h3V5h-3zM17 18h3v-6h-3z" />],
  ["progress", "Progress", "#CC79A7", <g key="a"><path d="M3 17l5-6 4 3 8-9" /><path d="M3 21h18" /></g>],
];

function useRoute() {
  const read = () => (location.hash || "#home").slice(1);
  const [r, setR] = useState(read());
  useEffect(() => { const f = () => setR(read()); addEventListener("hashchange", f); return () => removeEventListener("hashchange", f); }, []);
  return [r, (to) => { location.hash = "#" + to; }];
}

export default function App() {
  const [route, go] = useRoute();
  const [data, setData] = useState(null);
  const [user, setUser] = useState(undefined); // undefined = checking, null = signed out
  const [sound, setSound] = useState(sfx.enabled);
  const reload = useCallback(async () => { const d = await api.get("/api/progress"); if (!d.error) setData(d); return d; }, []);
  const [offline, setOffline] = useState("");
  useEffect(() => { api.get("/api/me").then((r) => { setOffline(r.offline ? r.error : ""); setUser(r.user ?? null); }); }, []);
  useEffect(() => { const f = () => { setUser(null); setData(null); }; addEventListener("fl-auth-lost", f); return () => removeEventListener("fl-auth-lost", f); }, []);
  useEffect(() => { if (user) reload(); }, [route, user]);
  const logout = async () => { await api.post("/api/logout"); setUser(null); setData(null); location.hash = "#home"; };

  const [name, arg] = route.split("/");
  const section = ["assess", "play"].includes(name) ? (name === "assess" ? "test" : "train") : name;
  useEffect(() => { document.title = "Focus Lab" + (name === "home" ? "" : " · " + name); }, [name]);

  if (user === undefined) return <div className="boot" aria-busy="true" />;
  if (user === null) return <AuthView notice={offline} onAuth={(u) => { setUser(u); location.hash = "#home"; }} />;

  let view = null;
  if (data) {
    if (name === "intake") view = <Intake go={go} reload={reload} existing={data.profile} />;
    else if (name === "plan") view = <Plan data={data} go={go} />;
    else if (name === "test") view = <TestIntro go={go} />;
    else if (name === "assess") view = <Assess go={go} reload={reload} />;
    else if (name === "play" && arg) view = <GameRun key={arg} game={arg} go={go} reload={reload} />;
    else if (name === "train") view = <Train data={data} go={go} />;
    else if (name === "progress") view = <Progress data={data} go={go} reload={reload} />;
    else view = <Home data={data} go={go} />;
  }
  const focusMode = name === "assess" || name === "play";

  return (
    <div className={`shell ${focusMode ? "focus-mode" : ""}`}>
      <a className="skip" href="#main">Skip to content</a>
      <header className="rail">
        <button className="brand" onClick={() => go("home")} aria-label="Focus Lab home">
          <svg viewBox="0 0 32 32" width="34" height="34" aria-hidden="true"><circle cx="16" cy="16" r="15" fill="#0072B2" /><circle cx="16" cy="16" r="9" fill="#E69F00" /><circle cx="16" cy="16" r="4" fill="#fff" /></svg>
          <span>Focus Lab</span>
        </button>
        <nav aria-label="Primary">
          {NAV.map(([id, label, c, icon]) => (
            <motion.button key={id} className="navbtn" aria-current={section === id ? "page" : undefined} style={{ "--c": c }} onClick={() => { sfx.click(); go(id); }} onMouseEnter={() => sfx.hover()} whileHover={{ x: 3 }} whileTap={{ scale: 0.96 }}>
              <span className="navicon"><svg viewBox="0 0 24 24" aria-hidden="true">{icon}</svg></span>{label}
            </motion.button>
          ))}
        </nav>
        <div className="account">
          <span className="avatar" aria-hidden="true">{user[0].toUpperCase()}</span>
          <span className="who"><small>Signed in as</small><strong>{user}</strong></span>
          <button className="logout" onClick={() => { sfx.click(); logout(); }}>Log out</button>
        </div>
        <button className="sound" aria-pressed={sound} onClick={() => { sfx.set(!sound); setSound(!sound); }}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z" />{sound ? <path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" /> : <path d="M16 9l5 6M21 9l-5 6" />}</svg>
          Sound {sound ? "on" : "off"}
        </button>
        <p className="rail-note">Educational tool. Not a medical or psychological diagnosis.</p>
      </header>
      <main id="main" tabIndex={-1}>
        <AnimatePresence mode="wait">
          <motion.div key={route} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}>{view}</motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}
