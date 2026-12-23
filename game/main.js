// Bramble Bay Kart Cup: race seven rivals over three laps, drift the
// hairpins, grab item boxes and cross the chequered line first.
import {
  WORLD, ROAD_HALF, TRACK_LENGTH, BOOST_PADS, pointAt, nearestOnTrack,
  shortcutDistance, SHORTCUT, drawScenery, drawTrack, drawMinimap,
} from "./track.js";
import { RACERS, drawKart, ordinal } from "./karts.js";
import {
  ITEM_KINDS, ITEM_LABEL, makeItemBoxes, drawItemBox, drawBanana,
  drawAcorn, drawItemIcon,
} from "./items.js";
import {
  unlockAudio, setEngine, beep, pickupSound, boostSound, spinSound,
  bumpSound, fanfare,
} from "./audio.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const W = canvas.width;
const H = canvas.height;
const TOTAL_LAPS = 3;
const keys = new Set();
const mouse = { down: false, x: W / 2, y: H / 2 };
const shotMode = new URLSearchParams(location.search).get("shot");

let state = "grid"; // grid | countdown | racing | finished
let countdown = 3.6;
let raceTime = 0;
let message = "";
let messageUntil = 0;
let itemCycle = 0;
let boxes = makeItemBoxes();
let bananas = [];
let acorns = [];
let particles = [];
let karts = [];
let player = null;
let lastBeepSecond = 99;

