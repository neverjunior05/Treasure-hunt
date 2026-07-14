import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "./utils/cn";

/* ------------------------------------------------------------------ */
/*  Types                                                             */
/* ------------------------------------------------------------------ */

type Treasure = {
  id: number;
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  name: string;
  emoji: string;
  found: boolean;
};

type Phase = "intro" | "playing" | "won";

/* ------------------------------------------------------------------ */
/*  Treasure definitions                                              */
/* ------------------------------------------------------------------ */

const TREASURE_DEFS: Array<Omit<Treasure, "found">> = [
  { id: 0, x: 0.22, y: 0.74, name: "Golden Chalice", emoji: "🏆" },
  { id: 1, x: 0.78, y: 0.3, name: "Ruby Gem", emoji: "💎" },
  { id: 2, x: 0.5, y: 0.5, name: "Pirate Chest", emoji: "🏴‍☠️" },
  { id: 3, x: 0.86, y: 0.82, name: "Ancient Coin", emoji: "🪙" },
  { id: 4, x: 0.33, y: 0.18, name: "Crystal Crown", emoji: "👑" },
];

/* ------------------------------------------------------------------ */
/*  Hot / cold helper                                                 */
/* ------------------------------------------------------------------ */

// distance normalized so that 1 = full diagonal of the playfield
function heatLevel(distNorm: number) {
  // cold = far, hot = near
  const heat = 1 - Math.min(1, distNorm / 0.55); // 0 = freezing, 1 = boiling
  return heat;
}

const HEAT_STOPS: Array<{ t: number; label: string; color: string }> = [
  { t: 0.0, label: "Freezing 🥶", color: "#3b82f6" },
  { t: 0.25, label: "Cold ❄️", color: "#06b6d4" },
  { t: 0.45, label: "Warm 🌤️", color: "#22c55e" },
  { t: 0.65, label: "Hot 🔥", color: "#f59e0b" },
  { t: 0.85, label: "Burning 🌋", color: "#ef4444" },
  { t: 1.0, label: "BOILING 💥", color: "#dc2626" },
];

function heatInfo(heat: number) {
  let stop = HEAT_STOPS[0];
  for (const s of HEAT_STOPS) if (heat >= s.t) stop = s;
  return stop;
}

/* ------------------------------------------------------------------ */
/*  Particle system for celebrations                                  */
/* ------------------------------------------------------------------ */

type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  emoji?: string;
  rot: number;
  vr: number;
};

