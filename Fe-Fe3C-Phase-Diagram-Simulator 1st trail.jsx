import React, { useState, useRef, useEffect, useMemo, useCallback } from "react";

/* ============================================================
   FONTS / TOKENS
   ============================================================ */
const FONT_IMPORT = `@import url('https://fonts.googleapis.com/css2?family=Oswald:wght@400;500;600;700&family=IBM+Plex+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500;600&display=swap');`;

const COLORS = {
  bg: "#f3f3f5",
  panel: "#414d5f",
  panel2: "#56647e",
  line: "#3a4552",
  lineDim: "#4b4c4e",
  paper: "#e9cc5b",
  paperDim: "#9aa3ad",
  hot: "#d9481f",
  hotDim: "#7a3421",
  cold: "#3f95ad",
  coldDim: "#28505c",
  amber: "#d4a017",
  liquid: "#c23a2a",
  delta: "#e0b34d",
  gamma: "#4fa5c4",
  alpha: "#7fae6b",
  cementite: "#b16bd6",
  twoPhase: "#565f6c",
};

const REGION_COLOR = {
  Liquid: "rgba(194,58,42,0.22)",
  Delta: "rgba(214, 164, 48, 0.28)",
  "Delta+Liquid": "rgba(224,179,77,0.14)",
  "Delta+Gamma": "rgba(190,150,90,0.20)",
  "Gamma+Liquid": "rgba(79,165,196,0.14)",
  Gamma: "rgba(79,165,196,0.26)",
  "Liquid+Cementite": "rgba(177,107,214,0.14)",
  "Gamma+Cementite": "rgba(120,110,140,0.20)",
  Alpha: "rgba(127,174,107,0.30)",
  "Alpha+Gamma": "rgba(110,150,110,0.20)",
  "Alpha+Cementite": "rgba(120,120,120,0.18)",
};

/* ============================================================
   DIAGRAM GEOMETRY (approximate textbook Fe-Fe3C values, wt% C)
   ============================================================ */
const CMAX = 6.67, TMAX = 1600, TMIN = 0;
const PLOT = { left: 84, right: 764, top: 46, bottom: 542 };

const scaleX = (c) => PLOT.left + (c / CMAX) * (PLOT.right - PLOT.left);
const scaleY = (t) => PLOT.bottom - ((t - TMIN) / (TMAX - TMIN)) * (PLOT.bottom - PLOT.top);
const invX = (x) => ((x - PLOT.left) / (PLOT.right - PLOT.left)) * CMAX;
const invY = (y) => TMIN + ((PLOT.bottom - y) / (PLOT.bottom - PLOT.top)) * (TMAX - TMIN);

// Key invariant points
const PTS = {
  feMelt: { c: 0, t: 1539 },
  peritecticDelta: { c: 0.09, t: 1495 },
  peritecticL: { c: 0.53, t: 1495 },
  peritecticGamma: { c: 0.17, t: 1495 },
  deltaGammaLow: { c: 0, t: 1394 },
  eutecticL: { c: 4.3, t: 1147 },
  eutecticGamma: { c: 2.11, t: 1147 },
  eutecticFe3C: { c: 6.67, t: 1147 },
  eutectoidGamma: { c: 0.77, t: 727 },
  eutectoidAlpha: { c: 0.0218, t: 727 },
  eutectoidFe3C: { c: 6.67, t: 727 },
  a3Top: { c: 0, t: 912 },
  cementiteMelt: { c: 6.67, t: 1490 },
  alphaRT: { c: 0.008, t: 0 },
};

// Boundary curves as ordered point lists (c,t) — used for drawing + region polygons
const LIQUIDUS = [PTS.feMelt, PTS.peritecticL, PTS.eutecticL, PTS.cementiteMelt];
const DELTA_SOLIDUS = [PTS.feMelt, PTS.peritecticDelta];
const DELTA_SOLVUS = [PTS.peritecticDelta, PTS.deltaGammaLow];
const PERITECTIC_LINE = [PTS.peritecticDelta, PTS.peritecticL];
const PERITECTIC_SOLVUS= [PTS.peritecticDelta, PTS.peritecticL];
const GAMMA_SOLIDUS = [PTS.peritecticGamma, PTS.eutecticGamma]; // top-right bound of austenite (γ/γ+L)
const EUTECTIC_LINE = [PTS.eutecticGamma, PTS.eutecticFe3C];
const ACM_LINE = [PTS.eutecticGamma, PTS.eutectoidGamma];
const EUTECTOID_LINE = [PTS.eutectoidAlpha, PTS.eutectoidFe3C];
const A3_LINE = [PTS.a3Top, PTS.eutectoidGamma];
const ALPHA_SOLVUS = [PTS.a3Top, PTS.eutectoidAlpha];
const ALPHA_LOWT = [PTS.eutectoidAlpha, PTS.alphaRT];
const CEMENTITE_LIQUIDUS = [PTS.eutecticL, PTS.cementiteMelt];

// Region polygons in (c,t) space, in priority order
const REGIONS = [
  { name: "Delta", poly: [PTS.feMelt, PTS.peritecticDelta, PTS.deltaGammaLow] },
  { name: "Delta+Liquid", poly: [PTS.feMelt, PTS.peritecticL, PTS.peritecticDelta] },
  { name: "Delta+Gamma", poly: [PTS.peritecticDelta, PTS.peritecticGamma, PTS.deltaGammaLow] },
  { name: "Gamma+Liquid", poly: [PTS.peritecticGamma, PTS.peritecticL, PTS.eutecticL, PTS.eutecticGamma] },
  { name: "Gamma", poly: [PTS.deltaGammaLow, PTS.peritecticGamma, PTS.eutecticGamma, PTS.eutectoidGamma, PTS.a3Top] },
  { name: "Liquid+Cementite", poly: [PTS.eutecticL, PTS.cementiteMelt, { c: 6.67, t: 1147 }] },
  { name: "Gamma+Cementite", poly: [PTS.eutecticGamma, { c: 6.67, t: 1147 }, { c: 6.67, t: 727 }, PTS.eutectoidGamma] },
  { name: "Alpha", poly: [PTS.a3Top, PTS.eutectoidAlpha, PTS.alphaRT, { c: 0, t: 0 }] },
  { name: "Alpha+Gamma", poly: [PTS.a3Top, PTS.eutectoidGamma, PTS.eutectoidAlpha] },
  { name: "Alpha+Cementite", poly: [PTS.alphaRT, PTS.eutectoidAlpha, { c: 6.67, t: 727 }, { c: 6.67, t: 0 }] },
  { name: "Liquid", poly: [{ c: 0, t: 1600 }, { c: 6.67, t: 1600 }, { c: 6.67, t: 1227 }, PTS.eutecticL, PTS.peritecticL, PTS.feMelt] },
];

function pointInPoly(c, t, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const ci = poly[i].c, ti = poly[i].t, cj = poly[j].c, tj = poly[j].t;
    const intersect = (ti > t) !== (tj > t) && c < ((cj - ci) * (t - ti)) / (tj - ti) + ci;
    if (intersect) inside = !inside;
  }
  return inside;
}

