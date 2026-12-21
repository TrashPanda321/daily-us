// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// "Download all our photos": builds .zip files in the browser.
// Photos and videos are already compressed, so files are stored as they are (no deflate),
// which keeps this small and fast. Each zip is kept under PART_BYTES so a phone has
// only one part in memory at a time.

export const PART_BYTES = 150 * 1024 * 1024;

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function dosTime(d) {
  const date = ((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2);
  return { date, time };
}

/** A zip being put together: add files, then toBlob(). */
export class Zip {
  constructor() {
    this.parts = [];   // header bytes and file blobs, in order
    this.central = []; // central directory records
    this.offset = 0;
    this.count = 0;
    this.names = new Set();
  }
  get size() { return this.offset; }

  /** name: path inside the zip; data: Blob; when: Date */
  async add(name, data, when = new Date()) {
    name = this.unique(name);
    const bytes = new Uint8Array(await data.arrayBuffer());
    const crc = crc32(bytes);
    const nameBytes = new TextEncoder().encode(name);
    const { date, time } = dosTime(when instanceof Date && !isNaN(when) ? when : new Date());

    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true); // names are UTF-8
    local.setUint16(8, 0, true);      // stored
    local.setUint16(10, time, true);
    local.setUint16(12, date, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, bytes.length, true);
    local.setUint32(22, bytes.length, true);
    local.setUint16(26, nameBytes.length, true);
    local.setUint16(28, 0, true);

    const cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014b50, true);
    cen.setUint16(4, 20, true);
    cen.setUint16(6, 20, true);
    cen.setUint16(8, 0x0800, true);
    cen.setUint16(10, 0, true);
    cen.setUint16(12, time, true);
    cen.setUint16(14, date, true);
    cen.setUint32(16, crc, true);
    cen.setUint32(20, bytes.length, true);
    cen.setUint32(24, bytes.length, true);
    cen.setUint16(28, nameBytes.length, true);
    cen.setUint32(42, this.offset, true);

    this.parts.push(local.buffer, nameBytes, new Blob([bytes]));
    this.central.push(cen.buffer, nameBytes);
    this.offset += 30 + nameBytes.length + bytes.length;
    this.count += 1;
  }

  unique(name) {
    if (!this.names.has(name)) { this.names.add(name); return name; }
    const dot = name.lastIndexOf(".");
    for (let i = 2; ; i++) {
      const n = dot > 0 ? `${name.slice(0, dot)} (${i})${name.slice(dot)}` : `${name} (${i})`;
      if (!this.names.has(n)) { this.names.add(n); return n; }
    }
  }

  toBlob() {
    const cenSize = this.central.reduce((s, p) => s + p.byteLength, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, this.count, true);
    end.setUint16(10, this.count, true);
    end.setUint32(12, cenSize, true);
    end.setUint32(16, this.offset, true);
    return new Blob([...this.parts, ...this.central, end.buffer], { type: "application/zip" });
  }
}

/** Safe file and folder names on every phone and computer. */
export function cleanName(s) {
  return String(s || "").replace(/[\\/:*?"<>|\u0000-\u001f]/g, "").replace(/\s+/g, " ").trim().slice(0, 60) || "Someone";
}

export function fmtBytes(n) {
  if (n >= 1024 * 1024 * 1024) return `${(n / 1024 / 1024 / 1024).toFixed(1)} GB`;
  if (n >= 1024 * 1024) return `${Math.round(n / 1024 / 1024)} MB`;
  return `${Math.max(1, Math.round(n / 1024))} KB`;
}

/**
 * Hand a finished zip to the person. On iPhone and iPad the share sheet is the reliable
 * way to keep a file (Save to Files); elsewhere a normal download works.
 * Must be called straight from a tap.
 */
export async function saveZip(blob, name) {
  const file = new File([blob], name, { type: "application/zip" });
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (ios && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return "shared"; }
    catch (err) { if (err?.name === "AbortError") return "cancelled"; }
  }
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return "downloaded";
}
