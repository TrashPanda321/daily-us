// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Open-when letters: sealed letters for each other ("Open when you miss me").
// The one it's for opens it once, whenever the moment comes; the writer sees when it was opened.
import { api, state } from "./state.js";
import { esc, friendlyError, partner, partnerName, toast } from "./helpers.js";
import { openOverlay } from "./compose.js";
import { icon } from "../features/look.js";
import { html } from "../features/html.js";
import { addRow, keepRows, updateRow } from "./store.js";
import { setHTML } from "./patch.js";

const IDEAS = [
  "you miss me", "you can't sleep", "you're sad", "you need a laugh", "we just had a fight", "you're proud of yourself",
  "you're stressed", "you need a hug",
  // Dec 25: more (8 show at a time, the ones you haven't written yet first; "More ideas" shows the next 8)
  "it's our anniversary", "you wake up before me", "you're having a bad day", "you need a reminder of how loved you are",
  "it's raining", "you can't stop thinking about me", "you're far from home", "you're about to fall asleep", "you want to smile",
  "you're nervous", "it's your birthday", "you feel lonely", "you're happy", "you need motivation", "it's a snow day",
  "you're on a trip", "you just woke up", "you're thinking about our future", "you want to remember how we met",
  "you're sick", "you did something brave", "it's been a long week", "you need to hear I'm proud of you", "you're celebrating",
  "you miss my voice",
];
const SHOWN = 8;
let ideaAt = 0;
/** 8 ideas: the ones you haven't written yet first, starting where "More ideas" left off. */
function ideaChips() {
  const used = new Set(fromMe().map((l) => l.label.toLowerCase()));
  const list = [...IDEAS.filter((t) => !used.has(t)), ...IDEAS.filter((t) => used.has(t))];
  const at = ideaAt % list.length;
  return html`${[...list.slice(at), ...list.slice(0, at)].slice(0, SHOWN).map((t) => html`<button class="lt-chip"
    data-action="letter-idea" data-v="${esc(t)}">${esc(t)}</button>`).joinHtml("")}<button class="lt-chip lt-more"
    data-action="letter-ideas-more">More ideas</button>`;
}
/** The next 8, in place (what you've typed stays). */
function moreIdeas() {
  ideaAt += SHOWN;
  const box = document.querySelector("#overlay .lt-ideas");
  if (box) setHTML(box, ideaChips());
}
const forMe = () => state.letters.filter((l) => l.to_user === state.userId);
const fromMe = () => state.letters.filter((l) => l.from_user === state.userId);
const when = (l) => html`Open when ${esc(l.label)}`;
const opened = (l) => new Date(l.opened_at).toLocaleDateString(undefined, { month: "short", day: "numeric" });

/** The line in the love notes menu. */
export function lettersMenuItem() {
  if (!partner()) return "";
  return html`<button class="add-item" data-action="open-when">${icon("letter", "💌")} Open when…</button>`; // no count: they're opened when the time comes, not nagged about
}

const head = (title, back = false) => html`<div class="sheet-head">
  ${back ? html`<button class="link" data-action="open-when">${icon("back", "‹")} Back</button>` : html`<span></span>`}<b>${title}</b>
  <button class="link strong" data-action="close-overlay">Done</button></div>`;