function classifyRegion(c, t) {
  if (c < 0 || c > CMAX || t < TMIN || t > TMAX) return null;
  for (const r of REGIONS) {
    if (pointInPoly(c, t, r.poly)) return r.name;
  }
  return "Liquid";
}

// Generic tie-line finder: intersect horizontal line at temperature t with a polygon's edges
function tieLineAt(poly, t) {
  const xs = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const t1 = a.t, t2 = b.t;
    if ((t1 > t && t2 <= t) || (t2 > t && t1 <= t)) {
      const frac = (t - t1) / (t2 - t1);
      xs.push(a.c + frac * (b.c - a.c));
    }
  }
  if (xs.length < 2) return null;
  xs.sort((a, b) => a - b);
  return { left: xs[0], right: xs[xs.length - 1] };
}

function regionPoly(name) {
  const r = REGIONS.find((r) => r.name === name);
  return r ? r.poly : null;
}

/* ============================================================
   PHASE INFO TEXT DATA
   ============================================================ */
const PHASE_META = {
  Liquid: {
    phases: "Liquid (L)",
    crystal: "None — no long-range atomic order",
    stable: "Molten iron–carbon solution",
    micro: "molten",
    solubility: "Fully miscible with carbon at all shown compositions",
  },
  Delta: {
    phases: "δ-Ferrite (δ)",
    crystal: "BCC (Body-Centered Cubic)",
    stable: "High-temperature interstitial solid solution of C in BCC iron",
    micro: "delta",
    solubility: "Max ≈ 0.09 wt% C at 1495 °C",
  },
  "Delta+Liquid": {
    phases: "δ-Ferrite + Liquid",
    crystal: "δ: BCC · Liquid: none",
    stable: "Two-phase field just below the liquidus, above the peritectic isotherm",
    micro: "delta",
    solubility: "δ up to 0.09 wt% C; Liquid up to 0.53 wt% C at 1495 °C",
  },
  "Delta+Gamma": {
    phases: "δ-Ferrite + Austenite (γ)",
    crystal: "δ: BCC · γ: FCC",
    stable: "Narrow field formed by the peritectic reaction on further cooling",
    micro: "delta",
    solubility: "δ ≈ 0.09→0 wt% C; γ ≈ 0.17 wt% C",
  },
  "Gamma+Liquid": {
    phases: "Austenite (γ) + Liquid",
    crystal: "γ: FCC · Liquid: none",
    stable: "Two-phase field between the liquidus and austenite solidus",
    micro: "gamma",
    solubility: "γ 0.17→2.11 wt% C; Liquid 0.53→4.30 wt% C",
  },
  Gamma: {
    phases: "Austenite (γ)",
    crystal: "FCC (Face-Centered Cubic)",
    stable: "Soft, ductile, non-magnetic high-temperature phase; basis of all hot-working & heat treatment",
    micro: "gamma",
    solubility: "Max 2.11 wt% C at 1147 °C (much higher than α because FCC octahedral interstices are larger)",
  },
  "Liquid+Cementite": {
    phases: "Liquid + Cementite (Fe₃C)",
    crystal: "Fe₃C: Orthorhombic · Liquid: none",
    stable: "Hypereutectic liquid field (cast-iron compositions, C > 4.3 wt%)",
    micro: "ledeburite",
    solubility: "Liquid 4.30→6.67 wt% C",
  },
  "Gamma+Cementite": {
    phases: "Austenite (γ) + Cementite (Fe₃C)",
    crystal: "γ: FCC · Fe₃C: Orthorhombic",
    stable: "Field between the Acm line and the eutectoid isotherm",
    micro: "ledeburite",
    solubility: "γ 2.11→0.77 wt% C (Acm solvus)",
  },
  Alpha: {
    phases: "α-Ferrite (α)",
    crystal: "BCC (Body-Centered Cubic)",
    stable: "Soft, ductile, magnetic (below Curie point), room-temperature-stable iron phase",
    micro: "alpha",
    solubility: "Max 0.0218 wt% C at 727 °C; ≈ 0.008 wt% at room temperature",
  },
  "Alpha+Gamma": {
    phases: "α-Ferrite + Austenite (γ)",
    crystal: "α: BCC · γ: FCC",
    stable: "Field between the A3 line and the eutectoid isotherm (hypoeutectoid steels while cooling)",
    micro: "alpha",
    solubility: "α ≤ 0.0218 wt% C; γ up to 0.77 wt% C",
  },
  "Alpha+Cementite": {
    phases: "α-Ferrite + Cementite (Fe₃C)",
    crystal: "α: BCC · Fe₃C: Orthorhombic",
    stable: "Stable room-temperature assemblage for all steels & cast irons below 727 °C",
    micro: "pearlite",
    solubility: "α ≈ 0.008 wt% C; Fe₃C fixed at 6.67 wt% C",
  },
};

function microDetailBelow727(c) {
  if (c < 0.02) return { name: "Ferrite grains", type: "alpha" };
  if (c < 0.76) return { name: "Proeutectoid Ferrite + Pearlite (hypoeutectoid steel)", type: "hypo" };
  if (c <= 0.78) return { name: "100% Pearlite (eutectoid steel)", type: "pearlite" };
  if (c < 2.11) return { name: "Proeutectoid Cementite + Pearlite (hypereutectoid steel)", type: "hyper" };
  return { name: "Transformed Ledeburite (Pearlite + Cementite) + Proeutectoid Cementite (cast iron)", type: "ledeburite" };
}
function microDetailAbove727(c) {
  if (c < 2.11) return { name: "Austenite grains (single phase)", type: "gamma" };
  return { name: "Ledeburite forming — Austenite + Cementite eutectic microconstituent", type: "ledeburite" };
}

function invariantNear(t) {
  if (Math.abs(t - 1495) < 6) return "peritectic";
  if (Math.abs(t - 1147) < 6) return "eutectic";
  if (Math.abs(t - 727) < 6) return "eutectoid";
  return null;
}

const INVARIANTS = {
  peritectic: {
    title: "Peritectic Reaction",
    temp: "1495 °C",
    comp: "δ (0.09%C) + L (0.53%C) → γ (0.17%C)",
    eq: "L + δ ⇌ γ",
    text: "On cooling through 1495 °C, liquid of 0.53 wt% C reacts with δ-ferrite of 0.09 wt% C to form austenite of 0.17 wt% C. It is the least metallurgically significant invariant reaction for steels since it occurs at very low carbon content.",
  },
  eutectic: {
    title: "Eutectic Reaction",
    temp: "1147 °C",
    comp: "L (4.30%C) → γ (2.11%C) + Fe₃C (6.67%C)",
    eq: "L ⇌ γ + Fe₃C",
    text: "Liquid of 4.30 wt% C decomposes simultaneously into austenite (2.11 wt% C) and cementite (6.67 wt% C), forming the eutectic microconstituent Ledeburite. This governs the solidification of cast irons.",
  },
  eutectoid: {
    title: "Eutectoid Reaction",
    temp: "727 °C",
    comp: "γ (0.77%C) → α (0.0218%C) + Fe₃C (6.67%C)",
    eq: "γ ⇌ α + Fe₃C",
    text: "A solid-state reaction: austenite of 0.77 wt% C transforms into the lamellar microconstituent Pearlite — alternating plates of ferrite and cementite. This is the single most important reaction for steel heat treatment.",
  },
};