function makeKart(def, slot) {
  const row = Math.floor(slot / 2);
  const col = slot % 2;
  const startS = -70 - row * 78;
  const lateral = col === 0 ? -52 : 52;
  const p = pointAt(startS, lateral);
  return {
    name: def.name,
    color: def.color,
    accent: def.accent,
    skill: def.skill,
    isPlayer: slot === 7,
    x: p.x, y: p.y, angle: p.angle,
    speed: 0,
    progress: startS,
    lastS: ((startS % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH,
    trackIndex: p.index,
    lateral,
    lanePhase: slot * 1.7,
    boost: 0, shield: 0, spin: 0,
    item: null,
    finishedAt: null,
    driftCharge: 0,
  };
}

function resetRace() {
  // Player starts at the back of the grid: comebacks are the fun part.
  const order = [...RACERS.slice(1), RACERS[0]];
  karts = order.map((def, slot) => makeKart(def, slot));
  player = karts[karts.length - 1];
  boxes = makeItemBoxes();
  bananas = [];
  acorns = [];
  particles = [];
  raceTime = 0;
  countdown = 3.6;
  lastBeepSecond = 99;
  state = "grid";
  message = "";
}

function standings() {
  return [...karts].sort((a, b) => {
    if (a.finishedAt !== null && b.finishedAt !== null) return a.finishedAt - b.finishedAt;
    if (a.finishedAt !== null) return -1;
    if (b.finishedAt !== null) return 1;
    return b.progress - a.progress;
  });
}
function playerPlace() {
  return standings().indexOf(player) + 1;
}
function lapOf(kart) {
  return Math.max(1, Math.min(TOTAL_LAPS, Math.floor(kart.progress / TRACK_LENGTH) + 1));
}
function say(text, seconds = 2.2) {
  message = text;
  messageUntil = raceTime + seconds;
}
function burst(x, y, color, count = 16) {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + Math.sin(i * 9.1) * 0.4;
    particles.push({
      x, y,
      vx: Math.cos(a) * (60 + (i % 5) * 28),
      vy: Math.sin(a) * (60 + (i % 4) * 30) - 40,
      life: 0.7, color,
    });
  }
}

function startCountdown() {
  unlockAudio();
  if (state === "finished" || state === "racing") resetRace();
  state = "countdown";
  countdown = 3.6;
  lastBeepSecond = 99;
}

function giveItem(kart) {
  // Trailing racers draw stronger items: the comeback engine.
  const place = standings().indexOf(kart) + 1;
  itemCycle += 1;
  const pool = place <= 2
    ? ["banana", "shield", "boost", "banana"]
    : place >= 6
      ? ["acorn", "boost", "acorn", "shield"]
      : ITEM_KINDS;
  kart.item = pool[itemCycle % pool.length];
  if (kart.isPlayer) {
    pickupSound();
    say(`Got a ${ITEM_LABEL[kart.item]}! Press SPACE`, 2.4);
  }
}

function useItem(kart) {
  if (!kart.item || kart.spin > 0) return;
  const kind = kart.item;
  kart.item = null;
  if (kind === "boost") {
    kart.boost = Math.max(kart.boost, 1.7);
    if (kart.isPlayer) boostSound();
    burst(kart.x, kart.y, "#ff8c1a", 12);
  } else if (kind === "shield") {
    kart.shield = 6;
    if (kart.isPlayer) say("Bubble shield up!", 1.6);
  } else if (kind === "banana") {
    bananas.push({
      x: kart.x - Math.cos(kart.angle) * 46,
      y: kart.y - Math.sin(kart.angle) * 46,
      angle: kart.angle + 0.6,
      owner: kart,
      age: 0,
    });
    if (kart.isPlayer) say("Banana dropped behind you", 1.6);
  } else if (kind === "acorn") {
    acorns.push({
      x: kart.x + Math.cos(kart.angle) * 44,
      y: kart.y + Math.sin(kart.angle) * 44,
      angle: kart.angle,
      s: kart.progress + 60,
      owner: kart,
      life: 7,
    });
    if (kart.isPlayer) say("Homing acorn away!", 1.6);
  }
}

function spinOut(kart, why) {
  if (kart.shield > 0) {
    kart.shield = 0;
    burst(kart.x, kart.y, "#6edcff", 14);
    if (kart.isPlayer) say("Shield saved you!", 1.8);
    return;
  }
  if (kart.spin > 0) return;
  kart.spin = 1.15;
  kart.speed *= 0.25;
  burst(kart.x, kart.y, "#ffd95e", 18);
  if (kart.isPlayer) {
    spinSound();
    say(why, 2);
  }
}

function updatePlayer(dt) {
  const up = keys.has("arrowup") || keys.has("w");
  const down = keys.has("arrowdown") || keys.has("s");
  const left = keys.has("arrowleft") || keys.has("a");
  const right = keys.has("arrowright") || keys.has("d");
  const drifting = (keys.has("shift")) && Math.abs(player.speed) > 150 && (left || right);
  const near = nearestOnTrack(player.x, player.y, player.trackIndex);
  player.trackIndex = near.index;
  const onRoad = near.dist <= ROAD_HALF;
  const onShortcut = shortcutDistance(player.x, player.y) <= SHORTCUT.half;
  let top = onRoad ? 385 : onShortcut ? 300 : 175;
  if (player.boost > 0) top = 545;
  if (player.spin > 0) {
    player.spin -= dt;
    player.speed = Math.max(0, player.speed - 420 * dt);
  } else {
    if (up) player.speed += (player.boost > 0 ? 430 : 285) * dt;
    else if (down) player.speed -= 360 * dt;
    else player.speed -= player.speed * 0.55 * dt;
    const steer = (left ? -1 : 0) + (right ? 1 : 0);
    const grip = drifting ? 3.1 : 2.25;
    if (steer !== 0 && Math.abs(player.speed) > 12) {
      player.angle += steer * grip * dt * Math.sign(player.speed) * Math.min(1, Math.abs(player.speed) / 190);
    }
    if (mouse.down && Math.abs(player.speed) > 20) {
      const cam = camera();
      const wx = cam.x + mouse.x;
      const wy = cam.y + mouse.y;
      let diff = Math.atan2(wy - player.y, wx - player.x) - player.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      player.angle += Math.max(-2.4 * dt, Math.min(2.4 * dt, diff * 3 * dt));
      if (!up) player.speed += 240 * dt;
    }
    if (drifting) {
      player.driftCharge = Math.min(1.4, player.driftCharge + dt);
      if (Math.random() < 0.75) {
        particles.push({
          x: player.x - Math.cos(player.angle) * 24,
          y: player.y - Math.sin(player.angle) * 24,
          vx: -Math.cos(player.angle) * 40, vy: -Math.sin(player.angle) * 40,
          life: 0.45, color: player.driftCharge > 0.85 ? "#6edcff" : "#ffffff",
        });
      }
    } else if (player.driftCharge > 0.85) {
      player.boost = Math.max(player.boost, 1.0);
      boostSound();
      say("Drift boost!", 1.3);
      player.driftCharge = 0;
    } else {
      player.driftCharge = Math.max(0, player.driftCharge - dt * 2);
    }
  }
  player.speed = Math.max(-120, Math.min(top, player.speed));
  if (!onRoad && !onShortcut && player.boost <= 0) {
    player.speed = Math.min(player.speed, 175);
  }
  player.x += Math.cos(player.angle) * player.speed * dt;
  player.y += Math.sin(player.angle) * player.speed * dt;
  player.x = Math.max(30, Math.min(WORLD.w - 30, player.x));
  player.y = Math.max(30, Math.min(WORLD.h - 30, player.y));
  trackProgress(player);
  checkPickups(player);
  checkBoostPads(player);
  setEngine(Math.abs(player.speed) / 545, state === "racing");
}

function trackProgress(kart) {
  const near = nearestOnTrack(kart.x, kart.y, kart.trackIndex);
  kart.trackIndex = near.index;
  let delta = near.s - kart.lastS;
  if (delta < -TRACK_LENGTH / 2) delta += TRACK_LENGTH;
  if (delta > TRACK_LENGTH / 2) delta -= TRACK_LENGTH;
  // The shortcut legitimately jumps progress forward; cap wild teleports.
  delta = Math.max(-90, Math.min(420, delta));
  const beforeLap = lapOf(kart);
  kart.progress += delta;
  kart.lastS = near.s;
  const afterLap = lapOf(kart);
  if (kart.isPlayer && afterLap > beforeLap && state === "racing") {
    say(afterLap === TOTAL_LAPS ? "FINAL LAP!" : `Lap ${afterLap} of ${TOTAL_LAPS}`, 2.4);
    beep(afterLap === TOTAL_LAPS);
  }
  if (kart.finishedAt === null && kart.progress >= TOTAL_LAPS * TRACK_LENGTH) {
    kart.finishedAt = raceTime;
    if (kart.isPlayer) {
      state = "finished";
      fanfare();
      burst(kart.x, kart.y, "#ffd95e", 42);
    }
  }
}

function checkPickups(kart) {
  if (kart.item) return;
  for (const box of boxes) {
    if (box.taken > 0) continue;
    const p = pointAt(box.s, box.lateral);
    if (Math.hypot(kart.x - p.x, kart.y - p.y) < 42) {
      box.taken = 6;
      giveItem(kart);
      return;
    }
  }
}

function checkBoostPads(kart) {
  const s = ((kart.progress % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
  for (const pad of BOOST_PADS) {
    if (Math.abs(s - pad) < 34 && kart.boost < 0.9) {
      kart.boost = 0.95;
      if (kart.isPlayer) boostSound();
    }
  }
}

function updateRival(kart, dt) {
  if (kart.spin > 0) {
    kart.spin -= dt;
    kart.speed = Math.max(60, kart.speed - 300 * dt);
  } else {
    const gap = player.progress - kart.progress;
    const rubber = Math.max(-0.045, Math.min(0.07, gap / 9000));
    const wobble = Math.sin(raceTime * 0.7 + kart.lanePhase) * 0.012;
    let target = 372 * (kart.skill + rubber + wobble);
    if (kart.boost > 0) target = 520;
    kart.speed += Math.max(-260 * dt, Math.min(190 * dt, target - kart.speed));
  }
  kart.progress += kart.speed * dt;
  kart.lateral = Math.sin(kart.progress * 0.0016 + kart.lanePhase) * 56;
  const p = pointAt(kart.progress, kart.lateral);
  kart.x = p.x;
  kart.y = p.y;
  kart.angle = p.angle;
  kart.trackIndex = p.index;
  kart.lastS = ((kart.progress % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
  if (kart.finishedAt === null && kart.progress >= TOTAL_LAPS * TRACK_LENGTH) {
    kart.finishedAt = raceTime;
  }
  checkPickups(kart);
  checkBoostPads(kart);
  if (kart.item && Math.sin(raceTime * 0.9 + kart.lanePhase * 3) > 0.995) useItem(kart);
}

function updateHazards(dt) {
  for (const box of boxes) if (box.taken > 0) box.taken -= dt;
  bananas = bananas.filter((b) => (b.age += dt) < 45);
  for (const banana of bananas) {
    for (const kart of karts) {
      if (banana.age < 1.2 && kart === banana.owner) continue;
      if (Math.hypot(kart.x - banana.x, kart.y - banana.y) < 34) {
        banana.age = 999;
        spinOut(kart, "Banana! You spun out");
      }
    }
  }
  acorns = acorns.filter((a) => (a.life -= dt) > 0);
  for (const acorn of acorns) {
    acorn.s += 560 * dt;
    const ahead = standings().filter(
      (k) => k !== acorn.owner && k.progress > acorn.owner.progress && k.finishedAt === null,
    );
    const target = ahead[ahead.length - 1];
    const p = pointAt(acorn.s, target ? target.lateral : 0);
    acorn.x = p.x;
    acorn.y = p.y;
    acorn.angle = p.angle;
    for (const kart of karts) {
      if (kart === acorn.owner) continue;
      if (Math.hypot(kart.x - acorn.x, kart.y - acorn.y) < 40) {
        acorn.life = 0;
        spinOut(kart, "An acorn got you!");
        if (acorn.owner.isPlayer && kart.spin > 0) say(`Acorn spun ${kart.name}!`, 2);
      }
    }
  }
  // Gentle kart-to-kart bumps: nobody passes through a rival.
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i];
      const b = karts[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 0 && d < 52) {
        const push = (52 - d) / 2;
        const ux = dx / d;
        const uy = dy / d;
        if (a.isPlayer) { a.x -= ux * push; a.y -= uy * push; }
        if (b.isPlayer) { b.x += ux * push; b.y += uy * push; }
        if (a.isPlayer || b.isPlayer) {
          if (Math.abs(player.speed) > 240) bumpSound();
          player.speed *= 0.94;
        }
      }
    }
  }
  particles = particles.filter((p) => (p.life -= dt) > 0);
  for (const p of particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 130 * dt;
  }
}

function update(dt) {
  for (const kart of karts) {
    if (kart.boost > 0) kart.boost -= dt;
    if (kart.shield > 0) kart.shield -= dt;
  }
  if (state === "countdown") {
    countdown -= dt;
    const second = Math.ceil(countdown);
    if (second !== lastBeepSecond && second >= 0 && second <= 3) {
      lastBeepSecond = second;
      beep(second === 0);
    }
    if (countdown <= 0) {
      state = "racing";
      say("GO!", 1.2);
    }
    return;
  }
  if (state !== "racing" && state !== "finished") return;
  raceTime += dt;
  if (state === "racing") updatePlayer(dt);
  for (const kart of karts) if (!kart.isPlayer) updateRival(kart, dt);
  updateHazards(dt);
}

function camera() {
  const focus = state === "grid" ? pointAt(-150, 0) : player;
  return {
    x: Math.max(0, Math.min(WORLD.w - W, focus.x - W / 2)),
    y: Math.max(0, Math.min(WORLD.h - H, focus.y - H / 2)),
    w: W, h: H,
  };
}

function panel(x, y, w, h) {
  ctx.fillStyle = "rgba(8,20,38,0.78)";
  ctx.strokeStyle = "rgba(255,217,94,0.85)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.stroke();
}
function text(str, x, y, size, color = "#ffffff", align = "left", weight = "bold") {
  ctx.font = `${weight} ${size}px Verdana, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}
function formatTime(t) {
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, "0")}`;
}

function drawHud() {
  panel(16, 16, 238, 92);
  text(`LAP ${lapOf(player)}/${TOTAL_LAPS}`, 34, 42, 27, "#ffd95e");
  text(`TIME ${formatTime(raceTime)}`, 34, 76, 18);
  text(`SPEED ${Math.round(Math.abs(player.speed) * 0.36)} km/h`, 34, 98, 14, "#bfe9ff");
  panel(W - 176, 16, 160, 92);
  text(ordinal(playerPlace()), W - 96, 48, 40, "#ffd95e", "center");
  text("of 8 racers", W - 96, 86, 15, "#ffffff", "center");
  // Item slot.
  panel(16, H - 104, 92, 88);
  drawItemIcon(ctx, player.item, 62, H - 68, 52);
  text(player.item ? ITEM_LABEL[player.item] : "NO ITEM", 62, H - 28, 11, "#ffd95e", "center");
  drawMinimap(ctx, karts, W - 226, H - 158, 210, 142);
  if (player.driftCharge > 0.12) {
    panel(W / 2 - 110, H - 46, 220, 26);
    ctx.fillStyle = player.driftCharge > 0.85 ? "#6edcff" : "#f7c948";
    ctx.beginPath();
    ctx.roundRect(W / 2 - 102, H - 40, 204 * Math.min(1, player.driftCharge / 0.85), 14, 7);
    ctx.fill();
    text("DRIFT", W / 2, H - 59, 12, "#ffffff", "center");
  }
  if (message && raceTime < messageUntil) {
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.65)";
    ctx.shadowBlur = 8;
    text(message, W / 2, 64, 30, "#ffd95e", "center");
    ctx.restore();
  }
}

function drawGridScreen() {
  ctx.fillStyle = "rgba(8,20,38,0.45)";
  ctx.fillRect(0, 0, W, H);
  panel(W / 2 - 320, 124, 640, 172);
  text("BRAMBLE BAY KART CUP", W / 2, 166, 34, "#ffd95e", "center");
  text("8 karts on the grid · 3 laps · items, drifts and one dirt shortcut", W / 2, 206, 16, "#ffffff", "center");
  text("Cross the chequered finish first!", W / 2, 236, 18, "#bfe9ff", "center");
  text("Press ENTER or click START RACE", W / 2, 268, 16, "#ffffff", "center");
  drawHud();
}
function drawCountdown() {
  drawHud();
  const n = Math.ceil(countdown);
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.7)";
  ctx.shadowBlur = 16;
  text(n > 0 ? String(n) : "GO!", W / 2, H / 2 - 40, 130, n > 0 ? "#ffffff" : "#7ee787", "center");
  ctx.restore();
  // Start lights.
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = countdown <= 3 - i ? "#e63b2e" : "#3a4356";
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(W / 2 - 70 + i * 70, 128, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}
function drawFinished() {
  drawHud();
  const board = standings();
  const place = playerPlace();
  panel(W / 2 - 270, 70, 540, 430);
  text(place === 1 ? "YOU WIN THE CUP!" : `FINISHED ${ordinal(place)}`, W / 2, 118, 38, "#ffd95e", "center");
  text(`Your time ${formatTime(player.finishedAt ?? raceTime)} · 3 laps complete`, W / 2, 156, 17, "#bfe9ff", "center");
  board.forEach((kart, i) => {
    const y = 198 + i * 34;
    if (kart.isPlayer) {
      ctx.fillStyle = "rgba(230,59,46,0.35)";
      ctx.beginPath();
      ctx.roundRect(W / 2 - 238, y - 15, 476, 30, 8);
      ctx.fill();
    }
    ctx.fillStyle = kart.color;
    ctx.beginPath();
    ctx.arc(W / 2 - 205, y, 10, 0, Math.PI * 2);
    ctx.fill();
    text(`${i + 1}. ${kart.name}`, W / 2 - 182, y, 19);
    text(kart.finishedAt !== null ? formatTime(kart.finishedAt) : "racing…", W / 2 + 225, y, 17, "#cfd8e6", "right");
  });
  text("Press ENTER to race again", W / 2, 482, 17, "#ffffff", "center");
}

function draw(time) {
  const cam = camera();
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  drawScenery(ctx, cam);
  drawTrack(ctx);
  for (const box of boxes) drawItemBox(ctx, box, time);
  for (const banana of bananas) drawBanana(ctx, banana);
  for (const acorn of acorns) drawAcorn(ctx, acorn);
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / 0.7);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  const sorted = [...karts].sort((a, b) => a.y - b.y);
  for (const kart of sorted) drawKart(ctx, kart, time);
  ctx.restore();
  if (state === "grid") drawGridScreen();
  else if (state === "countdown") drawCountdown();
  else if (state === "finished") drawFinished();
  else drawHud();
}

