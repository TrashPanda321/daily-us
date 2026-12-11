// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Weekly / monthly recaps: grouping, stats and the shareable collage image.
import { dayKey } from "../data/backend.js";

export function parseDay(key) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function addDays(date, n) {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}

/** Monday of the week containing `date`. */
function weekStart(date) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

export const periodKeyFor = (kind, day) =>
  kind === "week" ? dayKey(weekStart(parseDay(day))) : day.slice(0, 7);

/** All day keys in a week ("YYYY-MM-DD" of its Monday) or month ("YYYY-MM"). */
export function periodDays(kind, key) {
  if (kind === "week") return Array.from({ length: 7 }, (_, i) => dayKey(addDays(parseDay(key), i)));
  const [y, m] = key.split("-").map(Number);
  const count = new Date(y, m, 0).getDate();
  return Array.from({ length: count }, (_, i) => dayKey(new Date(y, m - 1, i + 1)));
}

/** The week or month before (dir -1) or after (dir 1) this one. */
export function shiftPeriod(kind, key, dir) {
  if (kind === "week") return dayKey(addDays(parseDay(key), 7 * dir));
  const [y, m] = key.split("-").map(Number);
  return dayKey(new Date(y, m - 1 + dir, 1)).slice(0, 7);
}

/** Periods that have at least one photo, newest first. */
export function periods(kind, photos, extras) {
  const keys = new Set([...photos, ...extras].map((p) => periodKeyFor(kind, p.day)));
  return [...keys].sort().reverse();
}

export function periodTitle(kind, key) {
  const now = new Date();
  if (kind === "week") {
    const start = parseDay(key);
    const thisWeek = dayKey(weekStart(now));
    if (key === thisWeek) return "This week";
    if (key === dayKey(addDays(weekStart(now), -7))) return "Last week";
    const end = addDays(start, 6);
    const sameMonth = start.getMonth() === end.getMonth();
    const a = start.toLocaleDateString(undefined, { month: "short", day: "numeric" });
    const b = end.toLocaleDateString(undefined, sameMonth ? { day: "numeric" } : { month: "short", day: "numeric" });
    return `${a} – ${b}`;
  }
  const [y, m] = key.split("-").map(Number);
  const label = new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });
  return key === dayKey(now).slice(0, 7) ? `This month · ${label}` : label;
}

export function periodLabel(kind, key) {
  if (kind === "month") {
    const [y, m] = key.split("-").map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });
  }
  const start = parseDay(key), end = addDays(start, 6);
  return `${start.toLocaleDateString(undefined, { month: "short", day: "numeric" })} – ${end.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`;
}

/** Stats for a set of days. Only counts days up to today. */
export function periodStats(dayKeys, photos, extras, myId) {
  const todayKey = dayKey(new Date());
  const inRange = new Set(dayKeys);
  const mains = photos.filter((p) => inRange.has(p.day));
  const mine = new Set(mains.filter((p) => p.user_id === myId).map((p) => p.day));
  const theirs = new Set(mains.filter((p) => p.user_id !== myId).map((p) => p.day));
  let together = 0, best = 0, run = 0;
  for (const d of dayKeys) {
    if (d > todayKey) break;
    if (mine.has(d) && theirs.has(d)) { together++; run++; best = Math.max(best, run); } else run = 0;
  }
  const elapsed = dayKeys.filter((d) => d <= todayKey).length;
  const photoCount = mains.length + extras.filter((e) => inRange.has(e.day)).length;
  return { together, elapsed, total: dayKeys.length, best, mineDays: mine.size, theirDays: theirs.size, photoCount };
}

/** Calendar layout for a month: leading blanks so the 1st lands on its weekday (Mon first). */
export function monthGrid(key) {
  const days = periodDays("month", key);
  const lead = (parseDay(days[0]).getDay() + 6) % 7;
  return [...Array(lead).fill(null), ...days];
}

export const weekdayLetters = () =>
  Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(undefined, { weekday: "narrow" }));

// ---------------------------------------------------------------------------
// Collage image

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
}

