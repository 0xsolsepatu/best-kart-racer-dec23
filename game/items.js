// Pickups and the mischief they cause: boost flames, a dropped banana,
// a bubble shield and a homing acorn that spins a rival exactly once.
import { pointAt, TRACK_LENGTH } from "./track.js";

export const ITEM_KINDS = ["boost", "banana", "shield", "acorn"];
export const ITEM_LABEL = {
  boost: "BOOST FLAME",
  banana: "BANANA PEEL",
  shield: "BUBBLE SHIELD",
  acorn: "HOMING ACORN",
};

export function makeItemBoxes() {
  const spots = [];
  const fractions = [0.07, 0.2, 0.33, 0.45, 0.58, 0.7, 0.83, 0.94];
  for (const f of fractions) {
    for (const lateral of [-58, 0, 58]) {
      spots.push({ s: f * TRACK_LENGTH, lateral, taken: 0 });
    }
  }
  return spots;
}

export function drawItemBox(ctx, box, time) {
  if (box.taken > 0) return;
  const p = pointAt(box.s, box.lateral);
  const bob = Math.sin(time * 4 + box.s * 0.01) * 4;
  ctx.save();
  ctx.translate(p.x, p.y + bob);
  ctx.rotate(Math.sin(time * 2.4 + box.s) * 0.18);
  ctx.fillStyle = "rgba(255,217,94,0.35)";
  ctx.beginPath();
  ctx.arc(0, 0, 30, 0, Math.PI * 2);
  ctx.fill();
  const grad = ctx.createLinearGradient(-18, -18, 18, 18);
  grad.addColorStop(0, "#7ee0ff");
  grad.addColorStop(0.5, "#c792ff");
  grad.addColorStop(1, "#ff8ac2");
  ctx.fillStyle = grad;
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(-18, -18, 36, 36, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 26px Verdana, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("?", 0, 2);
  ctx.restore();
}

export function drawBanana(ctx, banana) {
  ctx.save();
  ctx.translate(banana.x, banana.y);
  ctx.rotate(banana.angle);
  ctx.strokeStyle = "#f7c948";
  ctx.lineWidth = 8;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(0, -4, 14, 0.25, Math.PI - 0.25);
  ctx.stroke();
  ctx.strokeStyle = "#d9a521";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, -4, 14, 0.5, Math.PI - 0.5);
  ctx.stroke();
  ctx.fillStyle = "#6b4a1f";
  ctx.fillRect(-2, -22, 4, 7);
  ctx.restore();
}

export function drawAcorn(ctx, acorn) {
  ctx.save();
  ctx.translate(acorn.x, acorn.y);
  ctx.rotate(acorn.angle);
  ctx.fillStyle = "#b06a2c";
  ctx.beginPath();
  ctx.ellipse(2, 0, 16, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#6b4a1f";
  ctx.beginPath();
  ctx.ellipse(-8, 0, 8, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#3f7d2e";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-14, 0);
  ctx.quadraticCurveTo(-22, -8, -28, -6);
  ctx.stroke();
  ctx.restore();
}

export function drawItemIcon(ctx, kind, x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  const u = size / 40;
  ctx.scale(u, u);
  if (kind === "boost") {
    ctx.fillStyle = "#ff8c1a";
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.quadraticCurveTo(14, -2, 9, 14);
    ctx.quadraticCurveTo(4, 20, 0, 20);
    ctx.quadraticCurveTo(-12, 16, -10, 2);
    ctx.quadraticCurveTo(-8, -10, 0, -18);
    ctx.fill();
    ctx.fillStyle = "#ffe08a";
    ctx.beginPath();
    ctx.ellipse(0, 8, 5, 9, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === "banana") {
    drawBanana(ctx, { x: 0, y: 4, angle: 0.4 });
  } else if (kind === "shield") {
    ctx.strokeStyle = "#6edcff";
    ctx.fillStyle = "rgba(110,220,255,0.25)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(-6, -7, 4, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === "acorn") {
    drawAcorn(ctx, { x: 0, y: 0, angle: -0.5 });
  } else {
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.font = "bold 24px Verdana, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("?", 0, 1);
  }
  ctx.restore();
}