/* ============================================================
   SMALL HELPERS
   ============================================================ */
function pathFromPoints(pts) {
  return pts.map((p, i) => `${i === 0 ? "M" : "L"} ${scaleX(p.c).toFixed(1)} ${scaleY(p.t).toFixed(1)}`).join(" ");
}
function fmt(n, d = 2) {
  return Number(n).toFixed(d);
}

/* ============================================================
   3D-ish ROTATING UNIT CELL (pure CSS 3D transforms)
   ============================================================ */
function UnitCell({ structure }) {
  const size = 108;
  const half = size / 2;
  // corner offsets
  const corners = [
    [-half, -half, -half], [half, -half, -half], [half, half, -half], [-half, half, -half],
    [-half, -half, half], [half, -half, half], [half, half, half], [-half, half, half],
  ];
  const faceCenters = [
    [0, 0, -half], [0, 0, half], [0, -half, 0], [0, half, 0], [-half, 0, 0], [half, 0, 0],
  ];
  const atoms = [];
  corners.forEach((p, i) => atoms.push({ p, kind: "corner", key: "c" + i }));
  if (structure === "BCC") atoms.push({ p: [0, 0, 0], kind: "center", key: "b0" });
  if (structure === "FCC") faceCenters.forEach((p, i) => atoms.push({ p, kind: "face", key: "f" + i }));

  const edgeList = [
    [0, 1], [1, 2], [2, 3], [3, 0],
    [4, 5], [5, 6], [6, 7], [7, 4],
    [0, 4], [1, 5], [2, 6], [3, 7],
  ];

  const atomColor = structure === "BCC" ? COLORS.alpha : structure === "FCC" ? COLORS.gamma : COLORS.cementite;
  const atomSize = { corner: 16, center: 20, face: 17 }[atoms[0] ? "corner" : "corner"];

  return (
    <div style={{ perspective: 620 }} className="w-full flex items-center justify-center">
      <div
        style={{
          width: size, height: size, position: "relative",
          transformStyle: "preserve-3d",
          animation: "spin3d 9s linear infinite",
        }}
      >
        {edgeList.map(([a, b], i) => {
          const [x1, y1, z1] = corners[a];
          const [x2, y2, z2] = corners[b];
          const dx = x2 - x1, dy = y2 - y1, dz = z2 - z1;
          const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
          const midX = (x1 + x2) / 2, midY = (y1 + y2) / 2, midZ = (z1 + z2) / 2;
          const angleY = Math.atan2(dx, dz) * (180 / Math.PI);
          const angleZ = Math.atan2(dy, Math.sqrt(dx * dx + dz * dz)) * (180 / Math.PI);
          return (
            <div key={i} style={{
              position: "absolute", left: half, top: half,
              width: len, height: 2, background: COLORS.line, opacity: 0.85,
              transform: `translate3d(${midX}px, ${midY}px, ${midZ}px) rotateY(${angleY}deg) rotateZ(${-angleZ}deg) translate(-${len / 2}px, -1px)`,
              transformStyle: "preserve-3d",
            }} />
          );
        })}
        {atoms.map((a) => {
          const s = a.kind === "center" ? 22 : a.kind === "face" ? 18 : 15;
          return (
            <div key={a.key} style={{
              position: "absolute", left: half, top: half,
              width: s, height: s, borderRadius: "50%",
              background: `radial-gradient(circle at 32% 28%, #fff8 0%, ${atomColor} 55%, ${atomColor}cc 100%)`,
              boxShadow: `0 0 8px ${atomColor}88`,
              transform: `translate3d(${a.p[0]}px, ${a.p[1]}px, ${a.p[2]}px) translate(-${s / 2}px, -${s / 2}px)`,
            }} />
          );
        })}
      </div>
    </div>
  );
}

/* ============================================================
   MICROSTRUCTURE SVG PATTERNS
   ============================================================ */
function Microstructure({ type }) {
  const W = 220, H = 150;
  const grains = (n, seed) => {
    const arr = [];
    let s = seed;
    const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
    for (let i = 0; i < n; i++) arr.push({ x: rnd() * W, y: rnd() * H, r: 10 + rnd() * 16 });
    return arr;
  };

  let content;
  if (type === "molten") {
    content = (
      <>
        <defs>
          <radialGradient id="mg" cx="50%" cy="40%" r="70%">
            <stop offset="0%" stopColor="#ff8a4a" />
            <stop offset="100%" stopColor="#7a1f10" />
          </radialGradient>
        </defs>
        <rect width={W} height={H} fill="url(#mg)" />
        {grains(10, 3).map((g, i) => (
          <ellipse key={i} cx={g.x} cy={g.y} rx={g.r} ry={g.r * 0.5} fill="#ffb37a" opacity="0.25" />
        ))}
      </>
    );
  } else if (type === "delta" || type === "alpha") {
    const color = type === "delta" ? COLORS.delta : COLORS.alpha;
    content = (
      <>
        <rect width={W} height={H} fill="#20261e" />
        {grains(14, type === "delta" ? 7 : 11).map((g, i) => (
          <polygon key={i}
            points={Array.from({ length: 6 }, (_, k) => {
              const ang = (k / 6) * Math.PI * 2;
              return `${g.x + Math.cos(ang) * g.r},${g.y + Math.sin(ang) * g.r}`;
            }).join(" ")}
            fill="none" stroke={color} strokeWidth="1.4" opacity="0.8" />
        ))}
      </>
    );
  } else if (type === "gamma") {
    content = (
      <>
        <rect width={W} height={H} fill="#1a2a30" />
        {grains(12, 21).map((g, i) => (
          <polygon key={i}
            points={Array.from({ length: 7 }, (_, k) => {
              const ang = (k / 7) * Math.PI * 2;
              return `${g.x + Math.cos(ang) * g.r},${g.y + Math.sin(ang) * g.r}`;
            }).join(" ")}
            fill="none" stroke={COLORS.gamma} strokeWidth="1.4" opacity="0.85" />
        ))}
      </>
    );
  } else if (type === "pearlite" || type === "hypo" || type === "hyper") {
    content = (
      <>
        <rect width={W} height={H} fill="#221f24" />
        {Array.from({ length: 6 }).map((_, gi) => {
          const cx = 20 + (gi % 3) * 75, cy = 30 + Math.floor(gi / 3) * 75, rot = gi * 35;
          const lines = [];
          for (let i = -6; i < 6; i++) {
            lines.push(<line key={i} x1={cx - 34} y1={cy + i * 4} x2={cx + 34} y2={cy + i * 4}
              stroke={i % 2 === 0 ? COLORS.cementite : COLORS.alpha} strokeWidth="2.1" opacity="0.9"
              transform={`rotate(${rot} ${cx} ${cy})`} />);
          }
          return <g key={gi} clipPath="none">{lines}</g>;
        })}
        {type === "hypo" && <polygon points="0,0 60,0 30,150 0,150" fill={COLORS.alpha} opacity="0.18" />}
        {type === "hyper" && <>
          <line x1="10" y1="10" x2="60" y2="55" stroke={COLORS.cementite} strokeWidth="4" opacity="0.6" />
          <line x1="150" y1="20" x2="200" y2="70" stroke={COLORS.cementite} strokeWidth="4" opacity="0.6" />
        </>}
      </>
    );
  } else if (type === "ledeburite") {
    content = (
      <>
        <rect width={W} height={H} fill="#241d28" />
        {grains(9, 33).map((g, i) => (
          <circle key={i} cx={g.x} cy={g.y} r={g.r * 0.7} fill={COLORS.cementite} opacity="0.28" stroke={COLORS.cementite} strokeWidth="1" />
        ))}
        {Array.from({ length: 24 }).map((_, i) => (
          <line key={i} x1={(i * 37) % W} y1={(i * 53) % H} x2={((i * 37) % W) + 8} y2={((i * 53) % H) + 8}
            stroke={COLORS.alpha} strokeWidth="1.5" opacity="0.7" />
        ))}
      </>
    );
  } else if (type === "bainite") {
    content = (
      <>
        <rect width={W} height={H} fill="#1d2320" />
        {Array.from({ length: 20 }).map((_, i) => (
          <line key={i} x1={(i * 23) % W} y1={(i * 41) % H}
            x2={((i * 23) % W) + 22} y2={((i * 41) % H) + 6}
            stroke={COLORS.amber} strokeWidth="2" opacity="0.75" />
        ))}
      </>
    );
  } else if (type === "martensite") {
    content = (
      <>
        <rect width={W} height={H} fill="#241f2b" />
        {Array.from({ length: 16 }).map((_, i) => {
          const x = (i * 29) % W, y = (i * 47) % H, ang = (i * 37) % 180;
          return <rect key={i} x={x} y={y} width="34" height="4" fill={COLORS.cold}
            opacity="0.8" transform={`rotate(${ang} ${x + 17} ${y + 2})`} />;
        })}
      </>
    );
  } else {
    content = <rect width={W} height={H} fill="#222" />;
  }

  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height="150" style={{ borderRadius: 6, border: `1px solid ${COLORS.line}` }}>
      {content}
    </svg>
  );
}

