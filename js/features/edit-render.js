// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Daily Us — turning a photo's edit (banners, stickers, frames, filters, effects) into the finished picture.
// The same drawing is used for the editor's preview, so what you see is what's saved. The editor screen is editor.js.
import { frameBox, frameEmoji, drawFrameUnder, drawPhoto } from "./frames.js";
import { filtered } from "./filters.js";
import { emojiArtReady, emojiImage } from "./look.js";

export const SANS = `-apple-system, system-ui, "Segoe UI", Roboto, sans-serif`;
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
export function measure(ctx, layer, W) {
  const px = layer.s * W;
  if (layer.kind === "emoji") return { w: px * 1.15, h: px * 1.15, px };
  ctx.font = fontFor(layer, px);
  const tw = Math.max(ctx.measureText(layer.text || " ").width, px * 0.5);
  const pad = {
    ribbon: [1.2, 0.45],
    pill: [0.75, 0.4],
    tape: [0.7, 0.35],
    dark: [0.6, 0.35],
    neon: [0.35, 0.3],
    bold: [0.2, 0.15],
    stamp: [0.2, 0.1],
    candy: [0.75, 0.4],
    gold: [0.7, 0.4],
    frost: [0.75, 0.4],
    spooky: [0.6, 0.35]
  }[layer.style] || [0.4, 0.3];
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

export function drawScene(ctx, img, edit) {
  const f = frameBox(edit.frame, img.width, img.height);
  ctx.save(); drawFrameUnder(ctx, f); ctx.restore();
  ctx.save(); drawPhoto(ctx, filtered(img, edit.filter), f); ctx.restore();
  for (const layer of edit.layers) drawLayer(ctx, layer, f.W, f.H);
  return f;
}

/** Renders the decorated photo to a JPEG blob. */
export const emojiOf = (edit) => (edit?.layers || []).filter((l) => l.kind === "emoji").map((l) => l.text);

export async function renderEdit(source, edit) {
  await emojiArtReady([...emojiOf(edit), ...frameEmoji(edit.frame)]);
  const img = await createImageBitmap(source);
  const f = frameBox(edit.frame, img.width, img.height);
  const canvas = document.createElement("canvas");
  canvas.width = f.W; canvas.height = f.H;
  drawScene(canvas.getContext("2d"), img, edit);
  img.close?.();
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("Couldn't save that photo."))), "image/jpeg", 0.88));
}

