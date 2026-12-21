// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Restore from the backup on this phone. Only what's missing from the account comes back, and never anything
// deleted on purpose (the database keeps a list: deleted_items). Your things go straight back; the other
// person's are handed over, and come back only when they tap "Put back" on their own phone.
import { api, state } from "./state.js";
import { friendlyError, partner, partnerName, toast } from "./helpers.js";
import { KINDS, backupFile, filesOf, keyOf, readBackup } from "./backup.js";
import { closeOverlay, openOverlay } from "./compose.js";
import { refresh } from "./data.js";
import { logFailure } from "./errors.js";
import { readJSON, saveLocal } from "../features/storage.js";
import { html } from "../features/html.js";

const GIVEN_KEY = "daily-us-handed-over"; // files this phone left for the other person: tidied once they're taken
let plan = null; // what the open restore sheet would do
let offered = null; // handovers waiting for this account, while their sheet is open

/** A row as it goes back to the database (nothing the app added for itself). */
const clean = (row) => Object.fromEntries(Object.entries(row).filter(([k, v]) => !k.startsWith("_") && v !== undefined));
const listOf = (counts) => KINDS.filter((k) => counts[k.kind]).map((k) => `${counts[k.kind]} ${k.label}`).join(", ");

/** Works out what's missing: { mine: [[kind, rows]], theirs: [[kind, rows]], counts }. */
export async function planRestore() {
  const data = await readBackup();
  if (!data) throw new Error("There's no backup on this phone yet.");
  const gone = new Set((await api.listDeleted()).map((d) => `${d.kind}:${d.item_key}`));
  const me = state.userId, other = partner()?.user_id;
  const out = { mine: [], theirs: [], counts: {}, theirCount: 0, savedAt: data.savedAt };
  for (const k of KINDS) {
    const rows = (data.rows[k.kind] || []).filter((r) => r && typeof r === "object" && !gone.has(`${k.table}:${keyOf(k, r)}`));
    if (!rows.length) continue;
    const have = await api.existingKeys(k.table, k.key, rows);
    const missing = rows.filter((r) => !have.has(keyOf(k, r)));
    const mine = missing.filter((r) => !k.owner || r[k.owner] === me), theirs = missing.filter((r) => k.owner && other && r[k.owner] === other);
    if (mine.length) out.mine.push([k, mine]);
    if (theirs.length) out.theirs.push([k, theirs]);
    if (mine.length + theirs.length) out.counts[k.kind] = mine.length + theirs.length;
    out.theirCount += theirs.length;
  }
  return out;
}

