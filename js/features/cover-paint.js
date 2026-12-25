// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// The covers the app draws itself (no painted art yet): scratch-off gold, frost, a lipstick mirror, rose petals,
// velvet curtains, a sealed love letter, a polaroid and holiday gift wrap. Each is drawn once per day and look onto
// a canvas and handed out as a picture address (data:), so the wipe covers, Today's lock, thumbnails and the
// widget all use it like the painted ones. Colors come from the theme; the saying is in the app's script font.
const W = 800, H = 800; // square: the middle stays in view whether a tile is wide or tall
const SCRIPT = '"Great Vibes", cursive';
const cache = new Map();
let fontReady = false;
document.fonts?.load(`60px ${SCRIPT}`).then(() => { fontReady = true; cache.clear(); }).catch(() => {}); // drawn in the fallback until then

/** A number from 0 to 1 that's the same every time for the same seed (petal places, sparkles…). */
function rng(seed) {
  let s = [...String(seed)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
const SEASON_TINT = { winter: "rgba(150,190,255,.16)", spring: "rgba(190,255,200,.12)", summer: "rgba(255,200,120,.14)", fall: "rgba(220,120,40,.16)" };

function saying(ctx, text, x, y, size, fill, { shadow = "rgba(0,0,0,.25)", maxW = W * 0.62, stroke = "" } = {}) {
  let s = size;
  ctx.font = `${s}px ${SCRIPT}`;
  while (ctx.measureText(text).width > maxW && s > 30) { s -= 4; ctx.font = `${s}px ${SCRIPT}`; }
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.save(); ctx.shadowColor = shadow; ctx.shadowBlur = 10; ctx.shadowOffsetY = 3;
  if (stroke) { ctx.lineWidth = 3; ctx.strokeStyle = stroke; ctx.strokeText(text, x, y); }
  ctx.fillStyle = fill; ctx.fillText(text, x, y); ctx.restore();
}
function heart(ctx, x, y, s) {
  ctx.beginPath(); ctx.moveTo(x, y + s * 0.35);
  ctx.bezierCurveTo(x - s * 0.9, y - s * 0.25, x - s * 0.35, y - s * 0.95, x, y - s * 0.4);
  ctx.bezierCurveTo(x + s * 0.35, y - s * 0.95, x + s * 0.9, y - s * 0.25, x, y + s * 0.35); ctx.closePath();
}
const shade = (hex, f) => { // lighter (f > 0) or darker (f < 0)
  const n = parseInt(hex.replace("#", "").padEnd(6, "0").slice(0, 6), 16), c = [n >> 16, (n >> 8) & 255, n & 255];
  return `rgb(${c.map((v) => Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f))).join(",")})`;
};

const PAINT = {
  scratch(ctx, o, r) {
    const g = ctx.createLinearGradient(0, 0, W, H);
    ["#8a6420", "#f3d98b", "#b88a2e", "#fff1c4", "#a77a26", "#e9c46f"].forEach((c, i, a) => g.addColorStop(i / (a.length - 1), c));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 2600; i++) { ctx.fillStyle = `rgba(${r() < 0.5 ? "255,255,255" : "90,60,10"},${r() * 0.18})`; ctx.fillRect(r() * W, r() * H, 2, 2); }
    for (let i = 0; i < 26; i++) { const x = r() * W, y = r() * H, s = 4 + r() * 10; ctx.fillStyle = "rgba(255,255,240,.8)";
      ctx.beginPath(); ctx.moveTo(x, y - s); ctx.lineTo(x + s / 4, y); ctx.lineTo(x, y + s); ctx.lineTo(x - s / 4, y); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x - s, y); ctx.lineTo(x, y + s / 4); ctx.lineTo(x + s, y); ctx.lineTo(x, y - s / 4); ctx.fill(); }
    ctx.strokeStyle = "rgba(110,75,15,.5)"; ctx.lineWidth = 4; ctx.setLineDash([14, 10]); ctx.strokeRect(170, 260, 460, 280); ctx.setLineDash([]);
    saying(ctx, o.text, W / 2, H / 2 - 20, 92, "#6b4a12", { shadow: "rgba(255,240,200,.7)" });
    ctx.font = "600 26px system-ui, sans-serif"; ctx.fillStyle = "rgba(90,60,10,.75)"; ctx.textAlign = "center"; ctx.fillText("SCRATCH TO REVEAL", W / 2, H / 2 + 80);
  },
  frost(ctx, o, r) {
    const g = ctx.createRadialGradient(W / 2, H / 2, 50, W / 2, H / 2, W * 0.75);
    g.addColorStop(0, "#eef6ff"); g.addColorStop(0.6, "#cfe2f6"); g.addColorStop(1, "#9fbbe0");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineCap = "round";
    const branch = (x, y, a, len, d) => {
      if (d > 4 || len < 6) return;
      const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len;
      ctx.lineWidth = Math.max(1, 3 - d * 0.6); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x2, y2); ctx.stroke();
      branch(x2, y2, a + 0.6 + r() * 0.3, len * 0.6, d + 1); branch(x2, y2, a - 0.6 - r() * 0.3, len * 0.6, d + 1); branch(x2, y2, a, len * 0.7, d + 1);
    };
    for (let i = 0; i < 34; i++) { const edge = r() < 0.5, x = edge ? (r() < 0.5 ? 0 : W) : r() * W, y = edge ? r() * H : (r() < 0.5 ? 0 : H);
      branch(x, y, Math.atan2(H / 2 - y, W / 2 - x) + (r() - 0.5), 50 + r() * 70, 0); }
    for (let i = 0; i < 1800; i++) { ctx.fillStyle = `rgba(255,255,255,${r() * 0.35})`; ctx.fillRect(r() * W, r() * H, 2, 2); }
    ctx.fillStyle = "rgba(255,255,255,.5)"; heart(ctx, W / 2, H / 2 + 120, 70); ctx.fill();
    saying(ctx, o.text, W / 2, H / 2 - 30, 96, "#ffffff", { shadow: "rgba(60,100,160,.55)" });
  },
  lipstick(ctx, o, r) {
    const g = ctx.createLinearGradient(0, 0, W, H);
    ["#b9c0c9", "#eef1f5", "#aab2bd", "#f7f9fb", "#9aa3ae"].forEach((c, i, a) => g.addColorStop(i / (a.length - 1), c));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "rgba(255,255,255,.35)";
    for (const [x, w] of [[120, 90], [270, 30], [560, 60]]) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + w, 0); ctx.lineTo(x + w - 300, H); ctx.lineTo(x - 300, H); ctx.fill(); }
    ctx.strokeStyle = "rgba(255,255,255,.7)"; ctx.lineWidth = 18; ctx.strokeRect(9, 9, W - 18, H - 18);
    const red = o.lip;
    saying(ctx, o.text, W / 2, H / 2 - 40, 104, red, { shadow: "rgba(0,0,0,.12)" });
    // a kiss print under the words
    ctx.save(); ctx.translate(W / 2, H / 2 + 120); ctx.rotate(-0.12); ctx.fillStyle = red; ctx.globalAlpha = 0.85;
    ctx.beginPath(); ctx.moveTo(-70, 0); ctx.bezierCurveTo(-55, -38, -20, -40, 0, -18); ctx.bezierCurveTo(20, -40, 55, -38, 70, 0);
    ctx.bezierCurveTo(40, -6, -40, -6, -70, 0); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-70, 4); ctx.bezierCurveTo(-40, 10, 40, 10, 70, 4); ctx.bezierCurveTo(50, 46, -50, 46, -70, 4); ctx.fill();
    ctx.globalAlpha = 0.25; ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.5;
    for (let i = -60; i <= 60; i += 9) { ctx.beginPath(); ctx.moveTo(i, -20 + Math.abs(i) / 4); ctx.lineTo(i * 1.05, 34 - Math.abs(i) / 3); ctx.stroke(); }
    ctx.restore();
    for (let i = 0; i < 400; i++) { ctx.fillStyle = `rgba(255,255,255,${r() * 0.25})`; ctx.fillRect(r() * W, r() * H, 1.5, 1.5); }
  },
  petals(ctx, o, r) {
    ctx.fillStyle = shade(o.accent, -0.55); ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 230; i++) {
      const x = r() * W, y = r() * H, s = 34 + r() * 34, a = r() * Math.PI * 2;
      ctx.save(); ctx.translate(x, y); ctx.rotate(a);
      const g = ctx.createLinearGradient(0, -s, 0, s);
      g.addColorStop(0, shade(o.accent, 0.35 + r() * 0.3)); g.addColorStop(1, shade(o.accent, -0.2 - r() * 0.3));
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, -s);
      ctx.bezierCurveTo(s * 0.9, -s * 0.6, s * 0.6, s * 0.7, 0, s); ctx.bezierCurveTo(-s * 0.6, s * 0.7, -s * 0.9, -s * 0.6, 0, -s); ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,.12)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, -s * 0.8); ctx.quadraticCurveTo(s * 0.1, 0, 0, s * 0.8); ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = "rgba(40,5,15,.45)"; ctx.beginPath(); ctx.roundRect(150, 320, 500, 160, 80); ctx.fill();
    saying(ctx, o.text, W / 2, H / 2, 96, "#fff6f8", { shadow: "rgba(0,0,0,.5)", maxW: 440 });
  },
  curtains(ctx, o) {
    const base = shade(o.accent, -0.5);
    for (let x = 0; x < W; x += 2) { // velvet folds
      const f = Math.sin((x % (W / 2)) / (W / 2) * Math.PI * 7);
      ctx.fillStyle = f > 0 ? shade(o.accent, -0.5 + f * 0.22) : shade(o.accent, -0.5 + f * 0.25); ctx.fillRect(x, 0, 2, H);
    }
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "rgba(0,0,0,.45)"); g.addColorStop(0.25, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,.35)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "rgba(0,0,0,.4)"; ctx.fillRect(W / 2 - 3, 0, 6, H); // where they meet
    ctx.fillStyle = base; ctx.fillRect(0, 0, W, 60); // the valance with a gold fringe
    ctx.fillStyle = "#e2b955"; for (let x = 0; x < W; x += 12) { ctx.beginPath(); ctx.moveTo(x, 60); ctx.lineTo(x + 6, 78); ctx.lineTo(x + 12, 60); ctx.fill(); }
    ctx.fillRect(0, 56, W, 6);
    for (const x of [90, W - 90]) { // tassels
      ctx.strokeStyle = "#e2b955"; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 470); ctx.stroke();
      ctx.fillStyle = "#e2b955"; ctx.beginPath(); ctx.arc(x, 480, 16, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x - 14, 490); ctx.lineTo(x - 24, 560); ctx.lineTo(x + 24, 560); ctx.lineTo(x + 14, 490); ctx.fill();
    }
    ctx.fillStyle = "rgba(25,5,10,.55)"; ctx.beginPath(); ctx.roundRect(150, 330, 500, 150, 24); ctx.fill();
    ctx.strokeStyle = "#e2b955"; ctx.lineWidth = 3; ctx.stroke();
    saying(ctx, o.text, W / 2, 405, 88, "#f6dc8f", { shadow: "rgba(0,0,0,.6)", maxW: 470 });
  },
  letter(ctx, o, r) {
    ctx.fillStyle = shade(o.accent, 0.82); ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 3000; i++) { ctx.fillStyle = `rgba(120,70,60,${r() * 0.05})`; ctx.fillRect(r() * W, r() * H, 2, 2); } // paper
    ctx.strokeStyle = "rgba(120,60,60,.28)"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W / 2, H * 0.55); ctx.lineTo(W, 0); ctx.stroke(); // the flap
    ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(W * 0.42, H * 0.58); ctx.moveTo(W, H); ctx.lineTo(W * 0.58, H * 0.58); ctx.stroke();
    const sx = W / 2, sy = H * 0.55, wax = shade(o.accent, -0.35);
    ctx.fillStyle = wax; ctx.beginPath();
    for (let i = 0; i <= 24; i++) { const a = (i / 24) * Math.PI * 2, rr = 78 + (i % 2 ? 6 : -4) + r() * 4; ctx.lineTo(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr); }
    ctx.fill();
    ctx.fillStyle = shade(o.accent, -0.15); ctx.beginPath(); ctx.arc(sx, sy, 58, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = shade(o.accent, -0.5); heart(ctx, sx, sy + 6, 46); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.25)"; ctx.beginPath(); ctx.ellipse(sx - 22, sy - 26, 18, 8, -0.6, 0, Math.PI * 2); ctx.fill();
    saying(ctx, o.text, W / 2, H * 0.26, 92, shade(o.accent, -0.45), { shadow: "rgba(255,255,255,.6)" });
  },
  polaroid(ctx, o) {
    ctx.fillStyle = shade(o.accent, 0.7); ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.translate(W / 2, H / 2); ctx.rotate(-0.04);
    ctx.shadowColor = "rgba(0,0,0,.3)"; ctx.shadowBlur = 30; ctx.shadowOffsetY = 10;
    ctx.fillStyle = "#fbfaf7"; ctx.fillRect(-300, -340, 600, 680); ctx.restore();
    ctx.save(); ctx.translate(W / 2, H / 2); ctx.rotate(-0.04);
    const g = ctx.createLinearGradient(0, -300, 0, 200); g.addColorStop(0, "#2b2420"); g.addColorStop(1, "#14100e");
    ctx.fillStyle = g; ctx.fillRect(-264, -304, 528, 500);
    ctx.fillStyle = "rgba(255,255,255,.05)"; ctx.beginPath(); ctx.ellipse(-60, -120, 220, 120, -0.4, 0, Math.PI * 2); ctx.fill();
    saying(ctx, o.text, 0, 270, 76, "#5a4a52", { shadow: "rgba(0,0,0,0)", maxW: 500 });
    ctx.restore();
  },
  gift(ctx, o, r) {
    const p = GIFT_PAPER[o.holiday] || GIFT_PAPER.christmas;
    ctx.fillStyle = p.bg; ctx.fillRect(0, 0, W, H);
    for (let y = 30; y < H; y += 90) for (let x = (y / 90) % 2 ? 75 : 30; x < W; x += 90) {
      ctx.save(); ctx.translate(x, y); ctx.rotate((r() - 0.5) * 0.6); ctx.fillStyle = p.dots[Math.floor(r() * p.dots.length)];
      SHAPES[p.shape](ctx, 18 + r() * 6); ctx.restore();
    }
    const rib = p.ribbon, band = 70;
    const rg = ctx.createLinearGradient(W / 2 - band / 2, 0, W / 2 + band / 2, 0); rg.addColorStop(0, shade(rib, -0.25)); rg.addColorStop(0.5, shade(rib, 0.25)); rg.addColorStop(1, shade(rib, -0.25));
    ctx.fillStyle = rg; ctx.fillRect(W / 2 - band / 2, 0, band, H);
    const rh = ctx.createLinearGradient(0, H / 2 - band / 2, 0, H / 2 + band / 2); rh.addColorStop(0, shade(rib, -0.25)); rh.addColorStop(0.5, shade(rib, 0.25)); rh.addColorStop(1, shade(rib, -0.25));
    ctx.fillStyle = rh; ctx.fillRect(0, H / 2 - band / 2, W, band);
    ctx.fillStyle = rib; // the bow
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(W / 2, H / 2); ctx.bezierCurveTo(W / 2 + s * 200, H / 2 - 170, W / 2 + s * 230, H / 2 + 40, W / 2, H / 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(W / 2, H / 2); ctx.lineTo(W / 2 + s * 110, H / 2 + 190); ctx.lineTo(W / 2 + s * 60, H / 2 + 200); ctx.closePath(); ctx.fill(); }
    ctx.fillStyle = shade(rib, -0.3); ctx.beginPath(); ctx.arc(W / 2, H / 2, 34, 0, Math.PI * 2); ctx.fill();
    // the tag
    ctx.save(); ctx.translate(W / 2, H * 0.8); ctx.rotate(-0.05); ctx.fillStyle = "#fffaf0"; ctx.beginPath(); ctx.roundRect(-230, -55, 460, 110, 18); ctx.fill();
    ctx.restore();
    saying(ctx, o.text, W / 2, H * 0.8, 70, "#7a2235", { shadow: "rgba(0,0,0,0)", maxW: 420 });
  },
};
const SHAPES = {
  heart: (ctx, s) => { heart(ctx, 0, 0, s); ctx.fill(); },
  star: (ctx, s) => { ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? s * 0.45 : s;
    ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } ctx.fill(); },
  snow: (ctx, s) => { ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 3; ctx.lineCap = "round";
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * s, Math.sin(a) * s); ctx.stroke(); } },
  dot: (ctx, s) => { ctx.beginPath(); ctx.arc(0, 0, s * 0.45, 0, Math.PI * 2); ctx.fill(); },
  egg: (ctx, s) => { ctx.beginPath(); ctx.ellipse(0, 0, s * 0.6, s * 0.85, 0, 0, Math.PI * 2); ctx.fill(); },
  pumpkin: (ctx, s) => { for (const dx of [-0.35, 0, 0.35]) { ctx.beginPath(); ctx.ellipse(dx * s, 0, s * 0.45, s * 0.6, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = "#3d6b2a"; ctx.fillRect(-3, -s * 0.85, 6, s * 0.35); },
  leaf: (ctx, s) => { ctx.beginPath(); ctx.moveTo(0, -s); ctx.quadraticCurveTo(s, 0, 0, s); ctx.quadraticCurveTo(-s, 0, 0, -s); ctx.fill(); },
  clover: (ctx, s) => { for (let i = 0; i < 4; i++) { ctx.save(); ctx.rotate(i * Math.PI / 2); heart(ctx, 0, -s * 0.45, s * 0.55); ctx.fill(); ctx.restore(); } },
};
const GIFT_PAPER = {
  christmas: { bg: "#b3202f", dots: ["#ffffff", "#f4d27a", "#2e7d4f"], shape: "snow", ribbon: "#e9c46a" },
  newyear: { bg: "#1b1b2b", dots: ["#f4d27a", "#ffffff", "#e9a3c9"], shape: "star", ribbon: "#e9c46a" },
  valentine: { bg: "#f7c6d3", dots: ["#e2385d", "#ffffff", "#b8163e"], shape: "heart", ribbon: "#c8102e" },
  stpatrick: { bg: "#2f8a4c", dots: ["#ffffff", "#bfe6c5"], shape: "clover", ribbon: "#e9c46a" },
  easter: { bg: "#fde8f1", dots: ["#b9e3f7", "#fbe69a", "#c9f0c2", "#e8c9f5"], shape: "egg", ribbon: "#b598e0" },
  july4: { bg: "#1d3266", dots: ["#ffffff", "#d7263d"], shape: "star", ribbon: "#d7263d" },
  halloween: { bg: "#2a1838", dots: ["#f08a24", "#f5b041"], shape: "pumpkin", ribbon: "#f08a24" },
  thanksgiving: { bg: "#f1dcc0", dots: ["#c2581c", "#d98e2b", "#8a3b12"], shape: "leaf", ribbon: "#8a3b12" },
};

/** The theme's colors right now. */
function themeColors() {
  const cs = getComputedStyle(document.documentElement);
  const accent = (cs.getPropertyValue("--accent").trim() || "#f4577e");
  return { accent: /^#[0-9a-f]{3,8}$/i.test(accent) ? accent : "#f4577e" };
}

/**
 * The picture address for a drawn cover. kind: one of PAINT's; text: the saying; holiday: the gift's paper;
 * season: a light tint; seed: changes the petals and sparkles (the day).
 */
export function paintCover(kind, { text = "", holiday = "", season = "", seed = "" } = {}) {
  if (!PAINT[kind]) return "";
  const c = themeColors(), key = [kind, text, holiday, season, seed, c.accent, fontReady].join("|");
  if (cache.has(key)) return cache.get(key);
  const canvas = document.createElement("canvas"); canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  PAINT[kind](ctx, { text, holiday, accent: c.accent, lip: "#c8102e" }, rng(`${kind}${seed}`));
  if (SEASON_TINT[season] && kind !== "gift" && kind !== "frost") { ctx.fillStyle = SEASON_TINT[season]; ctx.fillRect(0, 0, W, H); }
  const url = canvas.toDataURL("image/jpeg", 0.86);
  if (cache.size > 40) cache.clear();
  cache.set(key, url);
  return url;
}
