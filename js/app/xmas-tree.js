// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// The hidden gift (the Christmas unveiling). One of you sets a picture, a heading and a message for the other, for a day
// (`gifts`, supabase gifts.sql). The database won't hand it to the other phone before that day, so there's no hint
// anywhere until they open the app that day. Then it plays once by itself: a wrapped present shakes; tapped, it unwraps,
// the lid comes off and the picture shows with your most-loved photos hung on it as ornaments. The presents under it shake
// when tapped until one (a different one each time) opens the message, a love-note page; then Today. After that,
// Memories has a card to watch it again, for good. Setting one up: open the app at …/#gift (nothing in the app points there).
// The picture and the words live only in the database: nothing of theirs is in this file.
import { api, imageUrls, state } from "./state.js";
import { esc, isHidden, partnerName, toast, today, friendlyError } from "./helpers.js";
import { blurOn } from "./blur.js";
import { puzzleLocked } from "./puzzles.js";
import { reactionsFor } from "./reactions.js";
import { isPup } from "./pups.js";
import { hydrateImages, preparePhoto } from "./media.js";
import { render } from "./views.js";
import { openOverlay, closeOverlay } from "./compose.js";
import { emojiArt, icon } from "../features/look.js";
import { html } from "../features/html.js";
import { saveLocal } from "../features/storage.js";
import { addRow, keepRows, setScreen, updateRow } from "./store.js";

// Where things sit on the tree picture, in % of its width and height.
// ORNAMENTS: centres of its empty gold frames, top to bottom. PRESENTS: [left, top, width, height] of each present under it.
const ORNAMENTS = [
  [56.8, 28.6], [39.3, 30.9], [64.3, 37.3], [49.9, 39], [31.5, 42.2], [68.6, 51.5], [28.1, 54.4], [44.4, 55.4],
  [36.6, 61.1], [69.9, 63.2], [55.8, 65.8]
];
const PRESENTS = [[20.7, 68, 10.3, 7.4], [36, 68.2, 20, 13], [52, 73.6, 9.6, 6.8], [61.6, 74.2, 11.6, 6.2]];
const SEEN_KEY = (id) => `daily-us-gift-${id}`;

const mine = (g) => g.from_user === state.userId;
const arrived = (g) => g.day <= today();
/** Gifts that can be watched: given to you (the database hands them over from their day), or yours once their day has come. */
const watchable = () => state.gifts.filter((g) => g.path && arrived(g)).sort((a, b) => b.day.localeCompare(a.day));

const PUPS = 4; // how many of the ornaments are the dogs (from the Pups album)
/** The ornaments: your most-loved photos (the same rule as Year in review), with some of the dogs mixed in. */
function lovedPhotos(n) {
  const loves = (i) => reactionsFor(i.id).length;
  const all = [...state.photos, ...state.extras]
    .filter((i) => i.path && !i.video_path && !isHidden(i) && !blurOn(i) && !puzzleLocked(i))
    .sort((a, b) => loves(b) - loves(a) || (b.created_at || "").localeCompare(a.created_at || ""));
  const dogs = all.filter((i) => isPup(i.id)).slice(0, PUPS), rest = all.filter((i) => !dogs.includes(i)).slice(0, n - dogs.length);
  const out = [...rest]; // the dogs spread through the tree, not bunched together
  dogs.forEach((d, k) => out.splice(Math.min(out.length, Math.round((k + 0.5) * (n / Math.max(1, dogs.length)))), 0, d));
  return out.slice(0, n);
}

/** What hangs on the tree: the giver's own ornament photos, spread through it, then the most-loved photos fill the rest. */
function ornamentPhotos(g) {
  const n = ORNAMENTS.length, own = (g.photos || []).slice(0, n).map((path) => ({ path }));
  const out = lovedPhotos(n - own.length);
  own.forEach((p, k) => out.splice(Math.min(out.length, Math.round(k * (n / own.length))), 0, p));
  return out.slice(0, n);
}

