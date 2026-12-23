// The Bramble Bay circuit: one closed spline, sampled once, shared by
// physics, the rival drivers, the minimap and every drawing routine.
export const WORLD = { w: 2400, h: 1600 };
export const ROAD_HALF = 118;

const CONTROL = [
  [420, 1180], [420, 760], [560, 470], [900, 330], [1260, 430],
  [1450, 700], [1320, 980], [1580, 1180], [1960, 1120], [2050, 760],
  [1880, 430], [2050, 250], [2280, 420], [2240, 900], [1960, 1330],
  [1400, 1400], [900, 1330],
];

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export const CENTERLINE = (() => {
  const pts = [];
  const per = 30;
  for (let i = 0; i < CONTROL.length; i++) {
    const p0 = CONTROL[(i - 1 + CONTROL.length) % CONTROL.length];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % CONTROL.length];
    const p3 = CONTROL[(i + 2) % CONTROL.length];
    for (let j = 0; j < per; j++) pts.push(catmull(p0, p1, p2, p3, j / per));
  }
  return pts;
})();

export const SEG_LEN = CENTERLINE.map((p, i) => {
  const q = CENTERLINE[(i + 1) % CENTERLINE.length];
  return Math.hypot(q[0] - p[0], q[1] - p[1]);
});
export const TRACK_LENGTH = SEG_LEN.reduce((a, b) => a + b, 0);
const CUM = [0];
for (const len of SEG_LEN) CUM.push(CUM[CUM.length - 1] + len);

export function wrapS(s) {
  return ((s % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
}

export function pointAt(s, lateral = 0) {
  const wrapped = wrapS(s);
  let lo = 0;
  let hi = CENTERLINE.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (CUM[mid + 1] < wrapped) lo = mid + 1;
    else hi = mid;
  }
  const i = lo % CENTERLINE.length;
  const p = CENTERLINE[i];
  const q = CENTERLINE[(i + 1) % CENTERLINE.length];
  const t = SEG_LEN[i] === 0 ? 0 : (wrapped - CUM[i]) / SEG_LEN[i];
  const x = p[0] + (q[0] - p[0]) * t;
  const y = p[1] + (q[1] - p[1]) * t;
  const angle = Math.atan2(q[1] - p[1], q[0] - p[0]);
  return {
    x: x + Math.cos(angle + Math.PI / 2) * lateral,
    y: y + Math.sin(angle + Math.PI / 2) * lateral,
    angle,
    index: i,
  };
}

export function nearestOnTrack(x, y, hintIndex = 0) {
  let best = { index: 0, dist: Infinity, s: 0, lateral: 0 };
  const n = CENTERLINE.length;
  for (let k = -70; k <= 70; k++) {
    const i = (((hintIndex + k) % n) + n) % n;
    const p = CENTERLINE[i];
    const q = CENTERLINE[(i + 1) % n];
    const dx = q[0] - p[0];
    const dy = q[1] - p[1];
    const len2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (y - p[1]) * dy) / len2));
    const px = p[0] + dx * t;
    const py = p[1] + dy * t;
    const dist = Math.hypot(x - px, y - py);
    if (dist < best.dist) {
      const angle = Math.atan2(dy, dx);
      const side = Math.sign((x - px) * Math.cos(angle + Math.PI / 2) + (y - py) * Math.sin(angle + Math.PI / 2)) || 1;
      best = { index: i, dist, s: CUM[i] + Math.sqrt(len2) * t, lateral: dist * side };
    }
  }
  return best;
}

