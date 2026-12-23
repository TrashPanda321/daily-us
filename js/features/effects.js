// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Daily Us — animated holiday effects that play over a photo (snow, blinking lights,
import { html } from "./html.js";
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
  { id: "petals", label: "🌹 Rose petals" },
  { id: "sunflowers", label: "🌻 Sunflowers" },
  { id: "eggs", label: "🥚 Easter eggs" },
  { id: "bunny", label: "🐰 Bunny" },
  { id: "daisies", label: "🌼 Daisies" },
  { id: "skeletons", label: "💀 Skeletons" },
  { id: "trees", label: "🌳 Fall trees" },
  { id: "birthday", label: "🎂 Happy Birthday" },
];

/** The animations that go with each holiday in the decorator's Holidays tab. */
export const HOLIDAY_EFFECTS = {
  christmas: ["snow", "lights"], newyear: ["fireworks", "sparkles"], valentine: ["hearts", "petals", "sunflowers"],
  stpatricks: ["clovers"], easter: ["eggs", "bunny", "daisies", "blossoms"], july4: ["fireworks"],
  halloween: ["pumpkins", "skeletons"], thanksgiving: ["leaves", "trees"], birthday: ["birthday", "confetti"],
  anniversary: ["hearts", "petals", "sparkles"],
};

export const effectLabel = (id) => EFFECTS.find((e) => e.id === id)?.label || "";
export const isEffect = (id) => EFFECTS.some((e) => e.id === id);

// Same "random" layout every time, so a photo always looks the same.
const rand = (i, salt) => { const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453; return x - Math.floor(x); };
const pct = (v) => `${(v * 100).toFixed(1)}%`;
const sec = (v) => `${v.toFixed(2)}s`;

function falling(n, glyphs, salt, { size = [5, 9], dur = [6, 11], cls = "fall", colors = null } = {}) {
  return Array.from({ length: n }, (_, i) => {
    const g = glyphs[i % glyphs.length];
    const s = size[0] + rand(i, salt) * (size[1] - size[0]);
    const d = dur[0] + rand(i, salt + 1) * (dur[1] - dur[0]);
    const c = colors ? `;--c:${colors[i % colors.length]}` : "";
    return html`<i class="${cls}" style="--x:${pct(rand(i, salt + 2))};--s:${s.toFixed(1)}cqmin;--d:${sec(d)};--l:${
      sec(-rand(i, salt + 3) * d)};--r:${Math.round(rand(i, salt + 4) * 360)}deg${c}">${g}</i>`;
  }).joinHtml("");
}

/** A flower on a stem that sways from its base. */
function plant(x, h, head, size, delay) {
  return html`<span class="plant" style="left:${pct(x)};--h:${h}cqmin;--s:${size}cqmin;--l:${sec(delay)}"><span
      class="stem"></span><span class="head">${head}</span></span>`;
}
const daisy = () => html`<span class="daisy">${Array.from({ length: 12 }, (_, k) => html`<b style="--a:${k * 30}deg"></b>`).joinHtml("")}</span>`;

function egg(i, x) {
  const looks = [
    ["#ff9ec7", "repeating-linear-gradient(0deg, #ff9ec7 0 18%, #fff 18% 26%, #8fd3ff 26% 44%, #fff 44% 52%)"],
    ["#b7f0a1", "radial-gradient(circle at 30% 35%, #fff 0 9%, transparent 10%), "
      + "radial-gradient(circle at 68% 60%, #fff 0 9%, transparent 10%), "
      + "radial-gradient(circle at 40% 78%, #fff 0 8%, transparent 9%), #8ad97a"],
    ["#ffe27a", "linear-gradient(135deg, transparent 40%, #ff8fb1 40% 50%, transparent 50%) 0 0 / 34% 34%, "
      + "linear-gradient(45deg, transparent 40%, #ff8fb1 40% 50%, transparent 50%) 0 0 / 34% 34%, #ffd84d"],
    ["#c9b5ff", "repeating-linear-gradient(-30deg, #b59cff 0 12%, #fff 12% 20%), #b59cff"],
    ["#8fd3ff", "radial-gradient(circle at 50% 50%, #ffe27a 0 14%, transparent 15%) 0 0 / 50% 40%, #6cc4ff"],
  ];
  const [, bg] = looks[i % looks.length];
  const size = 12 + (i % 3) * 3;
  return html`<span class="egg" style="left:${pct(x)};--s:${size}cqmin;--l:${sec(-i * 0.37)};background:${bg}"></span>`;
}

