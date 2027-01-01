// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Vanishing chat: messages disappear once they've been read.
import { api, state } from "./state.js";
import { esc, partner, partnerName } from "./helpers.js";
import { render } from "./views.js";
import { emojiArt, icon } from "../features/look.js";
import { html } from "../features/html.js";
import { saveLocal } from "../features/storage.js";
import { logFailure, logged } from "./errors.js";
import { addRow, keepRows, setScreen, updateRow } from "./store.js";
import { waitingMark } from "./offline-ui.js";

// ---------- vanishing chat ----------
// A message vanishes once the person it's for has read it and left the chat.
export const readThisVisit = new Set(); // messages to me that I read during this visit to the chat

export const unreadChat = () => state.messages.filter((m) => m.to_user === state.userId && !m.read_at).length;

export function visibleMessages() {
  return state.messages
    .filter((m) => !(m.to_user === state.userId && m.read_at && !readThisVisit.has(m.id))) // read before: already gone
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
}

export function viewChat() {
  const name = esc(partnerName());
  const list = visibleMessages();
  const lastMine = [...list].reverse().find((m) => m.from_user === state.userId);
  const time = (m) => esc(new Date(m.created_at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }));
  return html`<div class="chat-view">
    <header class="chat-head"><h1>${name} <span>${emojiArt("💞")}</span></h1><p>Messages vanish once they've been read ${icon("moon", "🌙")}</p></header>
    <div class="chat-list">${list.length ? list.map((m) => {
      const mine = m.from_user === state.userId;
      return html`<div class="bubble ${mine ? "mine" : "theirs"}"><span class="bubble-text">${esc(m.body)}</span>
        <span class="bubble-meta">${time(m)}${mine && waitingMark(m) ? html` · ${waitingMark(m)}`
          : mine && m.id === lastMine?.id ? html` · ${m.read_at ? html`Seen ${emojiArt("💞")}` : "Sent"}` : ""}</span></div>`;
    }).joinHtml("") : html`<div class="chat-empty"><div class="big-emoji">${icon("letter", "💌")}</div><p>Say
      something sweet to ${name}.<br>Once it's read, it disappears.</p></div>`}</div>
    <form class="chat-compose" data-chat-form>
      <input id="chat-input" name="m" maxlength="1000" placeholder="Message ${name}…" autocomplete="off" enterkeyhint="send" value="${esc(state.chatDraft)}">
      <button class="chat-send" type="submit" aria-label="Send">${icon("send", "➤")}</button>
    </form>
  </div>`;
}

/** Opening the chat: anything read on an earlier visit is gone for good. */
export function enterChat() {
  readThisVisit.clear();
  vanishReadMessages();
}

// Messages I've read that the server hasn't heard about yet. Kept on the phone, so a "read" that
// got lost (no signal, the app put to sleep mid-send) is sent again later instead of the message
// staying on the other phone forever.
export const READ_KEY = "daily-us-chat-read";
export const readPending = new Set((() => { try { return JSON.parse(localStorage.getItem(READ_KEY) || "[]"); } catch { return []; } })());
export const saveReadPending = () => { saveLocal(READ_KEY, JSON.stringify([...readPending])); };
export const sendingRead = new Map(); // id -> promise, so one message isn't sent twice at once

/** Tells the server a message to me was read. Resolves true once it's stamped there. */
export function sendRead(m) {
  if (sendingRead.has(m.id)) return sendingRead.get(m.id);
  const p = api.update("messages", m.id, { read_at: m.read_at || new Date().toISOString() })
    .then((row) => {
      if (!row?.read_at) return false;
      updateRow(m, { read_at: row.read_at });
      readPending.delete(m.id); saveReadPending();
      return true;
    })
    .catch(logged("chat: mark read", false))
    .finally(() => sendingRead.delete(m.id));
  sendingRead.set(m.id, p);
  return p;
}

/** After loading messages: re-send reads that didn't get through, and forget ones that are gone. */
export function syncChatReads() {
  for (const m of state.messages) {
    if (m.to_user !== state.userId || m.read_at || !readPending.has(m.id)) continue;
    updateRow(m, { read_at: new Date().toISOString() }); // already read on this phone: don't show it as new again
    sendRead(m);
  }
  let changed = false;
  for (const id of readPending) if (!state.messages.some((m) => m.id === id)) { readPending.delete(id); changed = true; }
  if (changed) saveReadPending();
  // read on an earlier visit but still here (its delete didn't get through): finish the job
  if (state.messages.some((m) => m.to_user === state.userId && m.read_at && !readThisVisit.has(m.id))) vanishReadMessages({ keepThisVisit: true });
}

/** Marks what's on screen as read, keeps the newest message in view. */
let lastShown = ""; // the newest message when Chat last scrolled to the bottom

export function afterChatRender(refocus, { opened = false } = {}) {
  const input = document.getElementById("chat-input");
  if (refocus && input) { input.focus(); input.setSelectionRange(input.value.length, input.value.length); }
  // Down to the newest only when Chat opens or a message arrives. Chat redraws whenever anything changes on
  // either phone, and on an iPhone a scroll under a finger cancels the tap (the tab bar stopped answering).
  const newest = state.messages.at(-1)?.id || "";
  if ((opened || newest !== lastShown) && window.scrollY + window.innerHeight < document.body.scrollHeight - 2) {
    window.scrollTo(0, document.body.scrollHeight);
  }
  lastShown = newest;
  if (document.visibilityState !== "visible") return;
  const now = new Date().toISOString();
  let marked = false;
  for (const m of state.messages) {
    if (m.to_user !== state.userId || m.read_at) continue;
    updateRow(m, { read_at: now });
    readThisVisit.add(m.id);
    readPending.add(m.id); marked = true;
    sendRead(m);
  }
  if (marked) saveReadPending();
  // the tab badge may have just changed
  const badge = document.querySelector(".tabbar .tab-badge");
  if (badge && !unreadChat()) badge.remove();
}

/** Deletes the messages I've read (for both of us). The server only lets a read message be
 *  deleted, so the "read" has to land first; if it can't yet, the next load tries again. */
export function vanishReadMessages({ keepThisVisit = false } = {}) {
  const gone = state.messages.filter((m) => m.to_user === state.userId && m.read_at && !(keepThisVisit && readThisVisit.has(m.id)));
  if (!gone.length) return;
  keepRows("messages", (m) => !gone.includes(m));
  if (!keepThisVisit) readThisVisit.clear();
  for (const m of gone) {
    (readPending.has(m.id) ? sendRead(m) : Promise.resolve(true))
      .then((ok) => ok && api.remove("messages", m))
      .catch(logFailure("chat: delete a read message")); // the next load tries again
  }
}

export async function sendChat(text) {
  if (!partner() || !text) return;
  const m = await api.insert("messages", { from_user: state.userId, to_user: partner().user_id, body: text });
  addRow("messages", m);
  setScreen({ chatDraft: "" });
  render();
  document.getElementById("chat-input")?.focus();
}
