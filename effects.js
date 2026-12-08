// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Daily Us — animated holiday effects that play over a photo (snow, blinking lights,
// flashing pumpkins, sparkling hearts…). Drawn live with CSS, so there are no GIF files.
// Saved with the photo as edit.effect; the saved JPEG itself stays still.

export const EFFECTS = [
  { id: "snow", label: "❄️ Snow" },
  { id: "lights", label: "🎄 Lights" },
  { id: "pumpkins", label: "🎃 Pumpkins" },
  { id: "hearts", label: "💖 Hearts" },
  { id: "fireworks", label: "🎆 Fireworks" },
  { id: "leaves", label: "🍂 Leaves" },
  { id: "clovers", label: "🍀 Clovers" },
  { id: "blossoms", label: "🌸 Spring" },
  { id: "confetti", label: "🎉 Confetti" },
  { id: "sparkles", label: "✨ Sparkles" },
];

/** The animations that go with each holiday in the decorator's Holidays tab. */
export const HOLIDAY_EFFECTS = {
  christmas: ["snow", "lights"], newyear: ["fireworks", "sparkles"], valentine: ["hearts"],
  stpatricks: ["clovers"], easter: ["blossoms"], july4: ["fireworks"], halloween: ["pumpkins"],
  thanksgiving: ["leaves"], birthday: ["confetti"], anniversary: ["hearts", "sparkles"],
};

export const effectLabel = (id) => EFFECTS.find((e) => e.id === id)?.label || "";
export const isEffect = (id) => EFFECTS.some((e) => e.id === id);

// Same "random" layout every time, so a photo always looks the same.
const rand = (i, salt) => { const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453; return x - Math.floor(x); };
const pct = (v) => `${(v * 100).toFixed(1)}%`;
const sec = (v) => `${v.toFixed(2)}s`;

function falling(n, glyphs, salt, { size = [5, 9], dur = [6, 11], cls = "fall" } = {}) {
  return Array.from({ length: n }, (_, i) => {
    const g = glyphs[i % glyphs.length];
    const s = size[0] + rand(i, salt) * (size[1] - size[0]);
    const d = dur[0] + rand(i, salt + 1) * (dur[1] - dur[0]);
    return `<i class="${cls}" style="--x:${pct(rand(i, salt + 2))};--s:${s.toFixed(1)}cqmin;--d:${sec(d)};--l:${sec(-rand(i, salt + 3) * d)};--r:${Math.round(rand(i, salt + 4) * 360)}deg">${g}</i>`;
  }).join("");
}

function twinkles(n, glyph, salt, { size = [5, 9], area = [0, 1, 0, 1] } = {}) {
  return Array.from({ length: n }, (_, i) => {
    const s = size[0] + rand(i, salt) * (size[1] - size[0]);
    const x = area[0] + rand(i, salt + 1) * (area[1] - area[0]);
    const y = area[2] + rand(i, salt + 2) * (area[3] - area[2]);
    return `<i class="twinkle" style="left:${pct(x)};top:${pct(y)};--s:${s.toFixed(1)}cqmin;--d:${sec(1.4 + rand(i, salt + 3) * 1.6)};--l:${sec(-rand(i, salt + 4) * 3)}">${glyph}</i>`;
  }).join("");
}

function lights(edge, n) {
  const colors = ["#ff3b3b", "#ffd23b", "#35d46a", "#3ba7ff", "#ff7be0"];
  const bulbs = Array.from({ length: n }, (_, i) => {
    const x = (i + 0.5) / n;
    const sag = Math.sin(((i + 0.5) % (n / 3)) / (n / 3) * Math.PI) * 3.2; // drooping wire
    return `<b style="left:${pct(x)};--y:${sag.toFixed(2)}cqmin;--c:${colors[i % colors.length]};--l:${sec((i % 2) * 0.6 + (i % 3) * 0.2)}"></b>`;
  }).join("");
  // the wire droops between the bulbs (SVG units match the bulb positions)
  const pts = Array.from({ length: n * 4 + 1 }, (_, j) => {
    const t = j / 4, sag = Math.sin(((t % (n / 3)) / (n / 3)) * Math.PI) * 3.2;
    return `${(((j / 4) / n) * 100).toFixed(2)},${(1.2 + Math.max(0, sag)).toFixed(2)}`;
  }).join(" ");
  return `<div class="string ${edge}"><svg viewBox="0 0 100 9" preserveAspectRatio="none"><polyline points="${pts}"/></svg>${bulbs}</div>`;
}