// A dancing skeleton (SVG, the arms, legs and head move with CSS).
function skeleton(x, h, delay) {
  const bone = html`stroke="#fdfdf7" stroke-width="5" stroke-linecap="round" fill="none"`;
  return html`<span class="skel" style="left:${pct(x)};--h:${h}cqmin;--l:${sec(delay)}"><svg viewBox="0 0 100 170">
    <g class="sk-body">
      <g class="sk-head"><circle cx="50" cy="22" r="15" fill="#fdfdf7"/><circle
          cx="44" cy="21" r="4.2" fill="#222"/><circle cx="56"
          cy="21" r="4.2" fill="#222"/>
        <path d="M48 28 l2 -3 l2 3 z" fill="#222"/><path d="M42 33 h16"
            stroke="#222" stroke-width="1.6"/><path d="M45 31 v4 M50 31 v4 M55 31 v4"
            stroke="#222" stroke-width="1.2"/></g>
      <path d="M50 38 V96" ${bone}/>
      <path d="M36 50 Q50 56 64 50 M37 60 Q50 66 63 60 M39 70 Q50 75 61 70" ${bone} stroke-width="4"/>
      <path d="M38 98 Q50 106 62 98" ${bone}/>
      <g class="sk-arm-l"><path d="M42 44 L26 66 L18 88" ${bone}/></g>
      <g class="sk-arm-r"><path d="M58 44 L74 66 L82 88" ${bone}/></g>
      <g class="sk-leg-l"><path d="M44 100 L38 132 L34 160 h-8" ${bone}/></g>
      <g class="sk-leg-r"><path d="M56 100 L62 132 L66 160 h8" ${bone}/></g>
    </g></svg></span>`;
}

// An autumn tree that sways gently.
function tree(x, h, delay, palette) {
  const [a, b, c] = palette;
  return html`<span class="tree" style="left:${pct(x)};--h:${h}cqmin;--l:${sec(delay)}"><svg viewBox="0 0 100 130">
    <path d="M46 130 L47 78 L36 62 M47 84 L60 66 M48 130 L52 130 L53 76 L58 70 L53 82 Z"
        fill="#6b4226" stroke="#6b4226" stroke-width="5" stroke-linejoin="round"
        stroke-linecap="round"/>
    <g class="crown"><circle cx="50" cy="44" r="30" fill="${a}"/><circle cx="28" cy="56" r="20" fill="${b}"/><circle cx="72" cy="56" r="21" fill="${c}"/>
      <circle cx="38" cy="30" r="18" fill="${b}"/><circle cx="64" cy="30" r="18" fill="${c}"/><circle cx="52" cy="62" r="17" fill="${a}"/></g></svg></span>`;
}

function twinkles(n, glyph, salt, { size = [5, 9], area = [0, 1, 0, 1] } = {}) {
  return Array.from({ length: n }, (_, i) => {
    const s = size[0] + rand(i, salt) * (size[1] - size[0]);
    const x = area[0] + rand(i, salt + 1) * (area[1] - area[0]);
    const y = area[2] + rand(i, salt + 2) * (area[3] - area[2]);
    return html`<i class="twinkle" style="left:${pct(x)};top:${pct(y)};--s:${s.toFixed(1)}cqmin;--d:${sec(1.4 + rand(i, salt + 3) * 1.6)};--l:${sec(-rand(i, salt + 4) * 3)}">${glyph}</i>`;
  }).joinHtml("");
}

