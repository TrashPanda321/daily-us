// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
import { FRAMES, frameBox, drawFrameUnder, drawPhoto, holidaysInOrder } from "./frames.js";
import { EFFECTS, HOLIDAY_EFFECTS, effectLabel, overlayEffect } from "./effects.js";
import { FILTERS, filtered } from "./filters.js";
import { emojiArt, emojiArtReady, emojiImage, icon } from "./look.js";
import { esc } from "./html.js";
import { html } from "./html.js";
// Daily Us — photo decorator: banners, stickers, frames.
// Everything is drawn on a canvas, so the preview is exactly what gets shared.

const SANS = `-apple-system, system-ui, "Segoe UI", Roboto, sans-serif`;
const SCRIPT = `"Snell Roundhand", "Brush Script MT", "Dancing Script", cursive`;
const EMOJI = `"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;

export const BANNER_STYLES = [
  { id: "ribbon", label: "Ribbon" },
  { id: "pill", label: "Bubble" },
  { id: "tape", label: "Tape" },
  { id: "neon", label: "Neon" },
  { id: "bold", label: "Bold" },
  { id: "dark", label: "Shadow" },
  { id: "candy", label: "Candy cane" },
  { id: "gold", label: "Gold" },
  { id: "frost", label: "Frost" },
  { id: "spooky", label: "Spooky" },
];

export const STICKERS = [
  "❤️", "💕", "💖", "😘", "🥰", "😍", "😂", "🙈", "😴", "🥺",
  "💋", "👑", "✨", "⭐", "🌙", "☀️", "🌈", "🔥", "🎉", "🎈",
  "🌸", "🌹", "🌻", "💐", "🍀", "☕", "🍕", "🍰", "🍷", "🍿",
  "🐶", "🐱", "🦋", "🐻", "🧸", "💌", "📸", "🎵", "🏡", "✈️",
];


// ---------- geometry ----------

function fontFor(layer, px) {
  if (layer.kind === "emoji") return `${px}px ${EMOJI}`;
  if (layer.style === "tape") return `italic 700 ${px}px ${SCRIPT}`;
  if (layer.style === "stamp") return `700 ${px}px "Courier New", ui-monospace, monospace`;
  return `800 ${px}px ${SANS}`;
}

/** Unrotated box size of a layer, in output pixels. */
function measure(ctx, layer, W) {
  const px = layer.s * W;
  if (layer.kind === "emoji") return { w: px * 1.15, h: px * 1.15, px };
  ctx.font = fontFor(layer, px);
  const tw = Math.max(ctx.measureText(layer.text || " ").width, px * 0.5);
  const pad = { ribbon: [1.2, 0.45], pill: [0.75, 0.4], tape: [0.7, 0.35], dark: [0.6, 0.35], neon: [0.35, 0.3], bold: [0.2, 0.15], stamp: [0.2, 0.1], candy: [0.75, 0.4], gold: [0.7, 0.4], frost: [0.75, 0.4], spooky: [0.6, 0.35] }[layer.style] || [0.4, 0.3];
  return { w: tw + 2 * pad[0] * px, h: px * (1 + 2 * pad[1]), px };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawLayer(ctx, layer, W, H) {
  const { w, h, px } = measure(ctx, layer, W);
  ctx.save();
  ctx.translate(layer.x * W, layer.y * H);
  ctx.rotate(layer.r);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = fontFor(layer, px);
  const text = layer.text || "";
  const ty = px * 0.04; // optical centering

  if (layer.kind === "emoji") {
    // Some phones tint emoji with the current paint, so never let a frame's or
    // banner's colour (like the pink Sunset gradient) carry over to a sticker.
    ctx.fillStyle = "#000";
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.shadowColor = "transparent"; ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0;
    if ("filter" in ctx) ctx.filter = "none";
    const art = emojiImage(text); // the Look's picture of it, when there is one
    if (art) ctx.drawImage(art.img, art.sx, art.sy, art.sw, art.sh, -px * 0.55, -px * 0.55, px * 1.1, px * 1.1);
    else ctx.fillText(text, 0, ty);
    ctx.restore();
    return;
  }
  const x = -w / 2, y = -h / 2;
  switch (layer.style) {
    case "ribbon": {
      const n = h * 0.35;
      ctx.fillStyle = "#f4577e";
      ctx.shadowColor = "rgba(0,0,0,.25)"; ctx.shadowBlur = px * 0.25; ctx.shadowOffsetY = px * 0.06;
      ctx.beginPath();
      ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w - n, 0); ctx.lineTo(x + w, y + h);
      ctx.lineTo(x, y + h); ctx.lineTo(x + n, 0); ctx.closePath(); ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.fillStyle = "#fff"; ctx.fillText(text, 0, ty);
      break;
    }
    case "pill":
      ctx.fillStyle = "rgba(255,255,255,.94)";
      ctx.shadowColor = "rgba(0,0,0,.22)"; ctx.shadowBlur = px * 0.3; ctx.shadowOffsetY = px * 0.06;
      roundRect(ctx, x, y, w, h, h / 2); ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.fillStyle = "#e23d69"; ctx.fillText(text, 0, ty);
      break;
    case "tape": {
      ctx.fillStyle = "rgba(255,241,204,.9)";
      const z = h / 6;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + w, y);
      for (let i = 1; i <= 6; i++) ctx.lineTo(x + w - (i % 2 ? z * 0.7 : 0), y + i * z);
      ctx.lineTo(x, y + h);
      for (let i = 5; i >= 0; i--) ctx.lineTo(x + (i % 2 ? z * 0.7 : 0), y + i * z);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#5b4636"; ctx.fillText(text, 0, ty);
      break;
    }
    case "neon":
      ctx.shadowColor = "#ff3d8b";
      for (const blur of [px * 0.6, px * 0.3, px * 0.1]) { ctx.shadowBlur = blur; ctx.fillStyle = "#fff"; ctx.fillText(text, 0, ty); }
      break;
    case "bold":
      ctx.lineJoin = "round";
      ctx.lineWidth = px * 0.16; ctx.strokeStyle = "#000"; ctx.strokeText(text, 0, ty);
      ctx.fillStyle = "#fff"; ctx.fillText(text, 0, ty);
      break;
    case "dark":
      ctx.fillStyle = "rgba(0,0,0,.55)";
      roundRect(ctx, x, y, w, h, px * 0.25); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.fillText(text, 0, ty);
      break;
    case "candy": {
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,.25)"; ctx.shadowBlur = px * 0.25; ctx.shadowOffsetY = px * 0.06;
      roundRect(ctx, x, y, w, h, h / 2); ctx.fillStyle = "#fff"; ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.clip();
      ctx.fillStyle = "#d62839";
      const sw = h * 0.32;
      for (let sx = x - h; sx < x + w + h; sx += sw * 2) {
        ctx.beginPath(); ctx.moveTo(sx, y + h); ctx.lineTo(sx + sw, y + h); ctx.lineTo(sx + sw + h, y); ctx.lineTo(sx + h, y); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
      ctx.lineJoin = "round"; ctx.lineWidth = px * 0.18; ctx.strokeStyle = "#1f6f3f"; ctx.strokeText(text, 0, ty);
      ctx.fillStyle = "#fff"; ctx.fillText(text, 0, ty);
      break;
    }
    case "gold": {
      ctx.fillStyle = "rgba(20,16,8,.82)";
      roundRect(ctx, x, y, w, h, px * 0.2); ctx.fill();
      const g = ctx.createLinearGradient(0, -px / 2, 0, px / 2);
      g.addColorStop(0, "#fff1b8"); g.addColorStop(0.5, "#e0b44c"); g.addColorStop(1, "#a8741c");
      ctx.strokeStyle = "#c9a227"; ctx.lineWidth = px * 0.06;
      roundRect(ctx, x + px * 0.12, y + px * 0.12, w - px * 0.24, h - px * 0.24, px * 0.14); ctx.stroke();
      ctx.fillStyle = g; ctx.fillText(text, 0, ty);
      break;
    }
    case "frost": {
      const g = ctx.createLinearGradient(x, y, x + w, y + h);
      g.addColorStop(0, "rgba(235,248,255,.95)"); g.addColorStop(1, "rgba(180,220,250,.95)");
      ctx.shadowColor = "rgba(40,90,140,.3)"; ctx.shadowBlur = px * 0.3; ctx.shadowOffsetY = px * 0.05;
      roundRect(ctx, x, y, w, h, h / 2); ctx.fillStyle = g; ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.strokeStyle = "#fff"; ctx.lineWidth = px * 0.07; ctx.stroke();
      ctx.fillStyle = "#1d5f99"; ctx.fillText(text, 0, ty);
      break;
    }
    case "spooky":
      ctx.fillStyle = "#161616";
      roundRect(ctx, x, y, w, h, px * 0.2); ctx.fill();
      ctx.shadowColor = "#ff7a00"; ctx.shadowBlur = px * 0.35;
      ctx.fillStyle = "#ff8c1a"; ctx.fillText(text, 0, ty);
      break;
    case "stamp":
      ctx.shadowColor = "rgba(255,120,20,.9)"; ctx.shadowBlur = px * 0.35;
      ctx.fillStyle = "#ff9a3c"; ctx.fillText(text, 0, ty);
      break;
    default:
      ctx.fillStyle = "#fff"; ctx.fillText(text, 0, ty);
  }
  ctx.restore();
}

function drawScene(ctx, img, edit) {
  const f = frameBox(edit.frame, img.width, img.height);
  ctx.save(); drawFrameUnder(ctx, f); ctx.restore();
  ctx.save(); drawPhoto(ctx, filtered(img, edit.filter), f); ctx.restore();
  for (const layer of edit.layers) drawLayer(ctx, layer, f.W, f.H);
  return f;
}

/** Renders the decorated photo to a JPEG blob. */
const emojiOf = (edit) => (edit?.layers || []).filter((l) => l.kind === "emoji").map((l) => l.text);

export async function renderEdit(source, edit) {
  await emojiArtReady(emojiOf(edit));
  const img = await createImageBitmap(source);
  const f = frameBox(edit.frame, img.width, img.height);
  const canvas = document.createElement("canvas");
  canvas.width = f.W; canvas.height = f.H;
  drawScene(canvas.getContext("2d"), img, edit);
  img.close?.();
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("Couldn't save that photo."))), "image/jpeg", 0.88));
}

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
          <div class="ed-chips">${BANNER_STYLES.map((s) => html`<button class="ed-chip ${s.id === current ? "on" : ""}" data-ed-style="${s.id}">${s.label}</button>`).joinHtml("")}</div>
          <form class="ed-own" data-ed-form>
            <input name="t" maxlength="40" autocomplete="off" placeholder="${editing ? "Edit text" : "Type your own words…"}" value="${editing ? esc(L.text) : ""}">
            <button class="btn small" type="submit">${editing ? "Done" : "Add"}</button>
          </form>
          ${editing ? "" : html`<div class="phrases">${phrases.map((p) => html`<button class="phrase" data-ed-phrase="${esc(p)}">${esc(p)}</button>`).joinHtml("")}</div>`}`;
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
              }).joinHtml("")}${(HOLIDAY_EFFECTS[h.id] || []).map((id) => html`<button class="ed-chip ${id === edit.effect ? "on" : ""}" data-ed-effect="${id}">${effectLabel(id)}</button>`).joinHtml("")}</span></div>
            <div class="phrases">${h.phrases.map((p) => html`<button class="phrase" data-ed-phrase="${esc(p)}" data-ed-pstyle="${h.style}">${esc(p)}</button>`).joinHtml("")}</div>
            <div class="stickers small">${h.stickers.map((st) => html`<button data-ed-sticker="${st}">${st}</button>`).joinHtml("")}</div>
          </section>`).joinHtml("");
      } else {
        panel.innerHTML = html`<div class="ed-sub">✨ Animated</div>
          <div class="frame-grid">${EFFECTS.map((fx) => html`<button class="ed-chip ${fx.id === edit.effect ? "on" : ""}" data-ed-effect="${fx.id}">${fx.label}</button>`).joinHtml("")}</div>
          <div class="ed-sub">Frames</div>
          <div class="frame-grid">${FRAMES.filter((fr) => !fr.holiday).map((fr) => html`<button class="ed-chip ${fr.id === edit.frame ? "on" : ""}" data-ed-frame="${fr.id}">${fr.label}</button>`).joinHtml("")}</div>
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
          const blob = edit.layers.length || edit.frame !== "none" || (edit.filter && edit.filter !== "none") || edit.effect ? await renderEdit(source, edit) : source;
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
