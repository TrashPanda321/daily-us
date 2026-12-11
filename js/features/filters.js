// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Daily Us — photo filters. Done pixel by pixel so they look the same on every phone.

export const FILTERS = [
  { id: "none", label: "Original" },
  { id: "warm", label: "Warm", m: [1.08, 0, 0, 0, 1.02, 0, 0, 0, 0.9], add: [10, 4, -6] },
  { id: "cool", label: "Cool", m: [0.92, 0, 0, 0, 1, 0, 0, 0, 1.1], add: [-6, 2, 12] },
  { id: "golden", label: "Golden", m: [1.1, 0.05, 0, 0.03, 1.02, 0, 0, 0, 0.82], add: [14, 8, -10], vignette: 0.25 },
  { id: "rosy", label: "Rosy", m: [1.06, 0.02, 0.02, 0, 0.96, 0.02, 0.02, 0, 1.0], add: [14, 0, 8] },
  { id: "vivid", label: "Vivid", sat: 1.35, contrast: 1.12 },
  { id: "fade", label: "Faded", sat: 0.8, contrast: 0.85, add: [18, 18, 20] },
  { id: "vintage", label: "Vintage", m: [0.62, 0.32, 0.1, 0.3, 0.6, 0.12, 0.24, 0.32, 0.38], add: [20, 10, 0], contrast: 0.92, vignette: 0.35 },
  { id: "film", label: "Film", sat: 0.9, contrast: 1.05, add: [6, 4, 0], grain: 14, vignette: 0.3 },
  { id: "bw", label: "B&W", sat: 0 },
  { id: "noir", label: "Noir", sat: 0, contrast: 1.35, vignette: 0.45, grain: 8 },
];

const cache = new WeakMap();

/** Returns a canvas with the filter applied (or the source itself for "none"). */
export function filtered(source, id) {
  const f = FILTERS.find((x) => x.id === id);
  if (!f || f.id === "none") return source;
  let byId = cache.get(source);
  if (!byId) { byId = new Map(); cache.set(source, byId); }
  if (byId.has(id)) return byId.get(id);

  const w = source.width, h = source.height;
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(source, 0, 0);
  const img = ctx.getImageData(0, 0, w, h), d = img.data;
  const m = f.m, add = f.add || [0, 0, 0];
  const sat = f.sat ?? 1, con = f.contrast ?? 1, vig = f.vignette || 0, grain = f.grain || 0;
  const cx = w / 2, cy = h / 2, maxD = Math.hypot(cx, cy);
  let seed = 12345;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) - 0.5;
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i += 4) {
      let r = d[i], g = d[i + 1], b = d[i + 2];
      if (m) { const R = r, G = g, B = b; r = m[0] * R + m[1] * G + m[2] * B; g = m[3] * R + m[4] * G + m[5] * B; b = m[6] * R + m[7] * G + m[8] * B; }
      r += add[0]; g += add[1]; b += add[2];
      if (sat !== 1) { const l = 0.299 * r + 0.587 * g + 0.114 * b; r = l + (r - l) * sat; g = l + (g - l) * sat; b = l + (b - l) * sat; }
      if (con !== 1) { r = (r - 128) * con + 128; g = (g - 128) * con + 128; b = (b - 128) * con + 128; }
      if (vig) { const k = 1 - vig * Math.pow(Math.hypot(x - cx, y - cy) / maxD, 2.2); r *= k; g *= k; b *= k; }
      if (grain) { const n = rnd() * grain * 2; r += n; g += n; b += n; }
      d[i] = r; d[i + 1] = g; d[i + 2] = b; // Uint8ClampedArray clamps for us
    }
  }
  ctx.putImageData(img, 0, 0);
  byId.set(id, c);
  return c;
}
