// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Offline mode on screen (v358, the look he picked: "A: Last copy"): the bar at the top with no service
// ("📵 Offline · your last copy · 2 waiting to send"), "⏳ Waiting to send" on anything not sent yet, and
// Settings → Waiting to send (Send now, Remove). The saving and sending is js/data/offline.js.
import { api } from "./state.js";
import { html, esc } from "../features/html.js";
import { icon } from "../features/look.js";
import { toast } from "./helpers.js";
import { render } from "./views.js";

const on = () => !!api.isDown; // offline mode is on (the real account; the demo only in the checks)
const count = () => (on() ? api.waitingList().length : 0); // what you did (not the quiet "seen" marks)
const plural = (n, one) => `${n} ${one}${n === 1 ? "" : "s"}`;
const clock = (t) => new Date(t).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
const when = (t) => {
  const d = new Date(t), today = new Date().toDateString();
  return d.toDateString() === today ? `Today, ${clock(t)}` : d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
};

/** The bar at the top: with no service, or while things wait to send. */
export function offlineBar() {
  if (!on()) return "";
  const n = count();
  if (api.isDown()) {
    const at = api.lastCopyAt();
    return html`<div class="off-bar" role="status" title="${at ? `Last copy from ${when(at)}` : ""}">${icon("offline", "📵")} Offline · your last copy${
      n ? html` · ${n} waiting to send` : ""}</div>`;
  }
  if (!n) return "";
  return html`<div class="off-bar sending" role="status">${icon("sync", "🔄")} ${api.sending ? "Sending" : "Waiting to send"} · ${n}</div>`;
}

/** "⏳ Waiting to send" on a row that hasn't reached the server yet. */
export const waitingMark = (row) => (row?._waiting && count() ? html`<span class="waiting-mark">${icon("hourglass", "⏳")} Waiting to send</span>` : "");

/** The same on a small photo: just the hourglass. */
export const waitingBadge = (row) => (row?._waiting && count() ? html`<span class="waiting-badge" title="Waiting to send">${icon("hourglass", "⏳")}</span>` : "");

/** Settings → Waiting to send. */
export function waitingCard() {
  if (!on() || (!api.isDown() && !api.waiting.length)) return ""; // only with no service or something waiting
  const list = api.waitingList(), at = api.lastCopyAt();
  const size = (b) => (b ? ` (${(b / 1e6).toFixed(1)} MB)` : "");
  return html`<div class="card off-card">
    <h2>${icon("outbox", "📤")} Waiting to send${list.length ? html` · ${list.length}` : ""}</h2>
    ${api.isDown() && at ? html`<p class="muted small">No service. Showing your last copy, from ${when(at)}.</p>` : ""}
    ${!list.length ? html`<p class="muted small">Nothing waiting. Anything you add with no service is kept on this phone and sends by itself when you're back online.</p>` : html`
      ${list.map((w) => html`<div class="off-row"><span>${esc(w.what[0].toUpperCase() + w.what.slice(1))}${size(w.size)} · ${when(w.at)}${
        w.tries ? html` <span class="muted">(tried ${w.tries})</span>` : ""}</span>
        <button class="link" data-action="offline-remove" data-seq="${String(w.seq)}">Remove</button></div>`).joinHtml("")}
      <button class="btn small off-send" data-action="offline-send">${icon("sync", "🔄")} Send now</button>`}
  </div>`;
}

/** Sign out with things waiting (or with no service) asks first: signing out throws them away. */
export function signOutWarning() {
  if (!on()) return "";
  const n = count();
  if (n) return `${plural(n, "thing")} waiting to send will be lost.`;
  return api.isDown() ? "No service: you can't sign back in until you're online." : "";
}

export const actions = {
  "offline-send": async () => {
    if (api.isDown()) await api.probe("Send now");
    else await api.flush("Send now");
    render({ quiet: true });
    toast(api.waiting.length ? (api.isDown() ? "Still no service. It sends by itself when you're back." : `${api.waiting.length} still waiting.`) : "All sent.");
  },
  "offline-remove": async (el) => {
    if (!el.classList.contains("confirming")) {
      el.classList.add("confirming", "danger"); el.textContent = "Tap again to remove";
      setTimeout(() => { if (el.isConnected) { el.classList.remove("confirming", "danger"); el.textContent = "Remove"; } }, 4000);
      return;
    }
    await api.drop(Number(el.dataset.seq));
    render({ quiet: true });
  },
};
