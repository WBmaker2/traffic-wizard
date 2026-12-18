// 신호등 마술사 — Traffic Light Wizard
// Canvas 2D + WebAudio only. No external assets.
//
// 조작: 화면 아래 D-패드(또는 W/A/S/D · 방향키)로 차가 오는 쪽의 초록불을 켭니다.
//       초록불은 한 번에 한 방향만 켜지며, 교차로 안의 차가 모두 빠져나가기 전에
//       신호를 바꾸면 다른 방향 차와 부딪힙니다.
// 목표: 사고 없이 레벨 목표 대수만큼 차를 통과시키면 클리어. 빠르고 안전할수록 별이 많아집니다.

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

// ---------------------------------------------------------------------------
// DOM
// ---------------------------------------------------------------------------
const $ = (id) => document.getElementById(id);
const ui = {
  hud: $("hud"),
  score: $("score"),
  comboPill: $("combo-pill"),
  levelTag: $("level-tag"),
  passed: $("passed"),
  target: $("target"),
  goalFill: $("goal-fill"),
  hearts: $("hearts"),
  timer: $("timer"),
  muteBtn: $("mute-btn"),
  iconSoundOn: $("icon-sound-on"),
  iconSoundOff: $("icon-sound-off"),
  pauseBtn: $("pause-btn"),
  levelBanner: $("level-banner"),
  bannerTitle: $("banner-title"),
  bannerTip: $("banner-tip"),
  pad: $("pad"),
  titleScreen: $("title-screen"),
  titleStars: $("title-stars"),
  titleCleared: $("title-cleared"),
  startBtn: $("start-btn"),
  startLabel: $("start-label"),
  levelsBtn: $("levels-btn"),
  updatesBtn: $("updates-btn"),
  levelSelectScreen: $("levelselect-screen"),
  levelGrid: $("level-grid"),
  levelsCloseBtn: $("levels-close-btn"),
  pauseScreen: $("pause-screen"),
  resumeBtn: $("resume-btn"),
  restartPauseBtn: $("restart-pause-btn"),
  levelsPauseBtn: $("levels-pause-btn"),
  clearScreen: $("clear-screen"),
  clearLevelName: $("clear-level-name"),
  resultStars: $("result-stars"),
  clearNote: $("clear-note"),
  statScore: $("stat-score"),
  statTime: $("stat-time"),
  statCombo: $("stat-combo"),
  nextBtn: $("next-btn"),
  retryClearBtn: $("retry-clear-btn"),
  levelsClearBtn: $("levels-clear-btn"),
  failScreen: $("fail-screen"),
  failPassed: $("fail-passed"),
  failCrashes: $("fail-crashes"),
  failRetryBtn: $("fail-retry-btn"),
  levelsFailBtn: $("levels-fail-btn"),
  updatesScreen: $("updates-screen"),
  updatesCloseBtn: $("updates-close-btn"),
  live: $("live-region"),
};
const padButtons = [...document.querySelectorAll(".pad-btn")];
const heartEls = [...ui.hearts.querySelectorAll(".heart")];
const starEls = [...ui.resultStars.querySelectorAll(".star-icon")];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const lerp = (a, b, k) => a + (b - a) * k;
const rand = (a, b) => a + Math.random() * (b - a);
const mod = (n, m) => ((n % m) + m) % m;
const fmt = (n) => Math.round(n).toLocaleString("ko-KR");

function fmtTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function readStore(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : v;
  } catch {
    return fallback;
  }
}

function writeStore(key, value) {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    /* storage unavailable — game still works */
  }
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t0 = Math.imul(a ^ (a >>> 15), 1 | a);
    t0 = (t0 + Math.imul(t0 ^ (t0 >>> 7), 61 | t0)) ^ t0;
    return ((t0 ^ (t0 >>> 14)) >>> 0) / 4294967296;
  };
}

function rotPt(x, y, k) {
  let px = x;
  let py = y;
  for (let i = 0; i < k; i++) {
    const nx = -py;
    py = px;
    px = nx;
  }
  return { x: px, y: py };
}

function roundRectPath(c, x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  c.beginPath();
  c.moveTo(x + rr, y);
  c.lineTo(x + w - rr, y);
  c.quadraticCurveTo(x + w, y, x + w, y + rr);
  c.lineTo(x + w, y + h - rr);
  c.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  c.lineTo(x + rr, y + h);
  c.quadraticCurveTo(x, y + h, x, y + h - rr);
  c.lineTo(x, y + rr);
  c.quadraticCurveTo(x, y, x + rr, y);
  c.closePath();
}

/** Rounded rect with only one rounded corner: 'tl' | 'tr' | 'br' | 'bl'. */
function rrCornerPath(c, x0, y0, x1, y1, corner, r) {
  c.beginPath();
  if (corner === "tl") {
    c.moveTo(x0 + r, y0);
    c.lineTo(x1, y0);
    c.lineTo(x1, y1);
    c.lineTo(x0, y1);
    c.lineTo(x0, y0 + r);
    c.quadraticCurveTo(x0, y0, x0 + r, y0);
  } else if (corner === "tr") {
    c.moveTo(x0, y0);
    c.lineTo(x1 - r, y0);
    c.quadraticCurveTo(x1, y0, x1, y0 + r);
    c.lineTo(x1, y1);
    c.lineTo(x0, y1);
  } else if (corner === "br") {
    c.moveTo(x0, y0);
    c.lineTo(x1, y0);
    c.lineTo(x1, y1 - r);
    c.quadraticCurveTo(x1, y1, x1 - r, y1);
    c.lineTo(x0, y1);
  } else {
    c.moveTo(x0, y0);
    c.lineTo(x1, y0);
    c.lineTo(x1, y1);
    c.lineTo(x0 + r, y1);
    c.quadraticCurveTo(x0, y1, x0, y1 - r);
  }
  c.closePath();
}

let prefersReducedMotion = false;
try {
  prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
} catch {
  /* ignore */
}

// ---------------------------------------------------------------------------
// Audio — synthesized with WebAudio, no files
// ---------------------------------------------------------------------------
const sound = (() => {
  const VOLUME = 0.9;
  const PENTA = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98, 1760.0];
  let ac = null;
  let master = null;
  let ambGain = null;
  let ambStarted = false;
  let muted = readStore("traffic-wizard-muted", "0") === "1";
  let ducked = false;

  function ensure() {
    if (ac) {
      if (ac.state === "suspended") ac.resume().catch(() => {});
      return ac;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ac = new AC();
    } catch {
      ac = null;
      return null;
    }
    master = ac.createGain();
    master.gain.value = muted ? 0 : VOLUME;
    master.connect(ac.destination);
    startAmbient();
    if (ac.state === "suspended") ac.resume().catch(() => {});
    return ac;
  }

  function startAmbient() {
    if (ambStarted || !ac) return;
    ambStarted = true;
    ambGain = ac.createGain();
    ambGain.gain.value = 0.45;
    ambGain.connect(master);

    // gentle city hum: low-passed noise + soft pad
    const len = ac.sampleRate * 2;
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const d = buf.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.02 * w) / 1.02;
      d[i] = lastOut * 3.0;
    }
    const src = ac.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const lp = ac.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 420;
    const ng = ac.createGain();
    ng.gain.value = 0.1;
    src.connect(lp);
    lp.connect(ng);
    ng.connect(ambGain);
    src.start();

    const pad = (freq, type, gain) => {
      const o = ac.createOscillator();
      o.type = type;
      o.frequency.value = freq;
      const g = ac.createGain();
      g.gain.value = gain;
      o.connect(g);
      g.connect(ambGain);
      o.start();
    };
    pad(110, "sine", 0.03);
    pad(164.81, "sine", 0.018);
    pad(220.0, "triangle", 0.006);

    const lfo = ac.createOscillator();
    lfo.frequency.value = 0.09;
    const lfoG = ac.createGain();
    lfoG.gain.value = 0.09;
    lfo.connect(lfoG);
    lfoG.connect(ambGain.gain);
    lfo.start();
  }

  function tone(freq, type, when, dur, gain, freqEnd) {
    if (!ac) return;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, when);
    if (freqEnd) o.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), when + dur);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), when + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    o.connect(g);
    g.connect(master);
    o.start(when);
    o.stop(when + dur + 0.05);
  }

  function noise(when, dur, gain, cutoff, type = "lowpass") {
    if (!ac) return;
    const len = Math.max(1, Math.floor(ac.sampleRate * dur));
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.4);
    const src = ac.createBufferSource();
    src.buffer = buf;
    const f = ac.createBiquadFilter();
    f.type = type;
    f.frequency.value = cutoff;
    const g = ac.createGain();
    g.gain.setValueAtTime(gain, when);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    src.connect(f);
    f.connect(g);
    g.connect(master);
    src.start(when);
  }

  function applyDuck() {
    if (!ac || !ambGain) return;
    ambGain.gain.setTargetAtTime(ducked ? 0.2 : 0.45, ac.currentTime, 0.12);
  }

  return {
    ensure,
    debugState: () => ({ created: !!ac, state: ac ? ac.state : "none", muted, ducked }),
    isMuted: () => muted,
    setMuted(next) {
      muted = next;
      writeStore("traffic-wizard-muted", muted ? "1" : "0");
      if (!muted) ensure();
      if (ac && master) master.gain.setTargetAtTime(muted ? 0 : VOLUME, ac.currentTime, 0.03);
    },
    toggleMuted() {
      this.setMuted(!muted);
      return muted;
    },
    setDucked(next) {
      ducked = next;
      applyDuck();
    },
    playStart() {
      if (!ac) return;
      const n = ac.currentTime;
      tone(523.25, "sine", n, 0.4, 0.07);
      tone(783.99, "triangle", n + 0.09, 0.5, 0.06);
      noise(n, 0.4, 0.03, 1200);
    },
    playSwitch() {
      if (!ac) return;
      const n = ac.currentTime;
      tone(659.25, "sine", n, 0.22, 0.09);
      tone(987.77, "triangle", n + 0.055, 0.28, 0.075);
      noise(n, 0.12, 0.018, 5200, "highpass");
    },
    playTick() {
      if (!ac) return;
      tone(520, "sine", ac.currentTime, 0.06, 0.035);
    },
    playDeny() {
      if (!ac) return;
      tone(170, "triangle", ac.currentTime, 0.12, 0.06, 120);
    },
    playPass(combo, golden) {
      if (!ac) return;
      const n = ac.currentTime;
      if (golden) {
        [783.99, 987.77, 1174.66, 1567.98].forEach((f, i) => {
          tone(f, "triangle", n + i * 0.055, 0.34, 0.1);
          tone(f * 2, "sine", n + i * 0.055, 0.2, 0.028);
        });
        noise(n, 0.22, 0.02, 5000, "highpass");
      } else {
        const f = PENTA[(combo - 1) % PENTA.length];
        tone(f, "triangle", n, 0.22, 0.1);
        tone(f * 2, "sine", n, 0.14, 0.03);
      }
    },
    playCrash() {
      if (!ac) return;
      const n = ac.currentTime;
      tone(760, "sawtooth", n, 0.26, 0.1, 190);
      noise(n, 0.3, 0.22, 950);
      tone(86, "sine", n, 0.34, 0.22, 46);
      tone(392, "triangle", n + 0.16, 0.13, 0.05);
      tone(349.23, "triangle", n + 0.3, 0.2, 0.05);
    },
    playSiren() {
      if (!ac) return;
      const n = ac.currentTime;
      tone(760, "sine", n, 0.16, 0.04);
      tone(920, "sine", n + 0.17, 0.18, 0.04);
    },
    playDelay() {
      if (!ac) return;
      const n = ac.currentTime;
      tone(523.25, "triangle", n, 0.2, 0.08);
      tone(349.23, "triangle", n + 0.16, 0.32, 0.08, 240);
    },
    playClear() {
      if (!ac) return;
      const n = ac.currentTime;
      [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, i) => {
        tone(f, "triangle", n + i * 0.09, 0.5, 0.105);
        tone(f / 2, "sine", n + i * 0.09, 0.45, 0.04);
      });
      noise(n + 0.1, 0.5, 0.03, 6000, "highpass");
    },
    playFail() {
      if (!ac) return;
      const n = ac.currentTime;
      [392.0, 329.63, 261.63].forEach((f, i) => {
        tone(f, "triangle", n + i * 0.16, 0.55, 0.085);
        tone(f / 2, "sine", n + i * 0.16, 0.55, 0.04);
      });
    },
  };
})();

