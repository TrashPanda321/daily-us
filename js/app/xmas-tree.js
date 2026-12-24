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
// KEEPSAKES: frames with a photo painted in. The picture file may carry those photos whole, as a column of squares to the
// right of the tree (top to bottom in this order), so tapping the frame shows the photo big; the app never holds them.
const ORNAMENTS = [[56.8, 28.6], [49.9, 39], [31.5, 42.2], [68.6, 51.5], [28.1, 54.4], [36.6, 61.1], [69.9, 63.2]];
const KEEPSAKES = [[39.3, 30.9], [64.3, 37.3], [44.4, 55.4], [55.8, 65.8]];
const TREE_SHAPE = 1536 / 2752; // the tree's own width / height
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

/** Memories: a card for each gift, to watch it again (for good). */
export function giftCards() {
  const list = watchable();
  if (!list.length) return "";
  return html`<section class="review-cards">${list.map((g) => html`<button class="card xm-card" data-action="play-gift" data-id="${g.id}"><span
    class="xm-card-gift">${emojiArt("🎁")}</span><span class="xm-card-words"><b>${esc(heading(g))}</b><span
    class="muted">${mine(g) ? "Your gift · watch it again" : "Watch it again"}</span></span><span
    class="chev">${icon("chev", "›")}</span></button>`).joinHtml("")}</section>`;
}

const heading = (g) => (g.title || "").trim() || "Merry Christmas";
const message = (g) => (g.body || "").trim();

let root = null;
export function closeChristmas() {
  if (!root) return;
  removeEventListener("resize", root.fit);
  root.remove();
  root = null;
  if (!document.querySelector("#overlay.open, .editor, #review")) document.body.classList.remove("no-scroll");
}

/** Plays it: present → unwrap → tree with ornaments → presents under it → the message → Today. */
export function playGift(s) {
  if (!s?.path) return;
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
        ${KEEPSAKES.map(([x, y], n) => html`<button class="xm-orn xm-keep" data-xm="keep" data-n="${n}" aria-label="A photo" hidden
          style="left:${pct(x)};top:${pct(y)}"></button>`).joinHtml("")}
        ${PRESENTS.map(([l, t, w, h], n) => html`<button class="xm-present" data-xm="present" data-n="${n}" aria-label="A present"
          style="left:${pct(l)};top:${pct(t)};width:${pct(w)};height:${pct(h)}"></button>`).joinHtml("")}
      </div></div>
      <p class="xm-hint">Tap the presents under the tree</p>
    </div>
    <div class="xm-zoom" hidden><img alt=""><div class="xm-zoom-keep" hidden></div></div>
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
  let cut = { tw: 0, side: 0, nw: 0, nh: 0 };
  const fit = () => { // the tree at its own shape, filling the screen; ornaments and presents sit on it in %
    if (!root || !tree.naturalWidth) return;
    const nw = tree.naturalWidth, nh = tree.naturalHeight, tw0 = Math.round(nh * TREE_SHAPE);
    const extra = nw - tw0; // a column of exactly one square per keepsake beside the tree, or none
    const side = extra > 8 && Math.abs(extra * KEEPSAKES.length - nh) <= KEEPSAKES.length * 2 ? extra : 0;
    const tw = side ? tw0 : nw, kept = side ? KEEPSAKES.length : 0;
    cut = { tw, side, nw, nh };
    const k = Math.max(frame.clientWidth / tw, frame.clientHeight / nh), bw = tw * k, bh = nh * k;
    box.style.width = `${Math.round(bw)}px`;
    box.style.height = `${Math.round(bh)}px`;
    tree.style.width = `${Math.round(nw * k)}px`;
    tree.style.height = `${Math.round(bh)}px`;
    root.querySelectorAll(".xm-keep").forEach((b) => { b.hidden = Number(b.dataset.n) >= kept; });
    root.querySelectorAll(".xm-present").forEach((b) => { // each present shows its own piece of the picture
      const [l, t] = PRESENTS[Number(b.dataset.n)];
      b.style.backgroundSize = `${nw * k}px ${bh}px`;
      b.style.backgroundPosition = `${-l / 100 * bw}px ${-t / 100 * bh}px`;
    });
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
      z.querySelector("img").hidden = false;
      z.querySelector(".xm-zoom-keep").hidden = true;
      z.hidden = false;
    } else if (what === "keep" && cut.side) { // a painted-in photo: its whole square from beside the tree
      const z = root.querySelector(".xm-zoom"), sq = z.querySelector(".xm-zoom-keep");
      const S = Math.min(innerWidth, innerHeight) - 48, f = S / cut.side;
      Object.assign(sq.style, { width: `${S}px`, height: `${S}px`, backgroundSize: `${cut.nw * f}px ${cut.nh * f}px`,
        backgroundPosition: `${-cut.tw * f}px ${-Number(b.dataset.n) * S}px` });
      z.querySelector("img").hidden = true;
      sq.hidden = false;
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
    const row = await api.saveGift({ id: old?.id || crypto.randomUUID(), day: data.day, title: data.title.trim() || null, body: data.body.trim() || null, path });
    if (old) updateRow(old, row); else addRow("gifts", row);
    toast("Your gift is set ✓");
    openGiftSetup();
  } catch (e) { toast(friendlyError(e)); } finally { btn.disabled = false; }
}
export function giftPicPicked(input) {
  const label = input.closest("label")?.querySelector("[data-gift-pic-label]");
  if (label && input.files?.length) label.textContent = "Picture added ✓";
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