/** Turn a photo into something drawable. createImageBitmap can fail on some phones and
 * some files, so fall back to a plain <img>. */
async function decode(blob) {
  try { return await createImageBitmap(blob); } catch { /* try the other way */ }
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    return img;
  } finally { URL.revokeObjectURL(url); }
}

async function loadPicture(loadBlob, path) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try { return await decode(await loadBlob(path, attempt)); }
    catch { await new Promise((r) => setTimeout(r, 400 * (attempt + 1))); }
  }
  return null;
}

function drawCover(ctx, bmp, x, y, w, h) {
  const bw = bmp.naturalWidth || bmp.width, bh = bmp.naturalHeight || bmp.height;
  const scale = Math.max(w / bw, h / bh);
  const sw = w / scale, sh = h / scale;
  ctx.drawImage(bmp, (bw - sw) / 2, (bh - sh) / 2, sw, sh, x, y, w, h);
}

/**
 * Draws a 1080×1350 recap card.
 *  cells: [{ day, mine: path|null, theirs: path|null }] (null entries = blank calendar slots)
 *  loadBlob(path) -> Promise<Blob>
 */
/** The heart on a blurred photo's badge (24×24), shared with the app. */
export const HEART_PATH = "M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.8 4.5c2.2 0 3.7 1.2 5.2 3 1.5-1.8 3-3 5.2-3 3.8 0 5.9 3.9 4.4 7.3C19.5 16.4 12 21 12 21z";

/** A blurred photo: drawn tiny then stretched, so nothing can be made out, with the app's heart badge on top. */
function drawBlurred(ctx, bmp, { x, y, w, h, r }) {
  const tiny = document.createElement("canvas"); tiny.width = 6; tiny.height = 8;
  tiny.getContext("2d").drawImage(bmp, 0, 0, tiny.width, tiny.height);
  ctx.save(); roundRect(ctx, x, y, w, h, r); ctx.clip();
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
  ctx.drawImage(tiny, x, y, w, h);
  ctx.fillStyle = "rgba(244, 87, 126, .16)"; ctx.fillRect(x, y, w, h);
  const d = Math.round(Math.min(w, h) * 0.42), cx = x + w / 2, cy = y + h / 2;
  ctx.beginPath(); ctx.arc(cx, cy, d / 2, 0, Math.PI * 2); ctx.fillStyle = "#f4577e"; ctx.fill();
  ctx.lineWidth = Math.max(2, d * 0.05); ctx.strokeStyle = "rgba(255,255,255,.4)"; ctx.stroke();
  const k = d * 0.55 / 24; ctx.translate(cx - 12 * k, cy - 12.5 * k); ctx.scale(k, k);
  ctx.fillStyle = "#ffffff"; ctx.fill(new Path2D(HEART_PATH));
  ctx.restore();
}