// ---------------------------------------------------------------------------
// Geometry (base units, scaled by U)
// ---------------------------------------------------------------------------
const BOX = 86; // intersection half-size
const STOP = 112; // stop-line distance from center
const CW_IN = 88;
const CW_OUT = 106;
const LANE = 42;
const GAP = 26;
const ACCEL = 340;
const BRAKE = 520;
const PATH_EXIT = 300;
const INNER = BOX + 30; // inner city plot starts 30 base units beyond the road edge

// Direction order matches the D-pad data-dir: 0=N(top) 1=E(right) 2=S(bottom) 3=W(left)
const DIR_KEYS = ["N", "E", "S", "W"];
const KEY_TO_DIR = { N: 0, E: 1, S: 2, W: 3 };
const KEY_DIR = {
  KeyW: 0, ArrowUp: 0,
  KeyD: 1, ArrowRight: 1,
  KeyS: 2, ArrowDown: 2,
  KeyA: 3, ArrowLeft: 3,
};

const VEHICLES = {
  car: { len: 46, width: 28, cruise: 190, colors: ["#ff7b7b", "#ffcc4d", "#4fd1b5", "#5bb8ff", "#b48cff", "#ff9f5a", "#f2f5f8"] },
  bus: { len: 78, width: 30, cruise: 160, colors: ["#ffd44d"] },
  truck: { len: 70, width: 30, cruise: 165, colors: ["#ff9f5a", "#7ec8ff"] },
  ambulance: { len: 60, width: 30, cruise: 195, colors: ["#ffffff"] },
};

const PALETTES = {
  day: {
    ground: "#f6eddc", sidewalk: "#e9dfce", inner: "#cfe6bb", plotBorder: "rgba(31,45,58,0.07)",
    road: "#5d6c7e", roadEdge: "#4a5868", yellow: "#ffd166", cross: "#fff7e8", line: "#fff3d6",
    wall: "#fff8ec", window: "#a8dcf2", windowFrame: "#ffffff", door: "#9a6a48",
    signBg: "#fffdf6", signText: "#4c3a2a", shopShadow: "rgba(40,50,70,0.16)",
    tree1: "#7ccf8a", tree2: "#5bb974", treeHi: "#a6e0a8", trunk: "#a9764d",
    roofs: { flower: "#ff9c8a", snack: "#ffd36e", book: "#b7a4f5", cafe: "#6fd6c4" },
    night: false, tint: null,
  },
  sunset: {
    ground: "#f7dcc4", sidewalk: "#ecc7ae", inner: "#dfc58c", plotBorder: "rgba(60,35,30,0.08)",
    road: "#63516b", roadEdge: "#50405a", yellow: "#ffc56b", cross: "#fff1dd", line: "#ffe9c9",
    wall: "#fff2e0", window: "#ffd08a", windowFrame: "#fff7e8", door: "#8d5a45",
    signBg: "#fff8ec", signText: "#5a3a2c", shopShadow: "rgba(70,35,35,0.18)",
    tree1: "#8fbf7a", tree2: "#6da868", treeHi: "#b6d690", trunk: "#9c6a48",
    roofs: { flower: "#ff8d7a", snack: "#ffc45c", book: "#a891ef", cafe: "#5fc9bb" },
    night: false, tint: "rgba(255, 140, 60, 0.10)",
  },
  night: {
    ground: "#1b2740", sidewalk: "#253252", inner: "#1f3a4a", plotBorder: "rgba(0,0,0,0.25)",
    road: "#151f33", roadEdge: "#0c1526", yellow: "#ffcf5c", cross: "#dfe9ff", line: "#c9d8f5",
    wall: "#314060", window: "#ffd980", windowFrame: "#4a5c82", door: "#4a3b52",
    signBg: "#243250", signText: "#fff1c4", shopShadow: "rgba(0,0,0,0.35)",
    tree1: "#2f6f63", tree2: "#275a58", treeHi: "#3d8a7a", trunk: "#3b3348",
    roofs: { flower: "#b65f6d", snack: "#c29a4c", book: "#7d70bd", cafe: "#3f9a97" },
    night: true, tint: "rgba(8, 12, 34, 0.22)",
  },
};

const SHOP_LABELS = { flower: "꽃집", snack: "분식", book: "서점", cafe: "카페" };

// ---------------------------------------------------------------------------
// Paths — built once, in base units relative to intersection center
// ---------------------------------------------------------------------------
const PATHS = buildAllPaths();

function buildNActionPaths() {
  const stop = { x: -LANE, y: -STOP };
  const out = {};

  // straight: [N_stop → straight down]
  out.straight = [stop, { x: stop.x, y: stop.y + PATH_EXIT }];

  // right turn: N heading +y → west heading -x, exit lane y = -LANE
  {
    const R = 34;
    const pts = [stop, { x: -LANE, y: -LANE - R }];
    const cxArc = -LANE - R;
    const cyArc = -LANE - R;
    const segs = 8;
    for (let i = 1; i <= segs; i++) {
      const a = (i / segs) * (Math.PI / 2);
      pts.push({ x: cxArc + R * Math.cos(a), y: cyArc + R * Math.sin(a) });
    }
    pts.push({ x: -LANE - R - PATH_EXIT, y: -LANE });
    out.right = pts;
  }

  // left turn: N heading +y → east heading +x, exit lane y = +LANE
  {
    const R = 58;
    const pts = [stop, { x: -LANE, y: LANE - R }];
    const cxArc = -LANE + R;
    const cyArc = LANE - R;
    const segs = 8;
    for (let i = 1; i <= segs; i++) {
      const a = Math.PI - (i / segs) * (Math.PI / 2);
      pts.push({ x: cxArc + R * Math.cos(a), y: cyArc + R * Math.sin(a) });
    }
    pts.push({ x: -LANE + R + PATH_EXIT, y: LANE });
    out.left = pts;
  }

  return out;
}

function buildAllPaths() {
  const nPaths = buildNActionPaths();
  const all = [];
  for (let k = 0; k < 4; k++) {
    const entry = {};
    for (const action of ["straight", "right", "left"]) {
      const pts = nPaths[action].map((p) => rotPt(p.x, p.y, k));
      const cum = [0];
      for (let i = 1; i < pts.length; i++) {
        const dx = pts[i].x - pts[i - 1].x;
        const dy = pts[i].y - pts[i - 1].y;
        cum.push(cum[i - 1] + Math.hypot(dx, dy));
      }
      const h0 = rotPt(0, 1, k);
      entry[action] = { pts, cum, total: cum[cum.length - 1], h0 };
    }
    all.push(entry);
  }
  return all;
}

const SIGNAL_POS = [0, 1, 2, 3].map((k) => rotPt(-(BOX + 24), -(STOP + 2), k));