function fireworks(n, salt) {
  const colors = ["#ffd23b", "#ff4f8b", "#5fd0ff", "#9cff6b", "#ffffff", "#ff8a3b"];
  return Array.from({ length: n }, (_, i) => {
    const c = colors[(i + salt) % colors.length];
    const sparks = Array.from({ length: 16 }, (_, k) => `<b style="--a:${k * 22.5}deg"></b>`).join("");
    return `<span class="burst" style="left:${pct(0.15 + rand(i, salt) * 0.7)};top:${pct(0.1 + rand(i, salt + 1) * 0.45)};--c:${c};--d:${sec(2.2 + rand(i, salt + 2) * 1.2)};--l:${sec(-i * 0.9)};--r:${(14 + rand(i, salt + 3) * 10).toFixed(1)}cqmin">${sparks}</span>`;
  }).join("");
}

function confetti(n) {
  const colors = ["#ff4f8b", "#ffd23b", "#5fd0ff", "#9cff6b", "#b388ff", "#ff8a3b"];
  return Array.from({ length: n }, (_, i) => {
    const d = 4 + rand(i, 9) * 4;
    return `<i class="fall chip" style="--x:${pct(rand(i, 10))};--c:${colors[i % colors.length]};--d:${sec(d)};--l:${sec(-rand(i, 11) * d)};--r:${Math.round(rand(i, 12) * 360)}deg"></i>`;
  }).join("");
}

/** HTML for an effect, sized to whatever box it is placed in (position it absolutely). */
export function effectHTML(id) {
  let inner = "";
  switch (id) {
    case "snow": inner = falling(26, ["❄", "❅", "•", "❆", "•"], 1, { size: [3, 8], dur: [6, 12] }); break;
    case "lights": inner = lights("top", 13) + lights("bottom", 13); break;
    case "pumpkins":
      inner = `<i class="pumpkin" style="left:3%;--s:17cqmin;--l:0s">🎃</i><i class="pumpkin" style="right:3%;--s:14cqmin;--l:-.7s">🎃</i>
        <i class="pumpkin" style="left:38%;--s:10cqmin;--l:-1.3s">🎃</i>
        <i class="bat" style="top:12%;--s:9cqmin;--d:7s;--l:0s">🦇</i><i class="bat" style="top:24%;--s:6cqmin;--d:9s;--l:-4s">🦇</i>
        <i class="bat" style="top:6%;--s:5cqmin;--d:11s;--l:-8s">🦇</i>`;
      break;
    case "hearts": inner = falling(14, ["💖", "💗", "💕", "❤️", "💘"], 3, { size: [5, 10], dur: [5, 9], cls: "rise" }) + twinkles(10, "✨", 4, { size: [4, 7] }); break;
    case "fireworks": inner = fireworks(4, 5) + twinkles(6, "✨", 6, { size: [3, 5], area: [0, 1, 0, 0.6] }); break;
    case "leaves": inner = falling(16, ["🍂", "🍁", "🍂", "🍃"], 7, { size: [6, 10], dur: [7, 12] }); break;
    case "clovers": inner = falling(14, ["🍀", "☘️"], 8, { size: [5, 9], dur: [7, 12] }) + twinkles(8, "✨", 9, { size: [4, 6] }); break;
    case "blossoms": inner = falling(16, ["🌸", "🌸", "🌼", "🌷"], 10, { size: [5, 9], dur: [7, 12] }) + `<i class="bat fly-slow" style="top:30%;--s:8cqmin;--d:12s;--l:-3s">🦋</i>`; break;
    case "confetti": inner = confetti(36); break;
    case "sparkles": inner = twinkles(18, "✨", 12, { size: [4, 10] }); break;
    default: return "";
  }
  return `<div class="fx fx-${id}" aria-hidden="true">${inner}</div>`;
}

/**
 * Puts an effect exactly over an <img>, <video> or <canvas>, even when the picture is
 * letterboxed (object-fit: contain). The element's parent must be positioned.
 * Returns a function that removes it.
 */
export function overlayEffect(el, id) {
  if (!isEffect(id) || !el?.parentElement) return () => {};
  const holder = document.createElement("div");
  holder.className = "fx-holder";
  holder.innerHTML = effectHTML(id);
  el.parentElement.appendChild(holder);
  const place = () => {
    const W = el.offsetWidth, H = el.offsetHeight;
    let w = W, h = H;
    const iw = el.naturalWidth || el.videoWidth || el.width, ih = el.naturalHeight || el.videoHeight || el.height;
    const fit = getComputedStyle(el).objectFit;
    if (iw && ih && (fit === "contain" || fit === "scale-down")) {
      const k = Math.min(W / iw, H / ih);
      w = iw * k; h = ih * k;
    }
    holder.style.left = `${el.offsetLeft + (W - w) / 2}px`;
    holder.style.top = `${el.offsetTop + (H - h) / 2}px`;
    holder.style.width = `${w}px`;
    holder.style.height = `${h}px`;
  };
  place();
  el.addEventListener("load", place);
  const ro = typeof ResizeObserver === "function" ? new ResizeObserver(place) : null;
  ro?.observe(el);
  return () => { ro?.disconnect(); el.removeEventListener("load", place); holder.remove(); };
}