function lights(edge, n) {
  const colors = ["#ff3b3b", "#ffd23b", "#35d46a", "#3ba7ff", "#ff7be0"];
  const bulbs = Array.from({ length: n }, (_, i) => {
    const x = (i + 0.5) / n;
    const sag = Math.sin(((i + 0.5) % (n / 3)) / (n / 3) * Math.PI) * 3.2; // drooping wire
    return html`<b style="left:${pct(x)};--y:${sag.toFixed(2)}cqmin;--c:${colors[i % colors.length]};--l:${sec((i % 2) * 0.6 + (i % 3) * 0.2)}"></b>`;
  }).joinHtml("");
  // the wire droops between the bulbs (SVG units match the bulb positions)
  const pts = Array.from({ length: n * 4 + 1 }, (_, j) => {
    const t = j / 4, sag = Math.sin(((t % (n / 3)) / (n / 3)) * Math.PI) * 3.2;
    return `${(((j / 4) / n) * 100).toFixed(2)},${(1.2 + Math.max(0, sag)).toFixed(2)}`;
  }).joinHtml(" ");
  return html`<div class="string ${edge}"><svg viewBox="0 0 100 9" preserveAspectRatio="none"><polyline points="${pts}"/></svg>${bulbs}</div>`;
}

function fireworks(n, salt) {
  const colors = ["#ffd23b", "#ff4f8b", "#5fd0ff", "#9cff6b", "#ffffff", "#ff8a3b"];
  return Array.from({ length: n }, (_, i) => {
    const c = colors[(i + salt) % colors.length];
    const sparks = Array.from({ length: 16 }, (__, k) => html`<b style="--a:${k * 22.5}deg"></b>`).joinHtml("");
    return html`<span class="burst" style="left:${pct(0.15 + rand(i, salt) * 0.7)};top:${pct(0.1 + rand(i, salt + 1) * 0.45)};--c:${c};--d:${
      sec(2.2 + rand(i, salt + 2) * 1.2)};--l:${sec(-i * 0.9)};--r:${(14 + rand(i, salt + 3) * 10).toFixed(1)}cqmin">${sparks}</span>`;
  }).joinHtml("");
}

function confetti(n) {
  const colors = ["#ff4f8b", "#ffd23b", "#5fd0ff", "#9cff6b", "#b388ff", "#ff8a3b"];
  return Array.from({ length: n }, (_, i) => {
    const d = 4 + rand(i, 9) * 4;
    return html`<i class="fall conf" style="--x:${pct(rand(i, 10))};--c:${colors[i % colors.length]};--d:${sec(d)};--l:${sec(-rand(i, 11) * d)};--r:${Math.round(rand(i, 12) * 360)}deg"></i>`;
  }).joinHtml("");
}

