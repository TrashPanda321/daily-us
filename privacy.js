// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Daily Us — keeping location private.
//
// Photos lose their hidden GPS data when the app redraws them. Videos are uploaded as
// they are, and phones write where a clip was filmed into the file (QuickTime "©xyz"
// and "com.apple.quicktime.location.ISO6709", e.g. "+38.7223-009.1393+012.000/",
// or the binary 3GPP "loci" box).
// We blank those out before upload. Only the metadata changes, never the video.

/** How precise a saved place is: 2 decimals is about 1 km, enough for a town. */
export const PLACE_DECIMALS = 2;
export const coarsen = (n) => +Number(n).toFixed(PLACE_DECIMALS);

// "+DD.DDDD-DDD.DDDD" with optional altitude and "CRSxxx", ending in "/".
const ISO6709 = /[+-]\d{1,2}(?:\.\d+)?[+-]\d{1,3}(?:\.\d+)?(?:[+-]\d+(?:\.\d+)?)?(?:CRS[A-Za-z0-9_:]{1,40})?\//g;

/** Finds the top-level "moov" box (the file's metadata). */
function findMoov(buf) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let p = 0;
  while (p + 8 <= buf.length) {
    let size = dv.getUint32(p);
    const type = String.fromCharCode(buf[p + 4], buf[p + 5], buf[p + 6], buf[p + 7]);
    if (size === 1) {
      if (p + 16 > buf.length) return null;
      size = Number(dv.getBigUint64(p + 8));
    } else if (size === 0) size = buf.length - p;
    if (size < 8) return null;
    if (type === "moov") return [p, Math.min(buf.length, p + size)];
    p += size;
  }
  return null;
}

/** Returns { blob, removed }: the clip with any filming location blanked out. */
export async function stripVideoLocation(file) {
  const buf = new Uint8Array(await file.arrayBuffer());
  const moov = findMoov(buf);
  if (!moov) return { blob: file, removed: 0 };
  const [start, end] = moov;
  // One byte per character, so string positions match byte positions.
  const text = new TextDecoder("latin1").decode(buf.subarray(start, end));
  let removed = 0;
  for (const m of text.matchAll(ISO6709)) {
    for (let i = 0; i < m[0].length; i++) {
      const c = m[0].charCodeAt(i);
      if (c >= 48 && c <= 57) buf[start + m.index + i] = 48; // digit -> "0", same length
    }
    removed++;
  }
  // 3GPP "loci" box (some Android phones): binary longitude, latitude, altitude.
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  for (let i = text.indexOf("loci"); i >= 4; i = text.indexOf("loci", i + 4)) {
    const box = start + i - 4, size = dv.getUint32(box);
    if (size < 28 || box + size > end) continue;
    let q = box + 8 + 4 + 2;                       // header, version/flags, language
    while (q < box + size && buf[q] !== 0) q++;    // place name (text, ends with 0)
    q += 2;                                        // the 0, then "role"
    if (q + 12 > box + size) continue;
    buf.fill(0, q, q + 12);
    for (let k = box + 14; k < q - 2; k++) buf[k] = 32; // blank the place name too
    removed++;
  }
  return removed ? { blob: new Blob([buf], { type: file.type }), removed } : { blob: file, removed: 0 };
}
