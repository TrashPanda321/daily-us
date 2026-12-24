// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Christmas: a countdown landing on Dec 25 whose hidden surprise (from your partner) has a picture plays as an unveiling.
// A wrapped present shakes; tap it and it unwraps, the lid comes off and the picture (a tree) shows, with your most-loved
// photos hung on it as ornaments. The presents under the tree shake when tapped until one opens: the message. Then Today.
// The picture and the words live only in the database (countdown_secrets): nothing of theirs is in this file.
// The first line of the hidden message is the heading ("Merry Christmas …"); the rest is the message.
import { api, imageUrls, state } from "./state.js";
import { esc, isHidden, partnerName, today } from "./helpers.js";
import { blurOn } from "./blur.js";
import { puzzleLocked } from "./puzzles.js";
import { reactionsFor } from "./reactions.js";
import { hydrateImages } from "./media.js";
import { render } from "./views.js";
import { emojiArt, icon } from "../features/look.js";
import { html } from "../features/html.js";
import { saveLocal } from "../features/storage.js";
import { logFailure } from "./errors.js";
import { setRows, setScreen } from "./store.js";

// Where things sit on the picture, in % of its width and height (set to the tree picture once it's made).
// ORNAMENTS: hooks for the photo baubles, top to bottom. PRESENTS: [left, top, width, height] of each present under it.
const ORNAMENTS = [
  [50, 22], [44, 30], [56, 31], [39, 39], [50, 38], [61, 40], [35, 48], [46, 47], [56, 49], [66, 48],
  [31, 57], [41, 56], [51, 58], [61, 57], [70, 56], [28, 66], [38, 65], [48, 67], [58, 66], [68, 65], [74, 64]
];
const PRESENTS = [[14, 80, 18, 14], [34, 82, 16, 13], [52, 81, 17, 14], [70, 80, 17, 15]];
const SEEN_KEY = (y) => `daily-us-xmas-${y}`;

const isXmas = (c) => /-12-25$/.test(c?.day || "");
const theirs = (c) => state.cdSecrets.find((s) => s.countdown_id === c.id && s.user_id !== state.userId && s.path);
/** The Christmas surprise you've been given, once its day has come: { c, s } or null. */
export function christmasGift() {
  const t = today();
  for (const c of state.countdowns) {
    if (!isXmas(c) || c.day > t) continue;
    const s = theirs(c);
    if (s) return { c, s };
  }
  return null;
}
export const isChristmasCountdown = (c) => isXmas(c) && !!theirs(c);

/** Your most-loved photos (the same rule as Year in review), for the ornaments. */
function lovedPhotos(n) {
  const loves = (i) => reactionsFor(i.id).length;
  return [...state.photos, ...state.extras]
    .filter((i) => i.path && !i.video_path && !isHidden(i) && !blurOn(i) && !puzzleLocked(i))
    .sort((a, b) => loves(b) - loves(a) || (b.created_at || "").localeCompare(a.created_at || ""))
    .slice(0, n);
}

/** When the countdown hits zero: plays by itself once (per phone). True if it's a Christmas surprise (played now or before). */
export async function christmasOnArrival(c) {
  if (!isXmas(c)) return false;
  if (!theirs(c)) { // it comes down from the database on its day: fetch it now if the app was already open
    const rows = await api.listSecrets().catch(logFailure("christmas: load the surprise"));
    if (rows) setRows("cdSecrets", rows);
  }
  if (!theirs(c)) return false;
  try { if (localStorage.getItem(SEEN_KEY(c.day))) return true; } catch { return true; } // storage off: no auto-play, the card's there
  saveLocal(SEEN_KEY(c.day), "1");
  playChristmas(c);
  return true;
}
/** On opening the app (after the passcode) on or after the day: plays once if it hasn't yet on this phone. */
export function christmasOnOpen() {
  const g = christmasGift();
  if (!g) return false;
  try { if (localStorage.getItem(SEEN_KEY(g.c.day))) return false; } catch { return false; } // storage off: no auto-play
  if (document.body.classList.contains("locked")) { // the passcode's up: play once it's opened
    const watch = new MutationObserver(() => {
      if (document.body.classList.contains("locked")) return;
      watch.disconnect();
      christmasOnOpen();
    });
    watch.observe(document.body, { attributes: true, attributeFilter: ["class"] });
    return true;
  }
  saveLocal(SEEN_KEY(g.c.day), "1");
  playChristmas(g.c);
  return true;
}

/** Today: through New Year's Eve, a card to watch it again. */
export function christmasCard() {
  const g = christmasGift();
  if (!g || today() > g.c.day.slice(0, 4) + "-12-31") return "";
  return html`<button class="card xm-card" data-action="play-christmas" data-id="${g.c.id}"><span
    class="xm-card-gift">${emojiArt("🎁")}</span><span class="xm-card-words"><b>${esc(heading(g.s))}</b><span
    class="muted">Watch it again</span></span><span
    class="chev">${icon("chev", "›")}</span></button>`;
}

const heading = (s) => (s.body || "").split("\n")[0].trim() || "Merry Christmas";
const message = (s) => (s.body || "").split("\n").slice(1).join("\n").trim();

let root = null;
export function closeChristmas() {
  if (!root) return;
  removeEventListener("resize", root.fit);
  root.remove();
  root = null;
  if (!document.querySelector("#overlay.open, .editor, #review")) document.body.classList.remove("no-scroll");
}