/* ------------------------------------------------------------------ */
/*  Game component                                                    */
/* ------------------------------------------------------------------ */

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  const [phase, setPhase] = useState<Phase>("intro");
  const [foundCount, setFoundCount] = useState(0);
  const [heat, setHeat] = useState(0);
  const [heatLabel, setHeatLabel] = useState("Freezing 🥶");
  const [heatColor, setHeatColor] = useState("#3b82f6");
  const [time, setTime] = useState(0);
  const [caught, setCaught] = useState<Treasure | null>(null);
  const [shake, setShake] = useState(0);

  // mutable refs that the animation loop reads/writes
  const stateRef = useRef({
    treasures: [] as Treasure[],
    pointer: { x: 0.5, y: 0.5, active: false },
    particles: [] as Particle[],
    size: { w: 0, h: 0 },
    pulse: 0,
    nearestHeat: 0,
    lastFoundId: -1,
  });

  /* ---------- setup / restart ---------- */
  const startGame = useCallback(() => {
    const shuffled = TREASURE_DEFS.map((t) => ({ ...t, found: false }));
    setFoundCount(0);
    setTime(0);
    setCaught(null);
    setShake(0);
    stateRef.current.treasures = shuffled;
    stateRef.current.particles = [];
    stateRef.current.lastFoundId = -1;
    setPhase("playing");
  }, []);

  /* ---------- resize ---------- */
  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = rect.width * dtr(dpr);
      canvas.height = rect.height * dpr;
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;
      const ctx = canvas.getContext("2d");
      if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      stateRef.current.size = { w: rect.width, h: rect.height };
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [phase]);

  /* ---------- pointer handling ---------- */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const toLocal = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width;
      const y = (e.clientY - rect.top) / rect.height;
      stateRef.current.pointer = { x, y, active: true };
    };
    const onMove = (e: PointerEvent) => toLocal(e);
    const onLeave = () => {
      stateRef.current.pointer.active = false;
    };
    const onDown = (e: PointerEvent) => {
      toLocal(e);
      tryFind();
    };
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerleave", onLeave);
    canvas.addEventListener("pointerdown", onDown);
    return () => {
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("pointerdown", onDown);
    };
  }, [phase]);

  const tryFind = useCallback(() => {
    const s = stateRef.current;
    const { w, h } = s.size;
    if (!w || !h) return;
    const px = s.pointer.x * w;
    const py = s.pointer.y * h;
    const radius = Math.max(26, Math.min(w, h) * 0.06);
    let foundId = -1;
    for (const t of s.treasures) {
      if (t.found) continue;
      const tx = t.x * w;
      const ty = t.y * h;
      const d = Math.hypot(px - tx, py - ty);
      if (d <= radius) {
        foundId = t.id;
        break;
      }
    }
    if (foundId >= 0) {
      // mark found
      const updated = s.treasures.map((t) =>
        t.id === foundId ? { ...t, found: true } : t
      );
      s.treasures = updated;
      const foundTreasure = updated.find((t) => t.id === foundId)!;
      spawnCelebration(foundTreasure.x * w, foundTreasure.y * h);
      setFoundCount(updated.filter((t) => t.found).length);
      setCaught(foundTreasure);
      setShake(1);
      s.lastFoundId = foundId;
      if (updated.every((t) => t.found)) {
        setTimeout(() => setPhase("won"), 700);
      }
    }
  }, []);

  /* ---------- celebration particles ---------- */
  const spawnCelebration = useCallback((x: number, y: number) => {
    const s = stateRef.current;
    const palette = ["#fbbf24", "#ef4444", "#22c55e", "#3b82f6", "#a855f7", "#ec4899"];
    const emojiSet = ["✨", "⭐", "💫", "🎉", "🌟"];
    for (let i = 0; i < 60; i++) {
      const ang = (Math.PI * 2 * i) / 60 + Math.random() * 0.3;
      const speed = 2 + Math.random() * 6;
      s.particles.push({
        x,
        y,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed - 2,
        life: 0,
        maxLife: 50 + Math.random() * 40,
        size: 3 + Math.random() * 4,
        color: palette[Math.floor(Math.random() * palette.length)],
        emoji: i % 4 === 0 ? emojiSet[Math.floor(Math.random() * emojiSet.length)] : undefined,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.3,
      });
    }
  }, []);

  /* ---------- main animation loop ---------- */
  useEffect(() => {
    if (phase !== "playing") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    let last = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(40, now - last) / 16.6667;
      last = now;
      const s = stateRef.current;
      const { w, h } = s.size;

      // ---- update nearest heat ----
      if (w && h) {
        const px = s.pointer.x * w;
        const py = s.pointer.y * h;
        let best = 1;
        for (const t of s.treasures) {
          if (t.found) continue;
          const tx = t.x * w;
          const ty = t.y * h;
          const d = Math.hypot(px - tx, py - ty);
          const diag = Math.hypot(w, h);
          const dNorm = d / diag;
          best = Math.min(best, dNorm);
        }
        const heatVal = s.pointer.active ? heatLevel(best) : 0;
        s.nearestHeat = heatVal;
        s.pulse += dt * (0.05 + heatVal * 0.18);
      }

      // ---- update particles ----
      s.particles = s.particles.filter((p) => {
        p.life += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 0.18 * dt; // gravity
        p.vx *= 0.99;
        p.rot += p.vr * dt;
        return p.life < p.maxLife;
      });

      // ---- render ----
      if (w && h) {
        drawScene(ctx, w, h, s, dt);

        // sync heat UI (throttled via ref compare)
        const info = heatInfo(s.nearestHeat);
        setHeat(s.nearestHeat);
        setHeatLabel(info.label);
        setHeatColor(info.color);
      }

      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [phase]);

  /* ---------- timer ---------- */
  useEffect(() => {
    if (phase !== "playing") return;
    const id = setInterval(() => setTime((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, [phase]);

  /* ---------- shake decay ---------- */
  useEffect(() => {
    if (!shake) return;
    const id = setTimeout(() => setShake(0), 500);
    return () => clearTimeout(id);
  }, [shake]);

  const fmtTime = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m}:${sec.toString().padStart(2, "0")}`;
  };

  /* ---------- render ---------- */
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-slate-100 flex flex-col items-center py-6 px-4">
      <header className="w-full max-w-4xl flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-amber-400 to-orange-600 grid place-items-center text-xl shadow-lg shadow-orange-900/40">
            🗺️
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-bold tracking-tight">Proximity Treasure Hunt</h1>
            <p className="text-xs text-slate-400">Sweep the map, follow the heat, dig up the loot</p>
          </div>
        </div>
        <div className="text-right">
          <div className="text-xs uppercase tracking-wide text-slate-400">Found</div>
          <div className="text-lg font-bold">{foundCount} / {TREASURE_DEFS.length}</div>
        </div>
      </header>

      {/* Heat meter */}
      {phase === "playing" && (
        <div className="w-full max-w-4xl mb-3">
          <div className="flex items-center justify-between text-xs text-slate-300 mb-1">
            <span>Proximity compass</span>
            <span style={{ color: heatColor }} className="font-semibold">
              {heatLabel}
            </span>
          </div>
          <div className="h-3 rounded-full bg-slate-800 overflow-hidden relative">
            <div
              className="h-full rounded-full transition-all duration-150"
              style={{
                width: `${Math.round(heat * 100)}%`,
                background: `linear-gradient(90deg, #3b82f6, ${heatColor})`,
                boxShadow: `0 0 14px ${heatColor}`,
              }}
            />
          </div>
        </div>
      )}

      {/* Canvas */}
      <div
        ref={wrapRef}
        className={cn(
          "relative w-full max-w-4xl aspect-[16/10] rounded-2xl overflow-hidden border border-white/10 shadow-2xl",
          "ring-1 ring-white/5"
        )}
        style={{
          transform: shake ? "translate(2px,-3px) rotate(-0.4deg)" : "none",
          transition: "transform 120ms ease",
        }}
      >
        <canvas ref={canvasRef} className="block w-full h-full cursor-crosshair touch-none" />

        {/* overlay UI */}
        {phase === "intro" && (
          <Overlay>
            <div className="text-center space-y-4 max-w-md">
              <div className="text-5xl">🏴‍☠️</div>
              <h2 className="text-2xl font-bold">Hidden Loot Awaits</h2>
              <p className="text-slate-300 text-sm leading-relaxed">
                Five treasures are buried across this map. Move your cursor to feel the heat —
                <span className="text-amber-300"> cold means far, boiling means right on top of it.</span>{" "}
                Click where you think a treasure is to dig it up.
              </p>
              <button
                onClick={startGame}
                className="px-6 py-3 rounded-xl bg-gradient-to-br from-amber-400 to-orange-600 text-slate-900 font-bold text-lg shadow-lg shadow-orange-900/40 hover:brightness-110 active:scale-95 transition"
              >
                Start the Hunt
              </button>
            </div>
          </Overlay>
        )}

        {phase === "won" && (
          <Overlay>
            <div className="text-center space-y-4 max-w-md">
              <div className="text-6xl animate-bounce">🎉</div>
              <h2 className="text-3xl font-extrabold bg-gradient-to-r from-amber-300 to-orange-500 bg-clip-text text-transparent">
                All Treasure Recovered!
              </h2>
              <p className="text-slate-300">
                You finished in <span className="font-bold text-amber-300">{fmtTime(time)}</span> with all {TREASURE_DEFS.length} relics in hand.
              </p>
              <button
                onClick={startGame}
                className="px-6 py-3 rounded-xl bg-gradient-to-br from-amber-400 to-orange-600 text-slate-900 font-bold text-lg shadow-lg shadow-orange-900/40 hover:brightness-110 active:scale-95 transition"
              >
                Hunt Again
              </button>
            </div>
          </Overlay>
        )}

        {/* caught toast */}
        {caught && phase === "playing" && (
          <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 bg-white/10 backdrop-blur px-4 py-2 rounded-full border border-white/20 text-sm animate-pulse">
            Dug up <span className="font-bold">{caught.emoji} {caught.name}</span>!
          </div>
        )}
      </div>

      {/* HUD footer */}
      {phase === "playing" && (
        <div className="w-full max-w-4xl mt-3 flex items-center justify-between text-sm text-slate-400">
          <span>⏱️ {fmtTime(time)}</span>
          <span className="hidden sm:block">Tip: the warmer the compass, the closer the dig spot</span>
          <button
            onClick={startGame}
            className="px-3 py-1 rounded-lg bg-white/10 hover:bg-white/20 transition text-slate-200"
          >
            Restart
          </button>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Drawing helpers                                                   */
/* ------------------------------------------------------------------ */

function dtr(dpr: number) {
  return dpr; // kept for clarity
}

function drawScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  s: ReturnType<typeof getStateShape>,
  _dt: number
) {
  // background parchment gradient
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, "#1f2937");
  g.addColorStop(0.5, "#0f172a");
  g.addColorStop(1, "#312e81");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  drawGrid(ctx, w, h);
  drawDecor(ctx, w, h);

  const px = s.pointer.x * w;
  const py = s.pointer.y * h;

  // proximity radar rings around pointer
  if (s.pointer.active) {
    const heat = s.nearestHeat;
    const info = heatInfo(heat);
    const maxR = Math.min(w, h) * (0.12 + heat * 0.22);
    const pulse = (Math.sin(s.pulse) + 1) / 2; // 0..1
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const r = maxR * (0.4 + i * 0.3) + pulse * maxR * 0.2;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.strokeStyle = info.color;
      ctx.globalAlpha = 0.18 - i * 0.05;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
  }

  // treasures
  for (const t of s.treasures) {
    const tx = t.x * w;
    const ty = t.y * h;
    if (t.found) {
      // found marker (dug hole with glow)
      ctx.save();
      const rg = ctx.createRadialGradient(tx, ty, 2, tx, ty, 40);
      rg.addColorStop(0, "rgba(251,191,36,0.5)");
      rg.addColorStop(1, "rgba(251,191,36,0)");
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(tx, ty, 40, 0, Math.PI * 2);
      ctx.fill();
      drawEmoji(ctx, t.emoji, tx, ty, 26);
      ctx.restore();
    } else {
      // subtle buried hint shimmer only when very close (teaser), otherwise invisible
      const d = Math.hypot(px - tx, py - ty);
      const diag = Math.hypot(w, h);
      const heatHere = heatLevel(d / diag);
      if (heatHere > 0.8) {
        ctx.save();
        ctx.globalAlpha = (heatHere - 0.8) * 4;
        ctx.fillStyle = "#fde68a";
        ctx.beginPath();
        ctx.arc(tx, ty, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  // pointer magnifier
  if (s.pointer.active) {
    drawMagnifier(ctx, px, py, s.nearestHeat);
  }

  // particles
  for (const p of s.particles) {
    const alpha = 1 - p.life / p.maxLife;
    ctx.save();
    ctx.globalAlpha = alpha;
    if (p.emoji) {
      drawEmoji(ctx, p.emoji, p.x, p.y, p.size * 2.2);
    } else {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawGrid(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.save();
  ctx.strokeStyle = "rgba(148,163,184,0.12)";
  ctx.lineWidth = 1;
  const step = 40;
  for (let x = 0; x <= w; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 0; y <= h; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawDecor(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.save();
  ctx.globalAlpha = 0.12;
  ctx.strokeStyle = "#a855f7";
  ctx.lineWidth = 2;
  // compass rose
  const cx = w * 0.5;
  const cy = h * 0.5;
  ctx.beginPath();
  ctx.arc(cx, cy, Math.min(w, h) * 0.42, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawMagnifier(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  heat: number
) {
  const info = heatInfo(heat);
  const r = 18;
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = `${info.color}22`;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = info.color;
  ctx.stroke();
  // handle
  ctx.beginPath();
  ctx.moveTo(x + r * 0.7, y + r * 0.7);
  ctx.lineTo(x + r * 1.6, y + r * 1.6);
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#e2e8f0";
  ctx.stroke();
  ctx.restore();
}

function drawEmoji(ctx: CanvasRenderingContext2D, emoji: string, x: number, y: number, size: number) {
  ctx.save();
  ctx.font = `${size}px serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(emoji, x, y);
  ctx.restore();
}

function getStateShape() {
  return {
    treasures: [] as Treasure[],
    pointer: { x: 0, y: 0, active: false },
    particles: [] as Particle[],
    size: { w: 0, h: 0 },
    pulse: 0,
    nearestHeat: 0,
    lastFoundId: -1,
  };
}

/* ------------------------------------------------------------------ */
/*  Overlay component                                                 */
/* ------------------------------------------------------------------ */

function Overlay({ children }: { children: React.ReactNode }) {
  return (
    <div className="absolute inset-0 grid place-items-center bg-slate-950/70 backdrop-blur-sm p-6">
      {children}
    </div>
  );
}
