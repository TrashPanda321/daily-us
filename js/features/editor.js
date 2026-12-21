// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Daily Us — photo decorator: banners, stickers, frames.
// Everything is drawn on a canvas (edit-render.js), so the preview is exactly what gets shared.
import { FRAMES, frameBox, holidaysInOrder } from "./frames.js";
import { EFFECTS, HOLIDAY_EFFECTS, effectLabel, overlayEffect } from "./effects.js";
import { FILTERS, filtered } from "./filters.js";
import { emojiArt, emojiArtReady, icon } from "./look.js";
import { esc, html } from "./html.js";
import { BANNER_STYLES, SANS, STICKERS, drawScene, emojiOf, measure, renderEdit } from "./edit-render.js";

// ---------- editor UI ----------

/**
 * Opens the full-screen decorator.
 * @returns Promise<{blob, edit} | null>  null when cancelled
 */
export function openEditor(source, { edit: initial, phrases = [] } = {}) {
  return new Promise(async (resolve) => {
    await emojiArtReady([...STICKERS, ...emojiOf(initial)]);
    const img = await createImageBitmap(source);
    const edit = initial ? structuredClone(initial) : { frame: "none", layers: [] };
    let selected = -1;
    let tab = "banners";
    let style = "ribbon";
    let tapSelected = false; // chosen by tapping it on the photo (vs. just added)

    const root = document.createElement("div");
    root.className = "editor";
    root.innerHTML = html`
      <div class="editor-head">
        <button class="link" data-ed="cancel">Cancel</button>
        <b>Decorate</b>
        <button class="link strong" data-ed="done">Done</button>
      </div>
      <div class="editor-stage"><canvas></canvas></div>
      <div class="editor-hint">Tap to add · drag to move · pinch or use ↻ to resize & turn</div>
      <div class="editor-tabs segmented">
        <button data-ed-tab="banners">Banners</button>
        <button data-ed-tab="stickers">Stickers</button>
        <button data-ed-tab="holidays">Holidays</button>
        <button data-ed-tab="frame">Frames</button>
        <button data-ed-tab="filters">Filters</button>
      </div>
      <div class="editor-panel"></div>`;
    document.body.appendChild(root);
    document.body.classList.add("no-scroll");

    const stage = root.querySelector(".editor-stage");
    const canvas = root.querySelector("canvas");
    const ctx = canvas.getContext("2d");
    const panel = root.querySelector(".editor-panel");
    let f = frameBox(edit.frame, img.width, img.height);
    let k = 1; // canvas px per output px

    function layout() {
      f = frameBox(edit.frame, img.width, img.height);
      const cs = getComputedStyle(stage);
      const aw = stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const ah = stage.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      const fit = Math.min(aw / f.W, ah / f.H);
      const cw = Math.max(1, Math.floor(f.W * fit)), ch = Math.max(1, Math.floor(f.H * fit));
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      canvas.style.width = cw + "px"; canvas.style.height = ch + "px";
      canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
      k = canvas.width / f.W;
      draw();
    }

    let raf = 0;
    function draw() {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.setTransform(k, 0, 0, k, 0, 0);
        drawScene(ctx, img, edit);
        if (selected >= 0) drawSelection(edit.layers[selected]);
      });
    }

    const handleR = () => (18 * (canvas.width / canvas.clientWidth)) / k; // 18 css px in output units
    function corners(layer) {
      const { w, h } = measure(ctx, layer, f.W);
      const pad = handleR() * 0.4;
      const cx = layer.x * f.W, cy = layer.y * f.H, c = Math.cos(layer.r), s = Math.sin(layer.r);
      const at = (lx, ly) => ({ x: cx + lx * c - ly * s, y: cy + lx * s + ly * c });
      return { w, h, pad, cx, cy, del: at(-w / 2 - pad, -h / 2 - pad), rot: at(w / 2 + pad, h / 2 + pad) };
    }

    function drawSelection(layer) {
      const { w, h, pad, del, rot } = corners(layer);
      const u = 1 / (k / (window.devicePixelRatio || 1)); // 1 css px
      ctx.save();
      ctx.translate(layer.x * f.W, layer.y * f.H); ctx.rotate(layer.r);
      ctx.setLineDash([6 * u, 5 * u]); ctx.lineWidth = 2 * u; ctx.strokeStyle = "#fff";
      ctx.shadowColor = "rgba(0,0,0,.5)"; ctx.shadowBlur = 4 * u;
      ctx.strokeRect(-w / 2 - pad, -h / 2 - pad, w + 2 * pad, h + 2 * pad);
      ctx.restore();
      const R = handleR();
      for (const [p, color, glyph] of [[del, "#e5484d", "✕"], [rot, "#f4577e", "↻"]]) {
        ctx.beginPath(); ctx.arc(p.x, p.y, R, 0, Math.PI * 2);
        ctx.fillStyle = color; ctx.fill(); ctx.lineWidth = 2 * u; ctx.setLineDash([]); ctx.strokeStyle = "#fff"; ctx.stroke();
        ctx.fillStyle = "#fff"; ctx.font = `700 ${R * 1.1}px ${SANS}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(glyph, p.x, p.y + R * 0.05);
      }
    }

    function hit(p) {
      if (selected >= 0) {
        const c = corners(edit.layers[selected]), R = handleR() * 1.3;
        if (Math.hypot(p.x - c.del.x, p.y - c.del.y) <= R) return { type: "delete" };
        if (Math.hypot(p.x - c.rot.x, p.y - c.rot.y) <= R) return { type: "rotate" };
      }
      for (let i = edit.layers.length - 1; i >= 0; i--) {
        const L = edit.layers[i], { w, h } = measure(ctx, L, f.W);
        const dx = p.x - L.x * f.W, dy = p.y - L.y * f.H;
        const lx = dx * Math.cos(-L.r) - dy * Math.sin(-L.r), ly = dx * Math.sin(-L.r) + dy * Math.cos(-L.r);
        const slack = handleR() * 0.5;
        if (Math.abs(lx) <= w / 2 + slack && Math.abs(ly) <= h / 2 + slack) return { type: "layer", index: i };
      }
      return null;
    }

    // ----- gestures -----
    const pointers = new Map();
    let gesture = null;
    const toOut = (e) => {
      const r = canvas.getBoundingClientRect();
      return { x: ((e.clientX - r.left) / r.width) * f.W, y: ((e.clientY - r.top) / r.height) * f.H };
    };

    function startPinch() {
      const L = edit.layers[selected];
      const [a, b] = [...pointers.values()];
      gesture = {
        type: "pinch", s0: L.s, r0: L.r, x0: L.x, y0: L.y,
        d0: Math.hypot(b.x - a.x, b.y - a.y) || 1, a0: Math.atan2(b.y - a.y, b.x - a.x),
        m0: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      };
    }

    canvas.addEventListener("pointerdown", (e) => {
      canvas.setPointerCapture(e.pointerId);
      const p = toOut(e);
      pointers.set(e.pointerId, p);
      if (pointers.size === 2 && selected >= 0) { startPinch(); return; }
      if (pointers.size > 1) return;
      const h = hit(p);
      if (!h) { selected = -1; gesture = null; syncPanel(); draw(); return; }
      if (h.type === "delete") {
        edit.layers.splice(selected, 1); selected = -1; gesture = null; syncPanel(); draw(); return;
      }
      if (h.type === "rotate") {
        const L = edit.layers[selected], cx = L.x * f.W, cy = L.y * f.H;
        gesture = { type: "rotate", s0: L.s, r0: L.r, d0: Math.hypot(p.x - cx, p.y - cy) || 1, a0: Math.atan2(p.y - cy, p.x - cx) };
        return;
      }
      // bring tapped layer to the front and drag it
      const [L] = edit.layers.splice(h.index, 1);
      edit.layers.push(L);
      const changed = selected !== edit.layers.length - 1 || !tapSelected;
      selected = edit.layers.length - 1;
      tapSelected = true;
      gesture = { type: "drag", ox: p.x - L.x * f.W, oy: p.y - L.y * f.H };
      if (changed) syncPanel();
      draw();
    });

    canvas.addEventListener("pointermove", (e) => {
      if (!pointers.has(e.pointerId)) return;
      const p = toOut(e);
      pointers.set(e.pointerId, p);
      if (!gesture || selected < 0) return;
      const L = edit.layers[selected];
      if (gesture.type === "drag") {
        L.x = Math.min(1, Math.max(0, (p.x - gesture.ox) / f.W));
        L.y = Math.min(1, Math.max(0, (p.y - gesture.oy) / f.H));
      } else if (gesture.type === "rotate") {
        const cx = L.x * f.W, cy = L.y * f.H;
        L.s = clampS(L, gesture.s0 * (Math.hypot(p.x - cx, p.y - cy) / gesture.d0));
        L.r = snap(gesture.r0 + Math.atan2(p.y - cy, p.x - cx) - gesture.a0);
      } else if (gesture.type === "pinch" && pointers.size >= 2) {
        const [a, b] = [...pointers.values()];
        const d = Math.hypot(b.x - a.x, b.y - a.y), ang = Math.atan2(b.y - a.y, b.x - a.x);
        const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        L.s = clampS(L, gesture.s0 * (d / gesture.d0));
        L.r = snap(gesture.r0 + ang - gesture.a0);
        L.x = Math.min(1, Math.max(0, gesture.x0 + (m.x - gesture.m0.x) / f.W));
        L.y = Math.min(1, Math.max(0, gesture.y0 + (m.y - gesture.m0.y) / f.H));
      }
      draw();
    });

    const end = (e) => {
      pointers.delete(e.pointerId);
      if (pointers.size === 1 && gesture?.type === "pinch" && selected >= 0) {
        const L = edit.layers[selected], [p] = [...pointers.values()];
        gesture = { type: "drag", ox: p.x - L.x * f.W, oy: p.y - L.y * f.H };
      } else if (!pointers.size) gesture = null;
    };
    canvas.addEventListener("pointerup", end);
    canvas.addEventListener("pointercancel", end);

    const clampS = (L, s) => Math.min(L.kind === "emoji" ? 0.9 : 0.3, Math.max(0.025, s));
    const snap = (r) => {
      const n = Math.round(r / (Math.PI / 2)) * (Math.PI / 2);
      return Math.abs(r - n) < 0.06 ? n : r;
    };

    // ----- adding things -----
    function add(layer) {
      edit.layers.push({ x: 0.5, y: 0.5, r: 0, ...layer });
      tapSelected = false;
      selected = edit.layers.length - 1;
      syncPanel();
      draw();
    }

    function addBanner(text, useStyle = style) {
      const n = edit.layers.filter((l) => l.kind === "text").length;
      const polaroid = edit.frame === "polaroid";
      add({
        kind: "text", text, style: useStyle,
        s: style === "bold" ? 0.075 : 0.06,
        y: polaroid && n === 0 ? 1 - (f.H - f.y - img.height) / 2 / f.H : [0.82, 0.14, 0.5][n % 3],
      });
    }

    function stamp() {
      const d = new Date();
      const t = `${String(d.getMonth() + 1).padStart(2, " ")} ${String(d.getDate()).padStart(2, "0")} '${String(d.getFullYear()).slice(2)}`;
      const ph = img.height / f.H, pw = img.width / f.W;
      add({ kind: "text", style: "stamp", text: t, s: 0.045, x: f.x / f.W + pw * 0.8, y: f.y / f.H + ph * 0.93 });
    }

    // small previews of each filter, made once
    let thumbCache = null;
    function filterThumbs() {
      if (thumbCache) return thumbCache;
      const size = 140, k2 = size / Math.max(img.width, img.height);
      const small = document.createElement("canvas");
      small.width = Math.round(img.width * k2); small.height = Math.round(img.height * k2);
      small.getContext("2d").drawImage(img, 0, 0, small.width, small.height);
      thumbCache = {};
      for (const fl of FILTERS) {
        const out = filtered(small, fl.id);
        thumbCache[fl.id] = (out.toDataURL ? out : small).toDataURL("image/jpeg", 0.7);
      }
      return thumbCache;
    }

    // ----- panel -----
    function syncPanel() {
      root.querySelectorAll("[data-ed-tab]").forEach((b) => b.classList.toggle("on", b.dataset.edTab === tab));
      const L = edit.layers[selected];
      const editing = L && L.kind === "text" && L.style !== "stamp" && (tab === "banners" || tapSelected);
      const keepScroll = panel.dataset.tab === (editing ? "edit" : tab) ? panel.scrollTop : 0;
      panel.dataset.tab = editing ? "edit" : tab;
      requestAnimationFrame(() => { panel.scrollTop = keepScroll; });
      if (tab === "banners" || editing) {
        if (editing) root.querySelectorAll("[data-ed-tab]").forEach((b) => b.classList.toggle("on", b.dataset.edTab === "banners"));
        const current = editing ? L.style : style;
        panel.innerHTML = html`
          <div class="ed-chips">${BANNER_STYLES.map((s) => html`<button
              class="ed-chip ${s.id === current ? "on" : ""}" data-ed-style="${s.id}">${s.label}</button>`).joinHtml("")}</div>
          <form class="ed-own" data-ed-form>
            <input name="t" maxlength="40" autocomplete="off"
                placeholder="${editing ? "Edit text" : "Type your own words…"}"
                value="${editing ? esc(L.text) : ""}">
            <button class="btn small" type="submit">${editing ? "Done" : "Add"}</button>
          </form>
          ${editing
            ? ""
            : html`<div class="phrases">${phrases.map((p) => html`<button
              class="phrase" data-ed-phrase="${esc(p)}">${esc(p)}</button>`).joinHtml("")}</div>`}`;
      } else if (tab === "stickers") {
        panel.innerHTML = html`
          <button class="phrase stamp-btn" data-ed="stamp">${icon("calendar", "📅")} Date stamp</button>
          <div class="stickers">${STICKERS.map((s) => html`<button data-ed-sticker="${s}">${emojiArt(s)}</button>`).joinHtml("")}</div>`;
      } else if (tab === "filters") {
        const thumbs = filterThumbs();
        panel.innerHTML = html`<div class="filter-grid">${FILTERS.map((fl) => html`
          <button class="filter-btn ${fl.id === (edit.filter || "none") ? "on" : ""}" data-ed-filter="${fl.id}">
            <img src="${thumbs[fl.id]}" alt=""><span>${fl.label}</span></button>`).joinHtml("")}</div>`;
      } else if (tab === "holidays") {
        panel.innerHTML = holidaysInOrder().map((h) => html`
          <section class="holiday">
            <div class="holiday-head"><b>${esc(h.name)}</b>
              <span class="holiday-frames">${[h.frame, h.alt].filter(Boolean).map((id) => {
                const fr = FRAMES.find((x) => x.id === id);
                return html`<button class="ed-chip ${id === edit.frame ? "on" : ""}" data-ed-frame="${id}">🖼 ${esc(fr.label)}</button>`;
              }).joinHtml("")}${(HOLIDAY_EFFECTS[h.id] || []).map((id) => html`<button
                  class="ed-chip ${id === edit.effect ? "on" : ""}"
                  data-ed-effect="${id}">${effectLabel(id)}</button>`).joinHtml("")}</span></div>
            <div class="phrases">${h.phrases.map((p) => html`<button
                class="phrase" data-ed-phrase="${esc(p)}" data-ed-pstyle="${h.style}">${esc(p)}</button>`).joinHtml("")}</div>
            <div class="stickers small">${h.stickers.map((st) => html`<button data-ed-sticker="${st}">${st}</button>`).joinHtml("")}</div>
          </section>`).joinHtml("");
      } else {
        panel.innerHTML = html`<div class="ed-sub">✨ Animated</div>
          <div class="frame-grid">${EFFECTS.map((fx) => html`<button
              class="ed-chip ${fx.id === edit.effect ? "on" : ""}"
              data-ed-effect="${fx.id}">${fx.label}</button>`).joinHtml("")}</div>
          <div class="ed-sub">Frames</div>
          <div class="frame-grid">${FRAMES.filter((fr) => !fr.holiday).map((fr) => html`<button
              class="ed-chip ${fr.id === edit.frame ? "on" : ""}"
              data-ed-frame="${fr.id}">${fr.label}</button>`).joinHtml("")}</div>
          <p class="muted small">Tap one again to take it off. Animations play in the app and work with any frame. More in Holidays.</p>`;
      }
    }

    root.addEventListener("input", (e) => {
      const L = edit.layers[selected];
      if (e.target.name === "t" && L?.kind === "text") { L.text = e.target.value; draw(); }
    });

    root.addEventListener("submit", (e) => {
      e.preventDefault();
      const input = e.target.querySelector("input");
      const L = edit.layers[selected];
      if (L?.kind === "text" && L.style !== "stamp") {
        if (!L.text.trim()) edit.layers.splice(selected, 1);
        selected = -1; input.blur(); syncPanel(); draw(); return;
      }
      const t = input.value.trim();
      if (!t) return;
      input.blur();
      addBanner(t);
    });

    root.addEventListener("click", async (e) => {
      const el = e.target.closest("button");
      if (!el) return;
      if (el.dataset.edTab) { tab = el.dataset.edTab; selected = -1; syncPanel(); draw(); return; }
      if (el.dataset.edStyle) {
        style = el.dataset.edStyle;
        const L = edit.layers[selected];
        if (L?.kind === "text" && L.style !== "stamp") L.style = style;
        syncPanel(); draw(); return;
      }
      if (el.dataset.edPhrase) { addBanner(el.dataset.edPhrase, el.dataset.edPstyle || style); return; }
      if (el.dataset.edSticker) {
        add({ kind: "emoji", text: el.dataset.edSticker, s: 0.2, x: 0.3 + Math.random() * 0.4, y: 0.3 + Math.random() * 0.4 });
        return;
      }
      if (el.dataset.edFilter) {
        edit.filter = el.dataset.edFilter;
        syncPanel(); draw(); return;
      }
      if (el.dataset.edEffect) {
        edit.effect = el.dataset.edEffect === edit.effect ? null : el.dataset.edEffect;
        if (!edit.effect) delete edit.effect;
        showEffect(); syncPanel(); return;
      }
      if (el.dataset.edFrame) {
        const old = f;
        // tapping the frame that's already on takes it off
        edit.frame = el.dataset.edFrame === edit.frame ? "none" : el.dataset.edFrame;
        const nf = frameBox(edit.frame, img.width, img.height);
        // keep layers in the same spot on the photo
        for (const L of edit.layers) {
          L.x = (L.x * old.W - old.x + nf.x) / nf.W;
          L.y = (L.y * old.H - old.y + nf.y) / nf.H;
          L.s = (L.s * old.W) / nf.W;
        }
        layout(); syncPanel(); return;
      }
      const action = el.dataset.ed;
      if (action === "stamp") stamp();
      if (action === "cancel") close(null);
      if (action === "done") {
        el.disabled = true;
        selected = -1;
        try {
          const blob = edit.layers.length || edit.frame !== "none" || (edit.filter && edit.filter !== "none") || edit.effect
            ? await renderEdit(source, edit)
            : source;
          close({ blob, edit });
        } catch (err) { el.disabled = false; alert(err.message); }
      }
    });

    const onResize = () => layout();
    window.addEventListener("resize", onResize);

    function close(result) {
      removeEffect();
      window.removeEventListener("resize", onResize);
      root.remove();
      document.body.classList.remove("no-scroll");
      img.close?.();
      resolve(result);
    }

    // live preview of the animation over the photo
    let removeEffect = () => {};
    function showEffect() { removeEffect(); removeEffect = edit.effect ? overlayEffect(canvas, edit.effect) : () => {}; }

    syncPanel();
    requestAnimationFrame(() => { layout(); showEffect(); });
  });
}
