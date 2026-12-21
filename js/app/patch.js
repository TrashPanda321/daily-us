// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Redraw only what changed. A background update (the other one posting, a message, the weather)
// used to rebuild the whole page, which could swallow a tap that was halfway through, jump the
// page, or reload pictures. patchHTML compares the new page with what's on screen and swaps only
// the parts that differ; the rest stay exactly as they are (same elements, same scroll, same taps).
//
// Each element we put on the page remembers the HTML it was built from (before photos, blur
// covers and drawings were filled in), so "unchanged" means unchanged in what we drew, not in
// what was added to it afterwards. Things added afterwards (a blur cover, a drawing) are left alone.

const built = new WeakMap(); // element -> { full, open } as first drawn
const DEPTH = 8; // how far down it looks before it just swaps a part whole

// A text box someone may be typing in keeps what's in it (and the cursor); only its other details follow.
const TYPED = new Set(["", "text", "search", "email", "url", "tel", "password", "number"]);
const isTyping = (el) => el.tagName === "TEXTAREA" || (el.tagName === "INPUT" && TYPED.has((el.getAttribute("type") || "").toLowerCase()));
// (a text box's starting value doesn't count: what's typed in it is what matters)
const openTag = (el) => { const c = el.cloneNode(false); if (isTyping(el)) c.removeAttribute("value"); return c.outerHTML; };
const kids = (el) => [...el.children];
const texts = (el) => [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data).joinHtml("\u0000");

/** Remember what these elements (and theirs, a few levels down) were drawn from. */
function remember(el, depth) {
  built.set(el, { full: el.outerHTML, open: openTag(el) });
  if (depth < DEPTH) for (const c of el.children) remember(c, depth + 1);
}

function syncAttributes(live, fresh) {
  for (const a of [...live.attributes]) if (a.name !== "value" && !fresh.hasAttribute(a.name)) live.removeAttribute(a.name);
  for (const a of fresh.attributes) if (a.name !== "value" && live.getAttribute(a.name) !== a.value) live.setAttribute(a.name, a.value);
}

const hasText = (el) => !!texts(el).replace(/\u0000/g, "").trim();
// Look inside a changed part only where the text around its parts is the same and can't end up
// next to the wrong part (no words between them, or the same number of parts as before).
const canLookInside = (o, n) => !isTyping(o) && o.children.length > 0 && texts(o) === texts(n) && (!hasText(n) || o.children.length === n.children.length);

/** Make live's children match fresh's (a parsed copy of the new page), keeping every one that's the same. */
function patchChildren(live, fresh, depth) {
  const old = kids(live).filter((c) => built.has(c)); // what we drew; anything added afterwards stays put
  const next = kids(fresh).map((n) => { remember(n, depth); return n; });
  const inText = hasText(fresh); // words between the parts: everything stays in its own place
  const used = new Set(), result = [];
  // 1. the same as before: keep it as it is
  const pool = new Map();
  if (!inText) for (const c of old) { const k = built.get(c).full; pool.has(k) ? pool.get(k).push(c) : pool.set(k, [c]); }
  const plan = next.map((n, i) => {
    const same = inText ? (old[i] && built.get(old[i]).full === built.get(n).full ? old[i] : null) : pool.get(built.get(n).full)?.shift();
    if (same) used.add(same);
    return same || null;
  });
  // 2. changed: the same kind of thing (in the same place, where there are words around) is looked
  //    inside or kept (a text box being typed in); anything else takes the old one's exact place
  next.forEach((n, i) => {
    if (plan[i]) { result.push(plan[i]); return; }
    const sameKind = (c) => c && !used.has(c) && built.get(c).open === built.get(n).open;
    const o = inText ? (old[i] && !used.has(old[i]) ? old[i] : null) : (sameKind(old[i]) ? old[i] : old.find(sameKind));
    if (o && sameKind(o) && depth < DEPTH && isTyping(o) && o.id === n.id) { // keep what's typed
      used.add(o); syncAttributes(o, n); built.set(o, built.get(n)); result.push(o); return;
    }
    if (o && sameKind(o) && depth < DEPTH && canLookInside(o, n)) {
      used.add(o); patchChildren(o, n, depth + 1); built.set(o, built.get(n)); result.push(o); return;
    }
    if (o) { used.add(o); o.replaceWith(n); }
    result.push(n);
  });
  for (const c of old) if (!used.has(c)) c.remove();
  // 3. anything new goes in order; nothing already in its place moves
  const nextDrawn = (from) => { let s = from; while (s && !(s.nodeType === 1 && (built.has(s) || result.includes(s)))) s = s.nextSibling; return s; };
  let prev = null;
  for (const r of result) {
    const want = prev ? nextDrawn(prev.nextSibling) : nextDrawn(live.firstChild);
    if (want !== r) live.insertBefore(r, prev ? prev.nextSibling : live.firstChild);
    prev = r;
  }
}

/** Replace everything (a tap, a new tab): as before, and remember it for next time. */
export function setHTML(root, html) {
  html = String(html);
  const t = document.createElement("template");
  t.innerHTML = html;
  for (const c of t.content.children) remember(c, 1);
  root.replaceChildren(t.content);
}

/** A background update: change only what's different. */
export function patchHTML(root, html) {
  html = String(html);
  const t = document.createElement("template");
  t.innerHTML = html;
  patchChildren(root, t.content, 1);
}

/** Bring one element up to date with new HTML for it, keeping whatever's the same. */
export function patchElement(el, html) {
  html = String(html);
  const t = document.createElement("template");
  t.innerHTML = html.trim();
  const n = t.content.firstElementChild;
  if (!n) return;
  remember(n, 1);
  const was = built.get(el);
  if (was?.full === built.get(n).full) return;
  if (was && was.open === built.get(n).open && canLookInside(el, n)) { patchChildren(el, n, 2); built.set(el, built.get(n)); return; }
  el.replaceWith(n);
}

/** Swap an element for new HTML right now (a tap's result), and remember it, so a background redraw
 *  later sees it as ours and updates it in place rather than adding a second copy beside it. */
export function replaceHTML(el, html) {
  const t = document.createElement("template");
  t.innerHTML = String(html).trim();
  for (const c of t.content.children) remember(c, 1);
  el.replaceWith(t.content);
}