/** HTML for an effect, sized to whatever box it is placed in (position it absolutely). */
export function effectHTML(id) {
  let inner = "";
  switch (id) {
    case "snow": inner = falling(26, ["❄", "❅", "•", "❆", "•"], 1, { size: [3, 8], dur: [6, 12] }); break;
    case "lights": inner = html`${lights("top", 13)}${lights("bottom", 13)}`; break;
    case "pumpkins":
      inner = html`<i class="pumpkin" style="left:3%;--s:17cqmin;--l:0s">🎃</i><i class="pumpkin" style="right:3%;--s:14cqmin;--l:-.7s">🎃</i>
        <i class="pumpkin" style="left:38%;--s:10cqmin;--l:-1.3s">🎃</i>
        <i class="bat" style="top:12%;--s:9cqmin;--d:7s;--l:0s">🦇</i><i class="bat" style="top:24%;--s:6cqmin;--d:9s;--l:-4s">🦇</i>
        <i class="bat" style="top:6%;--s:5cqmin;--d:11s;--l:-8s">🦇</i>`;
      break;
    case "hearts": inner = falling(14, ["💖", "💗", "💕", "❤️", "💘"], 3, { size: [5, 10], dur: [5, 9], cls: "rise" }) + twinkles(10, "✨", 4, { size: [4, 7] }); break;
    case "fireworks": inner = fireworks(4, 5) + twinkles(6, "✨", 6, { size: [3, 5], area: [0, 1, 0, 0.6] }); break;
    case "leaves": inner = falling(16, ["🍂", "🍁", "🍂", "🍃"], 7, { size: [6, 10], dur: [7, 12] }); break;
    case "clovers": inner = falling(14, ["🍀", "☘️"], 8, { size: [5, 9], dur: [7, 12] }) + twinkles(8, "✨", 9, { size: [4, 6] }); break;
    case "blossoms": inner = html`${falling(16, ["🌸", "🌸", "🌼", "🌷"], 10, { size: [5, 9], dur: [7, 12] })}${html`<i
        class="bat fly-slow" style="top:30%;--s:8cqmin;--d:12s;--l:-3s">🦋</i>`}`; break;
    case "confetti": inner = confetti(36); break;
    case "sparkles": inner = twinkles(18, "✨", 12, { size: [4, 10] }); break;
    case "petals": inner = falling(22, [""], 13, {
      cls: "petal",
      size: [3, 5],
      dur: [7, 12],
      colors: ["#d7193f", "#ff4f74", "#b3102f", "#ff7a95", "#e0284f"]
    }); break;
    case "sunflowers":
      inner = [[0.08, 30, 15, 0], [0.27, 22, 12, -1.1], [0.5, 34, 17, -0.4], [0.73, 24, 13, -1.6], [0.92, 30, 15, -0.8]]
        .map(([x, h, s, d]) => plant(x, h, "🌻", s, d)).joinHtml("") + twinkles(5, "✨", 14, { size: [3, 5], area: [0, 1, 0.3, 0.7] });
      break;
    case "eggs": inner = html`${[0.1, 0.27, 0.45, 0.62, 0.8, 0.94].map((x, i) => egg(i, x)).joinHtml("")}${html`<i class="grass"></i>`}`; break;
    case "bunny":
      inner = html`${html`<i class="grass"></i><span class="hopper" style="--d:7s;--l:0s"><i class="hop">🐇</i></span>
        <span class="hopper small" style="--d:9s;--l:-5s"><i class="hop">🐇</i></span>`}${[0.15, 0.55, 0.85].map((x, i) => egg(i + 1, x)).joinHtml("")}`;
      break;
    case "daisies":
      inner = [
        [0.06, 24, 11, 0],
        [0.2, 32, 13, -0.9],
        [0.36, 20, 10, -1.7],
        [0.52, 30, 14, -0.5],
        [0.68, 22, 11, -1.3],
        [0.83, 34, 13, -0.2],
        [0.96, 22, 10, -1]
      ]
        .map(([x, h, s, d]) => plant(x, h, daisy(), s, d)).joinHtml("") + falling(8, [""], 15, { cls: "petal white", size: [2, 3], dur: [8, 13] });
      break;
    case "skeletons": inner = html`${skeleton(0.2, 46, 0)}${skeleton(0.8, 46, -0.35)}${skeleton(0.5, 32, -0.6)}${html`<i
        class="pumpkin" style="left:4%;--s:9cqmin;--l:-.4s">🎃</i>`}`; break;
    case "trees":
      inner = html`${
        tree(0.14, 52, 0, ["#e8731c", "#c8401c", "#f2b134"])}${
        tree(0.86, 58, -1.8, ["#d9521f", "#f29b30", "#a8321a"])}${
        tree(0.5, 40, -0.9, ["#f2b134", "#e8731c", "#c96b16"])}${
        falling(10, ["🍂", "🍁"], 16, { size: [4, 7], dur: [8, 13] })}`;
      break;
    case "birthday":
      inner = html`${html`<div class="bday"><span>Happy</span><span>Birthday</span></div>`}${twinkles(14, "✨", 17, { size: [3, 7], area: [0.05, 0.95, 0.04, 0.42] })}${confetti(14)}`;
      break;
    default: return "";
  }
  return html`<div class="fx fx-${id}" aria-hidden="true">${inner}</div>`;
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