/** On opening the app (after the passcode) on or after its day: a gift given to you plays once by itself on this phone. */
export function giftOnOpen() {
  const g = watchable().find((x) => !mine(x) && !seen(x));
  if (!g) return false;
  if (document.body.classList.contains("locked")) { // the passcode's up: play once it's opened
    const watch = new MutationObserver(() => {
      if (document.body.classList.contains("locked")) return;
      watch.disconnect();
      giftOnOpen();
    });
    watch.observe(document.body, { attributes: true, attributeFilter: ["class"] });
    return true;
  }
  saveLocal(SEEN_KEY(g.id), "1");
  playGift(g);
  return true;
}
function seen(g) {
  try { return !!localStorage.getItem(SEEN_KEY(g.id)); } catch { return true; } // storage off: don't replay on every open; the card's there
}

/** The bottom of Memories: "Our gifts", a card for each gift, to watch it again (for good). */
export function giftCards() {
  const list = watchable();
  if (!list.length) return "";
  return html`<section class="review-cards gifts-row"><div class="day-title">Our gifts</div>${list.map((g) => html`<button class="card xm-card" data-action="play-gift" data-id="${g.id}"><span
    class="xm-card-gift">${emojiArt("🎁")}</span><span class="xm-card-words"><b>${esc(heading(g))}</b><span
    class="muted">${mine(g) ? "Your gift · watch it again" : "Watch it again"}</span></span><span
    class="chev">${icon("chev", "›")}</span></button>`).joinHtml("")}</section>`;
}

const heading = (g) => (g.title || "").trim() || "Merry Christmas";
const message = (g) => (g.body || "").trim();

let root = null;
// While a gift (#xmas) is on screen nothing else pops up over or under it: a countdown's party, new photos, drawings.
export function closeChristmas() {
  if (!root) return;
  removeEventListener("resize", root.fit);
  root.remove();
  root = null;
  if (!document.querySelector("#overlay.open, .editor, #review")) document.body.classList.remove("no-scroll");
  document.dispatchEvent(new Event("daily-us-gift-closed")); // what waited for it comes now (main.js)
}

