// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Reactions, comments and voice reactions on photos.
import { openRecorder } from "../features/recorder.js";
import { api, state } from "./state.js";
import { esc, findItem, friendlyError, kindOf, nameOf, refreshOpenViews, toast } from "./helpers.js";
import { refresh } from "./data.js";
import { voiceAvailable } from "./voice.js";
import { emojiArt, icon, look, reactArt } from "../features/look.js";
import { mountCover } from "../features/cover.js";
import { html } from "../features/html.js";
import { addRow, keepRows, setKey } from "./store.js";
import { logFailure } from "./errors.js";
import { waitingMark } from "./offline-ui.js";

// ---------- reactions, comments, voice reactions ----------
export const QUICK = ["❤️", "😍", "🥰", "😘", "😂", "🤣", "🥹", "😭", "😮", "😢", "🔥", "👏", "🙌", "💯", "💕"];
export const reactionsFor = (id) => state.reactions.filter((r) => r.item_id === id);

// Hidden comments: blurred until tapped, like a blurred photo. Hidden again when the app is put away.
export const commentsOpen = new Set();
const hiding = new Set(); // comment boxes with Hide switched on, by photo
// Each one that shows up gets its steam (whatever drew it: the viewer, a love note, a drawing).
new MutationObserver(() => document.querySelectorAll(".c-steam:not(.mounted)").forEach((el) => {
  el.classList.add("mounted");
  mountCover(el, "steam", () => { commentsOpen.add(el.dataset.rid); refreshOpenViews(); });
})).observe(document.body, { childList: true, subtree: true });
export const toggleCommentHide = (id) => { hiding.has(id) ? hiding.delete(id) : hiding.add(id); };

export function reactionSummary(item) {
  if (!item) return "";
  const rs = reactionsFor(item.id);
  if (!rs.length) return "";
  const emojis = [...new Set(rs.filter((r) => r.emoji).map((r) => r.emoji))].slice(0, 4).joinHtml("");
  const talk = rs.filter((r) => r.comment || r.audio_path).length;
  return html`<span class="react-sum">${esc(emojis)}${talk ? ` 💬 ${talk}` : ""}</span>`;
}

/** Who reacted with what, as the reaction art, e.g. "Sam ❤️😍" (the photo viewer shows it above the photo's line). */
export function whoReacted(item) {
  if (!item) return "";
  const by = new Map();
  for (const r of reactionsFor(item.id)) if (r.emoji) by.set(r.user_id, [...(by.get(r.user_id) || []), r.emoji]);
  if (!by.size) return "";
  // each in the style its sender picked
  const art = (e, uid) => (QUICK.includes(e) ? reactArt(e, uid === state.userId ? null : state.reactLooks?.[uid] || null) : emojiArt(e));
  return html`<div class="who-reacted">${[...by].map(([uid, es]) => html`<span><b>${esc(nameOf(uid))}</b> ${es.map((e) => art(e, uid)).joinHtml("")}</span>`).joinHtml("")}</div>`;
}

/** Saves which reaction style you picked on your account, so your reactions show in it on your partner's phone. */
export function shareReactLook() {
  if (!state.reactLooks || !state.userId) return;
  const v = look("reacts");
  if (state.reactLooks[state.userId] === v) return;
  setKey("reactLooks", state.userId, v);
  api.setReactLook(v).catch((e) => { logFailure("reactions: save look")(e); setKey("reactLooks", state.userId, undefined); }); // tried again next time
}

