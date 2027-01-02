// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Loading everything from the server and refreshing it.
import { shareReactLook } from "./reactions.js";
import { api, state } from "./state.js";
import { setWeather, updateMyWeather } from "./weather.js";
import { friendlyError, toast, today } from "./helpers.js";
import { refreshOpenRound } from "./rounds.js";
import { refreshNaughty } from "./naughty.js";
import { celebrateMilestones } from "./cards.js";
import { syncChatReads } from "./chat.js";
import { refreshDayNote } from "./day.js";
import { showNewDrawings } from "./notes.js";
import { render } from "./views.js";
import { syncMarks } from "./marks.js";
import { applyPrefs } from "./prefs.js";
import { setExtrasRows, setRows, setScreen } from "./store.js";
import { clearEventPupTags } from "./event-photos.js";
import { checkAppUpdate } from "./update.js";
import { keepTimeZone } from "./push.js";
import { logged } from "./errors.js";

let marksDone = false; // what you've opened and solved comes from your account once each time the app opens

// ---------- data ----------

// What the app loads: each list, where it goes, and the live tables that change it (none: it has no live updates and
// comes with a full load, or with a live change once it's a minute old). A full load runs them all; a live change
// only its own (v361: every change used to reload all 28 lists on both phones, several times at once).
// A read that gives nothing (undefined or null: failed, or not due) keeps what's showing. must: a failed read stops a
// full load (the app can't show without it). nullOk: null is an answer (no weather sharing yet, weather.sql not run).
const L = (tables, read, apply, must = false, nullOk = false) => ({ tables, read, apply, must, nullOk });
const LOADERS = [
  L([], () => api.getPrefs(), (v) => applyPrefs(v)), // before drawing: shows any that changed on another phone
  L([], () => (marksDone ? undefined : api.listMarks()), (v) => { marksDone = true; syncMarks(v); }), // undefined: try again next time
  L([], () => api.listMembers(), (v) => { setRows("members", v); keepTimeZone(); }, true),
  L(["photos"], () => api.listPhotos(), (v) => setRows("photos", v), true),
  L(["extras"], () => api.listExtras(), (v) => setExtrasRows(v), true),
  L([], () => (api.listWeather ? api.listWeather().catch(logged("load: weather")) : null), (v) => setWeather(v), false, true),
  L([], () => api.listCoverPicks(), (v) => v && setRows("coverPicks", v)), // missing (SQL not run yet): the one cover each, as before
  L([], () => api.listCoversHidden(), (v) => v && setRows("coversHidden", v)), // missing (checkin-covers-question.sql not run yet): no "Show me" switches
  L(["moods"], () => api.listMoods(), (v) => v && setRows("moods", v)), // missing (not run yet): moods come from the photos, as before
  L(["couple_settings"], () => api.getCoupleSettings(), (v) => v && setRows("couple", v)), // missing (explicit.sql not run yet): Steamy stays hot but tasteful
  L([], () => api.listCovers().catch(logged("load: covers")), // a failed read keeps what's showing
    (v) => v && setRows("covers", Object.fromEntries(v.filter((r) => r.cover).map((r) => [r.user_id, r.cover])))),
  ...[["reactions", "reactions"], ["notes", "notes"], ["countdowns", "countdowns"], ["trips", "trips"]]
    .map(([table, rows]) => L([table], () => api.list(table), (v) => v && setRows(rows, v))),
  L([], () => api.listSecrets(), (v) => v && setRows("cdSecrets", v)),
  L([], () => api.surpriseOwners(), (v) => v && setRows("cdSurprises", v)),
  L([], () => api.listReplies(), (v) => v && setRows("cdReplies", v)), // missing (SQL not run yet): no answer box
  L(["game_rounds", "round_events", "round_answers"], () => api.listRounds(), (v) => { if (v) { setRows("rounds", v); refreshOpenRound(); refreshNaughty(); } }),
  L(["game_answers"], () => api.listGames(today()),
    (v) => { if (v) { setRows("gameAnswers", v.answers); setRows("gamesWaiting", v.waiting); setRows("gameSets", v.sets || {}); } }),
  L(["pup_tags", "pup_moments"], () => api.listPups(), (v) => { if (v) { setRows("pupTags", v.tags); setRows("pupMoments", v.moments); clearEventPupTags(); } }),
  L(["bucket_items"], () => api.listBucket(), (v) => v && setRows("bucket", v)),
  L(["letters"], () => api.listLetters(), (v) => v && setRows("letters", v)),
  L([], () => api.listGifts(), (v) => v && setRows("gifts", v)), // missing (SQL not run yet): no gift
  L([], () => api.listReactLooks(), (v) => { if (v) { setRows("reactLooks", v); shareReactLook(); } }),
  L([], () => api.listCycle(), (v) => v && setRows("cycle", v)),
  L(["messages"], () => api.list("messages"), (v) => { if (v) { setRows("messages", v); syncChatReads(); } }),
  L(["day_notes"], () => api.list("day_notes"), (v) => v && setRows("dayNotes", v)),
];
/** The live tables the app listens to (main.js subscribes to these). */
export const LIVE_TABLES = [...new Set(LOADERS.flatMap((l) => l.tables))];