/** Settings → Restore: shows what would come back first. */
export async function openRestore() {
  toast("Checking what's missing…");
  try { plan = await planRestore(); }
  catch (e) {
    const notReady = /deleted_items|relation|schema cache|does not exist/i.test(e?.message || "");
    toast(notReady ? "Restore needs a database update first." : friendlyError(e), 5000);
    if (!notReady) logFailure("restore: check")(e);
    return;
  }
  if (!plan.mine.length && !plan.theirs.length) { toast("Nothing is missing. Everything in the backup is still here.", 4000); return; }
  const when = new Date(plan.savedAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  openOverlay(html`<div id="restore-sheet"><div class="sheet-head"><button class="link" data-action="close-overlay">Cancel</button><b>Restore</b><span></span></div>
    <div class="sheet-scroll exp-body">
      <p>From your backup of ${when}, these are missing and can go back:</p>
      <p><b>${listOf(plan.counts)}</b></p>
      <p class="muted small">Anything deleted on purpose stays deleted.${plan.theirCount
        ? ` ${plan.theirCount} of these are ${partnerName()}'s: they'll be asked to put them back on their phone.`
        : ""}</p>
      <button class="btn primary wide" data-action="restore-go">Put them back</button>
    </div></div>`);
}

/** Puts a row's files back from the backup; false if one is missing. */
async function filesBack(row, to = (p) => p) {
  for (const path of filesOf(row)) {
    const blob = await backupFile(path);
    if (!blob) return false;
    await api.putBackFile(to(path), blob);
  }
  return true;
}

async function runRestore() {
  const p = plan; plan = null;
  closeOverlay();
  if (!p) return;
  let back = 0, failed = 0, handed = 0;
  for (const [k, rows] of p.mine) {
    const ok = [];
    for (const row of rows) {
      try { if (await filesBack(row)) ok.push(clean(row)); else failed += 1; }
      catch (e) { failed += 1; logFailure("restore: file")(e); }
    }
    for (const row of ok) { // one at a time: one that can't go back yet doesn't hold up the rest
      try { await api.putBack(k.table, [row], k.key, k.conflict); back += 1; }
      catch (e) { failed += 1; logFailure(`restore: ${k.table}`)(e); }
    }
    toast(`Putting back… ${back}`);
  }
  const me = state.userId, other = partner()?.user_id, given = readJSON(GIVEN_KEY, []);
  for (const [k, rows] of p.theirs) {
    for (const row of rows) {
      try {
        const files = filesOf(row).map((path) => ({ path, at: `${me}/handover/${path}` }));
        if (!(await filesBack(row, (path) => `${me}/handover/${path}`))) { failed += 1; continue; }
        given.push(...files.map((f) => f.at));
        await api.handOver([{ to_user: other, kind: k.table, item: clean(row), files }]);
        handed += 1;
      } catch (e) { failed += 1; logFailure("restore: hand over")(e); }
    }
  }
  saveLocal(GIVEN_KEY, JSON.stringify([...new Set(given)]));
  await refresh();
  toast([back ? `Put back ${back}.` : "", handed ? `${handed} are waiting for ${partnerName()} to put back.` : "",
    failed ? `${failed} couldn't go back yet. Try again later.` : ""].filter(Boolean).join(" ") || "Done.", 6000);
}

/** On opening: things the other person's backup has of yours, and tidying what you handed over. */
export async function checkHandovers() {
  if (!state.userId || offered) return;
  let all;
  try { all = await api.listHandovers(); }
  catch { return; } // the database update for restore isn't run yet
  tidyGiven(all);
  const mine = all.filter((h) => h.to_user === state.userId && KINDS.some((k) => k.table === h.kind));
  if (!mine.length || document.getElementById("handover-sheet")) return;
  offered = mine;
  const counts = {};
  mine.forEach((h) => { const k = KINDS.find((x) => x.table === h.kind); counts[k.kind] = (counts[k.kind] || 0) + 1; });
  openOverlay(html`<div id="handover-sheet"><div class="sheet-head"><button class="link"
      data-action="handover-later">Not now</button><b>Put back?</b><span></span></div>
    <div class="sheet-scroll exp-body">
      <p>${partnerName()}'s backup has things of yours that went missing:</p>
      <p><b>${listOf(counts)}</b></p>
      <button class="btn primary wide" data-action="handover-take">Put them back</button>
      <button class="link" data-action="handover-no">No thanks</button>
    </div></div>`);
}

async function takeHandovers() {
  const list = offered || []; offered = null;
  closeOverlay();
  const me = state.userId, done = [];
  let failed = 0;
  for (const k of KINDS) {
    for (const h of list.filter((x) => x.kind === k.table)) {
      try {
        const row = h.item;
        if (k.owner && row[k.owner] !== me) { done.push(h.id); continue; } // not yours: never added
        for (const f of h.files || []) {
          if (!String(f.path).startsWith(`${me}/`)) throw new Error("file outside your folder");
          await api.putBackFile(f.path, await api.fetchFile(f.at));
        }
        await api.putBack(k.table, [row], k.key, k.conflict);
        done.push(h.id);
      } catch (e) { failed += 1; logFailure("restore: put back handed over")(e); }
    }
  }
  await api.dropHandovers(done).catch(logFailure("restore: clear handovers"));
  await refresh();
  toast(failed ? `Put back ${done.length}. ${failed} couldn't go back yet; you'll be asked again.` : `Put back ${done.length} 💗`, 5000);
}

/** Files this phone handed over that have been taken (or turned down) are removed. */
function tidyGiven(all) {
  const given = readJSON(GIVEN_KEY, []);
  if (!given.length) return;
  const waiting = new Set(all.filter((h) => h.from_user === state.userId).flatMap((h) => (h.files || []).map((f) => f.at)));
  const done = given.filter((p) => !waiting.has(p));
  if (!done.length) return;
  api.removeFiles(done).then(() => saveLocal(GIVEN_KEY, JSON.stringify(given.filter((p) => waiting.has(p)))))
    .catch(logFailure("restore: tidy handed-over files"));
}

export const actions = {
  "restore-open": () => { openRestore(); },
  "restore-go": () => { runRestore(); },
  "handover-take": () => { takeHandovers(); },
  "handover-later": () => { offered = null; closeOverlay(); },
  "handover-no": async () => {
    const ids = (offered || []).map((h) => h.id); offered = null;
    closeOverlay();
    await api.dropHandovers(ids).catch(logFailure("restore: turn down handovers"));
  }
};
