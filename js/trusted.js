// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Trusted Types: where the phone's browser supports them (Chrome on Android), page code can only be put
// on screen through this check. The app's screens are built with html`…`, which already turns anything
// typed or loaded into plain text, and outside scripts are blocked (the CSP); this is one more lock,
// so even a slip somewhere couldn't add a script, a frame or a tap handler. Loaded first, before anything else.
(function () {
  if (!(globalThis.trustedTypes && trustedTypes.createPolicy)) return; // this browser doesn't have them: the CSP still guards
  if (trustedTypes.defaultPolicy) return; // already set up
  // Read every tag the way the browser will (names, then attributes, with quoted values kept whole) and
  // refuse scripts, frames, tap handlers (on…=) and javascript: links. Typed text is never page code: its "<"
  // is already &lt;, so it can't start a tag. Nothing is handed to the browser until it has passed.
  const BAD = new Set(["script", "iframe", "frame", "frameset", "object", "embed", "base", "meta", "portal"]);
  const LINKS = /^(href|src|action|formaction|xlink:href|data)$/i;
  const TAG = /<!--[\s\S]*?(?:-->|$)|<(\/?)([a-zA-Z][^\s\/>]*)/g;
  const ATTR = /[\s\/]*(?:(>)|([^\s"'>\/=][^\s"'>\/=]*)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s>]*))?)/y;
  const unquote = (v = "") => v.replace(/^["']|["']$/g, "").replace(/&#0*(\d+);?|&#x0*([0-9a-f]+);?|&colon;/gi,
    (m, d, h) => (d ? String.fromCharCode(+d) : h ? String.fromCharCode(parseInt(h, 16)) : ":")).replace(/[\s\u0000-\u001f]/g, "");
  const unsafe = (s) => {
    s = String(s);
    if (!s.includes("<")) return false;
    TAG.lastIndex = 0;
    for (let m; (m = TAG.exec(s));) {
      if (!m[2]) continue; // a comment
      if (BAD.has(m[2].toLowerCase())) return true;
      ATTR.lastIndex = TAG.lastIndex;
      for (let a; (a = ATTR.exec(s));) {
        if (a[1] || !a[2]) { TAG.lastIndex = ATTR.lastIndex; break; } // end of the tag
        if (/^on/i.test(a[2]) || (LINKS.test(a[2]) && /^(javascript|vbscript):/i.test(unquote(a[3])))) return true;
        TAG.lastIndex = ATTR.lastIndex;
      }
    }
    return false;
  };
  const blocked = (what, s) => {
    console.error(`Daily Us blocked ${what}: ${String(s).slice(0, 80)}`);
    return null; // the browser then refuses it
  };
  trustedTypes.createPolicy("default", {
    createHTML: (s) => (unsafe(s) ? blocked("page code", s) : s),
    createScriptURL: (u) => (new URL(u, location.href).origin === location.origin ? u : blocked("a script from elsewhere", u)),
    createScript: (s) => blocked("a script", s),
  });
})();
