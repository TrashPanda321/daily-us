// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// The backup on this phone: once a week, everything on the account (photos, clips, voice notes and all the
// rows) is kept in the app's own storage, so it survives if the database is ever lost. There's only ever
// one per account: each run adds the files that are new, drops the ones that were deleted, and replaces
// the rows. Signing out leaves it; signing back in carries on from it. It's only shown to its own account.
import { api, state } from "./state.js";
import { SHARED } from "./store.js";
import { isMember } from "./helpers.js";
import { logFailure } from "./errors.js";
import { readJSON, saveLocal } from "../features/storage.js";
import { icon } from "../features/look.js";
import { html } from "../features/html.js";

export const BACKUP_CACHE = "daily-us-backup"; // + "-" + the account's id
const INFO_KEY = "daily-us-backup-info"; // { [account id]: { at, files, failed, done } }
const cacheName = () => `${BACKUP_CACHE}-${state.userId}`;
const WEEK = 7 * 864e5;
const ROWS = "/__backup__/data.json", FILE = "/__backup__/file/";

/** What a restore can put back: where each kind lives, whose it is, and what tells rows apart (in this order). */
export const KINDS = [
  { kind: "photos", table: "photos", owner: "user_id", key: ["id"], label: "photos" },
  { kind: "extras", table: "extras", owner: "user_id", key: ["id"], label: "extra photos and clips" },
  { kind: "countdowns", table: "countdowns", owner: "created_by", key: ["id"], label: "countdowns" },
  { kind: "trips", table: "trips", owner: "created_by", key: ["id"], label: "trips" },
  { kind: "dayNotes", table: "day_notes", owner: null, key: ["id"], label: "day notes" },
  { kind: "bucket", table: "bucket_items", owner: "created_by", key: ["id"], label: "bucket list items" },
  { kind: "cycle", table: "cycle_starts", owner: "user_id", key: ["user_id", "day"], label: "period days" },
  { kind: "pupMoments", table: "pup_moments", owner: "user_id", key: ["id"], label: "pup moments" },
  { kind: "reactions", table: "reactions", owner: "user_id", key: ["id"], label: "reactions" },
  { kind: "notes", table: "notes", owner: "from_user", key: ["id"], label: "love notes" },
  { kind: "pupTags", table: "pup_tags", owner: "tagged_by", key: ["item_id"], label: "pup tags" },
  { kind: "cdSecrets", table: "countdown_secrets", owner: "user_id", key: ["countdown_id", "user_id"], label: "countdown surprises" },
  { kind: "moods", table: "moods", owner: "user_id", key: ["user_id", "day"], label: "moods" },
  // a letter goes back only with its words (one written to you that you hadn't opened is back up on their phone)
  { kind: "letters", table: "letters", owner: "from_user", key: ["id"], label: "open-when letters", ok: (r) => typeof r.body === "string" },
  { kind: "gifts", table: "gifts", owner: "from_user", key: ["id"], label: "hidden gifts" },
  { kind: "cdReplies", table: "countdown_replies", owner: "user_id", key: ["countdown_id", "user_id"], label: "countdown answers" },
  { kind: "gameAnswers", table: "game_answers", owner: "user_id", key: ["id"], label: "game answers" }
];
export const keyOf = (k, row) => k.key.map((c) => row[c] ?? "").join("|");
/** Every stored file a row points to. */
export const filesOf = (row) => [...pathsIn(row)];

let running = null; // the run in progress, if any: { done, total }
let onProgress = () => {};
/** What to call as a run moves along (Settings redraws its card). */
export function watchBackup(fn) { onProgress = fn; }

export const backupInfo = () => (state.userId ? readJSON(INFO_KEY, {})[state.userId] || null : null);