// Screenshot poses: the same live game, parked at a readable moment so
// the cover shots show the grid, the items and the finish honestly.
function poseForShot(mode) {
  resetRace();
  if (mode === "grid") return;
  state = "racing";
  const setProgress = (kart, progress, lateral) => {
    kart.progress = progress;
    kart.lateral = lateral;
    const p = pointAt(progress, lateral);
    kart.x = p.x; kart.y = p.y; kart.angle = p.angle; kart.trackIndex = p.index;
    kart.lastS = ((progress % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
    kart.speed = 330;
  };
  if (mode === "race") {
    raceTime = 74.2;
    karts.forEach((kart, i) => setProgress(kart, TRACK_LENGTH * 1.42 + (i - 4) * 95, (i % 3 - 1) * 48));
    player.item = "acorn";
    player.boost = 1.2;
    say("LAP 2 — item boxes ahead!", 99);
  } else if (mode === "item") {
    raceTime = 121.6;
    const base = TRACK_LENGTH * 2.58;
    karts.forEach((kart, i) => setProgress(kart, base + (i - 5) * 120, (i % 3 - 1) * 52));
    player.item = "boost";
    player.shield = 4;
    bananas.push({ x: player.x - 90, y: player.y + 40, angle: 0.7, owner: karts[0], age: 3 });
    acorns.push({ x: player.x + 150, y: player.y - 30, angle: player.angle, s: player.progress + 150, owner: player, life: 5 });
    say("FINAL LAP — shield up, acorn away!", 99);
  } else if (mode === "finish") {
    raceTime = 168.4;
    karts.forEach((kart, i) => {
      setProgress(kart, TOTAL_LAPS * TRACK_LENGTH - 60 - i * 130, (i % 3 - 1) * 46);
      kart.finishedAt = 161.2 + i * 1.35;
    });
    player.finishedAt = 159.8;
    player.progress = TOTAL_LAPS * TRACK_LENGTH + 40;
    const p = pointAt(40, -30);
    player.x = p.x; player.y = p.y; player.angle = p.angle;
    state = "finished";
  }
}

window.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) event.preventDefault();
  keys.add(key === " " ? "space" : key);
  unlockAudio();
  if (key === "enter" && state !== "racing") startCountdown();
  if (key === "r") { resetRace(); startCountdown(); }
  if (key === " " && state === "racing") useItem(player);
});
window.addEventListener("keyup", (event) => {
  const key = event.key.toLowerCase();
  keys.delete(key === " " ? "space" : key);
});
canvas.addEventListener("pointerdown", (event) => {
  unlockAudio();
  const rect = canvas.getBoundingClientRect();
  mouse.x = ((event.clientX - rect.left) / rect.width) * W;
  mouse.y = ((event.clientY - rect.top) / rect.height) * H;
  mouse.down = true;
  if (state === "grid" || state === "finished") startCountdown();
});
window.addEventListener("pointermove", (event) => {
  const rect = canvas.getBoundingClientRect();
  mouse.x = ((event.clientX - rect.left) / rect.width) * W;
  mouse.y = ((event.clientY - rect.top) / rect.height) * H;
});
window.addEventListener("pointerup", () => { mouse.down = false; });
document.getElementById("startBtn").addEventListener("click", startCountdown);

resetRace();
if (shotMode) poseForShot(shotMode);
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  if (!shotMode) update(dt);
  draw(now / 1000);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