// A list that fails to load keeps what's showing (undefined); the next load tries again. The error names which.
const keep = (p) => Promise.resolve().then(p).catch(logged("load: a list"));
let untrackedAt = 0; // when the lists with no live updates were last loaded
/** Runs these loaders together (a few round trips, not a dozen), then puts each list in place, in order. */
async function runLoaders(list, { full }) {
  const values = await Promise.all(list.map((l) => (full && l.must ? l.read() : keep(l.read))));
  // (v361 audit: a failed list used to come back as null, so the settings and the opened marks were put in as nothing)
  list.forEach((l, i) => { if (values[i] !== undefined && (values[i] !== null || l.nullOk)) l.apply(values[i]); });
  if (list.some((l) => !l.tables.length)) untrackedAt = Date.now();
}

export async function loadAll() {
  try {
    await runLoaders(LOADERS, { full: true });
    setScreen({ loadError: null });
    setTimeout(() => checkAppUpdate(), 3000); // the Android app: a newer version, once a session, after the first load
  } catch (e) {
    // Keep showing what we already have; only block the screen if we have nothing.
    if (!state.members.length) setScreen({ loadError: friendlyError(e) });
    throw e;
  }
}

/** After a load: draw only what changed (a tap halfway through isn't lost) and what follows from new data. */
function afterLoad() {
  render({ quiet: true });
  refreshDayNote();
  celebrateMilestones();
  showNewDrawings();
  updateMyWeather(() => render({ quiet: true }));
}

// One load at a time (v361): calls while one runs wait for it, and at most one more full load follows it.
let running = null, again = null;
async function fullLoad() {
  if (running) return (again ||= running.catch(() => {}).then( // its failure was its caller's to handle; this one loads again
    () => { again = null; return fullLoad(); }));
  running = loadAll();
  try { await running; } finally { running = null; }
  return undefined;
}

/** Loads everything again. True if it worked. */
export async function refresh({ quiet = true } = {}) {
  try {
    await fullLoad();
    afterLoad();
    return true;
  } catch (e) {
    if (!quiet) toast(friendlyError(e));
    return false;
  }
}

// ---------- live changes (v361) ----------
// A change on either phone comes in as its table. Changes close together are put together: 1 s after the last one
// (3 s at most in a busy stretch), one load of just the lists they touch. So a Share (the photo, the earlier photo
// moving to extras, the mood) is one small load on each phone, not several full ones at once.
const LIVE_WAIT = 1000, LIVE_MAX = 3000, UNTRACKED_EVERY = 60000;
const changed = new Set();
let liveTimer = 0, liveFirst = 0, liveRun = Promise.resolve();
export function liveChange(table) {
  if (!state.userId) return;
  changed.add(table || "*"); // no table given: load everything
  const now = Date.now();
  liveFirst ||= now;
  clearTimeout(liveTimer);
  liveTimer = setTimeout(runLive, Math.max(0, Math.min(LIVE_WAIT, liveFirst + LIVE_MAX - now)));
}
function runLive() {
  const tables = new Set(changed);
  changed.clear(); liveFirst = 0; liveTimer = 0;
  // after any load already running (a full one covers these too, but may have read before the change)
  liveRun = liveRun.then(() => running).catch(() => {}) // a full load that failed was its caller's to report; this one still loads
    .then(() => loadLive(tables)).catch(logged("load: live change"));
  return liveRun;
}
async function loadLive(tables) {
  if (!state.userId) return;
  if (tables.has("*")) { await refresh(); return; }
  const untracked = Date.now() - untrackedAt > UNTRACKED_EVERY; // her weather, covers, settings… have no live updates
  const list = LOADERS.filter((l) => l.tables.some((t) => tables.has(t)) || (untracked && !l.tables.length));
  if (!list.length) return;
  await runLoaders(list, { full: false });
  afterLoad();
}