export async function drawCollage({ kind, title, subtitle, stats, cells, myName, partnerName, loadBlob }) {
  const W = 1080, H = 1350, PAD = 64;
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  const font = (w, s) => `${w} ${s}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;

  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#fff7f8"); bg.addColorStop(1, "#fde3ea");
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = "#2b1f24";
  ctx.font = font(800, 76); ctx.fillText(title, PAD, PAD + 70);
  ctx.fillStyle = "#8a7a80";
  ctx.font = font(600, 34); ctx.fillText(subtitle, PAD, PAD + 122);

  // Stat chips
  const chips = [
    [`${stats.together}`, `day${stats.together === 1 ? "" : "s"} together`],
    [`${stats.photoCount}`, `photo${stats.photoCount === 1 ? "" : "s"}`],
    [`${stats.best}`, "best streak"],
  ];
  const chipW = (W - PAD * 2 - 24 * 2) / 3, chipY = PAD + 160, chipH = 132;
  chips.forEach(([n, label], i) => {
    const x = PAD + i * (chipW + 24);
    ctx.fillStyle = "#ffffff"; roundRect(ctx, x, chipY, chipW, chipH, 28); ctx.fill();
    ctx.fillStyle = "#f4577e"; ctx.font = font(800, 56); ctx.fillText(n, x + 28, chipY + 66);
    ctx.fillStyle = "#8a7a80"; ctx.font = font(600, 26); ctx.fillText(label, x + 28, chipY + 106);
  });

  const gridTop = chipY + chipH + 48;
  const gap = 10;
  const colW = (W - PAD * 2 - gap * 6) / 7;
  const letters = weekdayLetters();
  ctx.font = font(700, 26); ctx.fillStyle = "#8a7a80"; ctx.textAlign = "center";
  letters.forEach((l, i) => ctx.fillText(l, PAD + i * (colW + gap) + colW / 2, gridTop));
  ctx.textAlign = "left";

  // Lay out cells and remember where each photo goes, then draw photos one by one
  // (decoding them one at a time keeps memory low on phones).
  const jobs = [];
  if (kind === "week") {
    const rowTop = gridTop + 28;
    const rowH = Math.min(colW * 1.9, (H - rowTop - 130 - 2 * 40 - 64) / 2);
    [["mine", myName], ["theirs", partnerName]].forEach(([who, name], r) => {
      const y = rowTop + r * (rowH + 64) + 40;
      ctx.fillStyle = "#2b1f24"; ctx.font = font(700, 30); ctx.fillText(name, PAD, y - 14);
      cells.forEach((c, i) => {
        const x = PAD + i * (colW + gap);
        ctx.fillStyle = "#f5eaed"; roundRect(ctx, x, y, colW, rowH, 16); ctx.fill();
        if (c?.[who]) jobs.push({ path: c[who], blur: c[`${who}Blur`], x, y, w: colW, h: rowH, r: 16 });
      });
    });
  } else {
    const rows = Math.ceil(cells.length / 7);
    const avail = H - (gridTop + 28) - 110;
    const cellH = Math.min(colW * 1.25, (avail - gap * (rows - 1)) / rows);
    cells.forEach((c, i) => {
      const x = PAD + (i % 7) * (colW + gap), y = gridTop + 28 + Math.floor(i / 7) * (cellH + gap);
      if (!c) return;
      ctx.fillStyle = "#f5eaed"; roundRect(ctx, x, y, colW, cellH, 14); ctx.fill();
      const half = colW / 2;
      if (c.mine) jobs.push({ path: c.mine, blur: c.mineBlur, x, y, w: c.theirs ? half : colW, h: cellH, r: 14, label: c.day });
      if (c.theirs) jobs.push({ path: c.theirs, blur: c.theirsBlur, x: c.mine ? x + half : x, y, w: c.mine ? half : colW, h: cellH, r: 14 });
      jobs.push({ dayNumber: Number(c.day.slice(8)), x, y });
    });
  }

  let missing = 0;
  for (const job of jobs) {
    if (job.path && job.blur) {
      const bmp = await loadPicture(loadBlob, job.path);
      if (!bmp) { missing += 1; continue; }
      drawBlurred(ctx, bmp, job);
      bmp.close?.();
      continue;
    }
    if (job.path) {
      const bmp = await loadPicture(loadBlob, job.path);
      if (!bmp) { missing += 1; continue; }
      ctx.save(); roundRect(ctx, job.x, job.y, job.w, job.h, job.r); ctx.clip();
      drawCover(ctx, bmp, job.x, job.y, job.w, job.h);
      ctx.restore();
      bmp.close?.();
    }
  }
  // Day numbers last so they sit on top of photos
  for (const job of jobs) {
    if (job.dayNumber) {
      ctx.font = font(800, 24); ctx.fillStyle = "#ffffff";
      ctx.shadowColor = "rgba(0,0,0,.55)"; ctx.shadowBlur = 6;
      ctx.fillText(String(job.dayNumber), job.x + 8, job.y + 28);
      ctx.shadowBlur = 0;
    }
  }

  ctx.fillStyle = "#f4577e"; ctx.font = font(800, 32); ctx.textAlign = "center";
  ctx.fillText("Daily Us 💗", W / 2, H - 48);
  const blob = await new Promise((res) => canvas.toBlob(res, "image/jpeg", 0.9));
  return { blob, missing };
}
