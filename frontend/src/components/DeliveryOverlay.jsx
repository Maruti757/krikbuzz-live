import React from "react";

function CricketBallIcon({
  className = "",
  seamColor = "#fde68a",
  ballColor = "#dc2626",
}) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <radialGradient id="kb-ball-grad" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#f87171" />
          <stop offset="55%" stopColor={ballColor} />
          <stop offset="100%" stopColor="#7f1d1d" />
        </radialGradient>
      </defs>
      <circle
        cx="32"
        cy="32"
        r="28"
        fill="url(#kb-ball-grad)"
        stroke="#450a0a"
        strokeWidth="1.5"
      />
      <path
        d="M14 14 Q32 32 50 50"
        stroke={seamColor}
        strokeWidth="2.8"
        strokeDasharray="4 3"
        fill="none"
        strokeLinecap="round"
      />
      <path
        d="M19 10 Q37 28 54 45"
        stroke={seamColor}
        strokeWidth="1.6"
        strokeDasharray="3 3"
        fill="none"
        opacity="0.85"
      />
      <ellipse
        cx="22"
        cy="20"
        rx="7"
        ry="4"
        fill="#ffffff"
        opacity="0.28"
        transform="rotate(-35 22 20)"
      />
    </svg>
  );
}

function StumpsGraphic({ shattered = false }) {
  return (
    <svg
      viewBox="0 0 120 90"
      className="h-14 w-20 sm:h-16 sm:w-24 overflow-visible"
      aria-hidden="true"
    >
      {/* Pitch crease glow */}
      <ellipse cx="60" cy="79" rx="38" ry="6" fill="rgba(16, 185, 129, 0.25)" />
      <line
        x1="18"
        y1="79"
        x2="102"
        y2="79"
        stroke="#e2e8f0"
        strokeWidth="1.8"
        opacity="0.55"
      />

      {/* Left stump */}
      <g className={shattered ? "kb-animate-stump-hit" : ""}>
        <rect
          x="40"
          y="20"
          width="8"
          height="59"
          rx="3"
          fill="#fde68a"
          stroke="#b45309"
          strokeWidth="1.1"
        />
      </g>
      {/* Middle stump */}
      <g
        className={shattered ? "kb-animate-stump-hit" : ""}
        style={{ animationDelay: "0.03s" }}
      >
        <rect
          x="56"
          y="20"
          width="8"
          height="59"
          rx="3"
          fill="#fcd34d"
          stroke="#b45309"
          strokeWidth="1.1"
        />
      </g>
      {/* Right stump */}
      <g
        className={shattered ? "kb-animate-stump-hit" : ""}
        style={{ animationDelay: "0.06s" }}
      >
        <rect
          x="72"
          y="20"
          width="8"
          height="59"
          rx="3"
          fill="#fde68a"
          stroke="#b45309"
          strokeWidth="1.1"
        />
      </g>

      {/* Bails */}
      <rect
        x="39"
        y="15"
        width="19"
        height="4.5"
        rx="2"
        fill="#f59e0b"
        stroke="#78350f"
        strokeWidth="1"
        className={shattered ? "kb-animate-bail-left" : ""}
      />
      <rect
        x="61"
        y="15"
        width="19"
        height="4.5"
        rx="2"
        fill="#f59e0b"
        stroke="#78350f"
        strokeWidth="1"
        className={shattered ? "kb-animate-bail-right" : ""}
      />
    </svg>
  );
}

const SPARKS = [
  { tx: "-55px", ty: "-36px", color: "#fde047" },
  { tx: "58px", ty: "-34px", color: "#fb923c" },
  { tx: "-48px", ty: "30px", color: "#38bdf8" },
  { tx: "52px", ty: "28px", color: "#34d399" },
  { tx: "0px", ty: "-44px", color: "#ffffff" },
  { tx: "-64px", ty: "0px", color: "#facc15" },
  { tx: "64px", ty: "-4px", color: "#f43f5e" },
];