/** Plays it: present → unwrap → tree with ornaments → presents under it → the message → Today. */
export function playGift(s) {
  if (!s?.path) return;
  closeChristmas();
  const pics = ornamentPhotos(s);
  const pct = (v) => `${v}%`;
  root = document.createElement("div");
  root.id = "xmas";
  root.className = "xm-wrapped";
  root.innerHTML = html`
    <div class="xm-snow" aria-hidden="true">${Array.from({ length: 30 }, (_, i) => html`<i
      style="left:${(i * 37) % 100}%;animation-delay:${(i % 10) * 0.7}s;animation-duration:${6 + (i % 5)}s"></i>`).joinHtml("")}</div>
    <button class="xm-gift" data-xm="unwrap" aria-label="Open your present">
      <img class="xm-box" src="art/gift-box.webp" alt="">
      <img class="xm-lid" src="art/gift-lid.webp" alt="">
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
      <button class="btn primary" data-xm="done">Merry Christmas ${icon("hearts", "💞")}</button>
    </article></div>`;
  document.body.appendChild(root);
  document.body.classList.add("no-scroll");
  hydrateImages(root);
  // the presents under the tree shake the picture itself: each one shows its own piece of it
  const tree = root.querySelector(".xm-tree");
  const frame = root.querySelector(".xm-frame"), box = root.querySelector(".xm-pic");
  const fit = () => { // the picture at its own shape, filling the screen; ornaments and presents sit on it in %
    if (!root || !tree.naturalWidth) return;
    const k = Math.max(frame.clientWidth / tree.naturalWidth, frame.clientHeight / tree.naturalHeight);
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

// ---------- setting one up (…/#gift) ----------
const nextChristmas = () => { const t = today(), y = Number(t.slice(0, 4)); return t <= `${y}-12-25` ? `${y}-12-25` : `${y + 1}-12-25`; };
/** The setup page: your gift's day, heading, message and picture; Preview plays it as they'll see it. */
export function openGiftSetup() {
  const g = state.gifts.find(mine);
  openOverlay(html`<div class="sheet-head"><button class="link" data-action="close-overlay">Cancel</button><b>${emojiArt("🎁")} Your gift</b><span></span></div>
    <form class="form sheet-scroll gift-form" data-gift-form data-id="${g ? g.id : ""}">
      <p class="muted">Only you can see this. It reaches ${esc(partnerName())}'s phone on its day, and plays when they open the app.</p>
      <label>Day<input name="day" type="date" required value="${esc(g?.day || nextChristmas())}"></label>
      <label>Heading<input name="title" maxlength="120" placeholder="Merry Christmas" value="${esc(g?.title || "")}"></label>
      <label>Your message<textarea name="body" rows="7" maxlength="4000" placeholder="What you want to say…">${esc(g?.body || "")}</textarea></label>
      <label class="btn cd-secret-pick">${icon("camera", "📷")} <span data-gift-pic-label>${g?.path ? "Change the picture" : "Add the picture"}</span><input
        class="file" name="picture" data-gift-pic type="file" accept="image/*"></label>
      ${g?.path ? html`<img class="cd-secret-img" alt="" data-path="${esc(g.path)}">` : ""}
      <label class="btn cd-secret-pick">${icon("camera", "📷")} <span data-gift-pic-label>${g?.photos?.length
        ? `Change the ornament photos (${g.photos.length})` : "Add ornament photos"}</span><input
        class="file" name="photos" data-gift-pic data-gift-photos type="file" accept="image/*" multiple></label>
      <p class="muted">Up to ${ORNAMENTS.length}. They hang on the tree first; your most-loved photos fill the rest.</p>
      ${g?.photos?.length ? html`<div class="gift-thumbs">${g.photos.map((p) => html`<img alt="" data-path="${esc(p)}">`).joinHtml("")}</div>` : ""}
      <button class="btn primary" type="submit">${g ? "Save" : "Set the gift"}</button>
      ${g?.path ? html`<button class="btn" type="button" data-action="play-gift" data-id="${g.id}">Preview</button>` : ""}
      ${g ? html`<button class="link danger" type="button" data-action="delete-gift" data-id="${g.id}">Take it back</button>` : ""}
    </form>`);
  hydrateImages(document.querySelector("#overlay"));
}
/** The setup form sent. */
export async function saveGift(form) {
  const btn = form.querySelector("[type=submit]"), data = Object.fromEntries(new FormData(form)), old = state.gifts.find(mine);
  btn.disabled = true;
  try {
    let path = old?.path || null;
    if (data.picture && data.picture.size) { toast("Wrapping your picture…", 60000); path = await api.uploadGiftPhoto(await preparePhoto(data.picture)); }
    if (!path) { toast("Add the picture first."); return; }
    let photos = old?.photos || [];
    const picked = [...(form.querySelector("[data-gift-photos]")?.files || [])].slice(0, ORNAMENTS.length);
    if (picked.length) {
      toast("Wrapping your photos…", 60000);
      photos = [];
      for (const f of picked) photos.push(await api.uploadGiftPhoto(await preparePhoto(f)));
    }
    const row = await api.saveGift({ id: old?.id || crypto.randomUUID(), day: data.day, title: data.title.trim() || null,
      body: data.body.trim() || null, path, photos });
    if (old) updateRow(old, row); else addRow("gifts", row);
    toast("Your gift is set ✓");
    openGiftSetup();
  } catch (e) { toast(friendlyError(e)); } finally { btn.disabled = false; }
}
export function giftPicPicked(input) {
  const label = input.closest("label")?.querySelector("[data-gift-pic-label]"), n = input.files?.length || 0;
  if (label && n) label.textContent = input.multiple ? `${Math.min(n, ORNAMENTS.length)} ornament photo${n > 1 ? "s" : ""} added ✓` : "Picture added ✓";
}

export const actions = {
  "play-gift": (b) => {
    const g = state.gifts.find((x) => x.id === b.dataset.id);
    if (g) playGift(g);
  },
  "delete-gift": async (b) => {
    if (!confirm("Take the gift back? It won't be given.")) return;
    try { await api.deleteGift(b.dataset.id); keepRows("gifts", (g) => g.id !== b.dataset.id); closeOverlay(); toast("Taken back."); }
    catch (e) { toast(friendlyError(e)); }
  }
};
