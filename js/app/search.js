// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Search (the 🔍 by the Memories title): find a day by what you remember. Looks through captions,
// "What we did" notes, places, moods, reactions, dates, love notes, trips, the pups' moments and the
// bucket list, all already on the phone. An emoji typed from the keyboard finds the painted one, and
// any heart finds any heart. Today's photo from your partner stays hidden until you've posted,
// and blurred or puzzle photos stay covered in the results.
import { moodsOf } from "./checkin.js";
import { $overlay, state } from "./state.js";
import { dayTitle, entries, esc, isHidden, partner, partnerName } from "./helpers.js";
import { openOverlay } from "./compose.js";
import { emojiArt, icon } from "../features/look.js";
import { townText } from "../features/places.js";
import { noteHistory } from "./notes.js";
import { isDrawing } from "../features/draw.js";
import { hydrateImages } from "./media.js";
import { html, joinHtml, raw } from "../features/html.js";
import { setScreen } from "./store.js";
import { setHTML } from "./patch.js";

// Words for the moods, so "tired" finds 😴.
const MOOD_WORDS = {
  "😊": "happy good", "🥰": "loved love in love", "😂": "funny laughing lol", "🤩": "excited amazing", "😌": "calm relaxed peaceful",
  "😴": "tired sleepy sleep", "🥲": "emotional bittersweet", "😤": "mad annoyed frustrated", "🤒": "sick ill", "🥳": "party celebrating celebrate",
  "😎": "cool chill", "🤯": "stressed overwhelmed mind blown",
};

// Phone keyboards add an invisible style mark (U+FE0F) and skin tones to some emoji; the app's art doesn't care.
const EMOJI_RE = /\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier}|\u200D\p{Extended_Pictographic})*/gu;
const bare = (e) => e.replace(/\uFE0F|\p{Emoji_Modifier}/gu, "");
const HEARTS = new Set([..."❤💙💞💗💖💕💘💝💚🧡💜🖤🤍🤎💛❣💓💟♥🩷🩵🩶"]);
const isHeart = (e) => HEARTS.has(bare(e));
// Each emoji also gets "heart" when it's a heart, so ❤️ (or the word) finds every kind.
const norm = (s) => String(s || "").replace(EMOJI_RE, (e) => ` ${bare(e)}${isHeart(e) ? " heart" : ""} `)
  .toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
// What a typed word looks for: any heart looks for "heart".
const want = (w) => (isHeart(w) ? "heart" : w);
const LIMIT = 40; // results shown

/** Everything that can be found, built when the sheet opens. */
function index() {
  const rows = [];
  const pName = partnerName();
  const dayInfo = new Map(); // day -> { words, snippets: [] }
  const add = (day, text, show) => {
    if (!day || !text) return;
    const d = dayInfo.get(day) || { words: "", snippets: [] };
    d.words += ` ${text}`;
    if (show) d.snippets.push(show);
    dayInfo.set(day, d);
  };
  for (const p of [...state.photos, ...state.extras]) {
    if (isHidden(p)) continue; // your partner's today, before you've posted
    const who = p.user_id === state.userId ? "You" : pName;
    if (p.caption) add(p.day, p.caption, { text: `${who}: ${p.caption}` });
    if (p.place?.name) { const town = townText(p.place); add(p.day, `${town} ${p.place.name}`, { pre: icon("pin", "📍"), text: town }); }
    add(p.day, " ", null); // every day with a photo can be found by its date
    const reacts = [...new Set(state.reactions.filter((r) => r.item_id === p.id && r.emoji).map((r) => r.emoji))];
    if (reacts.length) add(p.day, reacts.join(" "), { art: reacts, text: p.user_id === state.userId ? "Reactions on your photo" : `Reactions on the photo from ${pName}` });
  }
  for (const uid of [state.userId, partner()?.user_id].filter(Boolean)) {
    for (const m of moodsOf(uid)) add(m.day, `${m.mood} ${MOOD_WORDS[m.mood] || ""}`, null);
  }
  for (const n of state.dayNotes || []) if (n.body) add(n.day, n.body, { text: `What we did: ${n.body}` });
  for (const [day, d] of dayInfo) {
    const [y, m] = day.split("-");
    const month = new Date(Number(y), Number(m) - 1, 1).toLocaleDateString(undefined, { month: "long" });
    rows.push({ kind: "day", day, words: norm(`${d.words} ${dayTitle(day)} ${month} ${y} ${day}`), snippets: d.snippets });
  }
  for (const n of noteHistory()) {
    if (isDrawing(n.drawing) || !n.body) continue;
    rows.push({
      kind: "note",
      id: n.id,
      day: (n.created_at || "").slice(0, 10),
      words: norm(n.body),
      text: n.body,
      from: n.from_user === state.userId ? "You" : pName
    });
  }
  for (const t of state.trips || []) rows.push({
    kind: "trip",
    id: t.id,
    day: t.start_day,
    words: norm(`${t.name} ${t.emoji || ""}`),
    text: `${t.emoji || ""} ${t.name}`
  });
  for (const m of state.pupMoments || []) if (m.body) rows.push({ kind: "pup", day: m.day, words: norm(`${m.body} pups dog`), text: m.body });
  for (const b of state.bucket || []) rows.push({
    kind: "bucket",
    day: b.done_on || "",
    words: norm(`${b.title} ${b.emoji || ""}`),
    text: `${b.emoji || ""} ${b.title}${b.done_on ? " ✓" : ""}`
  });
  return rows.sort((a, b) => (b.day || "").localeCompare(a.day || ""));
}

