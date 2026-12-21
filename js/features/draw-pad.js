// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Daily Us — the drawing pad: pens, brushes, stickers, shapes and words, drawn as a love note.
// The drawing format and painting it are in draw.js.
import { STICKERS } from "./edit-render.js";
import { emojiArt, icon } from "./look.js";
import { html } from "./html.js";
import { ASPECT, BRUSHES, DRAW_COLORS, DRAW_PAPERS, HEX, MAX_POINTS, PENS, SHAPES, TEXT_FONT, TEXT_MAX, clamp, fitCanvas, itemBox, itemPaint, itemSize, keepPaper, lastPaper, paintDrawing, turnAround } from "./draw.js";

/**
 * Full-screen drawing pad. Resolves with the drawing, or null if cancelled.
 */
export function openDrawPad({ to = "", done = "Send" } = {}) {
  return new Promise((resolve) => {
    const d = { v: 2, bg: lastPaper(), s: [] };
    let color = DRAW_COLORS[1], pen = PENS[1], brush = "pen", tab = "brush", filled = true;
    let sel = null, hinted = false; // sel: the sticker, shape or words being moved
    const ic = (pair) => (pair[0] ? icon(pair[0], pair[1]) : pair[1]);
    const TABS = [["brush", "Brush", ["pencil", "✏️"]], ["sticker", "Stickers", ["hearts", "🧸"]], ["shape", "Shapes", ["star", "⭐"]],
      ["text", "Words", ["memo", "📝"]], ["paper", "Paper", ["scroll", "📜"]]];
    const colours = html`<div class="dp-row">${DRAW_COLORS.map((c) => html`<button
        class="dp-color" data-dp-color="${c}" style="background:${c}"
        aria-label="Colour"></button>`).joinHtml("")}
          <label class="dp-color dp-ink-custom" aria-label="Pick any colour"><input type="color" data-dp-ink value="#ff69b4"></label></div>`;
    const sizes = html`${PENS.map((w, i) => html`<button class="dp-pen"
        data-dp-pen="${w}" aria-label="${["Thin", "Medium", "Thick", "Extra thick"][i]}"><i
        style="width:${5 + i * 5}px;height:${5 + i * 5}px"></i></button>`).joinHtml("")}`;
    const root = document.createElement("div");
    root.className = "editor draw-pad";
    root.innerHTML = html`
      <div class="editor-head">
        <button class="link" data-dp="cancel">Cancel</button>
        <b>Draw${to ? " for " : ""}<span class="dp-to"></span></b>
        <button class="link strong" data-dp="send">${done}</button>
      </div>
      <div class="editor-stage"><canvas></canvas></div>
      <div class="dp-bar">
        <span class="dp-sel">
          <button class="dp-mini" data-dp="smaller" aria-label="Smaller">−</button>
          <button class="dp-mini" data-dp="bigger" aria-label="Bigger">+</button>
          <button class="dp-mini" data-dp="turn" aria-label="Turn">↻</button>
          <button class="dp-mini" data-dp="remove" aria-label="Remove">${icon("trash", "🗑️")}</button>
        </span>
        <span class="dp-gap"></span>
        <button class="dp-mini wide" data-dp="undo">↶ Undo</button>
        <button class="dp-mini wide" data-dp="clear">Clear</button>
      </div>
      <div class="draw-tools">
        <div class="dp-tabs">${TABS.map(([id, label, i]) => html`<button
            class="dp-tab" data-dp-tab="${id}">${ic(i)}<span>${label}</span></button>`).joinHtml("")}</div>
        <div class="dp-panel" data-panel="brush">
          <div class="dp-grid">${BRUSHES.map((x) => html`<button
              class="dp-pick" data-dp-brush="${x.id}">${ic(x.ic)}<span>${x.label}</span></button>`).joinHtml("")}</div>
          ${colours}
          <div class="dp-row">${sizes}</div>
        </div>
        <div class="dp-panel" data-panel="sticker"><div class="dp-stickers">${STICKERS.map((e) => html`<button
            data-dp-sticker="${e}">${emojiArt(e)}</button>`).joinHtml("")}</div></div>
        <div class="dp-panel" data-panel="shape">
          <div class="dp-row">${SHAPES.map((h) => html`<button
              class="dp-shape" data-dp-shape="${h}" aria-label="${h}"><canvas
              width="64" height="64"></canvas></button>`).joinHtml("")}</div>
          ${colours}
          <div class="dp-row"><button class="ed-chip" data-dp-fill="1">Filled</button><button
              class="ed-chip" data-dp-fill="0">Outline</button><span
              class="dp-gap"></span>${sizes}</div>
        </div>
        <div class="dp-panel" data-panel="text">
          <div class="dp-row"><input class="dp-text" maxlength="${TEXT_MAX}"
              placeholder="Write something sweet…" enterkeyhint="done"><button
              class="btn small primary" data-dp="add-text">Add</button></div>
          ${colours}
        </div>
        <div class="dp-panel" data-panel="paper">
          <div class="dp-grid four">${DRAW_PAPERS.map((p) => html`<button
              class="dp-pick" data-dp-bg="${p.id}"><i class="dp-swatch"
              style="background:${p.color}"></i><span>${p.label}</span></button>`).joinHtml("")}
            <label class="dp-pick dp-custom" aria-label="Pick any background colour"><i
                class="dp-swatch dp-swatch-pick"></i><span>Custom</span><input
                type="color" data-dp-picker value="${HEX.test(d.bg) ? d.bg : "#cde7ff"}"></label>
          </div>
        </div>
      </div>`;
    root.querySelector(".dp-to").textContent = to;
    document.body.appendChild(root);
    document.body.classList.add("no-scroll");

    const stage = root.querySelector(".editor-stage"), canvas = root.querySelector("canvas");
    const textBox = root.querySelector(".dp-text");
    const items = () => d.s.filter((st) => st.k);
    function paint() {
      paintDrawing(canvas, d);
      if (!sel || !d.s.includes(sel)) { sel = null; return; }
      // a dashed box round the one being moved
      const ctx = canvas.getContext("2d"), scale = canvas.width / 1000;
      const [hw, hh] = itemBox(ctx, sel, scale), w = (hw + 8) * scale, h = (hh + 8) * scale;
      ctx.save();
      ctx.translate(sel.p[0] * scale, sel.p[1] * scale); ctx.rotate(((+sel.r || 0) * Math.PI) / 180);
      ctx.setLineDash([6 * scale, 5 * scale]); ctx.lineWidth = 2.5 * scale;
      ctx.strokeStyle = "rgba(255,255,255,.9)"; ctx.strokeRect(-w, -h, w * 2, h * 2);
      ctx.lineDashOffset = 6 * scale; ctx.strokeStyle = "rgba(226,61,105,.9)"; ctx.strokeRect(-w, -h, w * 2, h * 2);
      ctx.restore();
    }
    function layout() {
      const cs = getComputedStyle(stage);
      fitCanvas(canvas, stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight),
        stage.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom));
      paint();
    }
    function shapeThumbs() {
      root.querySelectorAll("[data-dp-shape] canvas").forEach((c) => {
        const ctx = c.getContext("2d");
        ctx.clearRect(0, 0, 64, 64);
        itemPaint(ctx, { k: "sh", h: c.parentNode.dataset.dpShape, f: filled ? 1 : 0, c: color, w: 40, z: 44, p: [32, 32, 0] }, 1);
      });
    }
    function syncTools() {
      root.querySelectorAll("[data-dp-tab]").forEach((b) => b.classList.toggle("on", b.dataset.dpTab === tab));
      root.querySelectorAll("[data-panel]").forEach((el) => { el.hidden = el.dataset.panel !== tab; });
      root.querySelectorAll("[data-dp-brush]").forEach((b) => b.classList.toggle("on", b.dataset.dpBrush === brush));
      root.querySelectorAll("[data-dp-color]").forEach((b) => b.classList.toggle("on", b.dataset.dpColor === color));
      const inkCustom = !DRAW_COLORS.includes(color);
      root.querySelectorAll(".dp-ink-custom").forEach((inkBtn) => {
        inkBtn.classList.toggle("on", inkCustom); inkBtn.classList.toggle("picked", inkCustom);
        inkBtn.style.background = inkCustom ? color : "";
      });
      root.querySelectorAll("[data-dp-pen]").forEach((b) => b.classList.toggle("on", +b.dataset.dpPen === pen));
      root.querySelectorAll("[data-dp-fill]").forEach((b) => b.classList.toggle("on", !!+b.dataset.dpFill === filled));
      root.querySelectorAll("[data-dp-bg]").forEach((b) => b.classList.toggle("on", b.dataset.dpBg === d.bg));
      const custom = HEX.test(d.bg);
      root.querySelector(".dp-custom").classList.toggle("on", custom);
      root.querySelector(".dp-swatch-pick").style.background = custom ? d.bg : picker.value;
      root.querySelector(".dp-sel").hidden = !sel;
      root.querySelector("[data-dp=add-text]").textContent = sel?.k === "tx" ? "New" : "Add";
      root.querySelector("[data-dp=send]").disabled = !d.s.length;
      root.querySelector("[data-dp=undo]").disabled = !d.s.length;
      root.querySelector("[data-dp=clear]").disabled = !d.s.length;
      shapeThumbs();
    }
    const select = (st) => {
      sel = st;
      if (st?.k === "tx") textBox.value = st.t;
      paint(); syncTools();
    };
    // a colour or pen size picked while something is chosen changes that one too
    const recolour = () => { if (sel && sel.k !== "st") { sel.c = color; paint(); } };
    const picker = root.querySelector("[data-dp-picker]");
    const pickBg = () => { if (HEX.test(picker.value)) { d.bg = picker.value.toLowerCase(); keepPaper(d.bg); paint(); syncTools(); } };
    picker.addEventListener("input", pickBg);
    picker.addEventListener("change", pickBg);
    root.querySelectorAll("[data-dp-ink]").forEach((ink) => {
      const pickInk = () => { if (HEX.test(ink.value)) { color = ink.value.toLowerCase(); recolour(); syncTools(); } };
      ink.addEventListener("input", pickInk);
      ink.addEventListener("change", pickInk);
      // tapping it again after choosing re-selects that colour (the picker opens too)
      ink.addEventListener("click", () => { if (HEX.test(ink.value) && ink.parentNode.classList.contains("picked")) pickInk(); });
    });
    // typing changes the chosen words as you go
    textBox.addEventListener("input", () => { if (sel?.k === "tx") { sel.t = textBox.value.slice(0, TEXT_MAX);
      if (!sel.t.trim()) { d.s.splice(d.s.indexOf(sel), 1);
      sel = null; } paint(); syncTools(); } });
    textBox.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); textBox.blur(); } });
    syncTools(); layout();
    document.fonts?.load(`40px ${TEXT_FONT}`).then(() => paint()).catch(() => {}); // the font didn't load: it was drawn with the fallback
    // keep the page fitted when the space changes (a tool panel, the bar, the phone turned)
    const ro = new ResizeObserver(() => layout());
    ro.observe(stage);

    // The app stays upright on the screen, so a drawing made with the phone held upside down
    // would arrive upside down. Where the phone says which way up it is without asking
    // (Android; an iPhone needs permission, which we don't ask for, so it sends nothing),
    // note which way it's held, count that for every point drawn, and turn it round on send.
    let way = 0, heldUp = 0, heldDown = 0; // way: 1 upright, -1 upside down, 0 can't tell
    const screenAngle = () => (screen.orientation?.angle ?? window.orientation ?? 0);
    const flip = () => (Math.abs(screenAngle()) === 180 ? -1 : 1); // the screen itself turned round
    const onTilt = (e) => {
      if (e.beta == null || Math.abs(e.gamma || 0) > 50) return; // sideways tells us nothing
      way = (e.beta > 25 && e.beta < 155 ? 1 : e.beta < -25 && e.beta > -155 ? -1 : 0) * flip();
    };
    const onMotion = (e) => { // a second sensor, for phones that only report movement
      const g = e.accelerationIncludingGravity;
      if (!g || g.y == null || Math.abs(g.x || 0) > 6) return;
      if (Math.abs(g.y) > 4) way = (g.y > 0 ? 1 : -1) * flip();
    };
    window.addEventListener("deviceorientation", onTilt);
    window.addEventListener("devicemotion", onMotion);
    const vote = () => { if (way > 0) heldUp++; else if (way < 0) heldDown++; };

    // ----- pen -----
    let cur = null, last = 0, lastX = 0, lastY = 0, total = 0, warned = false;
    const full = () => {
      if (total < MAX_POINTS) return false;
      if (!warned) { warned = true; toastIn(root, "That's as much as fits in one drawing 💕"); }
      return true;
    };
    const pos = (e) => {
      const r = canvas.getBoundingClientRect();
      const x = Math.round(((e.clientX - r.left) / r.width) * 1000);
      const y = Math.round(((e.clientY - r.top) / r.width) * 1000);
      return [Math.max(0, Math.min(1000, x)), Math.max(0, Math.min(Math.round(1000 * ASPECT), y))];
    };
    const add = (e, force) => {
      if (full()) return;
      const [x, y] = pos(e);
      if (!force && Math.hypot(x - lastX, y - lastY) < 3) return;
      const now = performance.now();
      cur.p.push(x, y, Math.min(Math.round(now - last), 5000));
      last = now; lastX = x; lastY = y; total++; vote();
    };
    // ----- stickers, shapes and words: placed in the middle, then dragged, pinched and turned -----
    const place = (item) => {
      if (full()) return;
      const now = performance.now();
      item.p = [500, Math.round(500 * ASPECT), Math.min(Math.round(now - last), 5000)];
      last = now; total++; vote();
      d.s.push(item);
      select(item);
      if (!hinted) { hinted = true; toastIn(root, "Drag to move · pinch to resize or turn"); }
    };
    const hit = (x, y) => {
      const ctx = canvas.getContext("2d"), scale = canvas.width / 1000;
      return items().reverse().find((st) => {
        const [hw, hh] = itemBox(ctx, st, scale), a = (-(+st.r || 0) * Math.PI) / 180;
        const dx = x - st.p[0], dy = y - st.p[1];
        const lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a);
        return Math.abs(lx) <= hw + 16 && Math.abs(ly) <= hh + 16;
      });
    };
    const touches = new Map(); // pointerId -> [x, y], while moving something
    let grab = null; // { x, y, px, py } for a drag; { dist, ang, z, r } for a pinch
    const pinchOf = () => { const [a, b] = [...touches.values()];
      return { dist: Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ang: Math.atan2(b[1] - a[1], b[0] - a[0]) }; };
    canvas.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      if (tab !== "brush" && tab !== "paper") {
        const [x, y] = pos(e);
        if (!touches.size) { const st = hit(x, y); if (st !== sel) select(st || null); }
        if (!sel) return;
        canvas.setPointerCapture(e.pointerId);
        touches.set(e.pointerId, [x, y]);
        if (touches.size === 1) grab = { x, y, px: sel.p[0], py: sel.p[1] };
        else if (touches.size === 2) grab = { ...pinchOf(), z: itemSize(sel), r: +sel.r || 0 };
        return;
      }
      if (sel) select(null);
      if (cur || full()) return;
      canvas.setPointerCapture(e.pointerId);
      cur = { c: color, w: pen, p: [], id: e.pointerId };
      if (brush !== "pen") cur.b = brush;
      d.s.push(cur);
      add(e, true);
      paint();
      syncTools();
    });
    canvas.addEventListener("pointermove", (e) => {
      if (touches.has(e.pointerId)) {
        touches.set(e.pointerId, pos(e));
        if (!sel || !grab) return;
        if (touches.size === 1 && "px" in grab) {
          const [x, y] = touches.get(e.pointerId);
          sel.p[0] = Math.max(0, Math.min(1000, Math.round(grab.px + x - grab.x)));
          sel.p[1] = Math.max(0, Math.min(Math.round(1000 * ASPECT), Math.round(grab.py + y - grab.y)));
        } else if (touches.size >= 2 && "dist" in grab) {
          const now = pinchOf();
          sel.z = Math.round(clamp(grab.z * (now.dist / grab.dist), 20, 800, 150));
          sel.r = Math.round(grab.r + ((now.ang - grab.ang) * 180) / Math.PI) % 360;
        }
        paint();
        return;
      }
      if (!cur || e.pointerId !== cur.id) return;
      for (const ev of e.getCoalescedEvents?.() || [e]) add(ev, false);
      paint();
    });
    const end = (e) => {
      if (touches.delete(e.pointerId)) {
        // one finger left after a pinch: carry on dragging from here
        if (touches.size === 1 && sel) { const [[x, y]] = [...touches.values()];
          grab = { x, y, px: sel.p[0], py: sel.p[1] }; } else if (!touches.size) grab = null;
        return;
      }
      if (!cur || e.pointerId !== cur.id) return;
      add(e, false);
      delete cur.id;
      cur = null;
      paint();
    };
    canvas.addEventListener("pointerup", end);
    canvas.addEventListener("pointercancel", end);

    function close(result) {
      ro.disconnect();
      window.removeEventListener("deviceorientation", onTilt);
      window.removeEventListener("devicemotion", onMotion);
      if (result) {
        if (heldDown >= 10 && heldDown > heldUp * 3) result = turnAround(result);
        result.held = { up: heldUp, down: heldDown, angle: screenAngle() }; // how the phone was held
      }
      root.remove();
      if (!document.querySelector(".editor")) document.body.classList.remove("no-scroll");
      resolve(result);
    }

    root.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b || b.disabled) return;
      const ds = b.dataset;
      if (ds.dpTab) { tab = ds.dpTab; if (tab === "brush" || tab === "paper") sel = null; paint(); }
      else if (ds.dpBrush) brush = ds.dpBrush;
      else if (ds.dpColor) { color = ds.dpColor; recolour(); }
      else if (ds.dpPen) { pen = +ds.dpPen; if (sel?.k === "sh") { sel.w = pen; paint(); } }
      else if (ds.dpFill) { filled = !!+ds.dpFill; if (sel?.k === "sh") { sel.f = filled ? 1 : 0; paint(); } }
      else if (ds.dpBg) { d.bg = ds.dpBg; keepPaper(d.bg); paint(); }
      else if (ds.dpSticker) { place({ k: "st", e: ds.dpSticker, z: 160, r: 0 }); return; }
      else if (ds.dpShape) { place({ k: "sh", h: ds.dpShape, f: filled ? 1 : 0, c: color, w: pen, z: 200, r: 0 }); return; }
      else if (ds.dp === "add-text") {
        const t = textBox.value.trim().slice(0, TEXT_MAX);
        if (sel?.k === "tx" || !t) { select(null); textBox.value = ""; textBox.focus(); return; } // "New": start fresh words
        place({ k: "tx", t, c: color, z: 90, r: 0 });
        return;
      }
      else if (ds.dp === "smaller" || ds.dp === "bigger") { if (sel) { sel.z = Math.round(clamp(itemSize(sel) * (ds.dp === "bigger" ? 1.2 : 1 / 1.2), 20, 800, 150));
        paint(); } }
      else if (ds.dp === "turn") { if (sel) { sel.r = ((+sel.r || 0) + 15) % 360; paint(); } }
      else if (ds.dp === "remove") { if (sel) { d.s.splice(d.s.indexOf(sel), 1); total--; if (sel.k === "tx") textBox.value = ""; sel = null; paint(); } }
      else if (ds.dp === "undo") { const st = d.s.pop(); total -= st ? st.p.length / 3 : 0; warned = false; if (st === sel) { sel = null;
        textBox.value = ""; } paint(); }
      else if (ds.dp === "clear") {
        if (d.s.length && !confirm("Clear the whole drawing?")) return;
        d.s = []; total = 0; warned = false; sel = null; textBox.value = ""; paint();
      }
      else if (ds.dp === "cancel") {
        if (d.s.length && !confirm("Throw away this drawing?")) return;
        close(null); return;
      }
      else if (ds.dp === "send") { if (d.s.length) { sel = null; close(d); } return; }
      syncTools();
    });
  });
}

function toastIn(root, text) {
  const t = document.createElement("div");
  t.className = "dp-toast";
  t.textContent = text;
  root.appendChild(t);
  setTimeout(() => t.remove(), 2500);
}