/** The list: sealed ones for you, and the ones you wrote. */
export function showLetters() {
  const mine = forMe().sort((a, b) => (!a.opened_at === !b.opened_at ? b.created_at.localeCompare(a.created_at) : a.opened_at ? 1 : -1));
  const wrote = fromMe().sort((a, b) => b.created_at.localeCompare(a.created_at));
  openOverlay(html`${head("Open when…")}
    <div class="letters">
      <h3>For you</h3>
      ${mine.length ? html`<div class="lt-envs">${mine.map((l) => html`<button
          class="lt-env ${l.opened_at ? "opened" : ""}" data-action="${l.opened_at ? "letter-read" : "letter-ask"}"
          data-id="${l.id}">
        <span class="lt-seal">${l.opened_at ? icon("letter", "💌") : icon("lock", "🔒")}</span><b>${when(l)}</b>
        <small>${l.opened_at ? `Opened ${opened(l)}` : html`From ${esc(partnerName())} · sealed`}</small></button>`).joinHtml("")}</div>`
        : html`<p class="muted">Nothing yet. When ${esc(partnerName())} writes you one, it waits here, sealed.</p>`}
      <h3>You wrote</h3>
      ${wrote.length ? html`<div class="lt-sent">${wrote.map((l) => html`<div class="lt-row"><div><b>${when(l)}</b>
        <small>${l.opened_at ? html`${esc(partnerName())} opened it ${opened(l)} 💗` : "Sealed"}</small></div>
        <span>${l.opened_at
          ? html`<button class="link small" data-action="letter-read" data-id="${l.id}">Read</button>`
          : html`<button class="link small" data-action="letter-write"
            data-id="${l.id}">Edit</button>`}
        <button class="link small" data-action="letter-delete" data-id="${l.id}">Delete</button></span></div>`).joinHtml("")}</div>`
        : html`<p class="muted">You haven't written any yet.</p>`}
      <button class="btn primary lt-new" data-action="letter-write">${icon("pencil", "✏️")} Write a letter for ${esc(partnerName())}</button>
    </div>`);
}

/** Write a new letter, or change one that's still sealed. */
export function writeLetter(id = null) {
  const l = id ? state.letters.find((x) => x.id === id) : null;
  openOverlay(html`${head(l ? "Change your letter" : "A letter for later", true)}
    <div class="letters lt-form" data-id="${l ? l.id : ""}">
      <label class="lt-label"><span>Open when</span><input data-letter-label maxlength="70" placeholder="you miss me" value="${esc(l?.label || "")}"></label>
      <div class="lt-ideas">${ideaChips()}</div>
      <textarea data-letter-body rows="9" maxlength="4000" placeholder="Write it for that moment…">${esc(l?.body || "")}</textarea>
      <p class="muted small">${esc(partnerName())} sees only "Open when …" until they open it. It opens once.</p>
      <button class="btn primary" data-action="letter-save">${icon("lock", "🔒")} ${l ? "Save" : "Seal it"}</button>
    </div>`);
}

export async function saveLetter(btn) {
  const form = document.querySelector(".lt-form");
  const label = form.querySelector("[data-letter-label]").value.trim().replace(/^open when\s+/i, "");
  const body = form.querySelector("[data-letter-body]").value.trim();
  if (!label) { toast("Say when it should be opened"); return; }
  if (!body) { toast("Write the letter first"); return; }
  const id = form.dataset.id;
  btn.disabled = true;
  try {
    if (id) {
      await api.editLetter(id, { label, body });
      updateRow(state.letters.find((x) => x.id === id) || {}, { label, body });
    } else {
      const row = { id: crypto.randomUUID(), to_user: partner().user_id, label, body };
      await api.writeLetter(row);
      addRow("letters", { ...row, from_user: state.userId, opened_at: null, created_at: new Date().toISOString() });
    }
    toast(id ? "Saved 💌" : `Sealed for ${partnerName()} 💌`);
    showLetters();
  } catch (e) {
    btn.disabled = false; // what you wrote stays in the box
    toast(friendlyError(e));
  }
}

export async function deleteLetter(id) {
  if (!confirm("Delete this letter?")) return;
  try {
    await api.deleteLetter(id);
    keepRows("letters", (x) => x.id !== id);
    showLetters();
  } catch (e) { toast(friendlyError(e)); }
}

/** Tapping a sealed one asks first: it only opens once. */
export function askLetter(id) {
  const l = state.letters.find((x) => x.id === id);
  if (!l) return;
  openOverlay(html`${head("Open when…", true)}
    <div class="letters lt-ask"><div class="lt-big">${icon("letter", "💌")}</div>
      <h2>${when(l)}</h2><p class="muted">From ${esc(partnerName())}. Is it time?</p>
      <div class="row-btns"><button class="btn" data-action="open-when">Not yet</button>
        <button class="btn primary" data-action="letter-open" data-id="${l.id}">Open it</button></div></div>`);
}

export async function openLetter(id, btn) {
  const l = state.letters.find((x) => x.id === id);
  if (!l) return;
  btn.disabled = true;
  try {
    updateRow(l, { body: await api.openLetter(id), opened_at: l.opened_at || new Date().toISOString() });
    readLetter(id);
  } catch (e) { btn.disabled = false; toast(friendlyError(e)); }
}

export function readLetter(id) {
  const l = state.letters.find((x) => x.id === id);
  if (!l) return;
  const from = l.from_user === state.userId ? "You" : partnerName();
  openOverlay(html`${head("Open when…", true)}
    <article class="letters lt-paper"><h2>${when(l)}</h2>
      <p class="lt-body">${esc(l.body || "")}</p>
      <div class="lt-sign">— ${esc(from)}${l.opened_at ? ` · opened ${opened(l)}` : ""}</div></article>`);
}

export function pickIdea(v) {
  const input = document.querySelector("[data-letter-label]");
  if (input) { input.value = v; input.focus(); }
}

// ---------- taps (data-action) ----------
export const actions = {
  "open-when": () => { showLetters(); },
  "letter-write": (el) => { writeLetter(el.dataset.id || null); },
  "letter-idea": (el) => { pickIdea(el.dataset.v); },
  "letter-ideas-more": () => { moreIdeas(); },
  "letter-save": (el) => { saveLetter(el); },
  "letter-delete": (el) => { deleteLetter(el.dataset.id); },
  "letter-ask": (el) => { askLetter(el.dataset.id); },
  "letter-open": (el) => { openLetter(el.dataset.id, el); },
  "letter-read": (el) => { readLetter(el.dataset.id); },
};