function getConfig(ball) {
  if (ball.isWicket) {
    return {
      big: "W",
      label: "WICKET!",
      sub: `${ball.dismissedPlayer || ball.batter} · ${(ball.wicketType || "OUT").toUpperCase()}`,
      wrapper:
        "from-rose-600/95 via-red-700/95 to-rose-950/95 border-rose-400/70",
      ring: "border-rose-300",
      text: "text-white",
      accent: "text-rose-100",
      badge: "bg-rose-500 text-white border-rose-300/60",
      showStumps: true,
      shattered: true,
      ballMode: "hit",
      sparks: true,
    };
  }
  if (ball.isSix) {
    return {
      big: "6",
      label: "SIX!",
      sub: `MASSIVE HIT BY ${ball.batter.toUpperCase()}`,
      wrapper:
        "from-amber-400 via-orange-500 to-amber-700 border-yellow-200/80",
      ring: "border-yellow-100",
      text: "text-pitch-950",
      accent: "text-amber-950",
      badge: "bg-amber-400 text-pitch-950 border-yellow-100/80",
      showStumps: false,
      shattered: false,
      ballMode: "six",
      sparks: true,
    };
  }
  if (ball.isBoundary) {
    return {
      big: "4",
      label: "FOUR!",
      sub: `CRACKED TO THE BOUNDARY · ${ball.batter.toUpperCase()}`,
      wrapper: "from-sky-500 via-blue-600 to-indigo-800 border-sky-300/70",
      ring: "border-sky-200",
      text: "text-white",
      accent: "text-sky-100",
      badge: "bg-sky-500 text-white border-sky-200/60",
      showStumps: false,
      shattered: false,
      ballMode: "four",
      sparks: true,
    };
  }
  if (ball.extraType === "wide") {
    return {
      big: "WD",
      label: "WIDE BALL",
      sub: `+${ball.totalRuns} EXTRA · ${ball.overLabel}`,
      wrapper:
        "from-purple-600/90 via-fuchsia-700/90 to-purple-950/90 border-purple-300/60",
      ring: "border-purple-200",
      text: "text-white",
      accent: "text-purple-100",
      badge: "bg-purple-500 text-white border-purple-200/60",
      showStumps: true,
      shattered: false,
      ballMode: "bowl",
      sparks: false,
    };
  }
  if (ball.extraType === "noball") {
    return {
      big: "NB",
      label: "NO BALL",
      sub: `+${ball.totalRuns} RUN${ball.totalRuns === 1 ? "" : "S"} · FREE HIT`,
      wrapper:
        "from-purple-600/90 via-violet-700/90 to-slate-900/90 border-amber-300/60",
      ring: "border-amber-200",
      text: "text-white",
      accent: "text-amber-200",
      badge: "bg-amber-400 text-pitch-950 border-amber-200/70",
      showStumps: true,
      shattered: false,
      ballMode: "bowl",
      sparks: false,
    };
  }
  if (ball.totalRuns === 0) {
    return {
      big: "•",
      label: "DOT BALL",
      sub: `${ball.overLabel} · NO RUN`,
      wrapper:
        "from-slate-800/95 via-pitch-800/95 to-pitch-950/95 border-slate-600/50",
      ring: "border-slate-500",
      text: "text-slate-100",
      accent: "text-slate-400",
      badge: "bg-slate-700 text-slate-200 border-slate-500/60",
      showStumps: true,
      shattered: false,
      ballMode: "bowl",
      sparks: false,
    };
  }
  return {
    big: String(ball.totalRuns),
    label: ball.totalRuns === 1 ? "1 RUN" : `${ball.totalRuns} RUNS`,
    sub: `${ball.batter.toUpperCase()} · ${ball.overLabel}`,
    wrapper:
      "from-emerald-500/90 via-teal-600/90 to-emerald-900/90 border-emerald-300/60",
    ring: "border-emerald-200",
    text: "text-white",
    accent: "text-emerald-100",
    badge: "bg-emerald-500 text-pitch-950 border-emerald-200/70",
    showStumps: false,
    shattered: false,
    ballMode: "four",
    sparks: false,
  };
}

/**
 * Contained in-box broadcast graphic strip showing the animated ball, stumps/bails,
 * and 1/2/3/4/6/WICKET/WD/NB animations STRICTLY inside its own card (never overlaps any text).
 */
