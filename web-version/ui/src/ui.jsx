import { useEffect, useRef, useState } from "react";
import { motion, useMotionValue, animate } from "framer-motion";
import { sfx } from "./sfx.js";
import { TIER_NAME } from "./data.js";

/* Button with hover lift, press squish, ripple and sound. Every clickable control uses it. */
export function Btn({ as = "button", children, color = "var(--blue)", on = "#fff", variant = "solid", className = "", onClick, href, ...rest }) {
  const [ripples, setRipples] = useState([]);
  const handle = (e) => {
    sfx.click();
    const r = e.currentTarget.getBoundingClientRect();
    const id = Math.random();
    setRipples((rs) => [...rs, { id, x: e.clientX - r.left, y: e.clientY - r.top }]);
    setTimeout(() => setRipples((rs) => rs.filter((x) => x.id !== id)), 650);
    onClick && onClick(e);
  };
  const Tag = as === "a" ? motion.a : motion.button;
  return (
    <Tag
      className={`btn ${variant} ${className}`}
      style={{ "--c": color, "--on": on }}
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.95, y: 0 }}
      transition={{ type: "spring", stiffness: 500, damping: 26 }}
      onMouseEnter={() => sfx.hover()}
      onClick={handle}
      href={href}
      {...rest}
    >
      <span className="btn-label">{children}</span>
      {ripples.map((r) => <span key={r.id} className="ripple" style={{ left: r.x, top: r.y }} />)}
    </Tag>
  );
}

export function Tier({ t, color = "var(--blue)" }) {
  return (
    <span className="tier" aria-label={`Tier ${t} of 3, ${TIER_NAME[t]}`}>
      {[1, 2, 3].map((i) => <i key={i} className={i <= t ? "on" : ""} style={{ "--c": color }} />)}
      <span>{TIER_NAME[t]}</span>
    </span>
  );
}

export function CountUp({ to, dur = 1.1, dp = 0, suffix = "" }) {
  const mv = useMotionValue(0);
  const [v, setV] = useState(0);
  useEffect(() => {
    const c = animate(mv, to, { duration: dur, ease: [0.16, 1, 0.3, 1], onUpdate: (x) => setV(x) });
    return () => c.stop();
  }, [to]);
  return <span className="num">{v.toFixed(dp)}{suffix}</span>;
}

export function Confetti({ run }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!run) return;
    const cv = ref.current, ctx = cv.getContext("2d");
    const dpr = window.devicePixelRatio || 1;
    cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; ctx.scale(dpr, dpr);
    const cols = ["#0072B2", "#E69F00", "#009E73", "#CC79A7", "#56B4E9", "#D55E00", "#F0E442"];
    const ps = Array.from({ length: 140 }, () => ({ x: innerWidth / 2, y: innerHeight * 0.4, vx: (Math.random() - 0.5) * 14, vy: -Math.random() * 14 - 4, s: 5 + Math.random() * 7, c: cols[Math.floor(Math.random() * cols.length)], r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, sq: Math.random() > 0.5 }));
    let raf, t0 = performance.now();
    const step = (t) => {
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      ps.forEach((p) => { p.vy += 0.35; p.x += p.vx; p.y += p.vy; p.vx *= 0.99; p.r += p.vr; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.globalAlpha = Math.max(0, 1 - (t - t0) / 2600); p.sq ? ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s) : (ctx.beginPath(), ctx.arc(0, 0, p.s / 2, 0, 7), ctx.fill()); ctx.restore(); });
      if (t - t0 < 2600) raf = requestAnimationFrame(step); else ctx.clearRect(0, 0, innerWidth, innerHeight);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [run]);
  return <canvas ref={ref} className="confetti" aria-hidden="true" />;
}

/* Small illustration for each game, used on tiles. */
export function GameArt({ game }) {
  const common = { viewBox: "0 0 120 90", "aria-hidden": true, className: "art" };
  if (game === "tracking")
    return (
      <svg {...common}>
        <path d="M8 70 Q 40 20 70 50 T 112 24" fill="none" stroke="currentColor" strokeOpacity=".35" strokeWidth="3" strokeDasharray="2 7" strokeLinecap="round" />
        <circle className="a1" cx="30" cy="42" r="10" fill="#fff" /><circle className="a2" cx="70" cy="50" r="10" fill="#fff" fillOpacity=".55" /><circle className="a3" cx="100" cy="28" r="10" fill="#fff" fillOpacity=".55" />
      </svg>
    );
  if (game === "filter")
    return (
      <svg {...common}>
        {[0, 1, 2, 3].flatMap((r) => [0, 1, 2, 3, 4].map((c) => {
          const x = 14 + c * 22, y = 12 + r * 20, t = r === 1 && c === 3;
          return t ? <rect key={r + "" + c} className="a1" x={x - 8} y={y - 8} width="16" height="16" rx="3" fill="#0f1c33" />
            : (r + c) % 3 === 0 ? <rect key={r + "" + c} x={x - 6} y={y - 6} width="12" height="12" rx="2" fill="#0072B2" opacity=".75" />
            : <circle key={r + "" + c} cx={x} cy={y} r="6.5" fill={(r + c) % 2 ? "#0072B2" : "#fff"} opacity=".7" />;
        }))}
      </svg>
    );
  if (game === "recall")
    return (
      <svg {...common}>
        <rect className="a1" x="14" y="8" width="44" height="34" rx="9" fill="#0072B2" /><rect className="a2" x="62" y="8" width="44" height="34" rx="9" fill="#E69F00" />
        <rect className="a3" x="14" y="48" width="44" height="34" rx="9" fill="#009E73" /><rect className="a4" x="62" y="48" width="44" height="34" rx="9" fill="#fff" fillOpacity=".7" />
      </svg>
    );
  return (
    <svg {...common}>
      <circle className="a1" cx="38" cy="45" r="24" fill="#fff" /><rect className="a2" x="68" y="21" width="44" height="44" rx="9" fill="#D55E00" />
      <path d="M26 45l9 9 16-18" stroke="#009E73" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M80 33l20 20M100 33L80 53" stroke="#fff" strokeWidth="6" strokeLinecap="round" />
    </svg>
  );
}