/** Plays it: present → unwrap → tree with ornaments → presents under it → the message → Today. */
export function playChristmas(c) {
  const s = theirs(c);
  if (!s) return;
  closeChristmas();
  const pics = lovedPhotos(ORNAMENTS.length);
  const pct = (v) => `${v}%`;
  root = document.createElement("div");
  root.id = "xmas";
  root.className = "xm-wrapped";
  root.innerHTML = html`
    <div class="xm-snow" aria-hidden="true">${Array.from({ length: 30 }, (_, i) => html`<i
      style="left:${(i * 37) % 100}%;animation-delay:${(i % 10) * 0.7}s;animation-duration:${6 + (i % 5)}s"></i>`).joinHtml("")}</div>
    <button class="xm-gift" data-xm="unwrap" aria-label="Open your present">
      <span class="xm-lid"><span class="xm-bow"><i></i><i></i></span></span>
      <span class="xm-box"></span>
      <span class="xm-ribbon-v"></span><span class="xm-ribbon-h"></span>
      <span class="xm-tag">Tap to open</span>
    </button>
    <div class="xm-scene" aria-hidden="true">
      <h1 class="xm-title">${esc(heading(s))}</h1>
      <div class="xm-frame"><div class="xm-pic">
        <img class="xm-tree" alt="" data-path="${esc(s.path)}">
        ${pics.map((p, n) => html`<button class="xm-orn" data-xm="orn" data-n="${n}"
          style="left:${pct(ORNAMENTS[n][0])};top:${pct(ORNAMENTS[n][1])};animation-delay:${0.6 + n * 0.12}s"><img
          alt="" data-path="${esc(p.path)}"></button>`).joinHtml("")}
        ${PRESENTS.map(([l, t, w, h], n) => html`<button class="xm-present" data-xm="present" data-n="${n}" aria-label="A present"
          style="left:${pct(l)};top:${pct(t)};width:${pct(w)};height:${pct(h)};--bx:${pct(l * 100 / (100 - w))};--by:${pct(t * 100 / (100 - h))};
          --bw:${pct(10000 / w)};--bh:${pct(10000 / h)}"></button>`).joinHtml("")}
      </div></div>
      <p class="xm-hint">Tap the presents under the tree</p>
    </div>
    <div class="xm-zoom" hidden><img alt=""></div>
    <div class="xm-letter" hidden><article class="xm-paper">
      <div class="xm-paper-gift">${emojiArt("🎁")}</div>
      <h2>${esc(heading(s))}</h2>
      ${message(s) ? html`<p class="xm-body">${esc(message(s))}</p>` : ""}
      <div class="xm-sign">— ${esc(partnerName())}</div>
      <button class="btn primary" data-xm="done">Merry Christmas ${icon("hearts", "💞")}</button>
    </article></div>`;
  document.body.appendChild(root);
  document.body.classList.add("no-scroll");
  hydrateImages(root);
  // the presents under the tree shake the picture itself: each one shows its own piece of it
  const tree = root.querySelector(".xm-tree");
  const frame = root.querySelector(".xm-frame"), box = root.querySelector(".xm-pic");
  const fit = () => { // the picture at its own shape, as big as fits; ornaments and presents sit on it in %
    if (!root || !tree.naturalWidth) return;
    const k = Math.min(frame.clientWidth / tree.naturalWidth, frame.clientHeight / tree.naturalHeight);
    box.style.width = `${Math.round(tree.naturalWidth * k)}px`;
    box.style.height = `${Math.round(tree.naturalHeight * k)}px`;
  };
  const paint = () => { if (tree.src) root.style.setProperty("--xm-tree", `url("${tree.src}")`); fit(); };
  addEventListener("resize", fit);
  root.fit = fit;
  tree.addEventListener("load", paint);
  if (imageUrls.has(s.path)) paint();
  const opens = Math.floor(Math.random() * PRESENTS.length); // a different one each time
  root.addEventListener("click", (e) => {
    const b = e.target.closest("[data-xm]");
    if (!b) { if (!root.querySelector(".xm-zoom").hidden) root.querySelector(".xm-zoom").hidden = true; return; }
    const what = b.dataset.xm;
    if (what === "unwrap" && root.classList.contains("xm-wrapped")) {
      root.classList.replace("xm-wrapped", "xm-opening");
      navigator.vibrate?.([20, 40, 20]);
      setTimeout(() => { root?.classList.replace("xm-opening", "xm-tree-on"); root?.fit(); }, 1700);
    } else if (what === "orn") {
      const z = root.querySelector(".xm-zoom");
      z.querySelector("img").src = b.querySelector("img").src;
      z.hidden = false;
    } else if (what === "present") {
      b.classList.remove("shake");
      void b.offsetWidth;
      b.classList.add("shake");
      navigator.vibrate?.(15);
      if (Number(b.dataset.n) === opens) setTimeout(() => {
        if (!root) return;
        root.querySelector(".xm-letter").hidden = false;
        root.classList.add("xm-read");
      }, 700);
    } else if (what === "done") {
      closeChristmas();
      setScreen({ tab: "today" });
      render();
    }
  });
}

export const actions = {
  "play-christmas": (b) => {
    const c = state.countdowns.find((x) => x.id === b.dataset.id);
    if (c) playChristmas(c);
  }
};