export function reactionsPanel(item, { voice = true, counts: showCounts = true } = {}) {
  const kind = kindOf(item);
  const rs = reactionsFor(item.id);
  const counts = {};
  for (const r of rs) if (r.emoji) counts[r.emoji] = (counts[r.emoji] || 0) + 1;
  const mine = new Set(rs.filter((r) => r.emoji && r.user_id === state.userId).map((r) => r.emoji));
  const extra = Object.keys(counts).filter((e) => !QUICK.includes(e));
  const talk = rs.filter((r) => r.comment || r.audio_path);
  const attrs = html`data-id="${item.id}" data-kind="${kind}"`;
  return html`<div class="reactions">
    <div class="react-row">
      ${voice && voiceAvailable()
        ? html`<button class="react-btn" data-action="react-voice"
          ${attrs} aria-label="Voice reaction">${icon("mic", "🎙️")}</button>`
        : ""}
      ${[...QUICK, ...extra].map((e) => html`<button class="react-btn ${mine.has(e) ? "on" : ""}"
          data-action="react" ${attrs} data-emoji="${esc(e)}">${QUICK.includes(e) ? reactArt(e) : emojiArt(e)}${
            showCounts && counts[e] ? html`<small>${counts[e]}</small>` : ""}</button>`).joinHtml("")}
    </div>
    ${talk.length ? html`<div class="comments">${talk.map((r) => html`
      <div class="comment"><b>${esc(nameOf(r.user_id))}</b>
        ${r.comment
          ? (r.blur && !commentsOpen.has(r.id)
          ? html`<span class="c-steam" data-rid="${r.id}" data-art="art/steam-love.webp"><span
            class="c-words">${esc(r.comment)}</span><canvas class="steam-glass"
            tabindex="0" role="button" aria-label="Hidden comment. Wipe the steam off to see it"></canvas></span>`
          : html`<span>${esc(r.comment)}</span>`)
          : ""}${waitingMark(r)}
        ${r.audio_path
          ? html`<button class="btn small voice-play" data-action="play-voice"
            data-path="${esc(r.audio_path)}">${icon("play", "▶")} ${icon("mic", "🎙️")} Voice note</button>`
          : ""}
        ${r.user_id === state.userId
          ? html`<button class="c-del" data-action="unreact"
            data-rid="${r.id}" aria-label="Delete">${icon("close", "✕")}</button>`
          : ""}
      </div>`).joinHtml("")}</div>` : ""}
    <form class="comment-form${hiding.has(item.id) ? " hiding" : ""}" data-comment-form ${attrs}>
      <button type="button" class="c-hide" data-action="comment-hide"
          data-id="${item.id}" aria-pressed="${hiding.has(item.id)}"
          aria-label="Hide it until tapped">${icon("lock", "🔒")}</button>
      <input name="c" maxlength="500" placeholder="${hiding.has(item.id) ? "Hidden comment…" : "Add a comment…"}" autocomplete="off">
      <button class="btn small" type="submit">Send</button>
    </form>
  </div>`;
}

const reacting = new Set(); // a second tap while the first is still saving would add it twice
export async function toggleReaction(id, kind, emoji) {
  const key = `${id} ${emoji}`;
  if (reacting.has(key)) return;
  reacting.add(key);
  try { await toggleReactionNow(id, kind, emoji); } finally { reacting.delete(key); }
}
async function toggleReactionNow(id, kind, emoji) {
  const existing = state.reactions.find((r) => r.item_id === id && r.user_id === state.userId && r.emoji === emoji);
  try {
    if (existing) {
      keepRows("reactions", (r) => r.id !== existing.id);
      refreshOpenViews();
      await api.remove("reactions", existing);
    } else {
      const item = findItem(id, kind);
      if (!item) return;
      const r = await api.addReaction({ item, emoji });
      addRow("reactions", r);
      refreshOpenViews();
    }
  } catch (e) { toast(friendlyError(e)); await refresh(); }
}

export async function addComment(id, kind, text) {
  const item = findItem(id, kind);
  if (!item || !text) return;
  const r = await api.addReaction({ item, comment: text, blur: hiding.has(id) })
    .catch((e) => { throw /blur/.test(e?.message || "") ? new Error("Run the comment hide SQL first.") : e; });
  addRow("reactions", r);
  hiding.delete(id); // the 🔒 is for one comment: the next one starts unhidden
  refreshOpenViews();
}

export async function voiceReaction(id, kind) {
  const item = findItem(id, kind);
  if (!item) return;
  const rec = await openRecorder(null);
  if (!rec || rec === "remove") return;
  toast("Sending…", 30000);
  try {
    const r = await api.addReaction({ item, audio: rec });
    addRow("reactions", r);
    toast("Voice reaction sent 🎙️");
    refreshOpenViews();
  } catch (e) { toast(`Couldn't send: ${friendlyError(e)}`, 5000); }
}

export async function removeReaction(rid) {
  const r = state.reactions.find((x) => x.id === rid);
  if (!r || !confirm("Delete this?")) return;
  keepRows("reactions", (x) => x.id !== rid);
  refreshOpenViews();
  try { await api.remove("reactions", r); } catch (e) { toast(friendlyError(e)); await refresh(); }
}

// ---------- taps (data-action) ----------
export const actions = {
  "react": (el) => { toggleReaction(el.dataset.id, el.dataset.kind, el.dataset.emoji); },
  "react-voice": (el) => { voiceReaction(el.dataset.id, el.dataset.kind); },
  "unreact": (el) => { removeReaction(el.dataset.rid); },
  "comment-hide": (el) => {
    toggleCommentHide(el.dataset.id);
    refreshOpenViews(); document.querySelector(`form[data-comment-form][data-id="${CSS.escape(el.dataset.id)}"] input`)?.focus({ preventScroll: true });
  },
};