/* ============================================================
   MAIN APP
   ============================================================ */
export default function App() {
  const [carbon, setCarbon] = useState(0);
  const [temp, setTemp] = useState(0);
  const [maxC, setMaxC] = useState(0);
  const [maxT, setMaxT] = useState(0);
  const [hover, setHover] = useState(null);
  const [showTie, setShowTie] = useState(true);
  const [showGate, setShowGate] = useState(false);
  const [quiz, setQuiz] = useState(null);
  const [quizResult, setQuizResult] = useState(null);
  const [playing, setPlaying] = useState(false);
  const [playMode, setPlayMode] = useState("cool"); // cool | heat
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef(null);
  const svgRef = useRef(null);
  const intervalRef = useRef(null);

  useEffect(() => {
    setMaxC((m) => Math.max(m, carbon));
    setMaxT((m) => Math.max(m, temp));
  }, [carbon, temp]);

  useEffect(() => {
    if (playing) {
      intervalRef.current = setInterval(() => {
        setTemp((t) => {
          const next = playMode === "cool" ? t - 1 : t + 1;
          if (next <= 0) { setPlaying(false); return 0; }
          if (next >= 1600) { setPlaying(false); return 1600; }
          return next;
        });
      }, 90);
    } else {
      clearInterval(intervalRef.current);
    }
    return () => clearInterval(intervalRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, playMode]);

  const region = useMemo(() => classifyRegion(carbon, temp), [carbon, temp]);
  const meta = PHASE_META[region] || PHASE_META.Liquid;
  const invariant = invariantNear(temp);
  const isTwoPhase = region && region.includes("+");
  const poly = region ? regionPoly(region) : null;
  const tie = isTwoPhase && poly ? tieLineAt(poly, temp) : null;

  let fracLeft = null, fracRight = null;
  if (tie) {
    const span = tie.right - tie.left;
    if (span > 0.0001) {
      fracRight = (carbon - tie.left) / span;
      fracLeft = 1 - fracRight;
      fracLeft = Math.min(1, Math.max(0, fracLeft));
      fracRight = Math.min(1, Math.max(0, fracRight));
    }
  }

  const microName = useMemo(() => {
    if (region === "Alpha+Cementite") return microDetailBelow727(carbon).name;
    if (region === "Gamma+Cementite") return microDetailAbove727(carbon).name;
    return meta.micro;
  }, [region, carbon, meta]);

  const microType = useMemo(() => {
    if (region === "Alpha+Cementite") return microDetailBelow727(carbon).type;
    if (region === "Gamma+Cementite") return microDetailAbove727(carbon).type;
    return meta.micro;
  }, [region, carbon, meta]);

  const crystalStructure = useMemo(() => {
    if (!region) return "FCC";
    if (region.startsWith("Alpha") || region.startsWith("Delta")) {
      if (region.includes("Gamma")) return "FCC"; // show austenite lattice when mixed - default primary shown separately
      return "BCC";
    }
    if (region.includes("Cementite") && !region.includes("Gamma") && !region.includes("Alpha")) return "ORTHO";
    if (region === "Gamma" || region.includes("Gamma")) return "FCC";
    return "FCC";
  }, [region]);

  const revealX = scaleX(Math.max(maxC, carbon));
  const revealYtop = scaleY(Math.max(maxT, temp));

  const handlePointer = useCallback((e) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const vbW = 848, vbH = 588;
    const x = ((e.clientX - rect.left) / rect.width) * vbW;
    const y = ((e.clientY - rect.top) / rect.height) * vbH;
    const c = invX(x), t = invY(y);
    if (c >= -0.05 && c <= CMAX + 0.05 && t >= -1 && t <= TMAX + 1) {
      const cc = Math.min(CMAX, Math.max(0, c));
      const tt = Math.min(TMAX, Math.max(0, t));
      setCarbon(Math.round(cc * 100) / 100);
      setTemp(Math.round(tt));
    }
  }, []);

  function jumpTo(name) {
    if (name === "peritectic") { setCarbon(0.1); setTemp(1495); }
    if (name === "eutectic") { setCarbon(4.3); setTemp(1147); }
    if (name === "eutectoid") { setCarbon(0.77); setTemp(727); }
    setPlaying(false);
  }

  function reset() {
    setCarbon(0); setTemp(0); setMaxC(0); setMaxT(0); setPlaying(false);
  }

  function exportPNG() {
    const svg = svgRef.current;
    if (!svg) return;
    const serializer = new XMLSerializer();
    const src = serializer.serializeToString(svg);
    const svg64 = btoa(unescape(encodeURIComponent(src)));
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 848 * 2; canvas.height = 588 * 2;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = COLORS.bg;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const link = document.createElement("a");
      link.download = "Fe-Fe3C-phase-diagram.png";
      link.href = canvas.toDataURL("image/png");
      link.click();
    };
    img.src = "data:image/svg+xml;base64," + svg64;
  }

  const QUIZ_BANK = [
    { q: "What is the maximum carbon solubility in austenite (γ)?", options: ["0.0218 wt%", "2.11 wt%", "0.77 wt%", "6.67 wt%"], a: 1 },
    { q: "The eutectoid reaction produces which microconstituent?", options: ["Ledeburite", "Bainite", "Pearlite", "Martensite"], a: 2 },
    { q: "At what temperature does the eutectoid reaction occur?", options: ["1147 °C", "1495 °C", "912 °C", "727 °C"], a: 3 },
    { q: "Austenite has which crystal structure?", options: ["BCC", "FCC", "HCP", "Orthorhombic"], a: 1 },
    { q: "Cementite (Fe₃C) contains what wt% carbon?", options: ["4.30", "2.11", "6.67", "0.77"], a: 2 },
    { q: "The peritectic reaction involves which phases?", options: ["L + γ → Fe₃C", "L + δ → γ", "γ → α + Fe₃C", "L → γ + Fe₃C"], a: 1 },
    { q: "A steel with 0.4 wt% C is classified as:", options: ["Hypereutectoid", "Eutectoid", "Hypoeutectoid", "Cast iron"], a: 2 },
  ];
  function newQuiz() {
    const q = QUIZ_BANK[Math.floor(Math.random() * QUIZ_BANK.length)];
    setQuiz(q); setQuizResult(null);
  }

  return (
    <div style={{
      background: COLORS.bg, color: COLORS.paper, minHeight: "100vh",
      fontFamily: "'IBM Plex Sans', sans-serif", padding: "18px 18px 32px",
    }}>
      <style>{`
        ${FONT_IMPORT}
        * { box-sizing: border-box; }
        @keyframes spin3d { from { transform: rotateX(-18deg) rotateY(0deg); } to { transform: rotateX(-18deg) rotateY(360deg); } }
        input[type=range] { -webkit-appearance:none; appearance:none; height:4px; border-radius:2px; outline:none; }
        input[type=range]::-webkit-slider-thumb { -webkit-appearance:none; appearance:none; width:16px; height:16px; border-radius:50%; cursor:pointer; border:2px solid ${COLORS.bg}; }
        .mono { font-family:'IBM Plex Mono', monospace; }
        .disp { font-family:'Oswald', sans-serif; }
        ::selection { background: ${COLORS.hot}; color:#fff; }
        .scrollbar::-webkit-scrollbar{ width:6px; }
        .scrollbar::-webkit-scrollbar-thumb{ background:${COLORS.line}; border-radius:3px; }
      `}</style>

      {/* HEADER */}
      <div className="flex items-center justify-between mb-4" style={{ borderBottom: `1px solid ${COLORS.line}`, paddingBottom: 14 }}>
        <div>
          <div className="disp" style={{ fontSize: 26, fontWeight: 600, letterSpacing: 0.5 }}>
            Fe–Fe<span style={{ fontSize: 16, verticalAlign: "sub" }}>3</span>C PHASE DIAGRAM
          </div>
          <div className="mono" style={{ fontSize: 11.5, color: COLORS.paperDim, marginTop: 2, letterSpacing: 1 }}>
            IRON–CEMENTITE EQUILIBRIUM SIMULATOR · 
          </div>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setShowGate((v) => !v)} className="mono" style={btnStyle(showGate)}>GATE NOTES</button>
          <button onClick={newQuiz} className="mono" style={btnStyle(!!quiz)}>QUIZ</button>
          <button onClick={exportPNG} className="mono" style={btnStyle(false)}>EXPORT PNG</button>
        </div>
      </div>

      <div className="flex gap-4" style={{ flexWrap: "wrap" }}>
        {/* DIAGRAM COLUMN */}
        <div style={{ flex: "1 1 640px", minWidth: 340 }}>
          <div style={{ background: COLORS.panel, border: `1px solid ${COLORS.line}`, borderRadius: 8, padding: 10 }}>
            <svg
              ref={svgRef}
              viewBox="0 0 848 588"
              style={{ width: "100%", height: "auto", cursor: "crosshair", touchAction: "none" }}
              onClick={handlePointer}
              onMouseMove={(e) => { if (e.buttons === 1) handlePointer(e); const svg = svgRef.current; if (svg) { const rect = svg.getBoundingClientRect(); const vbW = 848; const x = ((e.clientX - rect.left) / rect.width) * vbW; const c = invX(x); } }}
            >
              <defs>
                <clipPath id="revealClip">
                  <rect x={PLOT.left} y={revealYtop} width={Math.max(0, revealX - PLOT.left)} height={Math.max(0, PLOT.bottom - revealYtop)}
                    style={{ transition: "width 0.6s ease, height 0.6s ease, y 0.6s ease" }} />
                </clipPath>
              </defs>

              {/* background grid */}
              <rect x={PLOT.left} y={PLOT.top} width={PLOT.right - PLOT.left} height={PLOT.bottom - PLOT.top} fill="#171c23" />
              {Array.from({ length: 8 }).map((_, i) => {
                const t = (i / 7) * 1600;
                return <line key={"h" + i} x1={PLOT.left} x2={PLOT.right} y1={scaleY(t)} y2={scaleY(t)} stroke={COLORS.lineDim} strokeWidth="1" />;
              })}
              {Array.from({ length: 8 }).map((_, i) => {
                const c = (i / 7) * CMAX;
                return <line key={"v" + i} x1={scaleX(c)} x2={scaleX(c)} y1={PLOT.top} y2={PLOT.bottom} stroke={COLORS.lineDim} strokeWidth="1" />;
              })}

              {/* region fills + boundary lines — revealed progressively */}
              <g clipPath="url(#revealClip)">
                {REGIONS.map((r) => (
                  <polygon key={r.name} points={r.poly.map((p) => `${scaleX(p.c)},${scaleY(p.t)}`).join(" ")}
                    fill={REGION_COLOR[r.name]}
                    stroke="none"
                    onMouseEnter={() => setHover(r.name)}
                    onMouseLeave={() => setHover((h) => (h === r.name ? null : h))}
                  />
                ))}
                {[LIQUIDUS, DELTA_SOLIDUS, DELTA_SOLVUS, PERITECTIC_LINE, GAMMA_SOLIDUS, EUTECTIC_LINE, ACM_LINE, EUTECTOID_LINE, A3_LINE, ALPHA_SOLVUS, ALPHA_LOWT, CEMENTITE_LIQUIDUS].map((line, i) => (
                  <path key={i} d={pathFromPoints(line)} fill="none" stroke={COLORS.paper} strokeWidth="1.8" opacity="0.9" />
                ))}
                {/* vertical cementite line at 6.67% */}
                <line x1={scaleX(6.67)} x2={scaleX(6.67)} y1={scaleY(1600)} y2={scaleY(0)} stroke={COLORS.cementite} strokeWidth="2" opacity="0.85" />
              </g>

              {/* invariant reaction highlight */}
              {invariant && (
                <line x1={scaleX(0)} x2={scaleX(6.67)} y1={scaleY(temp)} y2={scaleY(temp)}
                  stroke={COLORS.hot} strokeWidth="1.6" strokeDasharray="3 3" opacity="0.55" />
              )}

              {/* tie line */}
              {showTie && tie && (
                <g>
                  <line x1={scaleX(tie.left)} x2={scaleX(tie.right)} y1={scaleY(temp)} y2={scaleY(temp)}
                    stroke={COLORS.amber} strokeWidth="1.6" strokeDasharray="5 3" />
                  <circle cx={scaleX(tie.left)} cy={scaleY(temp)} r="4" fill={COLORS.amber} />
                  <circle cx={scaleX(tie.right)} cy={scaleY(temp)} r="4" fill={COLORS.amber} />
                </g>
              )}

              {/* cursor marker */}
              <g>
                <line x1={scaleX(carbon)} x2={scaleX(carbon)} y1={PLOT.top} y2={PLOT.bottom} stroke={COLORS.hot} strokeWidth="0.8" strokeDasharray="2 3" opacity="0.5" />
                <line x1={PLOT.left} x2={PLOT.right} y1={scaleY(temp)} y2={scaleY(temp)} stroke={COLORS.hot} strokeWidth="0.8" strokeDasharray="2 3" opacity="0.5" />
                <circle cx={scaleX(carbon)} cy={scaleY(temp)} r="7" fill="none" stroke={COLORS.hot} strokeWidth="2.5" />
                <circle cx={scaleX(carbon)} cy={scaleY(temp)} r="2.5" fill={COLORS.hot} />
              </g>

              {/* axes */}
              <line x1={PLOT.left} x2={PLOT.right} y1={PLOT.bottom} y2={PLOT.bottom} stroke={COLORS.paper} strokeWidth="1.5" />
              <line x1={PLOT.left} x2={PLOT.left} y1={PLOT.top} y2={PLOT.bottom} stroke={COLORS.paper} strokeWidth="1.5" />
              {Array.from({ length: 8 }).map((_, i) => {
                const c = (i / 7) * CMAX;
                return <text key={i} x={scaleX(c)} y={PLOT.bottom + 18} textAnchor="middle" fontSize="11" fill={COLORS.paperDim} className="mono">{c.toFixed(1)}</text>;
              })}
              {Array.from({ length: 9 }).map((_, i) => {
                const t = (i / 8) * 1600;
                return <text key={i} x={PLOT.left - 10} y={scaleY(t) + 4} textAnchor="end" fontSize="11" fill={COLORS.paperDim} className="mono">{t.toFixed(0)}</text>;
              })}
              <text x={(PLOT.left + PLOT.right) / 2} y={575} textAnchor="middle" fontSize="13" fill={COLORS.paper} className="disp">CARBON CONTENT (wt% C)</text>
              <text x={20} y={(PLOT.top + PLOT.bottom) / 2} textAnchor="middle" fontSize="13" fill={COLORS.paper} className="disp" transform={`rotate(-90, 20, ${(PLOT.top + PLOT.bottom) / 2})`}>TEMPERATURE (°C)</text>

              {/* region labels (only where revealed enough) */}
              {maxC > 1 && maxT > 800 && <>
                <text x={scaleX(0.3)} y={scaleY(1550)} fontSize="11" fill={COLORS.paper} opacity="0.7" className="mono">L</text>
                <text x={scaleX(1.2)} y={scaleY(1300)} fontSize="11" fill={COLORS.paper} opacity="0.7" className="mono">γ (austenite)</text>
                <text x={scaleX(4.6)} y={scaleY(950)} fontSize="11" fill={COLORS.paper} opacity="0.7" className="mono">γ + Fe₃C</text>
                <text x={scaleX(0.15)} y={scaleY(400)} fontSize="11" fill={COLORS.paper} opacity="0.7" className="mono">α</text>
                <text x={scaleX(3.0)} y={scaleY(300)} fontSize="11" fill={COLORS.paper} opacity="0.7" className="mono">α + Fe₃C</text>
              </>}
            </svg>

            {hover && (
              <div className="mono" style={{ fontSize: 11, color: COLORS.paperDim, marginTop: 6 }}>
                Hovered region: <span style={{ color: COLORS.paper }}>{hover}</span>
              </div>
            )}
          </div>

          {/* SLIDERS */}
          <div style={{ background: COLORS.panel, border: `1px solid ${COLORS.line}`, borderRadius: 8, padding: 14, marginTop: 12 }}>
            <div className="flex justify-between items-center mb-1">
              <label className="mono" style={{ fontSize: 12, color: COLORS.paperDim }}>TEMPERATURE</label>
              <span className="mono" style={{ fontSize: 15, color: COLORS.hot, fontWeight: 600 }}>{temp}°C</span>
            </div>
            <input type="range" min={0} max={1600} step={1} value={temp}
              onChange={(e) => setTemp(Number(e.target.value))}
              style={{ width: "100%", background: `linear-gradient(90deg, ${COLORS.cold}, ${COLORS.hot} ${(temp / 1600) * 100}%, ${COLORS.lineDim} ${(temp / 1600) * 100}%)`, accentColor: COLORS.hot }} />

            <div className="flex justify-between items-center mb-1 mt-3">
              <label className="mono" style={{ fontSize: 12, color: COLORS.paperDim }}>CARBON CONTENT</label>
              <span className="mono" style={{ fontSize: 15, color: COLORS.amber, fontWeight: 600 }}>{carbon.toFixed(2)} wt%</span>
            </div>
            <input type="range" min={0} max={6.67} step={0.01} value={carbon}
              onChange={(e) => setCarbon(Number(e.target.value))}
              style={{ width: "100%", background: `linear-gradient(90deg, ${COLORS.panel2}, ${COLORS.amber} ${(carbon / 6.67) * 100}%, ${COLORS.lineDim} ${(carbon / 6.67) * 100}%)`, accentColor: COLORS.amber }} />

            <div className="flex gap-2 mt-4 flex-wrap">
              <button onClick={() => setPlaying((p) => !p)} className="mono" style={btnStyle(playing)}>{playing ? "PAUSE ❚❚" : "PLAY ►"}</button>
              <button onClick={() => setPlayMode((m) => (m === "cool" ? "heat" : "cool"))} className="mono" style={btnStyle(false)}>
                MODE: {playMode === "cool" ? "COOLING ↓" : "HEATING ↑"}
              </button>
              <button onClick={() => setTemp((t) => Math.max(0, t - 10))} className="mono" style={btnStyle(false)}>STEP −1°</button>
              <button onClick={() => setTemp((t) => Math.min(1600, t + 10))} className="mono" style={btnStyle(false)}>STEP +1°</button>
              <button onClick={reset} className="mono" style={btnStyle(false, COLORS.hot)}>RESET / BLANK</button>
              <label className="mono flex items-center gap-1" style={{ fontSize: 11, color: COLORS.paperDim }}>
                <input type="checkbox" checked={showTie} onChange={(e) => setShowTie(e.target.checked)} /> tie-line
              </label>
            </div>
          </div>

          {/* INVARIANT REACTIONS */}
          <div style={{ background: COLORS.panel, border: `1px solid ${COLORS.line}`, borderRadius: 8, padding: 14, marginTop: 12 }}>
            <div className="disp" style={{ fontSize: 15, marginBottom: 8, letterSpacing: 0.5 }}>INVARIANT REACTIONS</div>
            <div className="flex gap-3 flex-wrap">
              {Object.entries(INVARIANTS).map(([key, inv]) => (
                <div key={key} onClick={() => jumpTo(key)}
                  style={{
                    flex: "1 1 220px", cursor: "pointer", padding: 10, borderRadius: 6,
                    border: `1px solid ${invariant === key ? COLORS.hot : COLORS.line}`,
                    background: invariant === key ? "rgba(217,72,31,0.12)" : COLORS.panel2,
                  }}>
                  <div className="mono" style={{ fontSize: 12, color: COLORS.hot, fontWeight: 600 }}>{inv.title.toUpperCase()}</div>
                  <div className="mono" style={{ fontSize: 11, color: COLORS.paperDim, margin: "3px 0" }}>{inv.temp} · {inv.comp}</div>
                  <div style={{ fontSize: 12.5, lineHeight: 1.4 }}>{inv.text}</div>
                </div>
              ))}
            </div>
          </div>

          {showGate && (
            <div style={{ background: COLORS.panel, border: `1px solid ${COLORS.amber}`, borderRadius: 8, padding: 14, marginTop: 12 }}>
              <div className="disp" style={{ fontSize: 15, marginBottom: 8, color: COLORS.amber }}>GATE METALLURGICAL ENGINEERING — QUICK REFERENCE</div>
              <table className="mono" style={{ width: "100%", fontSize: 12, borderCollapse: "collapse" }}>
                <tbody>
                  <tr><td style={tdS}>Peritectic</td><td style={tdS}>1495 °C</td><td style={tdS}>L(0.53)+δ(0.09)→γ(0.17)</td></tr>
                  <tr><td style={tdS}>Eutectic</td><td style={tdS}>1147 °C</td><td style={tdS}>L(4.30)→γ(2.11)+Fe₃C(6.67)</td></tr>
                  <tr><td style={tdS}>Eutectoid</td><td style={tdS}>727 °C</td><td style={tdS}>γ(0.77)→α(0.0218)+Fe₃C(6.67)</td></tr>
                  <tr><td style={tdS}>Max C in γ</td><td style={tdS}>2.11 wt%</td><td style={tdS}>at 1147 °C, FCC</td></tr>
                  <tr><td style={tdS}>Max C in α</td><td style={tdS}>0.0218 wt%</td><td style={tdS}>at 727 °C, BCC</td></tr>
                  <tr><td style={tdS}>Fe₃C composition</td><td style={tdS}>6.67 wt% C</td><td style={tdS}>Orthorhombic, hard & brittle</td></tr>
                  <tr><td style={tdS}>Pure Fe melting pt.</td><td style={tdS}>1538 °C</td><td style={tdS}>δ (BCC) forms first on solidification</td></tr>
                  <tr><td style={tdS}>γ→α transform (pure Fe)</td><td style={tdS}>912 °C</td><td style={tdS}>A3 point</td></tr>
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* SIDE PANEL */}
        <div style={{ flex: "1 1 320px", minWidth: 300 }} className="scrollbar">
          <div style={{ background: COLORS.panel, border: `1px solid ${COLORS.line}`, borderRadius: 8, padding: 16 }}>
            <div className="disp" style={{ fontSize: 15, marginBottom: 10, letterSpacing: 0.5, color: COLORS.hot }}>SELECTED STATE POINT</div>
            <Row label="Temperature" value={`${temp} °C`} />
            <Row label="Carbon Content" value={`${carbon.toFixed(2)} wt%`} />
            <Row label="Phase Region" value={region ? region.replace(/([A-Z])/g, " $1").trim() : "—"} />
            <Row label="Phase Name(s)" value={meta.phases} />
            <Row label="Crystal Structure" value={meta.crystal} />
            <Row label="Stable Phase(s)" value={meta.stable} small />
            <Row label="Carbon Solubility Limit" value={meta.solubility} small />
            <Row label="Invariant Reaction" value={invariant ? INVARIANTS[invariant].title + " (" + INVARIANTS[invariant].eq + ")" : "None at this temperature"} small />
            <Row label="Critical Temperature" value={invariant ? INVARIANTS[invariant].temp : region === "Alpha+Gamma" || region === "Gamma" ? "A3 ≈ 912→727 °C" : region && region.includes("Cementite") ? "Acm / A1 ≈ 727–1147 °C" : "—"} />
            <Row label="Cooling / Heating Path" value={playing ? (playMode === "cool" ? "Continuous cooling in progress" : "Continuous heating in progress") : "Static — drag sliders or press Play"} small />
            <Row label="Phase Stability" value={region === "Liquid" ? "Unstable solid — fully molten" : "Thermodynamically stable equilibrium phase(s) at this T,C"} small />
          </div>

          {isTwoPhase && tie && (
            <div style={{ background: COLORS.panel, border: `1px solid ${COLORS.amber}`, borderRadius: 8, padding: 16, marginTop: 12 }}>
              <div className="disp" style={{ fontSize: 15, marginBottom: 8, color: COLORS.amber }}>LEVER RULE CALCULATOR</div>
              <div className="mono" style={{ fontSize: 12, color: COLORS.paperDim, marginBottom: 8 }}>
                Tie-line at {temp}°C: {tie.left.toFixed(3)}% ↔ {tie.right.toFixed(3)}%
              </div>
              {fracLeft !== null ? (
                <>
                  <div style={{ display: "flex", height: 22, borderRadius: 4, overflow: "hidden", border: `1px solid ${COLORS.line}` }}>
                    <div style={{ width: `${fracLeft * 100}%`, background: COLORS.gamma }} />
                    <div style={{ width: `${fracRight * 100}%`, background: COLORS.cementite }} />
                  </div>
                  <div className="mono flex justify-between mt-2" style={{ fontSize: 12 }}>
                    <span style={{ color: COLORS.gamma }}>Left phase: {(fracLeft * 100).toFixed(1)}%</span>
                    <span style={{ color: COLORS.cementite }}>Right phase: {(fracRight * 100).toFixed(1)}%</span>
                  </div>
                  <div className="mono" style={{ fontSize: 10.5, color: COLORS.paperDim, marginTop: 6 }}>
                    Wf(right) = (C₀ − C_left)/(C_right − C_left) = ({carbon.toFixed(2)} − {tie.left.toFixed(2)})/({tie.right.toFixed(2)} − {tie.left.toFixed(2)})
                  </div>
                </>
              ) : <div className="mono" style={{ fontSize: 12 }}>Tie-line undefined at this exact point.</div>}
            </div>
          )}

          <div style={{ background: COLORS.panel, border: `1px solid ${COLORS.line}`, borderRadius: 8, padding: 16, marginTop: 12 }}>
            <div className="disp" style={{ fontSize: 15, marginBottom: 8, letterSpacing: 0.5 }}>CRYSTAL STRUCTURE</div>
            <UnitCell structure={crystalStructure} />
            <div className="mono" style={{ fontSize: 11, color: COLORS.paperDim, textAlign: "center", marginTop: 6 }}>
              {crystalStructure === "BCC" && "Body-Centered Cubic — 2 atoms/cell, coordination 8"}
              {crystalStructure === "FCC" && "Face-Centered Cubic — 4 atoms/cell, coordination 12"}
              {crystalStructure === "ORTHO" && "Orthorhombic Fe₃C (simplified schematic) — complex 16-atom cell"}
            </div>
          </div>

          <div style={{ background: COLORS.panel, border: `1px solid ${COLORS.line}`, borderRadius: 8, padding: 16, marginTop: 12 }}>
            <div className="disp" style={{ fontSize: 15, marginBottom: 8, letterSpacing: 0.5 }}>MICROSTRUCTURE</div>
            <Microstructure type={microType} />
            <div style={{ fontSize: 12.5, marginTop: 8, lineHeight: 1.4 }}>{microName}</div>
          </div>

          <div style={{ background: COLORS.panel, border: `1px solid ${COLORS.line}`, borderRadius: 8, padding: 16, marginTop: 12 }}>
            <div className="disp" style={{ fontSize: 15, marginBottom: 8, letterSpacing: 0.5 }}>WHY THIS TRANSFORMATION OCCURS</div>
            <ExplainText region={region} />
          </div>

          {quiz && (
            <div style={{ background: COLORS.panel, border: `1px solid ${COLORS.hot}`, borderRadius: 8, padding: 16, marginTop: 12 }}>
              <div className="disp" style={{ fontSize: 15, marginBottom: 8, color: COLORS.hot }}>QUIZ MODE</div>
              <div style={{ fontSize: 13, marginBottom: 10 }}>{quiz.q}</div>
              <div className="flex flex-col gap-2">
                {quiz.options.map((opt, i) => (
                  <button key={i} onClick={() => setQuizResult(i)} className="mono"
                    style={{
                      textAlign: "left", padding: "7px 10px", borderRadius: 5, fontSize: 12,
                      border: `1px solid ${quizResult === null ? COLORS.line : i === quiz.a ? "#5fbf6a" : i === quizResult ? COLORS.hot : COLORS.line}`,
                      background: quizResult === null ? COLORS.panel2 : i === quiz.a ? "rgba(95,191,106,0.15)" : i === quizResult ? "rgba(217,72,31,0.15)" : COLORS.panel2,
                      color: COLORS.paper, cursor: "pointer",
                    }}>{opt}</button>
                ))}
              </div>
              {quizResult !== null && (
                <div className="mono" style={{ fontSize: 12, marginTop: 8, color: quizResult === quiz.a ? "#5fbf6a" : COLORS.hot }}>
                  {quizResult === quiz.a ? "Correct." : "Not quite."} <span onClick={newQuiz} style={{ textDecoration: "underline", cursor: "pointer", color: COLORS.paperDim }}>Next question →</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function btnStyle(active, color) {
  return {
    fontSize: 11.5, padding: "7px 12px", borderRadius: 5, cursor: "pointer",
    border: `1px solid ${active ? (color || COLORS.hot) : COLORS.line}`,
    background: active ? "rgba(217,72,31,0.18)" : COLORS.panel2,
    color: active ? (color || COLORS.hot) : COLORS.paper,
  };
}
const tdS = { border: `1px solid ${COLORS.line}`, padding: "5px 8px" };

function Row({ label, value, small }) {
  return (
    <div style={{ marginBottom: 9, paddingBottom: 9, borderBottom: `1px solid ${COLORS.lineDim}` }}>
      <div className="mono" style={{ fontSize: 10.5, color: COLORS.paperDim, letterSpacing: 0.5, textTransform: "uppercase" }}>{label}</div>
      <div style={{ fontSize: small ? 12.5 : 14, marginTop: 2, lineHeight: 1.35 }}>{value}</div>
    </div>
  );
}

function ExplainText({ region }) {
  const texts = {
    Liquid: "Above the liquidus, thermal energy exceeds the lattice cohesive energy — atoms have no fixed positions and the iron-carbon mixture is fully molten.",
    Delta: "δ-ferrite is the first solid to nucleate on cooling from the melt. Its open BCC lattice has room for only a little interstitial carbon (~0.09 wt% max).",
    "Delta+Liquid": "As cooling continues past the liquidus, δ-ferrite nucleates and grows while carbon partitions preferentially into the remaining liquid, which becomes richer in carbon (Gibbs free energy is minimized by this partitioning).",
    "Delta+Gamma": "At the peritectic isotherm the existing δ and liquid react: carbon diffuses from the liquid into δ, restructuring the lattice from BCC to FCC to form austenite (γ) directly at the solid/solid/liquid interface.",
    "Gamma+Liquid": "Beyond the peritectic point, austenite (FCC) becomes the primary solidifying phase. FCC packs more densely but has larger octahedral interstices, allowing it to dissolve far more carbon than δ or α.",
    Gamma: "Austenite is stable because its FCC structure has larger interstitial sites than BCC, letting carbon atoms sit with less lattice strain — lowering the Gibbs free energy relative to ferrite at these temperatures.",
    "Liquid+Cementite": "For carbon contents above 4.30 wt%, cementite (a hard, brittle iron carbide) crystallizes directly from the liquid before austenite does, since the liquid is locally supersaturated in carbon relative to the γ solvus.",
    "Gamma+Cementite": "Below the Acm line, austenite can no longer hold all the dissolved carbon as temperature drops (solubility falls with T), so excess carbon precipitates out as proeutectoid cementite at grain boundaries.",
    Alpha: "α-ferrite is the room-temperature-stable form of iron. Its BCC structure has very small interstitial sites, so essentially all carbon must be expelled — solubility collapses from 0.77% (as γ) to ~0.02% max.",
    "Alpha+Gamma": "Between the A3 and A1 lines, cooling austenite nucleates BCC ferrite at grain boundaries. Carbon rejected by the growing ferrite diffuses into the remaining, shrinking austenite, enriching it toward the eutectoid composition.",
    "Alpha+Cementite": "Below 727 °C no austenite can exist. On slow cooling through the eutectoid isotherm, austenite decomposes cooperatively into alternating lamellae of ferrite and cementite (pearlite) via short-range carbon diffusion — a classic nucleation-and-growth solid-state reaction driven by the Gibbs free energy difference between γ and (α+Fe₃C).",
  };
  return <div style={{ fontSize: 12.5, lineHeight: 1.5 }}>{texts[region] || texts.Liquid}</div>;
}
