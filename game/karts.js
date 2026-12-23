// The eight racers of Bramble Bay: names, colours and the top-down kart
// drawing shared by the player and every rival.
export const RACERS = [
  { name: "You", color: "#e63b2e", accent: "#ffd95e", skill: 1.0 },
  { name: "Pippa", color: "#2e86c9", accent: "#ffffff", skill: 0.985 },
  { name: "Bram", color: "#43a355", accent: "#ffe08a", skill: 0.972 },
  { name: "Noor", color: "#9b59d0", accent: "#ffd1f2", skill: 0.96 },
  { name: "Tomas", color: "#f28c28", accent: "#26324a", skill: 0.948 },
  { name: "Wren", color: "#17a2a2", accent: "#ffffff", skill: 0.936 },
  { name: "Odo", color: "#e8e3d5", accent: "#e63b2e", skill: 0.924 },
  { name: "Suki", color: "#ef5da8", accent: "#26324a", skill: 0.912 },
];

export function drawKart(ctx, kart, time) {
  ctx.save();
  ctx.translate(kart.x, kart.y);
  // Soft shadow first, so the kart reads as lifted off the tarmac.
  ctx.fillStyle = "rgba(0,0,0,0.28)";
  ctx.beginPath();
  ctx.ellipse(5, 8, 30, 19, kart.angle, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(kart.angle + (kart.spin > 0 ? Math.sin(time * 26) * 0.9 : 0));
  if (kart.boost > 0) {
    const flame = 26 + Math.sin(time * 40 + kart.x) * 9;
    const grad = ctx.createLinearGradient(-24, 0, -24 - flame, 0);
    grad.addColorStop(0, "rgba(255,220,120,0.95)");
    grad.addColorStop(0.55, "rgba(255,140,26,0.85)");
    grad.addColorStop(1, "rgba(255,80,40,0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-22, -11);
    ctx.lineTo(-24 - flame, 0);
    ctx.lineTo(-22, 11);
    ctx.closePath();
    ctx.fill();
  }
  // Wheels.
  ctx.fillStyle = "#15181d";
  for (const [wx, wy] of [[16, -19], [16, 13], [-18, -20], [-18, 14]]) {
    ctx.beginPath();
    ctx.roundRect(wx, wy, 15, 8, 3);
    ctx.fill();
  }
  // Body shell with a nose stripe.
  ctx.fillStyle = kart.color;
  ctx.beginPath();
  ctx.roundRect(-26, -17, 54, 34, 12);
  ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.35)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = kart.accent;
  ctx.beginPath();
  ctx.roundRect(6, -6, 24, 12, 6);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(-26, -5, 14, 10, 4);
  ctx.fill();
  // Seat, driver and helmet visor.
  ctx.fillStyle = "#26324a";
  ctx.beginPath();
  ctx.roundRect(-16, -12, 22, 24, 8);
  ctx.fill();
  ctx.fillStyle = kart.color;
  ctx.beginPath();
  ctx.arc(-4, 0, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.85)";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(-4, 0, 11, -0.7, 0.7);
  ctx.stroke();
  ctx.fillStyle = "#bfe9ff";
  ctx.beginPath();
  ctx.roundRect(1, -7, 7, 14, 3);
  ctx.fill();
  ctx.restore();
  if (kart.shield > 0) {
    ctx.save();
    ctx.translate(kart.x, kart.y);
    ctx.strokeStyle = "rgba(110,220,255,0.9)";
    ctx.fillStyle = "rgba(110,220,255,0.16)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 40 + Math.sin(time * 6) * 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  // Name plate, small enough to read but never covering the racing.
  ctx.save();
  ctx.font = "bold 12px Verdana, sans-serif";
  ctx.textAlign = "center";
  const label = kart.isPlayer ? "YOU" : kart.name.toUpperCase();
  const w = ctx.measureText(label).width + 12;
  ctx.fillStyle = kart.isPlayer ? "rgba(230,59,46,0.92)" : "rgba(8,20,38,0.66)";
  ctx.beginPath();
  ctx.roundRect(kart.x - w / 2, kart.y - 52, w, 18, 9);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.fillText(label, kart.x, kart.y - 39);
  ctx.restore();
}

export function ordinal(n) {
  const suffix = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (suffix[(v - 20) % 10] || suffix[v] || suffix[0]);
}
