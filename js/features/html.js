// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Safe page code. Every screen is written as html`…`: whatever goes into a ${…} is shown as text
// (so a caption like <b>hi</b> shows those letters, never runs), unless it is page code itself:
// another html`…`, esc(…) or raw(…). Anything else prints exactly as in a plain template, escaped. You can't forget to escape something.
//
// The result is a string (it can be searched, split, put in innerHTML), marked as safe page code.

/** Page code made by html`…`, esc() or raw(): a string that is kept as it is when put into html`…`. */
export class Html extends String {
  // trimming page code leaves it page code
  trim() { return new Html(super.trim()); }
  trimStart() { return new Html(super.trimStart()); }
  trimEnd() { return new Html(super.trimEnd()); }
}

const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const text = (s) => String(s).replace(/[&<>"']/g, (c) => ESCAPES[c]);
const MARKUP = /<[a-z/!]|&(?:[a-z]+|#\d+);/i;

function part(v) {
  if (v instanceof Html) return v.toString();
  if (Array.isArray(v)) return v.map(part).join(","); // as a plain template would (lists of page code use .joinHtml(""))
  const s = String(v);
  // In the checks, page code that was turned into text by mistake shows up here (it would show as <span…> on screen).
  if (globalThis.__htmlSlips && MARKUP.test(s) && !s.includes("xss-check")) {
    const from = (new Error().stack || "").split("\n").filter((l) => /\.js/.test(l) && !/html\.js/.test(l))[0];
    globalThis.__htmlSlips.push(`${s.slice(0, 60)} @ ${from?.trim().replace(/^.*\/js\//, "") || "?"}`);
  }
  return text(s);
}

/** Page code: the text parts as written, each ${…} shown as text unless it is page code already. */
export function html(strings, ...values) {
  let out = strings[0];
  for (let i = 0; i < values.length; i++) out += part(values[i]) + strings[i + 1];
  return out ? new Html(out) : "";
}

/** Text shown as text: the same as putting it straight into html`…`, for when it's built outside one. */
export const esc = (s = "") => new Html(text(s ?? ""));

/** Page code that is known to be safe (written in this app, never typed by anyone). Use sparingly. */
export const raw = (s) => (s instanceof Html ? s : new Html(String(s ?? "")));

/** list.join(sep) that keeps page code as page code (plain text in the list is escaped once any item is page code). */
export function joinHtml(list, sep = ",") {
  if (!list.some((v) => v instanceof Html)) return list.join(sep);
  const out = list.map(part).join(sep);
  return out ? new Html(out) : "";
}

// [..].joinHtml(sep): the same, as a list method (written by the switch-over in place of .join for lists of page code).
Object.defineProperty(Array.prototype, "joinHtml", { value(sep = ",") { return joinHtml(this, sep); }, configurable: true, writable: true });
