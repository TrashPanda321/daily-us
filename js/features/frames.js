// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Daily Us — photo frames and holiday decoration sets.

import { emojiImage } from "./look.js";

const EMOJI = `"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;

// kind: plain | polaroid | film | deco. deco frames scatter emoji in the border.
export const FRAMES = [
  { id: "none", label: "None" },
  { id: "polaroid", label: "Polaroid", kind: "polaroid", bg: "#fbfaf7" },
  { id: "white", label: "White", bg: "#ffffff" },
  { id: "pink", label: "Pink", bg: "#f9a8c0" },
  { id: "black", label: "Black", bg: "#111111" },
  { id: "cream", label: "Soft", bg: "#f5ede3", rounded: true, b: 0.06 },
  { id: "film", label: "Film", kind: "film", bg: "#141414" },
  { id: "sunset", label: "Sunset", grad: ["#ff7eb3", "#ff9a5a", "#ffd36e"] },
  { id: "ocean", label: "Ocean", grad: ["#5ee7df", "#4f8cff", "#8a5cff"] },
  { id: "gold", label: "Gold", grad: ["#b8862b", "#f6d77a", "#a8741c"], inner: "#5a3d08" },
  { id: "hearts", label: "Hearts", kind: "deco", bg: "#ffe1ea", emoji: ["❤️", "💕", "💗"], b: 0.075 },
  { id: "stars", label: "Starry", kind: "deco", grad: ["#1b1f4b", "#2d2468"], emoji: ["✨", "⭐", "🌙"], b: 0.075 },
  { id: "flowers", label: "Flowers", kind: "deco", bg: "#eaf7e6", emoji: ["🌸", "🌼", "🌷", "🌿"], b: 0.075 },
  // holiday frames (shown in the Holidays tab, also listed here)
  { id: "christmas", label: "Christmas", kind: "deco", stripes: ["#d62839", "#ffffff"], emoji: ["🎄", "❄️", "⭐"], b: 0.08, holiday: true },
  { id: "snow", label: "Snowy", kind: "deco", grad: ["#dff3ff", "#a9d6f5"], emoji: ["❄️", "☃️", "❄️"], b: 0.075, holiday: true },
  {
    id: "newyear",
    label: "New Year",
    kind: "deco",
    grad: ["#0d0d0d", "#2a2a2a"],
    emoji: ["🎆", "✨", "🥂"],
    confetti: ["#f6d77a", "#ffffff", "#c9a227"],
    b: 0.075,
    holiday: true
  },
  { id: "valentine", label: "Valentine", kind: "deco", bg: "#e0123f", emoji: ["💘", "💖", "🌹"], b: 0.075, holiday: true },
  { id: "spring", label: "Spring", kind: "deco", grad: ["#fde2f3", "#e2f0cb", "#d7e3fc"], emoji: ["🌷", "🐣", "🌸"], b: 0.075, holiday: true },
  { id: "july4", label: "4th of July", kind: "deco", stripes: ["#b22234", "#ffffff", "#3c3b6e"], emoji: ["⭐", "🎆", "🇺🇸"], b: 0.075, holiday: true },
  { id: "halloween", label: "Halloween", kind: "deco", grad: ["#1a1a1a", "#3b1d00"], emoji: ["🎃", "🦇", "👻"], b: 0.08, holiday: true },
  { id: "fall", label: "Autumn", kind: "deco", grad: ["#a0522d", "#e07b39", "#f2b33d"], emoji: ["🍂", "🍁", "🦃"], b: 0.075, holiday: true },
  {
    id: "party",
    label: "Birthday",
    kind: "deco",
    bg: "#fff6d6",
    emoji: ["🎈", "🎉", "🎂"],
    confetti: ["#ff5d8f", "#4fc3f7", "#ffd23f", "#7ed957"],
    b: 0.075,
    holiday: true
  },
];

const byId = Object.fromEntries(FRAMES.map((f) => [f.id, f]));
/** The emoji a frame scatters round its border (so their pictures can be loaded before drawing). */
export const frameEmoji = (frame) => byId[frame]?.emoji || [];

export function frameBox(frame, w, h) {
  const spec = byId[frame];
  if (!spec || frame === "none") return { W: w, H: h, x: 0, y: 0, spec: null };
  if (spec.kind === "polaroid") {
    const b = Math.round(w * 0.05);
    return { W: w + 2 * b, H: h + b + Math.round(w * 0.2), x: b, y: b, spec };
  }
  if (spec.kind === "film") {
    const sx = Math.round(w * 0.1), sy = Math.round(w * 0.04);
    return { W: w + 2 * sx, H: h + 2 * sy, x: sx, y: sy, spec };
  }
  const b = Math.round(w * (spec.b || 0.035));
  return { W: w + 2 * b, H: h + 2 * b, x: b, y: b, spec };
}

// Same "random" layout every time, so the preview matches what gets shared.
function seeded(seed) {
  let a = 0;
  for (const c of seed) a = (a * 31 + c.charCodeAt(0)) | 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fillBackground(ctx, f) {
  const s = f.spec;
  if (s.grad) {
    const g = ctx.createLinearGradient(0, 0, f.W, f.H);
    s.grad.forEach((c, i) => g.addColorStop(i / (s.grad.length - 1), c));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, f.W, f.H);
  } else if (s.stripes) {
    ctx.fillStyle = s.stripes[0];
    ctx.fillRect(0, 0, f.W, f.H);
    const w = Math.max(8, f.x * 0.45);
    ctx.save();
    ctx.translate(f.W / 2, f.H / 2); ctx.rotate(-Math.PI / 4);
    const span = f.W + f.H;
    for (let i = -span / w, n = 0; i < span / w; i++, n++) {
      ctx.fillStyle = s.stripes[n % s.stripes.length];
      ctx.fillRect(i * w, -span, w, span * 2);
    }
    ctx.restore();
  } else {
    ctx.fillStyle = s.bg;
    ctx.fillRect(0, 0, f.W, f.H);
  }
}

/** Draws the frame's background and border decorations (before the photo). */
export function drawFrameUnder(ctx, f) {
  if (!f.spec) return;
  const s = f.spec;
  fillBackground(ctx, f);
  if (s.kind === "film") {
    ctx.fillStyle = "#f3efe6";
    const hw = f.x * 0.32, hh = f.x * 0.22, gap = f.x * 0.42;
    for (let y = gap / 2; y < f.H - hh; y += gap) {
      for (const x of [f.x / 2 - hw / 2, f.W - f.x / 2 - hw / 2]) {
        ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, hw, hh, hh * 0.25) : ctx.rect(x, y, hw, hh); ctx.fill();
      }
    }
  }
  if (s.inner) { // thin inner line (gold)
    ctx.strokeStyle = s.inner; ctx.lineWidth = Math.max(2, f.x * 0.06);
    const o = f.x * 0.45;
    ctx.strokeRect(o, o, f.W - 2 * o, f.H - 2 * o);
  }
  if (s.kind === "deco") {
    const rnd = seeded(s.id);
    const b = f.x;
    if (s.confetti) {
      for (let i = 0; i < 260; i++) {
        const p = borderPoint(rnd, f, b);
        ctx.fillStyle = s.confetti[i % s.confetti.length];
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(rnd() * Math.PI);
        ctx.fillRect(-b * 0.05, -b * 0.02, b * 0.1, b * 0.04);
        ctx.restore();
      }
    }
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    // emoji along the border, evenly spaced with a little jitter
    const step = b * 1.05;
    const place = (x, y, i) => {
      const size = b * (0.5 + rnd() * 0.22);
      ctx.save(); ctx.translate(x + (rnd() - 0.5) * b * 0.15, y + (rnd() - 0.5) * b * 0.15);
      ctx.rotate((rnd() - 0.5) * 0.6);
      ctx.font = `${size}px ${EMOJI}`;
      ctx.fillStyle = "#000"; ctx.globalAlpha = 1; ctx.shadowColor = "transparent"; // never tint the emoji
      const e = s.emoji[i % s.emoji.length], art = emojiImage(e); // the Look's picture of it, when there is one
      if (art) ctx.drawImage(art.img, art.sx, art.sy, art.sw, art.sh, -size * 0.55, -size * 0.55, size * 1.1, size * 1.1);
      else ctx.fillText(e, 0, size * 0.05);
      ctx.restore();
    };
    let i = 0;
    for (let x = b / 2; x <= f.W - b / 2 + 1; x += (f.W - b) / Math.round((f.W - b) / step)) { place(x, b / 2, i++); place(x, f.H - b / 2, i++); }
    for (let y = b / 2 + step; y < f.H - b / 2 - step / 2; y += (f.H - b) / Math.round((f.H - b) / step)) { place(b / 2, y, i++); place(f.W - b / 2, y, i++); }
  }
}

function borderPoint(rnd, f, b) {
  const side = Math.floor(rnd() * 4);
  if (side === 0) return { x: rnd() * f.W, y: rnd() * b };
  if (side === 1) return { x: rnd() * f.W, y: f.H - rnd() * b };
  if (side === 2) return { x: rnd() * b, y: rnd() * f.H };
  return { x: f.W - rnd() * b, y: rnd() * f.H };
}

/** Draws the photo itself inside the frame. */
export function drawPhoto(ctx, img, f) {
  if (f.spec?.rounded) {
    const r = Math.min(img.width, img.height) * 0.04;
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,.18)"; ctx.shadowBlur = f.x * 0.35; ctx.shadowOffsetY = f.x * 0.08;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(f.x, f.y, img.width, img.height, r) : ctx.rect(f.x, f.y, img.width, img.height);
    ctx.fillStyle = "#000"; ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.clip();
    ctx.drawImage(img, f.x, f.y, img.width, img.height);
    ctx.restore();
    return;
  }
  ctx.drawImage(img, f.x, f.y, img.width, img.height);
}

// ---------- holidays ----------

function easter(y) { // Anonymous Gregorian algorithm
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(y, month - 1, day);
}
function thanksgiving(y) {
  const d = new Date(y, 10, 1);
  return new Date(y, 10, 1 + ((4 - d.getDay() + 7) % 7) + 21);
}

export const HOLIDAYS = [
  { id: "christmas", name: "Christmas & Winter", date: (y) => new Date(y, 11, 25), frame: "christmas", alt: "snow", style: "candy",
    phrases: ["Merry Christmas 🎄", "Happy Holidays ❄️", "Ho ho ho 🎅", "Under the mistletoe 💋", "Happy Hanukkah 🕎", "Let it snow ☃️"],
    stickers: ["🎄", "🎅", "🤶", "⛄", "❄️", "🎁", "🦌", "🔔", "🍪", "🥛", "🧦", "🌟", "🕎", "🕯️", "☕", "🧣"] },
  { id: "newyear", name: "New Year", date: (y) => new Date(y, 0, 1), frame: "newyear", style: "gold",
    phrases: [
      "Happy New Year 🎆",
      "Cheers to us 🥂",
      "New year, same us 💕",
      "Hello 20" + String(new Date().getFullYear() + (new Date().getMonth() === 11 ? 1 : 0)).slice(2) + " ✨"
    ],
    stickers: ["🎆", "🎇", "🥂", "🍾", "🎉", "🎊", "🕛", "✨", "🪩", "💋"] },
  { id: "valentine", name: "Valentine's Day", date: (y) => new Date(y, 1, 14), frame: "valentine", alt: "hearts", style: "pill",
    phrases: ["Happy Valentine's ❤️", "Be mine 💘", "XOXO", "Love you more 💞", "My Valentine 🌹"],
    stickers: ["💘", "💝", "💖", "💗", "🌹", "💌", "🍫", "🧸", "💋", "💍"] },
  { id: "stpatricks", name: "St. Patrick's Day", date: (y) => new Date(y, 2, 17), frame: "flowers", style: "bold",
    phrases: ["Lucky in love 🍀", "Kiss me, I'm Irish ☘️"],
    stickers: ["☘️", "🍀", "🌈", "🪙", "🍺", "💚"] },
  { id: "easter", name: "Easter & Spring", date: easter, frame: "spring", style: "pill",
    phrases: ["Happy Easter 🐣", "Hoppy spring 🌷", "Some bunny loves you 🐰"],
    stickers: ["🐣", "🐰", "🥚", "🌷", "🌸", "🐥", "🦋", "🌼"] },
  { id: "july4", name: "4th of July", date: (y) => new Date(y, 6, 4), frame: "july4", style: "bold",
    phrases: ["Happy 4th 🇺🇸", "Fireworks 🎆", "Red, white & you 💙"],
    stickers: ["🇺🇸", "🎆", "🎇", "⭐", "🍔", "🌭", "🍉", "🦅"] },
  { id: "halloween", name: "Halloween", date: (y) => new Date(y, 9, 31), frame: "halloween", style: "spooky",
    phrases: ["Happy Halloween 🎃", "Boo 👻", "Spooky cute 🦇", "Trick or treat 🍬"],
    stickers: ["🎃", "👻", "🦇", "🕷️", "🕸️", "🍬", "💀", "🧙", "🍭", "🌕"] },
  { id: "thanksgiving", name: "Thanksgiving & Fall", date: thanksgiving, frame: "fall", style: "tape",
    phrases: ["Thankful for you 🧡", "Happy Thanksgiving 🦃", "Fall in love 🍂"],
    stickers: ["🦃", "🥧", "🍂", "🍁", "🌽", "🧡", "🍎", "🎃"] },
  { id: "birthday", name: "Birthday", frame: "party", style: "ribbon",
    phrases: ["Happy birthday 🎂", "Birthday girl 👑", "Birthday boy 🎉", "Make a wish ✨"],
    stickers: ["🎂", "🎈", "🎁", "🎉", "🥳", "🍰", "🎊", "👑"] },
  { id: "anniversary", name: "Anniversary", frame: "hearts", style: "gold",
    phrases: ["Happy anniversary 💍", "Another year of us 💞", "Still choosing you 💕"],
    stickers: ["💍", "💞", "🥂", "🌹", "💐", "🕊️", "💑", "💒"] },
];

/** Holidays sorted so the next one coming up (or happening now) is first. */
export function holidaysInOrder(now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const until = (h) => {
    if (!h.date) return 1e9; // birthday / anniversary go last
    for (const y of [now.getFullYear(), now.getFullYear() + 1]) {
      const d = h.date(y);
      const diff = (d - today) / 864e5;
      if (diff >= -3) return diff; // still counts for a few days after
    }
    return 1e8;
  };
  return [...HOLIDAYS].sort((a, b) => until(a) - until(b));
}