/** Every stored file named anywhere in a value (any field called path or …_path, however deep). */
export function pathsIn(value, out = new Set()) {
  const walk = (v, key) => {
    if (typeof v === "string") { if (/(^|_)path$/.test(key) && v) out.add(v); return; }
    if (Array.isArray(v)) { v.forEach((x) => walk(x, key)); return; }
    if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) walk(x, k);
  };
  walk(value, "");
  return out;
}
/** Everything on the account that's backed up: all of it but the naughty games (naughty.js), which stay out, photos too. */
function backupRows() {
  const rows = Object.fromEntries(SHARED.map((k) => [k, state[k]]));
  const r = rows.rounds;
  if (r && Array.isArray(r.rounds)) {
    const out = new Set(r.rounds.filter((x) => x.kind === "dare" || x.state?.naughty).map((x) => x.id));
    const keep = (list) => (Array.isArray(list) ? list.filter((x) => !out.has(x.round_id)) : list);
    rows.rounds = { ...r, rounds: r.rounds.filter((x) => !out.has(x.id)), events: keep(r.events), answers: keep(r.answers), answered: keep(r.answered) };
  }
  return rows;
}
/** Every stored file the account points to (photos, originals, clips, voice notes…). */
export const backupPaths = () => [...pathsIn(backupRows())];

/** Each time the app opens: forget what was deleted on purpose, then the weekly run if it's due. */
export function backupOnOpen() {
  return pruneBackup().catch(logFailure("backup: prune")).then(() => backupIfDue());
}

/** Runs the backup if the last full one is a week old (or never finished). */
export function backupIfDue() {
  const info = backupInfo();
  if (info?.done && Date.now() - info.at < WEEK) return null;
  return runBackup();
}

/** Brings the backup up to date now. */
export function runBackup() {
  if (running || !globalThis.caches || !state.userId || state.loadError || !isMember()) return running?.promise || null;
  running = { done: 0, total: 0 };
  running.promise = backUp().catch(logFailure("backup")).finally(() => { running = null; onProgress(); });
  return running.promise;
}

async function backUp() {
  navigator.storage?.persist?.().catch(logFailure("backup: keep storage")); // ask the phone not to clear it when space runs low
  const userId = state.userId, cache = await caches.open(cacheName());
  const want = backupPaths(), have = new Set((await cache.keys()).map((r) => new URL(r.url).pathname));
  const missing = want.filter((p) => !have.has(FILE + p));
  // Far fewer files than last time is more likely a bad load than deleting: keep the old backup as it is.
  const kept = [...have].filter((p) => p.startsWith(FILE)).length;
  if (kept >= 10 && want.length < kept * 0.8) throw new Error(`backup skipped: ${want.length} files now, ${kept} last time`);
  running.total = missing.length;
  let failed = 0;
  for (const path of missing) {
    if (state.userId !== userId) return; // signed out: stop here, the rest comes next time
    try {
      const blob = await api.fetchFile(path);
      await cache.put(new Request(FILE + path), new Response(blob, { headers: { "content-type": blob.type || "application/octet-stream" } }));
    } catch (e) {
      failed += 1;
      if (e?.name === "QuotaExceededError") throw e; // the phone is full: stop and say so in the Problem log
      logFailure("backup: file")(e);
    }
    running.done += 1;
    onProgress();
  }
  if (state.userId !== userId) return;
  const rows = backupRows();
  const data = { app: "Daily Us", savedAt: new Date().toISOString(), userId: state.userId, rows };
  await cache.put(new Request(ROWS), new Response(JSON.stringify(data), { headers: { "content-type": "application/json" } }));
  const keep = new Set([ROWS, ...want.map((p) => FILE + p)]);
  for (const r of await cache.keys()) if (!keep.has(new URL(r.url).pathname)) await cache.delete(r); // deleted since: gone here too
  const all = readJSON(INFO_KEY, {});
  all[userId] = { at: Date.now(), files: want.length - failed, failed, done: !failed }; // with gaps, tries again next open
  saveLocal(INFO_KEY, JSON.stringify(all));
}