/** Position & heading (radians) in base coords for a car center at progress s. */
function pathPos(dirIdx, action, s) {
  const p = PATHS[dirIdx][action];
  const pts = p.pts;
  if (s <= 0) {
    const st = pts[0];
    return { x: st.x + p.h0.x * s, y: st.y + p.h0.y * s, ang: Math.atan2(p.h0.y, p.h0.x) };
  }
  const total = p.total;
  if (s >= total) {
    const a = pts[pts.length - 2];
    const b = pts[pts.length - 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    return { x: b.x + ux * (s - total), y: b.y + uy * (s - total), ang: Math.atan2(uy, ux) };
  }
  let i = 1;
  while (i < pts.length - 1 && p.cum[i] < s) i++;
  const a = pts[i - 1];
  const b = pts[i];
  const segLen = p.cum[i] - p.cum[i - 1] || 1;
  const f = (s - p.cum[i - 1]) / segLen;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return { x: a.x + dx * f, y: a.y + dy * f, ang: Math.atan2(dy, dx) };
}

// ---------------------------------------------------------------------------
// Levels
// ---------------------------------------------------------------------------
const LEVELS = [
  { id: 1, name: "첫 초록불", tip: "위쪽 버튼을 눌러 초록불을 켜요", target: 5, par: 20, palette: "day", dirs: [0], gap: 1.9, startPerDir: 2, left: 0, right: 0, bus: 0, ambulance: 0 },
  { id: 2, name: "두 갈래 길", tip: "위쪽과 아래쪽을 번갈아 보내요", target: 10, par: 30, palette: "day", dirs: [0, 2], gap: 1.65, startPerDir: 2, left: 0, right: 0, bus: 0, ambulance: 0 },
  { id: 3, name: "네 거리", tip: "교차로가 빈 뒤에 다음 초록불!", target: 16, par: 40, palette: "day", dirs: [0, 1, 2, 3], gap: 1.55, startPerDir: 1, left: 0, right: 0, bus: 0, ambulance: 0 },
  { id: 4, name: "좌회전 주의", tip: "좌회전 차는 교차로 안에 더 오래 머물러요", target: 18, par: 46, palette: "day", dirs: [0, 1, 2, 3], gap: 1.55, startPerDir: 1, left: 0.22, right: 0.16, bus: 0, ambulance: 0 },
  { id: 5, name: "덩치 큰 버스", tip: "버스는 길어서 빠져나가는 데 오래 걸려요", target: 20, par: 52, palette: "day", dirs: [0, 1, 2, 3], gap: 1.5, startPerDir: 1, left: 0.2, right: 0.16, bus: 0.24, ambulance: 0 },
  { id: 6, name: "긴급 출동", tip: "구급차가 오면 다른 차보다 먼저 보내주세요", target: 20, par: 52, palette: "day", dirs: [0, 1, 2, 3], gap: 1.5, startPerDir: 1, left: 0.2, right: 0.16, bus: 0.14, ambulance: 1 },
  { id: 7, name: "러시아워", tip: "차가 몰려옵니다. 콤보를 노려보세요!", target: 26, par: 60, palette: "day", dirs: [0, 1, 2, 3], gap: 1.1, startPerDir: 1, left: 0.24, right: 0.18, bus: 0.2, ambulance: 0 },
  { id: 8, name: "별빛 교차로", tip: "밤이 되었어요. 불빛을 보고 신호를 바꿔요", target: 22, par: 56, palette: "night", dirs: [0, 1, 2, 3], gap: 1.4, startPerDir: 1, left: 0.24, right: 0.16, bus: 0.2, ambulance: 1 },
  { id: 9, name: "좁은 틈", tip: "차 사이 틈을 노려 빠르게 전환!", target: 24, par: 58, palette: "day", dirs: [0, 1, 2, 3], gap: 1.0, startPerDir: 1, left: 0.2, right: 0.14, bus: 0.18, ambulance: 1 },
  { id: 10, name: "노을 대로", tip: "긴장을 늦추지 마세요. 구급차가 두 대!", target: 28, par: 68, palette: "sunset", dirs: [0, 1, 2, 3], gap: 1.1, startPerDir: 1, left: 0.26, right: 0.16, bus: 0.22, ambulance: 2 },
  { id: 11, name: "마술 대회", tip: "빠른 판단과 침착한 타이밍이 필요해요", target: 30, par: 72, palette: "day", dirs: [0, 1, 2, 3], gap: 1.0, startPerDir: 1, left: 0.28, right: 0.16, bus: 0.24, ambulance: 2 },
  { id: 12, name: "전설의 마술사", tip: "마지막 교차로! 모든 차를 안전하게!", target: 34, par: 82, palette: "night", dirs: [0, 1, 2, 3], gap: 0.92, startPerDir: 1, left: 0.28, right: 0.16, bus: 0.26, ambulance: 2 },
];
const TOTAL_STARS = LEVELS.length * 3;

function buildPlan(level) {
  const rng = mulberry32(level.id * 7919 + 17);
  const dirs = level.dirs.slice();

  // Balanced, shuffled direction bag.
  const bag = [];
  for (let i = 0; i < level.target; i++) bag.push(dirs[i % dirs.length]);
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  for (let i = 2; i < bag.length; i++) {
    if (bag[i] === bag[i - 1] && bag[i] === bag[i - 2] && dirs.length > 1) {
      for (let k = i + 1; k < bag.length; k++) {
        if (bag[k] !== bag[i]) {
          [bag[i], bag[k]] = [bag[k], bag[i]];
          break;
        }
      }
    }
  }

  // Ambulance slots.
  const ambIdx = new Set();
  if (level.ambulance === 1) ambIdx.add(Math.max(2, Math.floor(level.target * 0.35)));
  else if (level.ambulance >= 2) {
    ambIdx.add(Math.max(2, Math.floor(level.target * 0.28)));
    ambIdx.add(Math.floor(level.target * 0.68));
  }

  const cars = [];
  let busCount = 0;
  for (let i = 0; i < level.target; i++) {
    const dir = bag[i];
    let action = "straight";
    const r = rng();
    if (r < level.left) action = "left";
    else if (r < level.left + level.right) action = "right";
    let type = "car";
    if (ambIdx.has(i)) type = "ambulance";
    else if (rng() < level.bus) {
      type = busCount % 2 === 0 ? "bus" : "truck";
      busCount++;
    }
    cars.push({ dir, action, type, id: i });
  }

  // Take the earliest car of each direction (or startPerDir for single-dir levels)
  // as the starting queue waiting at the stop line.
  const perDir = new Map(dirs.map((d) => [d, []]));
  for (const c of cars) perDir.get(c.dir).push(c);
  const taken = new Set();
  const initial = [];
  for (const d of dirs) {
    const q = perDir.get(d);
    const n = Math.min(q.length, level.startPerDir || 1);
    for (let i = 0; i < n; i++) {
      const spec = q.shift();
      taken.add(spec);
      initial.push(spec);
    }
  }

  const spawns = [];
  let at = 1.6;
  for (const c of cars) {
    if (taken.has(c)) continue;
    spawns.push({ spec: c, at, done: false });
    at += level.gap * (0.86 + rng() * 0.28);
  }

  return { initial, spawns, activeDirs: new Set(dirs) };
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
let W = 0;
let H = 0;
let DPR = 1;
let t = 0; // visual clock (frozen while paused)
let last = performance.now();

let scene = "title"; // title | playing | paused | clear | fail
let modal = null; // null | "levels" | "updates"
let currentLevel = 0;
let res = null;
let attract = { activeDir: 0, dirIdx: 0, switchT: 2.2, cars: [] };
let playLayout = { cx: 0, cy: 0, U: 1 };
let titleLayout = { cx: 0, cy: 0, U: 1 };
const fx = { particles: [], floats: [], shake: 0, flash: 0 };

let backdropCanvas = null;
let backdropKey = "";
let bannerTimer = 0;
let resultAt = 0;
let nextCarId = 1;

let hudCache = { score: -1, passed: -1, target: -1, hearts: -1, sec: -1, comboShow: null, combo: -1, level: -1 };

const progress = loadProgress();
function loadProgress() {
  const fallback = { unlocked: 1, stars: {} };
  try {
    const raw = JSON.parse(readStore("traffic-wizard-progress", ""));
    if (raw && typeof raw === "object") {
      const unlocked = clamp(Math.floor(Number(raw.unlocked) || 1), 1, LEVELS.length);
      const stars = {};
      if (raw.stars && typeof raw.stars === "object") {
        for (const lv of LEVELS) {
          const n = clamp(Math.floor(Number(raw.stars[lv.id]) || 0), 0, 3);
          if (n > 0) stars[lv.id] = n;
        }
      }
      return { unlocked, stars };
    }
  } catch {
    /* ignore corrupt data */
  }
  return fallback;
}
function saveProgress() {
  writeStore("traffic-wizard-progress", JSON.stringify(progress));
}

// ---------------------------------------------------------------------------
// Layout & backdrop
// ---------------------------------------------------------------------------
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = Math.max(320, window.innerWidth);
  H = Math.max(320, window.innerHeight);
  canvas.width = Math.round(W * DPR);
  canvas.height = Math.round(H * DPR);
  canvas.style.width = `${W}px`;
  canvas.style.height = `${H}px`;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  computeLayouts();
  backdropKey = "";
}

function computeLayouts() {
  const padRect = ui.pad.getBoundingClientRect();
  const shortLandscape = H <= 520 && W >= 700 && W >= H * 1.3;

  if (shortLandscape) {
    // Short landscape screens: the CSS moves the D-pad to the bottom-right corner,
    // so the intersection sits in the space to its left.
    const padW = padRect.width || 178;
    const topInset = 84;
    const cx = Math.max(190, (W - padW - 24) * 0.5);
    const availH = H - topInset - 12;
    const U = clamp(Math.min(cx / 230, availH / 400), 0.6, 0.86);
    playLayout = { cx, cy: topInset + availH * 0.5, U };
  } else {
    // Play layout: center the intersection in the free space between HUD and the D-pad.
    const padTop = padRect.height > 0 ? padRect.top : H - 230;
    const topInset = W < 600 ? 92 : 102;
    const U = clamp(Math.min(W / 480, H / 780), 0.66, 1.12);
    const avail = Math.max(140, padTop - 14 - topInset);
    playLayout = { cx: W * 0.5, cy: topInset + avail * 0.48, U };
  }
  if (ui.levelBanner.classList.contains("show")) {
    ui.levelBanner.style.left = `${playLayout.cx}px`;
    ui.levelBanner.style.top = `${playLayout.cy}px`;
  }

  // Title layout: city on the right on wide/landscape screens, up top on portrait.
  const wide = (W >= 860 && H >= 620) || (W >= 700 && H <= 560 && W >= H * 1.3);
  if (wide) {
    titleLayout = { cx: W * 0.71, cy: H * 0.5, U: clamp(Math.min(W * 0.3, H * 0.56) / 280, 0.74, 1.12) };
  } else {
    titleLayout = { cx: W * 0.5, cy: H * 0.215, U: clamp(W / 520, 0.58, 0.8) };
  }
}

function currentPalette() {
  return scene === "title" ? "day" : LEVELS[currentLevel].palette;
}

function ensureBackdrop(L, palName, titleMode) {
  const key = `${palName}|${titleMode ? "t" : "p"}|${W}x${H}|${Math.round(L.cx)},${Math.round(L.cy)}`;
  if (key === backdropKey && backdropCanvas) return;
  backdropKey = key;
  if (!backdropCanvas) backdropCanvas = document.createElement("canvas");
  backdropCanvas.width = Math.round(W * DPR);
  backdropCanvas.height = Math.round(H * DPR);
  const b = backdropCanvas.getContext("2d");
  b.setTransform(DPR, 0, 0, DPR, 0, 0);
  paintBackdrop(b, L, palName);
}

function paintBackdrop(c, L, palName) {
  const P = PALETTES[palName] || PALETTES.day;
  const U = L.U;
  const cx = L.cx;
  const cy = L.cy;
  const X = (bx) => cx + bx * U;
  const Y = (by) => cy + by * U;

  // sidewalk base
  c.fillStyle = P.sidewalk;
  c.fillRect(0, 0, W, H);

  // four corner plots
  const blocks = [
    { x0: -40, y0: -40, x1: X(-INNER), y1: Y(-INNER), corner: "br", sx: -1, sy: -1, theme: "flower" },
    { x0: X(INNER), y0: -40, x1: W + 40, y1: Y(-INNER), corner: "bl", sx: 1, sy: -1, theme: "snack" },
    { x0: X(INNER), y0: Y(INNER), x1: W + 40, y1: H + 40, corner: "tl", sx: 1, sy: 1, theme: "book" },
    { x0: -40, y0: Y(INNER), x1: X(-INNER), y1: H + 40, corner: "tr", sx: -1, sy: 1, theme: "cafe" },
  ];
  for (const b of blocks) {
    rrCornerPath(c, b.x0, b.y0, b.x1, b.y1, b.corner, 20 * U);
    c.fillStyle = P.inner;
    c.fill();
    c.strokeStyle = P.plotBorder;
    c.lineWidth = Math.max(1, 2 * U);
    c.stroke();
  }

  // trees & bushes inside each corner plot
  for (const b of blocks) {
    const sx = b.sx;
    const sy = b.sy;
    drawTree(c, X, Y, U, P, sx * (BOX + 52), sy * (BOX + 106), 13, 1);
    drawTree(c, X, Y, U, P, sx * (BOX + 106), sy * (BOX + 52), 12, 2);
    drawBush(c, X, Y, U, P, sx * (BOX + 44), sy * (BOX + 60), 7);
  }

  // shops
  for (const b of blocks) {
    drawShop(c, X(b.sx * (BOX + 70)), Y(b.sy * (BOX + 70)), U, P, b.theme);
  }

  // roads (cross)
  c.fillStyle = P.road;
  c.fillRect(-40, Y(-BOX), W + 80, BOX * 2 * U);
  c.fillRect(X(-BOX), -40, BOX * 2 * U, H + 80);

  // road edge lines (outside the box)
  c.strokeStyle = P.roadEdge;
  c.globalAlpha = 0.75;
  c.lineWidth = Math.max(1.5, 2.6 * U);
  c.lineCap = "round";
  const edge = (x1, y1, x2, y2) => {
    c.beginPath();
    c.moveTo(x1, y1);
    c.lineTo(x2, y2);
    c.stroke();
  };
  edge(-30, Y(-BOX), X(-BOX), Y(-BOX));
  edge(X(BOX), Y(-BOX), W + 30, Y(-BOX));
  edge(-30, Y(BOX), X(-BOX), Y(BOX));
  edge(X(BOX), Y(BOX), W + 30, Y(BOX));
  edge(X(-BOX), -30, X(-BOX), Y(-BOX));
  edge(X(-BOX), Y(BOX), X(-BOX), H + 30);
  edge(X(BOX), -30, X(BOX), Y(-BOX));
  edge(X(BOX), Y(BOX), X(BOX), H + 30);
  c.globalAlpha = 1;

  // yellow center lines (dashed, stop before the crosswalks)
  c.save();
  c.strokeStyle = P.yellow;
  c.lineWidth = Math.max(2, 3.4 * U);
  c.lineCap = "round";
  c.setLineDash([18 * U, 15 * U]);
  const center = (x1, y1, x2, y2) => {
    c.beginPath();
    c.moveTo(x1, y1);
    c.lineTo(x2, y2);
    c.stroke();
  };
  center(X(0), -30, X(0), Y(-(STOP + 12)));
  center(X(0), Y(STOP + 12), X(0), H + 30);
  center(-30, Y(0), X(-(STOP + 12)), Y(0));
  center(X(STOP + 12), Y(0), W + 30, Y(0));
  c.restore();

  // crosswalks, stop lines, lane arrows (rotated base frame for each approach)
  const drawArrow = (c2, ax, ay) => {
    // arrow pointing +y (toward intersection) centered around ax, ay
    roundRectPath(c2, ax - 2.6, ay - 17, 5.2, 26, 2.6);
    c2.fill();
    c2.beginPath();
    c2.moveTo(ax - 8.5, ay + 4);
    c2.lineTo(ax, ay + 19);
    c2.lineTo(ax + 8.5, ay + 4);
    c2.closePath();
    c2.fill();
  };
  for (let k = 0; k < 4; k++) {
    c.save();
    c.translate(cx, cy);
    c.rotate((k * Math.PI) / 2);
    c.scale(U, U);
    c.fillStyle = P.cross;
    c.globalAlpha = 0.93;
    for (let x = -BOX + 7; x + 11 <= BOX - 5; x += 21) {
      roundRectPath(c, x, -CW_OUT, 11, CW_OUT - CW_IN, 2);
      c.fill();
    }
    // stop line across the incoming half of the road
    roundRectPath(c, -BOX + 4, -STOP - 3, BOX - 10, 6, 3);
    c.fill();
    // subtle lane arrow further back
    c.globalAlpha = 0.42;
    drawArrow(c, -LANE, -(STOP + 42));
    c.restore();
  }

  // palette tint (sunset / night)
  if (P.tint) {
    c.fillStyle = P.tint;
    c.fillRect(0, 0, W, H);
  }
  if (P.night) {
    // soft warm street glows at the four corners
    c.save();
    c.globalCompositeOperation = "lighter";
    const lamps = [
      [-(BOX + 26), -(BOX + 26)],
      [BOX + 26, -(BOX + 26)],
      [BOX + 26, BOX + 26],
      [-(BOX + 26), BOX + 26],
    ];
    for (const [lx, ly] of lamps) {
      const sx = X(lx);
      const sy = Y(ly);
      const g = c.createRadialGradient(sx, sy, 0, sx, sy, 78 * U);
      g.addColorStop(0, "rgba(255, 214, 130, 0.22)");
      g.addColorStop(1, "rgba(255, 214, 130, 0)");
      c.fillStyle = g;
      c.beginPath();
      c.arc(sx, sy, 78 * U, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }
}

function drawTree(c, X, Y, U, P, bx, by, rBase, variant) {
  const x = X(bx);
  const y = Y(by);
  const r = rBase * U;
  c.save();
  // shadow
  c.fillStyle = "rgba(20, 30, 45, 0.15)";
  c.beginPath();
  c.ellipse(x + 2 * U, y + 3.5 * U, r * 1.02, r * 0.92, 0, 0, Math.PI * 2);
  c.fill();
  // trunk
  c.fillStyle = P.trunk;
  roundRectPath(c, x - 2.8 * U, y + r * 0.25, 5.6 * U, r * 0.8, 2 * U);
  c.fill();
  // canopy
  c.fillStyle = variant === 1 ? P.tree1 : P.tree2;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = P.treeHi;
  c.beginPath();
  c.arc(x - r * 0.3, y - r * 0.32, r * 0.42, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = P.tree1;
  c.beginPath();
  c.arc(x + r * 0.35, y + r * 0.2, r * 0.5, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

function drawBush(c, X, Y, U, P, bx, by, rBase) {
  const x = X(bx);
  const y = Y(by);
  const r = rBase * U;
  c.save();
  c.fillStyle = P.tree2;
  c.beginPath();
  c.arc(x - r * 0.7, y, r * 0.7, 0, Math.PI * 2);
  c.arc(x + r * 0.7, y, r * 0.7, 0, Math.PI * 2);
  c.arc(x, y - r * 0.45, r * 0.85, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = P.treeHi;
  c.beginPath();
  c.arc(x - r * 0.25, y - r * 0.5, r * 0.3, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

function drawShop(c, x, y, U, P, theme) {
  c.save();
  c.translate(x, y);
  c.scale(U, U);
  // shadow
  c.fillStyle = P.shopShadow;
  roundRectPath(c, -23, -16, 52, 41, 8);
  c.fill();
  // wall
  c.fillStyle = P.wall;
  roundRectPath(c, -26, -20, 52, 40, 8);
  c.fill();
  c.strokeStyle = "rgba(31, 45, 58, 0.09)";
  c.lineWidth = 1.2;
  c.stroke();
  // windows
  if (P.night) {
    c.save();
    c.shadowColor = "rgba(255, 210, 120, 0.95)";
    c.shadowBlur = 11;
  }
  c.fillStyle = P.window;
  roundRectPath(c, -19, -4, 13, 11, 3);
  c.fill();
  roundRectPath(c, 6, -4, 13, 11, 3);
  c.fill();
  if (P.night) c.restore();
  c.strokeStyle = P.windowFrame;
  c.lineWidth = 1.6;
  roundRectPath(c, -19, -4, 13, 11, 3);
  c.stroke();
  roundRectPath(c, 6, -4, 13, 11, 3);
  c.stroke();
  // door
  c.fillStyle = P.door;
  roundRectPath(c, -5, 5, 10, 15, 2.5);
  c.fill();
  c.fillStyle = "rgba(255,255,255,0.55)";
  c.beginPath();
  c.arc(3, 13, 1, 0, Math.PI * 2);
  c.fill();
  // awning roof
  const roofCol = P.roofs[theme] || "#ffd36e";
  c.fillStyle = roofCol;
  roundRectPath(c, -28, -24, 56, 15, 7);
  c.fill();
  for (let i = 0; i < 5; i++) {
    c.fillStyle = i % 2 === 0 ? roofCol : "rgba(255,255,255,0.42)";
    c.beginPath();
    c.arc(-22.4 + i * 11.2, -9.2, 5, 0, Math.PI);
    c.fill();
  }
  // sign
  c.fillStyle = P.signBg;
  roundRectPath(c, -20, -38, 40, 13, 5);
  c.fill();
  c.strokeStyle = "rgba(31, 45, 58, 0.12)";
  c.lineWidth = 1;
  c.stroke();
  c.fillStyle = P.signText;
  c.font = '900 9.6px "Pretendard", "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(SHOP_LABELS[theme] || "", 0, -31.2);
  c.restore();
}

// ---------------------------------------------------------------------------
// Car helpers
// ---------------------------------------------------------------------------
function makeCar(spec, s) {
  const V = VEHICLES[spec.type] || VEHICLES.car;
  return {
    id: nextCarId++,
    dir: spec.dir,
    action: spec.action || "straight",
    type: spec.type || "car",
    len: V.len,
    width: V.width,
    rad: V.width * 0.5,
    cruise: V.cruise,
    s,
    v: 0,
    counted: false,
    wait: 0,
    color: spec.color || V.colors[Math.floor(Math.random() * V.colors.length)],
  };
}

function spawnS(dir, L) {
  const st = PATHS[dir].straight.pts[0];
  const h0 = PATHS[dir].straight.h0;
  const sx = L.cx + st.x * L.U;
  const sy = L.cy + st.y * L.U;
  let tpx;
  if (h0.x > 0.5) tpx = sx + 70;
  else if (h0.x < -0.5) tpx = W + 70 - sx;
  else if (h0.y > 0.5) tpx = sy + 70;
  else tpx = H + 70 - sy;
  return -(tpx / L.U) - 12;
}

function carScreenOffscreen(car, L, margin = 95) {
  const p = pathPos(car.dir, car.action, car.s);
  const x = L.cx + p.x * L.U;
  const y = L.cy + p.y * L.U;
  return x < -margin || x > W + margin || y < -margin || y > H + margin + 10;
}

// ---------------------------------------------------------------------------
// Attract (title background) mode
// ---------------------------------------------------------------------------
function resetAttract() {
  attract.cars = [];
  attract.dirIdx = 0;
  attract.activeDir = 0;
  attract.switchT = 2.2;
  queueAttractCars(0);
}

function queueAttractCars(d) {
  const n = 2 + (Math.random() < 0.3 ? 1 : 0);
  let prevRear = 0;
  for (let i = 0; i < n; i++) {
    const type = Math.random() < 0.16 ? "bus" : "car";
    const V = VEHICLES[type];
    let s;
    if (i === 0) s = -V.len / 2 - 4;
    else s = prevRear - GAP - V.len / 2;
    prevRear = s - V.len / 2;
    const car = makeCar({ dir: d, action: "straight", type }, s);
    car.cruise = type === "bus" ? 150 : 162;
    attract.cars.push(car);
  }
}

function updateAttract(dt) {
  attract.switchT -= dt;
  if (attract.switchT <= 0) {
    attract.switchT = 2.3;
    attract.dirIdx = (attract.dirIdx + 1) % 4;
    attract.activeDir = attract.dirIdx;
    queueAttractCars(attract.activeDir);
  }
  const L = titleLayout;
  for (let i = attract.cars.length - 1; i >= 0; i--) {
    const c = attract.cars[i];
    if (c.v < c.cruise) c.v = Math.min(c.cruise, c.v + 300 * dt);
    c.s += c.v * dt;
    if (c.s > 30 && carScreenOffscreen(c, L, 110)) attract.cars.splice(i, 1);
  }
}

// ---------------------------------------------------------------------------
// Game flow
// ---------------------------------------------------------------------------
function clearInputs() {
  /* no held keys in this game; kept for symmetry with overlays */
}

function syncOverlays() {
  document.body.dataset.scene = scene;
  ui.titleScreen.hidden = !(scene === "title" && !modal);
  ui.levelSelectScreen.hidden = modal !== "levels";
  ui.updatesScreen.hidden = modal !== "updates";
  ui.pauseScreen.hidden = scene !== "paused";
  ui.clearScreen.hidden = scene !== "clear";
  ui.failScreen.hidden = scene !== "fail";
  ui.hud.setAttribute("aria-hidden", scene === "playing" || scene === "paused" ? "false" : "true");
}

function focusLater(el, check) {
  setTimeout(() => {
    if (check && !check()) return;
    try {
      el.focus({ preventScroll: true });
    } catch {
      el.focus();
    }
  }, 40);
}

function isSecondaryFocused(primaryBtn) {
  const el = document.activeElement;
  return !!el && el.tagName === "BUTTON" && el !== primaryBtn;
}

function hideLevelBanner() {
  if (bannerTimer) {
    clearTimeout(bannerTimer);
    bannerTimer = 0;
  }
  ui.levelBanner.classList.remove("show");
}

function showLevelBanner(level) {
  clearTimeout(bannerTimer);
  ui.bannerTitle.textContent = `LV ${level.id} · ${level.name}`;
  ui.bannerTip.textContent = level.tip;
  // Float the intro card over the middle of the intersection (empty until the
  // first green light), so it never hides the waiting queues or the D-pad.
  ui.levelBanner.style.left = `${playLayout.cx}px`;
  ui.levelBanner.style.top = `${playLayout.cy}px`;
  ui.levelBanner.classList.add("show");
  bannerTimer = setTimeout(() => {
    ui.levelBanner.classList.remove("show");
    bannerTimer = 0;
  }, 3600);
}

function startLevel(index) {
  const idx = clamp(Number(index) || 0, 0, LEVELS.length - 1);
  currentLevel = idx;
  const level = LEVELS[idx];
  modal = null;
  hideLevelBanner();

  fx.particles = [];
  fx.floats = [];
  fx.shake = 0;
  fx.flash = 0;

  const plan = buildPlan(level);
  res = {
    level,
    cars: [],
    spawns: plan.spawns,
    activeDirs: plan.activeDirs,
    activeDir: null,
    elapsed: 0,
    hearts: 3,
    passed: 0,
    target: level.target,
    mistakes: 0,
    crashes: 0,
    delays: 0,
    combo: 0,
    comboTimer: 0,
    maxCombo: 0,
    score: 0,
    switches: 0,
    crashLock: 0,
    sirenT: 0,
    events: [],
  };
  hudCache = { score: -1, passed: -1, target: -1, hearts: -1, sec: -1, comboShow: null, combo: -1, level: -1 };

  // place initial queue cars at the stop line
  const queues = new Map();
  for (const spec of plan.initial) {
    const V = VEHICLES[spec.type] || VEHICLES.car;
    const len = V.len;
    const prev = queues.get(spec.dir);
    let s;
    if (!prev) s = -len / 2 - 4;
    else s = prev.rear - GAP - len / 2;
    queues.set(spec.dir, { rear: s - len / 2 });
    res.cars.push(makeCar(spec, s));
  }

  scene = "playing";
  sound.ensure();
  sound.setDucked(false);
  computeLayouts();
  syncOverlays();
  updatePadUI();
  updateHud(true);
  showLevelBanner(level);
  sound.playStart();
  ui.live.textContent = `레벨 ${level.id} ${level.name} 시작. 목표 ${level.target}대.`;
}

function handleNext() {
  if (currentLevel + 1 < LEVELS.length) startLevel(currentLevel + 1);
  else goHome();
}

function startPrimary() {
  startLevel(progress.unlocked - 1);
}

function pauseGame() {
  if (scene !== "playing") return;
  sound.setDucked(true);
  scene = "paused";
  syncOverlays();
  updatePadUI();
  focusLater(ui.resumeBtn, () => scene === "paused" && !modal);
}

function resumeGame() {
  if (scene !== "paused") return;
  sound.ensure();
  sound.setDucked(false);
  scene = "playing";
  syncOverlays();
  updatePadUI();
  const el = document.activeElement;
  if (el && el.tagName === "BUTTON" && typeof el.blur === "function") el.blur();
}

function goHome() {
  hideLevelBanner();
  scene = "title";
  modal = null;
  sound.setDucked(false);
  fx.particles = [];
  fx.floats = [];
  fx.shake = 0;
  fx.flash = 0;
  resetAttract();
  syncOverlays();
  updateTitleProgress();
  updatePadUI();
  focusLater(ui.startBtn, () => scene === "title" && !modal);
}

function finishLevel() {
  if (scene !== "playing") return;
  const level = res.level;
  const time = res.elapsed;
  const noMistake = res.mistakes === 0;
  const fast = time <= level.par;
  const stars = 1 + (noMistake ? 1 : 0) + (fast ? 1 : 0);
  resultAt = performance.now();

  // save progress
  progress.stars[level.id] = Math.max(progress.stars[level.id] || 0, stars);
  progress.unlocked = Math.max(progress.unlocked, Math.min(LEVELS.length, level.id + 1));
  saveProgress();

  ui.clearLevelName.textContent = `LV ${level.id} · ${level.name}`;
  ui.statScore.textContent = fmt(res.score);
  ui.statTime.textContent = fmtTime(time);
  ui.statCombo.textContent = `×${Math.max(1, res.maxCombo)}`;
  ui.resultStars.setAttribute("aria-label", `별 ${stars}개`);

  starEls.forEach((el) => {
    el.classList.remove("filled");
    el.style.animationDelay = "";
  });

  const notes = [];
  if (noMistake) notes.push("무사고 보너스 ★");
  else notes.push("사고 없이 통과하면 별을 하나 더!");
  if (fast) notes.push(`빠른 클리어 ★ (${fmtTime(level.par)} 이내)`);
  else notes.push(`기준 시간 ${fmtTime(level.par)} 안에 끝내면 별 3개!`);
  ui.clearNote.textContent = notes.join(" · ");

  ui.nextBtn.textContent = currentLevel + 1 < LEVELS.length ? "다음 레벨" : "처음으로";

  scene = "clear";
  syncOverlays();
  updatePadUI();
  sound.playClear();
  spawnConfetti(stars);
  window.setTimeout(() => {
    starEls.forEach((el, i) => {
      if (i < stars) {
        el.style.animationDelay = `${0.14 + i * 0.22}s`;
        el.classList.add("filled");
      }
    });
  }, 60);
  focusLater(ui.nextBtn, () => scene === "clear" && !modal);
  ui.live.textContent = `레벨 ${level.id} 클리어. 별 ${stars}개, 점수 ${res.score}점, 걸린 시간 ${fmtTime(time)}.`;
}

function failLevel() {
  if (scene !== "playing") return;
  resultAt = performance.now();
  ui.failPassed.textContent = `${fmt(res.passed)} / ${fmt(res.target)}`;
  ui.failCrashes.textContent = `${fmt(res.mistakes)}`;
  scene = "fail";
  syncOverlays();
  updatePadUI();
  sound.playFail();
  sound.setDucked(false);
  focusLater(ui.failRetryBtn, () => scene === "fail" && !modal);
  ui.live.textContent = `레벨 실패. ${res.target}대 중 ${res.passed}대 통과. 다시 도전해 보세요.`;
}

function pressDir(d) {
  if (scene !== "playing" || !res) return false;
  if (!res.activeDirs.has(d)) {
    sound.playDeny();
    return false;
  }
  if (res.activeDir === d) {
    sound.playTick();
    return false;
  }
  res.activeDir = d;
  res.switches++;
  if (res.events) {
    res.events.push({ t: Math.round(res.elapsed * 100) / 100, ev: "switch", dir: DIR_KEYS[d] });
    if (res.events.length > 60) res.events.shift();
  }
  sound.playSwitch();
  const sig = SIGNAL_POS[d];
  spawnBurst(sig.x, sig.y, 9, ["#3fe0a2", "#fff3b0", "#ffffff"], 95);
  hideLevelBanner();
  updatePadUI();
  return true;
}

function updatePadUI() {
  for (const btn of padButtons) {
    const d = Number(btn.dataset.dir);
    const isPlaying = scene === "playing" && res;
    const enabled = isPlaying && res.activeDirs.has(d);
    const active = isPlaying && res.activeDir === d;
    btn.disabled = !enabled;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-pressed", String(active));
  }
}

// ---------------------------------------------------------------------------
// HUD & overlays UI
// ---------------------------------------------------------------------------
function updateHud(force = false) {
  if (!res) return;
  if (force || res.score !== hudCache.score) {
    ui.score.textContent = fmt(res.score);
    hudCache.score = res.score;
  }
  if (force || res.passed !== hudCache.passed || res.target !== hudCache.target) {
    ui.passed.textContent = fmt(res.passed);
    ui.target.textContent = fmt(res.target);
    ui.goalFill.style.transform = `scaleX(${clamp(res.passed / res.target, 0, 1)})`;
    hudCache.passed = res.passed;
    hudCache.target = res.target;
  }
  if (force || res.hearts !== hudCache.hearts) {
    heartEls.forEach((h, i) => h.classList.toggle("lost", i >= res.hearts));
    ui.hearts.setAttribute("aria-label", `남은 하트 ${res.hearts}개`);
    hudCache.hearts = res.hearts;
  }
  const sec = Math.floor(res.elapsed);
  if (force || sec !== hudCache.sec) {
    ui.timer.textContent = fmtTime(res.elapsed);
    hudCache.sec = sec;
  }
  const comboShow = res.combo >= 2;
  if (force || comboShow !== hudCache.comboShow || res.combo !== hudCache.combo) {
    ui.comboPill.hidden = !comboShow;
    ui.comboPill.textContent = `콤보 ×${res.combo}`;
    hudCache.comboShow = comboShow;
    hudCache.combo = res.combo;
  }
  if (force || currentLevel !== hudCache.level) {
    ui.levelTag.textContent = `LV ${res.level.id} · ${res.level.name}`;
    hudCache.level = currentLevel;
  }
}

function updateTitleProgress() {
  let total = 0;
  let cleared = 0;
  for (const lv of LEVELS) {
    const s = progress.stars[lv.id] || 0;
    total += s;
    if (s > 0) cleared++;
  }
  ui.titleStars.textContent = `★ ${total} / ${TOTAL_STARS}`;
  ui.titleCleared.textContent = cleared > 0 ? `${cleared}개 레벨 클리어` : "아직 클리어한 레벨이 없어요";
  ui.startLabel.textContent = progress.unlocked > 1 ? `이어서 하기 · LV ${progress.unlocked}` : "1레벨 시작";
}

function buildLevelGrid() {
  const lockSvg =
    '<svg class="lock" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10V7a5 5 0 0 1 10 0v3h1.2A1.8 1.8 0 0 1 20 11.8v8.4a1.8 1.8 0 0 1-1.8 1.8H5.8A1.8 1.8 0 0 1 4 20.2v-8.4A1.8 1.8 0 0 1 5.8 10H7Zm2 0h6V7a3 3 0 0 0-6 0v3Z"/></svg>';
  let html = "";
  for (const lv of LEVELS) {
    const unlocked = lv.id <= progress.unlocked;
    const stars = progress.stars[lv.id] || 0;
    const current = lv.id === progress.unlocked;
    if (!unlocked) {
      html += `<button class="level-tile" type="button" disabled aria-label="레벨 ${lv.id} ${lv.name}, 잠김">${lockSvg}<span class="level-name">${lv.name}</span></button>`;
    } else {
      const starHtml = [0, 1, 2].map((i) => `<span class="${i < stars ? "on" : ""}">${i < stars ? "★" : "☆"}</span>`).join("");
      html += `<button class="level-tile${current ? " current" : ""}" type="button" data-level="${lv.id - 1}" aria-label="레벨 ${lv.id} ${lv.name}, 별 ${stars}개"><span class="level-num">${lv.id}</span><span class="level-name">${lv.name}</span><span class="level-stars" aria-hidden="true">${starHtml}</span></button>`;
    }
  }
  ui.levelGrid.innerHTML = html;
}

function openLevels() {
  if (scene !== "title") {
    scene = "title";
    sound.setDucked(false);
    resetAttract();
    updateTitleProgress();
  }
  modal = "levels";
  buildLevelGrid();
  syncOverlays();
  focusLater(ui.levelGrid.querySelector(".level-tile:not(:disabled)") || ui.levelsCloseBtn, () => modal === "levels");
}

function openUpdates() {
  if (scene !== "title") return;
  modal = "updates";
  syncOverlays();
  focusLater(ui.updatesCloseBtn, () => modal === "updates");
}

function closeModal() {
  if (!modal) return;
  const was = modal;
  modal = null;
  syncOverlays();
  updateTitleProgress();
  if (scene === "title") {
    const target = was === "updates" ? ui.updatesBtn : ui.levelsBtn;
    focusLater(target, () => scene === "title" && !modal);
  }
}

function toggleMute() {
  sound.ensure();
  sound.toggleMuted();
  syncMuteButton();
}

function syncMuteButton() {
  const m = sound.isMuted();
  ui.muteBtn.setAttribute("aria-pressed", String(m));
  ui.muteBtn.setAttribute("aria-label", m ? "소리 켜기" : "소리 끄기");
  ui.iconSoundOn.hidden = m;
  ui.iconSoundOff.hidden = !m;
}

// ---------------------------------------------------------------------------
// Effects
// ---------------------------------------------------------------------------
function spawnBurst(x, y, count, colors, speed) {
  for (let i = 0; i < count; i++) {
    const a = rand(0, Math.PI * 2);
    const sp = rand(0.25, 1) * speed;
    const life = rand(0.32, 0.72);
    fx.particles.push({
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 10,
      r: rand(1.5, 3.2),
      color: colors[Math.floor(Math.random() * colors.length)],
      life,
      maxLife: life,
      drag: 2.6,
      grav: 0,
      shape: "dot",
    });
  }
}

function spawnConfetti(stars) {
  const colors = ["#3fe0a2", "#ffd166", "#ff7a6e", "#5bb8ff", "#b48cff", "#ffffff"];
  const count = stars >= 3 ? 80 : stars === 2 ? 56 : 36;
  for (let i = 0; i < count; i++) {
    const a = rand(-Math.PI * 0.9, -Math.PI * 0.1);
    const sp = rand(180, 420);
    const life = rand(0.9, 1.7);
    fx.particles.push({
      x: rand(-140, 140),
      y: rand(-60, 40),
      vx: Math.cos(a) * sp * 0.55,
      vy: Math.sin(a) * sp * 0.6,
      r: rand(2.4, 4.4),
      color: colors[Math.floor(Math.random() * colors.length)],
      life,
      maxLife: life,
      drag: 1.1,
      grav: 240,
      shape: "rect",
      rot: rand(0, Math.PI * 2),
      spin: rand(-7, 7),
    });
  }
}

function addFloat(x, y, text, color, size, life = 0.95) {
  fx.floats.push({ x, y, text, color, size, life, maxLife: life, vy: -36, vx: 0 });
}

// ---------------------------------------------------------------------------
// Gameplay update
// ---------------------------------------------------------------------------
function processSpawns() {
  const L = playLayout;
  for (const sp of res.spawns) {
    if (sp.done || sp.at > res.elapsed) continue;
    const spec = sp.spec;
    const V = VEHICLES[spec.type] || VEHICLES.car;
    const len = V.len;
    const entry = spawnS(spec.dir, L);
    let minS = Infinity;
    let lastLen = 0;
    for (const c of res.cars) {
      if (c.dir === spec.dir && c.s < minS) {
        minS = c.s;
        lastLen = c.len;
      }
    }
    let spawnAtS = entry;
    if (minS !== Infinity) {
      const maxAllowed = minS - GAP - (len + lastLen) / 2;
      if (maxAllowed < entry - 150) {
        sp.at = res.elapsed + 0.25;
        continue;
      }
      spawnAtS = Math.min(entry, maxAllowed);
    }
    res.cars.push(makeCar(spec, spawnAtS));
    sp.done = true;
  }
}

function updateCars(dt) {
  const cars = res.cars;
  const byDir = [[], [], [], []];
  for (const c of cars) byDir[c.dir].push(c);
  for (const arr of byDir) arr.sort((a, b) => b.s - a.s);

  for (let d = 0; d < 4; d++) {
    const arr = byDir[d];
    for (let i = 0; i < arr.length; i++) {
      const car = arr[i];
      const leader = i > 0 ? arr[i - 1] : null;
      const green = res.activeDir === d;
      let limitS = Infinity;

      const front = car.s + car.len / 2;
      if (!green && front <= 0.01) limitS = Math.min(limitS, -car.len / 2);

      let leadV = null;
      if (leader) {
        const useGap = leader.s <= 0 || leader.action === car.action || leader.s < 70;
        if (useGap) {
          limitS = Math.min(limitS, leader.s - GAP - (leader.len + car.len) / 2);
        }
        if (car.s < 90 && leader.v < car.v + 5) leadV = leader.v;
      }

      let target = car.cruise;
      if (limitS !== Infinity) {
        const dist = limitS - car.s;
        target = dist <= 0.3 ? 0 : Math.min(car.cruise, Math.sqrt(2 * BRAKE * dist));
      }
      if (leadV !== null) target = Math.min(target, leadV);

      if (car.v < target) car.v = Math.min(target, car.v + ACCEL * dt);
      else car.v = Math.max(target, car.v - BRAKE * dt);
      if (car.v < 0) car.v = 0;

      car.s += car.v * dt;
      if (limitS !== Infinity && car.s > limitS) {
        car.s = limitS;
        if (car.v > 0) car.v = 0;
      }
    }
  }
}

function countPass(car) {
  res.passed++;
  res.combo = res.comboTimer > 0 ? res.combo + 1 : 1;
  res.comboTimer = 3.0;
  if (res.combo > res.maxCombo) res.maxCombo = res.combo;

  let pts = 10 + Math.min(res.combo - 1, 5) * 2;
  const p = pathPos(car.dir, car.action, car.s);
  if (car.type === "ambulance") pts += 30;
  res.score += pts;

  sound.playPass(res.combo, car.type === "ambulance");
  addFloat(p.x, p.y - 12, `+${pts}`, car.type === "ambulance" ? "#c97a00" : "#0c7d58", car.type === "ambulance" ? 19 : 15);
  if (car.type === "ambulance") {
    addFloat(p.x, p.y - 36, "골든 타임!", "#d98600", 13, 1.1);
    spawnBurst(p.x, p.y, 16, ["#ffd166", "#ffb347", "#ffffff"], 140);
  } else {
    spawnBurst(p.x, p.y, 5, ["#3fe0a2", "#fff1b8", "#ffffff"], 70);
  }

  if (res.passed >= res.target) finishLevel();
}

function checkPasses() {
  for (const car of res.cars) {
    if (car.counted) continue;
    // A car still waiting behind the stop line (center s <= 0) is far from the
    // intersection center in base coordinates, so only check cars that have
    // already driven past the stop line toward/through the box.
    if (car.s <= 0) continue;
    const p = pathPos(car.dir, car.action, car.s);
    const margin = BOX + car.len / 2 + 6;
    if (Math.abs(p.x) > margin || Math.abs(p.y) > margin) {
      car.counted = true;
      countPass(car);
      if (scene !== "playing") return;
    }
  }
}

function collideCars(a, b) {
  if (a.dir === b.dir) return null;
  if (a.s + a.len / 2 < 0 || b.s + b.len / 2 < 0) return null;
  const pa = pathPos(a.dir, a.action, a.s);
  const pb = pathPos(b.dir, b.action, b.s);
  const reach = (a.len + b.len) / 2 + 26;
  if (Math.hypot(pa.x - pb.x, pa.y - pb.y) > reach) return null;
  const oa = a.len * 0.3;
  const ob = b.len * 0.3;
  const ca1 = pathPos(a.dir, a.action, a.s - oa);
  const ca2 = pathPos(a.dir, a.action, a.s + oa);
  const cb1 = pathPos(b.dir, b.action, b.s - ob);
  const cb2 = pathPos(b.dir, b.action, b.s + ob);
  const rr = a.rad + b.rad - 2;
  for (const x of [ca1, ca2]) {
    for (const y of [cb1, cb2]) {
      if (Math.hypot(x.x - y.x, x.y - y.y) < rr) {
        return { x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2 };
      }
    }
  }
  return null;
}

function crash(a, b, hit) {
  if (res.crashLock > 0 || scene !== "playing") return;
  res.crashLock = 0.9;
  res.hearts--;
  res.mistakes++;
  res.crashes++;
  res.combo = 0;
  res.comboTimer = 0;

  if (res.events) {
    res.events.push({
      t: Math.round(res.elapsed * 100) / 100,
      ev: "crash",
      a: { dir: DIR_KEYS[a.dir], action: a.action, type: a.type, s: Math.round(a.s) },
      b: { dir: DIR_KEYS[b.dir], action: b.action, type: b.type, s: Math.round(b.s) },
    });
    if (res.events.length > 60) res.events.shift();
  }

  fx.shake = 10;
  fx.flash = 1;
  spawnBurst(hit.x, hit.y, 26, ["#ff7a6e", "#ffd166", "#ffffff", "#2e3a4a"], 195);
  addFloat(hit.x, hit.y - 16, "빵!", "#e0473d", 27, 1.1);
  sound.playCrash();

  res.cars = res.cars.filter((c) => c !== a && c !== b);
  const respawnList = [a, b];
  respawnList.forEach((c, i) => {
    res.spawns.push({
      spec: { dir: c.dir, action: c.action, type: c.type, color: c.color },
      at: res.elapsed + 1.7 + i * 0.65,
      done: false,
    });
  });

  updateHud(true);
  if (res.hearts <= 0) {
    failLevel();
    return;
  }
  ui.live.textContent = `사고! 남은 하트 ${res.hearts}개.`;
}

function handleCollisions() {
  const cars = res.cars;
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const hit = collideCars(cars[i], cars[j]);
      if (hit) {
        crash(cars[i], cars[j], hit);
        return;
      }
    }
  }
}

function handleAmbulance(dt) {
  let sirenNeeded = false;
  for (const car of res.cars) {
    if (car.type !== "ambulance") continue;
    const front = car.s + car.len / 2;
    const waiting = res.activeDir !== car.dir && front <= 0.5 && front > -16 && car.v < 14;
    if (waiting) {
      car.wait += dt;
      sirenNeeded = true;
      if (car.wait > 6.5) {
        car.wait = 0;
        res.hearts--;
        res.mistakes++;
        res.delays++;
        res.combo = 0;
        res.comboTimer = 0;
        fx.shake = 7;
        fx.flash = 0.8;
        const p = pathPos(car.dir, car.action, car.s);
        addFloat(p.x, p.y - 22, "지연 출동! 하트 -1", "#e0473d", 17, 1.25);
        sound.playDelay();
        updateHud(true);
        if (res.hearts <= 0) {
          failLevel();
          return;
        }
        ui.live.textContent = `구급차가 너무 오래 기다렸어요. 남은 하트 ${res.hearts}개.`;
      }
    } else if (res.activeDir === car.dir) {
      car.wait = 0;
    }
  }
  if (sirenNeeded) {
    res.sirenT -= dt;
    if (res.sirenT <= 0) {
      res.sirenT = 0.62;
      sound.playSiren();
    }
  } else {
    res.sirenT = 0;
  }
}

function cleanupCars() {
  const L = playLayout;
  res.cars = res.cars.filter((c) => {
    if (c.s > 40 && carScreenOffscreen(c, L, 95)) return false;
    return true;
  });
}

function updatePlaying(dt) {
  res.elapsed += dt;
  res.crashLock = Math.max(0, res.crashLock - dt);
  if (res.comboTimer > 0) {
    res.comboTimer -= dt;
    if (res.comboTimer <= 0) res.combo = 0;
  }

  processSpawns();
  updateCars(dt);
  handleAmbulance(dt);
  if (scene !== "playing") return;

  checkPasses();
  if (scene !== "playing") return;

  if (res.crashLock <= 0) {
    handleCollisions();
    if (scene !== "playing") return;
  }

  cleanupCars();
  updateHud();
}

function updateEffects(dt) {
  for (let i = fx.particles.length - 1; i >= 0; i--) {
    const p = fx.particles[i];
    p.vy += (p.grav || 0) * dt;
    const drag = Math.exp(-(p.drag ?? 2.2) * dt);
    p.vx *= drag;
    p.vy *= drag;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot = (p.rot || 0) + (p.spin || 0) * dt;
    p.life -= dt;
    if (p.life <= 0) fx.particles.splice(i, 1);
  }
  for (let i = fx.floats.length - 1; i >= 0; i--) {
    const f = fx.floats[i];
    f.y += f.vy * dt;
    f.vy *= Math.exp(-1.8 * dt);
    f.x += f.vx * dt;
    f.life -= dt;
    if (f.life <= 0) fx.floats.splice(i, 1);
  }
  if (fx.shake > 0) fx.shake = Math.max(0, fx.shake - dt * 30);
  if (fx.flash > 0) fx.flash = Math.max(0, fx.flash - dt * 3.2);
}

// ---------------------------------------------------------------------------
// Rendering — dynamic layer
// ---------------------------------------------------------------------------
function drawLaneCues(L, activeDir) {
  if (activeDir === null || activeDir === undefined) return;
  ctx.save();
  ctx.translate(L.cx, L.cy);
  ctx.rotate((activeDir * Math.PI) / 2);
  ctx.scale(L.U, L.U);
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = 5.5;
  for (let i = 0; i < 3; i++) {
    const phase = mod(t * 55 + i * 36, 108);
    const yy = -STOP - 106 + phase;
    if (yy > -STOP - 8) continue;
    const fade = clamp(1 - (-STOP - 4 - yy) / 110, 0, 1);
    ctx.strokeStyle = `rgba(63, 224, 162, ${0.22 + 0.5 * fade})`;
    ctx.beginPath();
    ctx.moveTo(-LANE - 12, yy - 8);
    ctx.lineTo(-LANE, yy);
    ctx.lineTo(-LANE + 12, yy - 8);
    ctx.stroke();
  }
  ctx.restore();
  ctx.restore();
}

function drawSignals(L, activeDir) {
  for (let k = 0; k < 4; k++) {
    const bp = SIGNAL_POS[k];
    const x = L.cx + bp.x * L.U;
    const y = L.cy + bp.y * L.U;
    const active = activeDir === k;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(L.U, L.U);
    // shadow + housing
    ctx.fillStyle = "rgba(20, 30, 45, 0.18)";
    roundRectPath(ctx, -10, -24, 24, 54, 9);
    ctx.fill();
    ctx.fillStyle = "#2e3a4a";
    roundRectPath(ctx, -12, -27, 24, 54, 9);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.2)";
    ctx.lineWidth = 1.4;
    ctx.stroke();

    const lamps = [
      { y: -15, on: !active, color: "#ff6b6b", glow: "rgba(255, 107, 107, 0.75)" },
      { y: 0, on: false, color: "#ffd166", glow: "rgba(255, 209, 102, 0.7)" },
      { y: 15, on: active, color: "#3fe0a2", glow: "rgba(63, 224, 162, 0.85)" },
    ];
    for (const lamp of lamps) {
      if (lamp.on) {
        const pulse = 0.85 + 0.15 * Math.sin(t * 6 + k);
        const g = ctx.createRadialGradient(0, lamp.y, 1, 0, lamp.y, 24);
        g.addColorStop(0, lamp.glow);
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = pulse;
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, lamp.y, 24, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = lamp.on ? lamp.color : "rgba(255,255,255,0.13)";
      ctx.beginPath();
      ctx.arc(0, lamp.y, 6.4, 0, Math.PI * 2);
      ctx.fill();
      if (lamp.on) {
        ctx.fillStyle = "rgba(255,255,255,0.55)";
        ctx.beginPath();
        ctx.arc(-2, lamp.y - 2, 2.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}

function drawCar(car, L) {
  const p = pathPos(car.dir, car.action, car.s);
  const x = L.cx + p.x * L.U;
  const y = L.cy + p.y * L.U;
  if (x < -80 || x > W + 80 || y < -80 || y > H + 90) return;

  const len = car.len;
  const w = car.width;
  const hl = len / 2;
  const hw = w / 2;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(p.ang);
  ctx.scale(L.U, L.U);

  // soft ground shadow
  ctx.fillStyle = "rgba(18, 28, 44, 0.18)";
  roundRectPath(ctx, -hl + 2, -hw + 3, len, w, 8);
  ctx.fill();

  // wheels
  ctx.fillStyle = "#27303d";
  if (car.type === "bus" || car.type === "truck") {
    roundRectPath(ctx, -hl + 8, -hw - 2.2, 12, 4.2, 2.2);
    ctx.fill();
    roundRectPath(ctx, hl - 22, -hw - 2.2, 12, 4.2, 2.2);
    ctx.fill();
    roundRectPath(ctx, -hl + 8, hw - 2, 12, 4.2, 2.2);
    ctx.fill();
    roundRectPath(ctx, hl - 22, hw - 2, 12, 4.2, 2.2);
    ctx.fill();
  } else {
    roundRectPath(ctx, -hl + 6, -hw - 2, 10, 4, 2);
    ctx.fill();
    roundRectPath(ctx, hl - 16, -hw - 2, 10, 4, 2);
    ctx.fill();
    roundRectPath(ctx, -hl + 6, hw - 2, 10, 4, 2);
    ctx.fill();
    roundRectPath(ctx, hl - 16, hw - 2, 10, 4, 2);
    ctx.fill();
  }

  if (car.type === "ambulance") {
    // white body + red stripe + cross + flashing lightbar
    ctx.fillStyle = "#ffffff";
    roundRectPath(ctx, -hl, -hw, len, w, 8);
    ctx.fill();
    ctx.strokeStyle = "rgba(31, 45, 58, 0.14)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = "#ff5d5d";
    ctx.fillRect(-hl + 5, -3, len - 10, 6);
    // cross on roof
    ctx.fillStyle = "#ff5d5d";
    roundRectPath(ctx, -hl + 15, -2.4, 16, 4.8, 1.6);
    ctx.fill();
    roundRectPath(ctx, -hl + 20.6, -8, 4.8, 16, 1.6);
    ctx.fill();
    // windows
    ctx.fillStyle = "#31465f";
    roundRectPath(ctx, hl - 12, -hw + 4.5, 7, w - 9, 3);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.4)";
    roundRectPath(ctx, -hl + 5, -hw + 2.5, len - 10, 3.6, 2);
    ctx.fill();
    // lightbar flash
    const flashOn = Math.sin(t * 16 + car.id) > 0;
    ctx.fillStyle = flashOn ? "#ff5d5d" : "#3b82ff";
    roundRectPath(ctx, hl * 0.36, -hw + 5, 5, 6.4, 2);
    ctx.fill();
    ctx.fillStyle = flashOn ? "#3b82ff" : "#ff5d5d";
    roundRectPath(ctx, hl * 0.36, hw - 11.4, 5, 6.4, 2);
    ctx.fill();
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const gl = ctx.createRadialGradient(hl * 0.36 + 2.5, 0, 0, hl * 0.36 + 2.5, 0, 30);
    gl.addColorStop(0, flashOn ? "rgba(255, 90, 90, 0.55)" : "rgba(80, 140, 255, 0.55)");
    gl.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = gl;
    ctx.beginPath();
    ctx.arc(hl * 0.36 + 2.5, 0, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (car.type === "bus") {
    const col = car.color;
    ctx.fillStyle = col;
    roundRectPath(ctx, -hl, -hw, len, w, 9);
    ctx.fill();
    ctx.strokeStyle = "rgba(31, 45, 58, 0.12)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // roof highlight + vents
    ctx.fillStyle = "rgba(255,255,255,0.32)";
    roundRectPath(ctx, -hl + 10, -hw + 5, len - 22, w - 10, 5);
    ctx.fill();
    ctx.fillStyle = "rgba(31, 45, 58, 0.18)";
    roundRectPath(ctx, -hl + 18, -5, 10, 10, 2.5);
    ctx.fill();
    roundRectPath(ctx, 6, -5, 10, 10, 2.5);
    ctx.fill();
    // windshield & rear window
    ctx.fillStyle = "#31465f";
    roundRectPath(ctx, hl - 10, -hw + 4.5, 7, w - 9, 3);
    ctx.fill();
    roundRectPath(ctx, -hl + 3.5, -hw + 5, 5.5, w - 10, 2.5);
    ctx.fill();
    // headlights
    ctx.fillStyle = "#fff2b8";
    ctx.beginPath();
    ctx.arc(hl - 2, -hw + 5, 2.2, 0, Math.PI * 2);
    ctx.arc(hl - 2, hw - 5, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ff6b6b";
    ctx.beginPath();
    ctx.arc(-hl + 2, -hw + 5, 2, 0, Math.PI * 2);
    ctx.arc(-hl + 2, hw - 5, 2, 0, Math.PI * 2);
    ctx.fill();
  } else if (car.type === "truck") {
    // cargo box (rear 60%) + cab (front 40%)
    ctx.fillStyle = "#fff6e8";
    roundRectPath(ctx, -hl, -hw, len * 0.66, w, 6);
    ctx.fill();
    ctx.strokeStyle = "rgba(31, 45, 58, 0.14)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.strokeStyle = "rgba(31, 45, 58, 0.12)";
    ctx.beginPath();
    ctx.moveTo(-hl + len * 0.22, -hw + 3);
    ctx.lineTo(-hl + len * 0.22, hw - 3);
    ctx.moveTo(-hl + len * 0.44, -hw + 3);
    ctx.lineTo(-hl + len * 0.44, hw - 3);
    ctx.stroke();
    ctx.fillStyle = car.color;
    roundRectPath(ctx, -hl + len * 0.64, -hw, len * 0.36, w, 7);
    ctx.fill();
    ctx.fillStyle = "#31465f";
    roundRectPath(ctx, hl - 9, -hw + 4.5, 6, w - 9, 2.5);
    ctx.fill();
    ctx.fillStyle = "#fff2b8";
    ctx.beginPath();
    ctx.arc(hl - 2, -hw + 5, 2.1, 0, Math.PI * 2);
    ctx.arc(hl - 2, hw - 5, 2.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ff6b6b";
    ctx.beginPath();
    ctx.arc(-hl + 2, -hw + 5, 2, 0, Math.PI * 2);
    ctx.arc(-hl + 2, hw - 5, 2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // regular car
    ctx.fillStyle = car.color;
    roundRectPath(ctx, -hl, -hw, len, w, 8);
    ctx.fill();
    ctx.strokeStyle = "rgba(31, 45, 58, 0.1)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // shine strip
    ctx.fillStyle = "rgba(255, 255, 255, 0.3)";
    roundRectPath(ctx, -hl + 5, -hw + 2.6, len - 10, w * 0.26, 4);
    ctx.fill();
    // roof
    ctx.fillStyle = "rgba(255, 255, 255, 0.34)";
    roundRectPath(ctx, -hl * 0.34, -hw + 4.4, len * 0.44, w - 8.8, 5);
    ctx.fill();
    // windshield & rear glass
    ctx.fillStyle = "#31465f";
    roundRectPath(ctx, hl * 0.16, -hw + 4.6, 7.6, w - 9.2, 3);
    ctx.fill();
    roundRectPath(ctx, -hl * 0.64, -hw + 5, 5.6, w - 10, 2.6);
    ctx.fill();
    // lights
    ctx.fillStyle = "#fff2b8";
    ctx.beginPath();
    ctx.arc(hl - 2.2, -hw + 5, 2.2, 0, Math.PI * 2);
    ctx.arc(hl - 2.2, hw - 5, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ff6b6b";
    ctx.beginPath();
    ctx.arc(-hl + 2.2, -hw + 5, 2, 0, Math.PI * 2);
    ctx.arc(-hl + 2.2, hw - 5, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  // headlight glow for night palette
  if (LEVELS[currentLevel] && LEVELS[currentLevel].palette === "night" && scene !== "title") {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const hg = ctx.createRadialGradient(hl + 6, 0, 0, hl + 6, 0, 42);
    hg.addColorStop(0, "rgba(255, 236, 170, 0.3)");
    hg.addColorStop(1, "rgba(255, 236, 170, 0)");
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.arc(hl + 6, 0, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

function drawCars(L, cars) {
  for (const car of cars) drawCar(car, L);
}

function drawFx(L) {
  // particles
  for (const p of fx.particles) {
    const x = L.cx + p.x * L.U;
    const y = L.cy + p.y * L.U;
    const a = clamp(p.life / p.maxLife, 0, 1);
    ctx.save();
    if (p.shape === "rect") {
      ctx.globalAlpha = Math.min(1, a * 1.5);
      ctx.fillStyle = p.color;
      ctx.translate(x, y);
      ctx.rotate(p.rot || 0);
      const sw = p.r * 2.1 * L.U;
      ctx.fillRect(-sw / 2, -sw * 0.32, sw, sw * 0.64);
    } else {
      ctx.globalAlpha = a;
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(0.5, p.r * L.U * (0.5 + 0.5 * a)), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  // floating texts
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const f of fx.floats) {
    const k = clamp(f.life / f.maxLife, 0, 1);
    const age = 1 - k;
    const x = L.cx + f.x * L.U;
    const y = L.cy + (f.y - age * 8) * L.U;
    ctx.globalAlpha = Math.min(1, k * 1.6);
    ctx.font = `900 ${f.size * L.U}px "Pretendard", "Apple SD Gothic Neo", "Noto Sans KR", system-ui, sans-serif`;
    ctx.lineWidth = Math.max(2.5, 4 * L.U);
    ctx.strokeStyle = "rgba(255, 250, 240, 0.94)";
    ctx.lineJoin = "round";
    ctx.strokeText(f.text, x, y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, x, y);
  }
  ctx.restore();
}

function render() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const titleMode = scene === "title";
  const L = titleMode ? titleLayout : playLayout;
  const palName = currentPalette();
  ensureBackdrop(L, palName, titleMode);

  const reduce = prefersReducedMotion ? 0.2 : 1;
  const sh = fx.shake * reduce;
  const ox = sh > 0 ? (Math.random() * 2 - 1) * sh : 0;
  const oy = sh > 0 ? (Math.random() * 2 - 1) * sh : 0;

  ctx.fillStyle = (PALETTES[palName] || PALETTES.day).ground;
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.translate(ox, oy);
  ctx.drawImage(backdropCanvas, -3, -3, W + 6, H + 6);

  if (titleMode) {
    drawLaneCues(L, attract.activeDir);
    drawSignals(L, attract.activeDir);
    drawCars(L, attract.cars);
  } else {
    drawLaneCues(L, res ? res.activeDir : null);
    drawSignals(L, res ? res.activeDir : null);
    if (res) drawCars(L, res.cars);
    drawFx(L);
  }
  ctx.restore();

  if (!titleMode && fx.flash > 0) {
    ctx.fillStyle = `rgba(255, 80, 80, ${fx.flash * 0.2})`;
    ctx.fillRect(0, 0, W, H);
  }
}

// ---------------------------------------------------------------------------
// Main loop
// ---------------------------------------------------------------------------
function frame(now) {
  const dt = Math.min(Math.max((now - last) / 1000, 0), 0.05);
  last = now;

  if (scene !== "paused") t += dt;
  if (scene === "playing") updatePlaying(dt);
  else if (scene === "title") updateAttract(dt);

  if (scene !== "paused") updateEffects(dt);

  render();
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------
function isConfirmKey(code) {
  return code === "Space" || code === "Enter" || code === "NumpadEnter";
}

window.addEventListener("keydown", (e) => {
  const c = e.code;

  if (modal) {
    if (c === "Escape" && !e.repeat) {
      e.preventDefault();
      closeModal();
    }
    return;
  }

  if (c === "KeyM" && !e.repeat) {
    toggleMute();
    return;
  }

  if (scene === "title") {
    if (isConfirmKey(c)) {
      if (isSecondaryFocused(ui.startBtn)) return;
      e.preventDefault();
      if (!e.repeat) startPrimary();
    }
    return;
  }

  if (scene === "playing") {
    const d = KEY_DIR[c];
    if (d !== undefined) {
      e.preventDefault();
      if (!e.repeat) pressDir(d);
      return;
    }
    if ((c === "Escape" || c === "KeyP") && !e.repeat) {
      e.preventDefault();
      pauseGame();
    }
    return;
  }

  if (scene === "paused") {
    if ((c === "Escape" || c === "KeyP") && !e.repeat) {
      e.preventDefault();
      resumeGame();
      return;
    }
    if (isConfirmKey(c) && (!document.activeElement || document.activeElement === document.body)) {
      e.preventDefault();
      if (!e.repeat) resumeGame();
    }
    return;
  }

  if (scene === "clear") {
    if (isConfirmKey(c)) {
      if (isSecondaryFocused(ui.nextBtn)) return;
      e.preventDefault();
      if (!e.repeat && performance.now() - resultAt > 350) handleNext();
    }
    return;
  }

  if (scene === "fail") {
    if (isConfirmKey(c)) {
      if (isSecondaryFocused(ui.failRetryBtn)) return;
      e.preventDefault();
      if (!e.repeat && performance.now() - resultAt > 350) startLevel(currentLevel);
    }
    return;
  }
});

canvas.addEventListener("contextmenu", (e) => e.preventDefault());

for (const btn of padButtons) {
  btn.addEventListener("click", () => pressDir(Number(btn.dataset.dir)));
}

ui.startBtn.addEventListener("click", () => startPrimary());
ui.levelsBtn.addEventListener("click", () => openLevels());
ui.updatesBtn.addEventListener("click", () => openUpdates());
ui.levelsCloseBtn.addEventListener("click", () => closeModal());
ui.updatesCloseBtn.addEventListener("click", () => closeModal());
ui.updatesScreen.addEventListener("pointerdown", (e) => {
  if (e.target === ui.updatesScreen) closeModal();
});
ui.levelSelectScreen.addEventListener("pointerdown", (e) => {
  if (e.target === ui.levelSelectScreen) closeModal();
});
ui.levelGrid.addEventListener("click", (e) => {
  const tile = e.target.closest(".level-tile");
  if (!tile || tile.disabled) return;
  startLevel(Number(tile.dataset.level));
});
ui.resumeBtn.addEventListener("click", () => resumeGame());
ui.restartPauseBtn.addEventListener("click", () => startLevel(currentLevel));
ui.levelsPauseBtn.addEventListener("click", () => openLevels());
ui.nextBtn.addEventListener("click", () => handleNext());
ui.retryClearBtn.addEventListener("click", () => startLevel(currentLevel));
ui.levelsClearBtn.addEventListener("click", () => openLevels());
ui.failRetryBtn.addEventListener("click", () => startLevel(currentLevel));
ui.levelsFailBtn.addEventListener("click", () => openLevels());
ui.pauseBtn.addEventListener("click", () => pauseGame());
ui.muteBtn.addEventListener("click", () => toggleMute());

window.addEventListener("resize", resize);
if (window.visualViewport) window.visualViewport.addEventListener("resize", resize);
document.addEventListener("visibilitychange", () => {
  if (document.hidden && scene === "playing") pauseGame();
});

// ---------------------------------------------------------------------------
// Test hooks & boot
// ---------------------------------------------------------------------------
window.__OHMYGAME_PLAYTEST__ = () => {
  const r = res;
  return {
    scene,
    modal,
    level: (r ? r.level.id : LEVELS[currentLevel].id),
    levelName: (r ? r.level.name : LEVELS[currentLevel].name),
    palette: (r ? r.level.palette : LEVELS[currentLevel].palette),
    activeDir: r && r.activeDir !== null ? DIR_KEYS[r.activeDir] : null,
    passed: r ? r.passed : 0,
    target: r ? r.target : LEVELS[currentLevel].target,
    hearts: r ? r.hearts : 3,
    mistakes: r ? r.mistakes : 0,
    crashes: r ? r.crashes : 0,
    delays: r ? r.delays : 0,
    score: r ? r.score : 0,
    combo: r ? r.combo : 0,
    maxCombo: r ? r.maxCombo : 0,
    time: r ? Math.round(r.elapsed * 10) / 10 : 0,
    cars: r ? r.cars.length : 0,
    switches: r ? r.switches : 0,
    unlocked: progress.unlocked,
    stars: progress.stars,
    width: W,
    height: H,
    holding: false,
  };
};

if (new URLSearchParams(location.search).has("debug")) {
  window.__TRAFFIC_DEBUG__ = {
    start: (n) => startLevel(clamp((Number(n) || 1) - 1, 0, LEVELS.length - 1)),
    press: (key) => pressDir(KEY_TO_DIR[key]),
    spawnAt: (key, s, action = "straight", type = "car", v0) => {
      if (!res) return null;
      const car = makeCar({ dir: KEY_TO_DIR[key], action, type }, Number(s) || 0);
      car.v = v0 === undefined ? (VEHICLES[type] ? VEHICLES[type].cruise : 190) : Math.max(0, Number(v0) || 0);
      res.cars.push(car);
      return { id: car.id, s: car.s };
    },
    cars: () => {
      if (!res) return [];
      return res.cars.map((c) => ({ dir: DIR_KEYS[c.dir], action: c.action, type: c.type, s: Math.round(c.s * 10) / 10, v: Math.round(c.v), wait: Math.round(c.wait * 10) / 10, counted: c.counted, rad: c.rad }));
    },
    probe: (dirKey, action, s) => pathPos(KEY_TO_DIR[dirKey], action, s),
    boxBusy: () => {
      if (!res) return false;
      for (const c of res.cars) {
        if (c.counted) continue;
        const off = c.len * 0.3;
        for (const s of [c.s - off, c.s + off]) {
          const p = pathPos(c.dir, c.action, s);
          if (Math.abs(p.x) < BOX + c.rad && Math.abs(p.y) < BOX + c.rad) return true;
        }
      }
      return false;
    },
    setHearts: (n) => {
      if (!res) return;
      res.hearts = clamp(Number(n) || 0, 0, 3);
      updateHud(true);
    },
    setElapsed: (sec) => {
      if (!res) return;
      res.elapsed = Math.max(0, Number(sec) || 0);
      updateHud(true);
    },
    skipSpawns: () => {
      if (!res) return;
      res.spawns.forEach((sp) => (sp.done = true));
    },
    finish: () => finishLevel(),
    fail: () => {
      if (res) res.hearts = 0;
      failLevel();
    },
    resetProgress: () => {
      progress.unlocked = 1;
      progress.stars = {};
      saveProgress();
      updateTitleProgress();
      if (modal === "levels") buildLevelGrid();
    },
    unlock: (n) => {
      progress.unlocked = clamp(Math.floor(Number(n) || 1), 1, LEVELS.length);
      saveProgress();
      updateTitleProgress();
      if (modal === "levels") buildLevelGrid();
    },
    events: () => (res && res.events ? res.events.slice() : []),
    state: () => window.__OHMYGAME_PLAYTEST__(),
    audio: () => sound.debugState(),
  };
}

syncMuteButton();
updateTitleProgress();
updatePadUI();
resize();
resetAttract();
syncOverlays();
last = performance.now();
requestAnimationFrame(frame);