let rows = [];

/** Open the search sheet. */
export function openSearch() {
  rows = index();
  setScreen({ openDayKey: null }); // a love note opened from here doesn't go back to an old day page
  openOverlay(html`<div class="sheet-head"><span></span><b>Search</b><button class="link strong" data-action="close-overlay">Done</button></div>
    <label class="search-box">${emojiArt("🔍")}<input id="search-q"
        type="search" placeholder="A word, a place, a month…"
        autocomplete="off" enterkeyhint="search" data-search></label>
    <div class="sheet-scroll search-results"><p class="muted search-hint">Captions, “What we did”, places, moods, love notes, trips and more.</p></div>`);
  setTimeout(() => document.getElementById("search-q")?.focus(), 50);
}

/** Show what matches what's typed so far. */
export function runSearch(q) {
  const box = $overlay.querySelector(".search-results");
  if (!box) return;
  const words = norm(q).split(/\s+/).filter(Boolean).map(want);
  const hit = (e) => words.includes(bare(e)) || (isHeart(e) && words.includes("heart"));
  if (!words.length) { setHTML(box, html`<p class="muted search-hint">Captions, “What we did”, places, moods, love notes, trips and more.</p>`); return; }
  const hits = rows.filter((r) => words.every((w) => r.words.includes(w)));
  const markText = (text) => { let s = esc(text);
    for (const w of words) s = raw(s.replace(new RegExp(`(${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "gi"), "<mark>$1</mark>"));
    return s; }; // s is escaped text: only <mark> is added
  // Emoji show as the painted art, marked when they're what was looked for.
  const art = (e) => (hit(e) ? html`<mark>${emojiArt(e)}</mark>` : emojiArt(e));
  const mark = (text) => joinHtml(text.split(new RegExp(`(${EMOJI_RE.source})`, "u")).map((part, i) => (i % 2 ? art(part) : markText(part))), "");
  const short = (t) => (t.length > 110 ? `${t.slice(0, 110)}…` : t);
  setHTML(box, hits.length ? html`${hits.slice(0, LIMIT).map((r) => {
    if (r.kind === "day") {
      const { mine, theirs } = entries(r.day);
      const pics = [mine, theirs].filter((p) => p && !isHidden(p));
      const lines = r.snippets.filter((s) => words.some((w) => norm(s.art ? s.art.join(" ") : s.text).includes(w))).slice(0, 2);
      return html`<button class="search-hit" data-action="open-day" data-day="${r.day}">
        <span class="sh-pics">${pics.map((p) => html`<span class="sh-pic"><img alt="" data-path="${esc(p.path)}"></span>`).joinHtml("")}</span>
        <span class="sh-text"><b>${esc(dayTitle(r.day))}</b>${lines.map((l) => {
          const pre = l.pre ? `${l.pre} ` : "", artPics = l.art ? html` ${joinHtml(l.art.map(art), "")}` : "";
          return html`<small>${pre}${mark(short(l.text))}${artPics}</small>`;
        }).joinHtml("")}</span></button>`;
    }
    const label = {
      note: html`${icon("letter", "💌")} Love note from ${esc(r.from)}`,
      trip: html`${icon("suitcase", "🧳")} Trip`,
      pup: html`${emojiArt("🐶")} Pups`,
      bucket: html`${emojiArt("🪣")} Bucket list`
    }[r.kind];
    const action = {
      note: html`data-action="open-note" data-id="${r.id}"`,
      trip: html`data-action="open-trip" data-id="${r.id}"`,
      pup: html`data-action="search-pups"`,
      bucket: html`data-action="bucket"`
    }[r.kind];
    return html`<button class="search-hit" ${action}><span class="sh-text"><b>${label}</b><small>${mark(short(r.text))}</small></span></button>`;
  }).joinHtml("")}${hits.length > LIMIT ? html`<p class="muted small search-hint">${hits.length - LIMIT} more: add another word</p>` : ""}`
    : html`<p class="muted search-hint">Nothing found for “${esc(q.trim())}”.</p>`);
  hydrateImages(box); // blurred ones stay covered
}
