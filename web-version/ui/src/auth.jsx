import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { api } from "./data.js";
import { Btn } from "./ui.jsx";
import { sfx } from "./sfx.js";

function strength(pw) {
  let s = 0;
  if (pw.length >= 8) s++;
  if (pw.length >= 12) s++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++;
  if (/\d/.test(pw) || /[^A-Za-z0-9]/.test(pw)) s++;
  return s; // 0..4
}
const S_LABEL = ["Too short", "Weak", "Okay", "Good", "Strong"];
const S_COLOR = ["#cbd6ea", "#D55E00", "#E69F00", "#56B4E9", "#009E73"];

export function AuthView({ onAuth, notice = "" }) {
  const [mode, setMode] = useState("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [err, setErr] = useState(notice);
  const [busy, setBusy] = useState(false);
  const reg = mode === "register";
  const st = strength(password);

  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    if (reg && password !== confirm) { setErr("The two passwords do not match."); sfx.bad(); return; }
    setBusy(true);
    const r = await api.post(reg ? "/api/register" : "/api/login", `username=${username.trim()}\npassword=${password}`);
    setBusy(false);
    if (r.error) { setErr(r.error); sfx.bad(); return; }
    sfx.win();
    onAuth(r.user);
  };

  return (
    <div className="auth">
      <section className="auth-art" aria-hidden="true">
        <div className="auth-brand">
          <svg viewBox="0 0 32 32" width="44" height="44"><circle cx="16" cy="16" r="15" fill="#0072B2" /><circle cx="16" cy="16" r="9" fill="#E69F00" /><circle cx="16" cy="16" r="4" fill="#fff" /></svg>
          <span>Focus Lab</span>
        </div>
        <h2>Your focus, measured and rebuilt.</h2>
        <div className="auth-blobs">
          {[["#0072B2", 150, 6, 10], ["#E69F00", 96, 58, 4], ["#009E73", 80, 22, 64], ["#CC79A7", 120, 62, 52], ["#56B4E9", 60, 40, 36], ["#D55E00", 52, 80, 30]].map(([c, s, x, y], i) => (
            <motion.span key={i} style={{ background: c, width: s, height: s, left: x + "%", top: y + "%", borderRadius: i % 3 === 2 ? "24%" : "50%" }} animate={{ y: [0, -16, 0] }} transition={{ repeat: Infinity, duration: 4 + i * 0.5, ease: "easeInOut", delay: i * 0.3 }} whileHover={{ scale: 1.2 }} onHoverStart={() => sfx.pad(i)} />
          ))}
        </div>
      </section>
      <section className="auth-form">
        <div className="seg" role="tablist" aria-label="Account">
          {[["login", "Log in"], ["register", "Create account"]].map(([m, l]) => (
            <button key={m} role="tab" aria-selected={mode === m} className={mode === m ? "on" : ""} onClick={() => { setMode(m); setErr(""); sfx.click(); }}>{l}</button>
          ))}
        </div>
        <form onSubmit={submit} noValidate>
          <h1 className="h-md">{reg ? "Create your account" : "Welcome back"}</h1>
          <p className="muted">{reg ? "Your scores and progress are saved to your own profile on this computer." : "Log in to pick up your focus plan where you left it."}</p>

          <label>Username
            <input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" autoFocus spellCheck="false" autoCapitalize="none" placeholder="e.g. sam_focus" aria-describedby="u-help" />
            {reg && <small id="u-help">3 to 20 letters, numbers or underscores.</small>}
          </label>

          <label>Password
            <span className="pw">
              <input type={show ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={reg ? "new-password" : "current-password"} placeholder={reg ? "At least 8 characters" : "Your password"} />
              <button type="button" className="eye" onClick={() => { setShow(!show); sfx.click(); }} aria-pressed={show} aria-label={show ? "Hide password" : "Show password"}>{show ? "Hide" : "Show"}</button>
            </span>
          </label>

          {reg && (
            <>
              <div className="meter" aria-live="polite">
                <div className="meter-bars">{[0, 1, 2, 3].map((i) => <i key={i} style={{ background: i < st ? S_COLOR[st] : "#dbe5f4" }} />)}</div>
                <small>{password ? S_LABEL[st] : "Strength"}</small>
              </div>
              <label>Confirm password
                <input type={show ? "text" : "password"} value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" placeholder="Type it again" />
              </label>
            </>
          )}

          <AnimatePresence>
            {err && <motion.p className="form-err" role="alert" initial={{ opacity: 0, y: -6, height: 0 }} animate={{ opacity: 1, y: 0, height: "auto" }} exit={{ opacity: 0, height: 0 }}>{err}</motion.p>}
          </AnimatePresence>

          <Btn type="submit" color="var(--blue)" disabled={busy || !username || !password} className="wide">{busy ? "One moment..." : reg ? "Create account" : "Log in"}</Btn>
          <p className="switch">{reg ? "Already have an account?" : "New here?"} <button type="button" className="link" onClick={() => { setMode(reg ? "login" : "register"); setErr(""); }}>{reg ? "Log in" : "Create an account"}</button></p>
        </form>
        <p className="notice">Passwords are salted and hashed on this computer and never stored as plain text. This is an educational tool, not a clinical diagnosis.</p>
      </section>
    </div>
  );
}