// A dirt cut across the top-right hairpin: slower than tarmac, far
// shorter than the loop, so finding it is worth real time.
export const SHORTCUT = { ax: 1905, ay: 455, bx: 2075, by: 285, half: 52 };
export function shortcutDistance(x, y) {
  const dx = SHORTCUT.bx - SHORTCUT.ax;
  const dy = SHORTCUT.by - SHORTCUT.ay;
  const t = Math.max(0, Math.min(1, ((x - SHORTCUT.ax) * dx + (y - SHORTCUT.ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - (SHORTCUT.ax + dx * t), y - (SHORTCUT.ay + dy * t));
}

export const BOOST_PADS = [0.16, 0.47, 0.78].map((f) => f * TRACK_LENGTH);

function strokePath(ctx, width, style, dash = []) {
  ctx.beginPath();
  CENTERLINE.forEach((p, i) => (i === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
  ctx.closePath();
  ctx.lineWidth = width;
  ctx.strokeStyle = style;
  ctx.setLineDash(dash);
  ctx.lineJoin = "round";
  ctx.stroke();
  ctx.setLineDash([]);
}

function seeded(i) {
  const v = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
}

export function drawScenery(ctx, cam) {
  ctx.fillStyle = "#57a64b";
  ctx.fillRect(cam.x - 40, cam.y - 40, cam.w + 80, cam.h + 80);
  ctx.fillStyle = "rgba(255,255,255,0.05)";
  const tile = 120;
  for (let gx = Math.floor(cam.x / tile); gx < (cam.x + cam.w) / tile + 1; gx++) {
    for (let gy = Math.floor(cam.y / tile); gy < (cam.y + cam.h) / tile + 1; gy++) {
      if ((gx + gy) % 2 === 0) ctx.fillRect(gx * tile, gy * tile, tile, tile);
    }
  }
  // The bay itself, bottom-left, with a sandy shore.
  ctx.fillStyle = "#e8d28a";
  ctx.beginPath(); ctx.ellipse(120, 1470, 430, 230, -0.3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#2e86c9";
  ctx.beginPath(); ctx.ellipse(60, 1520, 400, 210, -0.3, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.65)";
  ctx.lineWidth = 4;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.ellipse(40 + i * 46, 1460 + i * 30, 90, 26, -0.3, 0.2, 2.4);
    ctx.stroke();
  }
  // Deterministic trees, kept off the road.
  for (let i = 0; i < 260; i++) {
    const x = seeded(i * 3 + 1) * WORLD.w;
    const y = seeded(i * 3 + 2) * WORLD.h;
    if (x < cam.x - 60 || x > cam.x + cam.w + 60 || y < cam.y - 60 || y > cam.y + cam.h + 60) continue;
    if (nearestOnTrack(x, y, Math.floor(seeded(i) * CENTERLINE.length)).dist < ROAD_HALF + 55) continue;
    const r = 20 + seeded(i * 7) * 22;
    ctx.fillStyle = "rgba(0,0,0,0.18)";
    ctx.beginPath(); ctx.ellipse(x + 8, y + 10, r, r * 0.55, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = i % 5 === 0 ? "#d97742" : "#2f7d3a";
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = i % 5 === 0 ? "#efa15f" : "#43a355";
    ctx.beginPath(); ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.62, 0, Math.PI * 2); ctx.fill();
  }
}

export function drawTrack(ctx) {
  // Dirt shortcut under the tarmac joins.
  ctx.strokeStyle = "#b98a52";
  ctx.lineWidth = SHORTCUT.half * 2;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(SHORTCUT.ax, SHORTCUT.ay);
  ctx.lineTo(SHORTCUT.bx, SHORTCUT.by);
  ctx.stroke();
  ctx.strokeStyle = "rgba(90,60,30,0.5)";
  ctx.lineWidth = 5;
  ctx.setLineDash([16, 22]);
  ctx.beginPath();
  ctx.moveTo(SHORTCUT.ax, SHORTCUT.ay);
  ctx.lineTo(SHORTCUT.bx, SHORTCUT.by);
  ctx.stroke();
  ctx.setLineDash([]);
  // Kerbs, then asphalt, then the centre dashes.
  strokePath(ctx, ROAD_HALF * 2 + 26, "#f2f2f2");
  strokePath(ctx, ROAD_HALF * 2 + 26, "#d63a2f", [46, 46]);
  strokePath(ctx, ROAD_HALF * 2, "#3d4450");
  strokePath(ctx, ROAD_HALF * 2 - 14, "#454e5c");
  strokePath(ctx, 5, "rgba(255,255,255,0.75)", [34, 40]);
  // Boost pads: orange chevrons you can read at speed.
  for (const s of BOOST_PADS) {
    const p = pointAt(s, 0);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    ctx.fillStyle = "#ff8c1a";
    ctx.fillRect(-34, -ROAD_HALF + 26, 68, (ROAD_HALF - 26) * 2);
    ctx.fillStyle = "#ffe08a";
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 22 - 8, -52);
      ctx.lineTo(i * 22 + 12, 0);
      ctx.lineTo(i * 22 - 8, 52);
      ctx.lineTo(i * 22 - 18, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
  drawStartLine(ctx);
}

function drawStartLine(ctx) {
  const p = pointAt(0, 0);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  const sq = 18;
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < Math.floor((ROAD_HALF * 2) / sq); col++) {
      ctx.fillStyle = (row + col) % 2 === 0 ? "#111" : "#fff";
      ctx.fillRect(-sq + row * sq, -ROAD_HALF + col * sq, sq, sq);
    }
  }
  // Start gantry with bunting.
  ctx.fillStyle = "#26324a";
  ctx.fillRect(-8, -ROAD_HALF - 58, 16, 58);
  ctx.fillRect(-8, ROAD_HALF, 16, 58);
  ctx.fillRect(-12, -ROAD_HALF - 66, 24, ROAD_HALF * 2 + 132);
  const flags = ["#e63b2e", "#f7c948", "#2e86c9", "#43a355", "#9b59d0"];
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = flags[i % flags.length];
    const y = -ROAD_HALF - 40 + i * ((ROAD_HALF * 2 + 80) / 12);
    ctx.beginPath();
    ctx.moveTo(12, y);
    ctx.lineTo(46, y + 13);
    ctx.lineTo(12, y + 26);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function drawMinimap(ctx, karts, x, y, w, h) {
  ctx.save();
  ctx.fillStyle = "rgba(8,20,38,0.72)";
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fill();
  const sx = (w - 24) / WORLD.w;
  const sy = (h - 24) / WORLD.h;
  ctx.beginPath();
  CENTERLINE.forEach((p, i) => {
    const mx = x + 12 + p[0] * sx;
    const my = y + 12 + p[1] * sy;
    if (i === 0) ctx.moveTo(mx, my);
    else ctx.lineTo(mx, my);
  });
  ctx.closePath();
  ctx.strokeStyle = "#cfd8e6";
  ctx.lineWidth = 5;
  ctx.stroke();
  for (const kart of karts) {
    ctx.fillStyle = kart.color;
    ctx.strokeStyle = kart.isPlayer ? "#ffffff" : "rgba(0,0,0,0.4)";
    ctx.lineWidth = kart.isPlayer ? 2.5 : 1;
    ctx.beginPath();
    ctx.arc(x + 12 + kart.x * sx, y + 12 + kart.y * sy, kart.isPlayer ? 6 : 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}