export function DeliveryStage({ lastBall, activePopup }) {
  const displayBall = activePopup || lastBall;
  if (!displayBall) return null;

  const isAnimating = Boolean(activePopup);
  const cfg = getConfig(displayBall);

  if (isAnimating) {
    return (
      <section
        key={`anim-${displayBall.seq}`}
        aria-label={`Latest delivery: ${cfg.label}`}
        className={`relative overflow-hidden rounded-2xl border-2 bg-gradient-to-r px-4 py-3 shadow-lg transition-all duration-300 sm:px-6 sm:py-3.5 ${cfg.wrapper}`}
      >
        {/* Expanding shockwave ring clipped inside box */}
        {(displayBall.isWicket ||
          displayBall.isSix ||
          displayBall.isBoundary) && (
          <span
            aria-hidden="true"
            className={`kb-animate-ring pointer-events-none absolute left-10 top-1/2 h-24 w-24 -translate-y-1/2 rounded-full border-4 ${cfg.ring}`}
          />
        )}

        {/* Spark bursts clipped inside box */}
        {cfg.sparks && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-1/2"
          >
            {SPARKS.map((sp, i) => (
              <span
                key={i}
                className="kb-animate-spark absolute h-2 w-2 rounded-full"
                style={{
                  backgroundColor: sp.color,
                  "--tx": sp.tx,
                  "--ty": sp.ty,
                }}
              />
            ))}
          </div>
        )}

        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 sm:gap-5 min-w-0">
            {/* Contained ball & stumps animation stage */}
            <div className="relative flex h-16 w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-black/15 sm:h-[72px] sm:w-28">
              {cfg.showStumps && <StumpsGraphic shattered={cfg.shattered} />}
              <div
                className={`absolute ${
                  cfg.ballMode === "six"
                    ? "kb-animate-six"
                    : cfg.ballMode === "four"
                      ? "kb-animate-four"
                      : "kb-animate-ball"
                }`}
              >
                <CricketBallIcon
                  className="h-8 w-8 drop-shadow-[0_3px_8px_rgba(0,0,0,0.45)] sm:h-9 sm:w-9"
                  ballColor={
                    displayBall.isSix
                      ? "#facc15"
                      : displayBall.isBoundary
                        ? "#0ea5e9"
                        : "#dc2626"
                  }
                  seamColor={displayBall.isSix ? "#78350f" : "#fef3c7"}
                />
              </div>
            </div>

            {/* Crisp kinetic typography inside box */}
            <div className="min-w-0">
              <div className={`flex items-baseline gap-2 ${cfg.text}`}>
                <span className="text-4xl font-black leading-none tracking-tighter tabular-nums sm:text-5xl">
                  {cfg.big}
                </span>
                <span className="text-lg font-black uppercase tracking-tight sm:text-2xl">
                  {cfg.label}
                </span>
              </div>
              <p
                className={`mt-1 truncate text-[11px] font-bold uppercase tracking-wider ${cfg.accent}`}
              >
                {cfg.sub}
              </p>
            </div>
          </div>

          <span
            className={`hidden shrink-0 rounded-full border px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider sm:inline-flex ${cfg.text} border-white/25 bg-black/15`}
          >
            {displayBall.bowler} → {displayBall.batter}
          </span>
        </div>
      </section>
    );
  }

  // Calm resting state inside the exact same box (no overlap, no layout jump!)
  return (
    <section
      aria-label="Latest Delivery Summary"
      className="flex items-center justify-between gap-3 rounded-2xl border border-slate-800/80 bg-pitch-900/80 px-4 py-3 shadow-md"
    >
      <div className="flex items-center gap-3 min-w-0">
        <div className="relative flex h-11 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-emerald-500/20 bg-emerald-950/60">
          <svg viewBox="0 0 60 40" className="h-8 w-12" aria-hidden="true">
            <rect
              x="38"
              y="8"
              width="3.5"
              height="24"
              rx="1"
              fill={displayBall.isWicket ? "#fb7185" : "#fde68a"}
            />
            <rect
              x="44"
              y="8"
              width="3.5"
              height="24"
              rx="1"
              fill={displayBall.isWicket ? "#fb7185" : "#fcd34d"}
            />
            <rect
              x="50"
              y="8"
              width="3.5"
              height="24"
              rx="1"
              fill={displayBall.isWicket ? "#fb7185" : "#fde68a"}
            />
            {!displayBall.isWicket && (
              <rect
                x="37"
                y="5"
                width="17"
                height="2.5"
                rx="1"
                fill="#f59e0b"
              />
            )}
            {displayBall.isWicket && (
              <>
                <rect
                  x="28"
                  y="2"
                  width="8"
                  height="2.5"
                  rx="1"
                  fill="#f59e0b"
                  transform="rotate(-35 28 2)"
                />
                <rect
                  x="46"
                  y="1"
                  width="8"
                  height="2.5"
                  rx="1"
                  fill="#f59e0b"
                  transform="rotate(42 46 1)"
                />
              </>
            )}
            <circle
              cx={
                displayBall.isWicket
                  ? 42
                  : displayBall.isSix
                    ? 16
                    : displayBall.isBoundary
                      ? 22
                      : 24
              }
              cy={displayBall.isSix ? 10 : 20}
              r="5.5"
              fill={
                displayBall.isSix
                  ? "#facc15"
                  : displayBall.isBoundary
                    ? "#0ea5e9"
                    : "#ef4444"
              }
            />
          </svg>
        </div>

        <div className="min-w-0">
          <p className="truncate text-xs font-bold text-slate-100">
            Last Ball ({displayBall.overLabel}): {displayBall.bowler} to{" "}
            {displayBall.batter}
          </p>
          <p className="mt-0.5 truncate text-[11px] text-slate-400">
            {displayBall.commentary || cfg.sub}
          </p>
        </div>
      </div>

      <span
        className={`inline-flex h-8 min-w-[38px] shrink-0 items-center justify-center rounded-full border px-2 text-xs font-black tabular-nums ${cfg.badge}`}
      >
        {cfg.big}
      </span>
    </section>
  );
}