/** The rows in the backup ({ savedAt, rows }), or null. */
export async function readBackup() {
  const res = await (await caches.open(cacheName())).match(ROWS);
  return res ? res.json() : null;
}
/** A file from the backup, or null. */
export async function backupFile(path) {
  const res = await (await caches.open(cacheName())).match(FILE + path);
  return res ? res.blob() : null;
}

const PRUNED_KEY = "daily-us-backup-pruned"; // { [account id]: time of the last deletion seen }
/** Takes out of the backup whatever was deleted on purpose since last time, so a restore can't bring it back. */
export async function pruneBackup() {
  if (!state.userId || !globalThis.caches || !backupInfo()) return;
  const userId = state.userId, seen = readJSON(PRUNED_KEY, {});
  const gone = await api.listDeleted(seen[userId] || null);
  if (!gone.length || state.userId !== userId) return;
  const data = await readBackup();
  if (data) {
    const out = new Set(gone.map((d) => `${d.kind}:${d.item_key}`));
    for (const k of KINDS) if (Array.isArray(data.rows[k.kind])) data.rows[k.kind] = data.rows[k.kind].filter((r) => !out.has(`${k.table}:${keyOf(k, r)}`));
    const cache = await caches.open(cacheName()), still = pathsIn(data.rows);
    await cache.put(new Request(ROWS), new Response(JSON.stringify(data), { headers: { "content-type": "application/json" } }));
    for (const r of await cache.keys()) {
      const p = new URL(r.url).pathname;
      if (p.startsWith(FILE) && !still.has(p.slice(FILE.length))) await cache.delete(r);
    }
  }
  seen[userId] = gone.at(-1).at;
  saveLocal(PRUNED_KEY, JSON.stringify(seen));
}

/** The files for "Save to Files": the rows as data.json, then each stored file under files/. */
export async function backupEntries() {
  const cache = await caches.open(cacheName()), when = new Date(backupInfo()?.at || Date.now());
  const day = when.toISOString().slice(0, 10);
  const get = (r) => async () => { const res = await cache.match(r); if (!res) throw new Error("missing from the backup"); return res.blob(); };
  return (await cache.keys()).map((r) => {
    const p = new URL(r.url).pathname;
    return { day, when, line: null, get: get(r), name: p === ROWS ? "data.json" : `files/${p.slice(FILE.length)}` };
  });
}

const dateOf = (at) => new Date(at).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });

/** Settings: when it last ran, and the buttons. */
export function backupCard() {
  const info = backupInfo(), r = running;
  const status = r
    ? html`Backing up… ${r.total ? `${r.done} of ${r.total} new files` : ""}`
    : info
      ? html`Last backup ${dateOf(info.at)} · ${info.files} file${info.files === 1 ? "" : "s"}${info.failed
        ? ` · ${info.failed} couldn't be saved, trying again next time`
        : ""}`
      : "No backup yet. The first one starts by itself.";
  return html`<div class="card notif" id="backup-card"><h2>${icon("phone", "📲")} Backup on this phone</h2>
    <p class="muted small">Everything on your account is saved on this phone once a week, by itself. Only the newest backup
      is kept, and it stays if you sign out.</p>
    <p class="small">${status}</p>
    <div class="row-buttons"><button class="btn" data-action="backup-now" ${r ? "disabled" : ""}>Back up now</button>
    ${info ? html`<button class="btn" data-action="backup-save" ${r ? "disabled" : ""}>${icon("download", "⬇︎")} Save to Files</button>
      <button class="btn" data-action="restore-open" ${r ? "disabled" : ""}>Restore…</button>` : ""}</div>
  </div>`;
}

/** "Couldn't load": the backup can still be saved when the account can't be reached (the passcode still applies). */
export function backupLink() {
  const info = backupInfo();
  return info ? html`<p class="muted small">A backup from ${dateOf(info.at)} is on this phone.</p>
    <button class="link" data-action="backup-save">Save it to Files</button>` : "";
}
