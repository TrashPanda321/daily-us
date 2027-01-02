// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Offline mode (v358): the whole app keeps working with no service, and everything sends by itself once it's back.
// His words: "the entire app should work offline especially traveling states and mountains where there's no service",
// "It should run as a standalone until back online", "Make sure there is a problem log to it".
//
// This wraps the backend (supabase-backend.js) with the same methods:
//  - a read that works is kept on the phone (IndexedDB); with no service (or no answer in time) the read gets the last
//    copy instead, with everything still waiting to send laid over it, so every screen has its last state;
//  - a save made with no service, or that hasn't answered in a few seconds (weak service: his 30 s Save to home), is kept
//    on the phone in order (photos and voice notes with it) and answered at once with what it would have returned;
//  - when service is back they're sent in order, the same ids and file names as first given, so a second send is spotted
//    as a repeat ("already there"), never a double; one the server refuses for good is dropped and logged;
//  - every step goes to the Problem log through the logger the app hands in (no words of yours: kinds and sizes only).
// The table of saves (HANDLERS) lists every write the backend has; a check fails if a new one isn't in it.
import { cachedBlob, isNetworkError, wait } from "./shared.js";

const DB_NAME = "daily-us-offline", FORMAT = 1; // FORMAT: a newer app still reads what an older one kept
const USER_KEY = "daily-us-offline-user";
const uuid = () => crypto.randomUUID();
const now = () => new Date().toISOString();
const rand = () => Math.random().toString(36).slice(2, 7);
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const mb = (b) => (b?.size ? ` ${Math.round(b.size / 1e5) / 10} MB` : "");

// ---------- the phone's store (IndexedDB) ----------
let dbp = null;
function openDb() {
  return (dbp ||= new Promise((res, rej) => {
    const rq = indexedDB.open(DB_NAME, 1);
    rq.onupgradeneeded = () => {
      const db = rq.result;
      if (!db.objectStoreNames.contains("reads")) db.createObjectStore("reads");
      if (!db.objectStoreNames.contains("outbox")) db.createObjectStore("outbox", { keyPath: "seq", autoIncrement: true });
    };
    rq.onsuccess = () => res(rq.result);
    rq.onerror = () => rej(rq.error);
  }).catch((e) => { dbp = null; throw e; }));
}
async function tx(store, mode, run) {
  const db = await openDb();
  return new Promise((res, rej) => {
    const t = db.transaction(store, mode), s = t.objectStore(store);
    let out;
    Promise.resolve(run(s)).then((v) => { out = v; });
    t.oncomplete = () => res(out);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error || new Error("store aborted"));
  });
}
const req = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

// ---------- what each save does offline ----------
// kind: "hold" (kept and sent later), "skip" (nothing to do offline; redone next time online), "service" (needs service:
// says so at once offline), "pass" (straight through, never held: the Problem log has its own queue).
// prep(args, c): fills in what must be fixed before the first try (ids, file names, times), so a resend is a repeat.
// result(args, c): what the screen gets back at once. files(args): [path, blob] kept on the phone so it shows now.
// apply: { readName(answer, args, readArgs, c) } lays a waiting save over a read's answer.
const byId = (list, id) => (list || []).find((r) => r.id === id);
const without = (list, id) => (list || []).filter((r) => r.id !== id);
const patchRow = (list, id, patch) => (list || []).map((r) => (r.id === id ? { ...r, ...patch } : r));
const upsertBy = (list, same, row) => { const l = [...(list || [])]; const i = l.findIndex(same); if (i >= 0) l[i] = row; else l.push(row); return l; };
const mine = (c) => c.uid;
const itemList = (kind) => (kind === "main" ? "listPhotos" : "listExtras");
const editWith = (edit, set, drop) => { const e = { ...(edit || {}) }; drop.forEach((k) => delete e[k]); Object.assign(e, set); return Object.keys(e).length ? e : null; };
const membersPatch = (patch, c) => ({ listMembers: (a) => (a || []).map((m) => (m.user_id === mine(c) ? { ...m, ...patch } : m)) });
const byUser = (key) => (args, c) => ({ [key]: (a) => ({ ...(a || {}), [mine(c)]: args[0] }) });

const filePin = (uid, day, tag, ext = "jpg") => `${uid}/${day}-${tag}-${Date.now()}-${rand()}.${ext}`;
const uploadOne = (tag, dayArg = null) => ({
  kind: "hold", what: "photo",
  prep: (args, c) => { const a = [...args]; const bi = dayArg === null ? 0 : 1; const day = dayArg === null ? today() : a[0];
    a[bi + 1] ||= filePin(c.uid, day, tag); return a; },
  result: (args) => args[dayArg === null ? 1 : 2],
  files: (args) => [[args[dayArg === null ? 1 : 2], args[dayArg === null ? 0 : 1]]],
  size: (args) => args[dayArg === null ? 0 : 1],
});
const plain = (what, apply = {}) => ({ kind: "hold", what, result: () => undefined, apply });

export const HANDLERS = {
  // account and sign-in: need service (staying signed in never does)
  signUp: { kind: "service" }, signIn: { kind: "service" }, changePassword: { kind: "service" }, startTwoStep: { kind: "service" },
  verifyCode: { kind: "service" }, stopTwoStep: { kind: "service" }, getVapidKey: { kind: "service" }, sendTestPush: { kind: "service" },
  appFile: { kind: "service" }, appUpdate: { kind: "service" }, appUpdateFile: { kind: "service" },
  putBack: { kind: "service" }, putBackFile: { kind: "service" }, handOver: { kind: "service" }, dropHandovers: { kind: "service" },
  listDeleted: { kind: "service" }, existingKeys: { kind: "service" }, listHandovers: { kind: "service" }, listErrors: { kind: "service" },
  // notification sign-up and the Android app's notices: redone by themselves next time online (item 39)
  savePushSubscription: { kind: "skip" }, saveAppToken: { kind: "skip" }, removePushSubscription: { kind: "skip" },
  clearAppNotices: { kind: "skip" },
  // the Problem log sends itself (errors.js keeps its own queue): never through the outbox, or a failed send could loop
  logErrors: { kind: "pass" }, clearErrors: { kind: "service" },

  updateName: plain("your name", { listMembers: (a, args, _r, c) => membersPatch({ display_name: args[0] }, c).listMembers(a) }),
  updatePrefs: plain("a setting", { listMembers: (a, args, _r, c) => membersPatch(args[0], c).listMembers(a) }),
  setReactLook: plain("reaction style", { listReactLooks: (a, args, r, c) => byUser("x").call(null, args, c).x(a) }),
  setCoverPicks: plain("cover picks", { listCoverPicks: (a, args, r, c) => byUser("x")(args, c).x(a) }),
  setCoversHidden: plain("covers hidden", { listCoversHidden: (a, args, r, c) => byUser("x")(args, c).x(a) }),
  setExplicit: plain("Steamy setting", { getCoupleSettings: (a, args, r, c) => ({ ...(a || {}), explicit: !!args[0], changed_by: mine(c), changed_at: c.at }) }),
  saveWeather: plain("weather", { listWeather: (a, args, r, c) => (a || []).map((m) => (m.user_id === mine(c) ? { ...m, weather: args[0] } : m)) }),
  pingWeather: { kind: "hold", what: "weather ask", result: () => "sent" },
  mergePrefs: plain("settings", { getPrefs: (a, args) => { const o = { ...(a || {}) }; for (const [k,
      v] of Object.entries(args[0] || {})) { if (v === null) delete o[k]; else o[k] = v; } return o; } }),

  setMood: { kind: "hold", what: "mood",
    result: ([day, mood], c) => (mood ? { user_id: mine(c), day, mood, updated_at: c.at } : null),
    apply: { listMoods: (a, [day, mood], r, c) => { const l = (a || []).filter((m) => !(m.user_id === mine(c) && m.day === day));
      return mood ? [{ user_id: mine(c), day, mood, updated_at: c.at }, ...l] : l; } } },
  makeMain: { kind: "hold", what: "main photo", result: () => undefined,
    apply: {
      listPhotos: (a, [extra], r, c) => { const e = c.read("listExtras")?.find((x) => x.id === extra.id) || extra;
        return (a || []).map((p) => (p.user_id === e.user_id && p.day === e.day ? { ...p, path: e.path, caption: e.caption || "", audio_path: e.audio_path ?? null,
            original_path: e.original_path ?? null, edit: e.edit ?? null, place: e.place ?? null } : p)); },
      listExtras: (a, [extra], r, c) => { const p = c.read("listPhotos")?.find((x) => x.user_id === extra.user_id && x.day === extra.day);
        return p ? (a || []).map((e) => (e.id === extra.id ? { ...e, path: p.path, caption: p.caption || "", audio_path: p.audio_path ?? null, original_path: p.original_path ?? null,
            edit: p.edit ?? null, place: p.place ?? null } : e)) : a; },
    } },
  setBlurFor: { kind: "hold", what: "blur",
    result: ([kind, item, blur]) => ({ ...item, edit: blur ? editWith(item.edit, { blur: true }, ["snow"]) : editWith(item.edit, {}, ["blur", "snow"]) }),
    apply: Object.fromEntries(["listPhotos", "listExtras"].map((n) => [n, (a, [kind, item, blur]) => (itemList(kind) !== n ? a
      : (a || []).map((x) => (x.id === item.id ? { ...x, edit: blur ? editWith(x.edit, { blur: true }, ["snow"]) : editWith(x.edit, {}, ["blur", "snow"]) } : x)))])) },
  setPuzzleFor: { kind: "hold", what: "puzzle lock",
    result: ([kind, item, on]) => ({ ...item, edit: on ? editWith(item.edit, { puzzle: true }, []) : editWith(item.edit, {}, ["puzzle"]) }),
    apply: Object.fromEntries(["listPhotos", "listExtras"].map((n) => [n, (a, [kind, item, on]) => (itemList(kind) !== n ? a
      : (a || []).map((x) => (x.id === item.id ? { ...x, edit: on ? editWith(x.edit, { puzzle: true }, []) : editWith(x.edit, {}, ["puzzle"]) } : x)))])) },
  clearMyPlaces: plain("places cleared", Object.fromEntries(["listPhotos", "listExtras"].map((n) => [n, (a, args, r, c) => (a || []).map((x) => (x.user_id === mine(c) ? { ...x,
      place: null } : x))]))),

  // photos and videos
  uploadPhoto: { kind: "hold", what: "today's photo",
    prep: ([o], c) => [{ ...o, pin: { path: `${c.uid}/${o.day}-${Date.now()}.jpg`, audio: o.audio ? filePin(c.uid, o.day, "voice", o.audio.ext) : null,
      original: o.original && o.edit ? filePin(c.uid, o.day, "original") : null, id: o.previous?.id || uuid(), moved: uuid(), at: now(), ...(o.pin || {}) } }],
    result: ([o], c) => photoRow(o, c),
    files: ([o]) => [[o.pin.path, o.blob], [o.pin.audio, o.audio?.blob], [o.pin.original, o.original]],
    size: ([o]) => o.blob,
    apply: {
      listPhotos: (a, [o], r, c) => [photoRow(o, c), ...(a || []).filter((p) => !(p.user_id === mine(c) && p.day === o.day))],
      listExtras: (a, [o], r, c) => (o.previous && o.keepPrevious ? [...(a || []), movedRow(o, c)] : a),
    } },
  uploadExtra: { kind: "hold", what: "extra photo",
    prep: ([o], c) => [{ ...o, pin: { path: filePin(c.uid, o.day, "extra"), audio: o.audio ? filePin(c.uid, o.day, "voice", o.audio.ext) : null,
      original: o.original && o.edit ? filePin(c.uid, o.day, "original") : null, id: uuid(), at: now(), ...(o.pin || {}) } }],
    result: ([o], c) => extraRow(o, c),
    files: ([o]) => [[o.pin.path, o.blob], [o.pin.audio, o.audio?.blob], [o.pin.original, o.original]],
    size: ([o]) => o.blob,
    apply: { listExtras: (a, [o], r, c) => upsertBy(a, (x) => x.id === o.pin.id, extraRow(o, c)) } },
  uploadVideoExtra: { kind: "hold", what: "video",
    prep: ([o], c) => [{ ...o, pin: { path: filePin(c.uid, o.day, "clip"), video: filePin(c.uid, o.day, "video", o.video.ext), id: uuid(), at: now(), ...(o.pin || {}) } }],
    result: ([o], c) => videoRow(o, c),
    files: ([o]) => [[o.pin.path, o.poster], [o.pin.video, o.video?.blob]],
    size: ([o]) => o.video?.blob,
    apply: { listExtras: (a, [o], r, c) => upsertBy(a, (x) => x.id === o.pin.id, videoRow(o, c)) } },
  updateItem: { kind: "hold", what: "photo change",
    prep: ([kind, item, ch], c) => [kind, item, { ...ch, pin: { path: ch.blob ? filePin(c.uid, item.day, kind === "main" ? "photo" : "extra") : null,
      audio: ch.audio ? filePin(c.uid, item.day, "voice", ch.audio.ext) : null, ...(ch.pin || {}) } }],
    result: ([kind, item, ch]) => ({ ...item, ...itemPatch(item, ch) }),
    files: ([, , ch]) => [[ch.pin.path, ch.blob], [ch.pin.audio, ch.audio?.blob]],
    size: ([, , ch]) => ch.blob,
    apply: Object.fromEntries(["listPhotos", "listExtras"].map((n) => [n, (a, [kind, item, ch]) => (itemList(kind) !== n ? a
      : (a || []).map((x) => (x.id === item.id ? { ...x, ...itemPatch(x, ch) } : x)))])) },
  deleteExtra: plain("delete a photo", { listExtras: (a, [x]) => without(a, x.id) }),
  deletePhoto: plain("delete today's photo", { listPhotos: (a, [x]) => without(a, x.id) }),
  uploadGiftPhoto: uploadOne("gift"), uploadSecretPhoto: uploadOne("secret"), uploadGamePhoto: uploadOne("hunt"),
  uploadNaughtyPhoto: uploadOne("naughty"), uploadPupPhoto: uploadOne("pup", 0),

  // reactions, comments, notes, chat, countdowns, trips (the generic table saves)
  addReaction: { kind: "hold", what: "reaction",
    prep: ([o], c) => [{ ...o, pin: { audio: o.audio ? filePin(c.uid, o.item.day, "voice", o.audio.ext) : null, id: uuid(), at: now(), ...(o.pin || {}) } }],
    result: ([o], c) => reactionRow(o, c),
    files: ([o]) => [[o.pin.audio, o.audio?.blob]],
    what_: ([o]) => (o.comment ? "comment" : o.audio ? "voice reaction" : "reaction"),
    apply: { list: (a, [o], [table], c) => (table === "reactions" ? upsertBy(a, (x) => x.id === o.pin.id, reactionRow(o, c)) : a) } },
  insert: { kind: "hold", what: "save",
    prep: ([table, row]) => [table, { id: uuid(), created_at: now(), ...row }],
    result: ([table, row], c) => fillRow(table, row, c),
    what_: ([table]) => ({ messages: "chat message", notes: "love note", countdowns: "countdown", trips: "trip", reactions: "reaction" }[table] || table),
    apply: { list: (a, [table, row], [t], c) => (t === table ? upsertBy(a, (x) => x.id === row.id, fillRow(table, row, c)) : a) } },
  update: { kind: "hold", what: "change",
    result: ([table, id, patch], c) => ({ ...(c.lookup(table, id) || {}), id, ...patch }),
    what_: ([table, , patch]) => (table === "extras" && "on_home" in (patch || {}) ? "Save to home" : `${table} change`),
    apply: {
      list: (a, [table, id, patch], [t]) => (t === table ? patchRow(a, id, patch) : a),
      listExtras: (a, [table, id, patch]) => (table === "extras" ? patchRow(a, id, patch) : a),
      listPhotos: (a, [table, id, patch]) => (table === "photos" ? patchRow(a, id, patch) : a),
    } },
  remove: { kind: "hold", what: "delete",
    what_: ([table]) => `delete ${table}`,
    result: () => undefined,
    apply: { list: (a, [table, row], [t]) => (t === table ? without(a, row.id) : a), listExtras: (a, [table, row]) => (table === "extras" ? without(a, row.id) : a) } },

  // countdown surprises, answers, gifts, day notes
  saveSecret: { kind: "hold", what: "surprise",
    result: ([cid, body, path], c) => (!body && !path ? null : { countdown_id: cid, user_id: mine(c), body, path, created_at: c.at }),
    apply: {
      listSecrets: (a, [cid, body, path], r, c) => { const l = (a || []).filter((s) => !(s.countdown_id === cid && s.user_id === mine(c)));
        return !body && !path ? l : [...l, { countdown_id: cid, user_id: mine(c), body, path, created_at: c.at }]; },
      surpriseOwners: (a, [cid, body, path], r, c) => { const l = (a || []).filter((s) => !(s.countdown_id === cid && s.user_id === mine(c)));
        return !body && !path ? l : [...l, { countdown_id: cid, user_id: mine(c) }]; },
    } },
  saveReply: { kind: "hold", what: "surprise answer",
    result: ([cid, to, body], c) => ({ countdown_id: cid, to_user: to, user_id: mine(c), body, created_at: c.at }),
    apply: { listReplies: (a, [cid, to, body], r, c) => upsertBy(a, (x) => x.countdown_id === cid && x.user_id === mine(c), { countdown_id: cid, to_user: to, user_id: mine(c), body,
        created_at: c.at }) } },
  saveGift: { kind: "hold", what: "gift",
    result: ([row], c) => ({ from_user: mine(c), created_at: c.at, ...(c.read("listGifts")?.find((g) => g.id === row.id) || {}), ...row }),
    apply: { listGifts: (a, [row], r, c) => upsertBy(a, (g) => g.id === row.id, { from_user: mine(c), created_at: c.at, ...(byId(a, row.id) || {}), ...row }) } },
  deleteGift: plain("delete a gift", { listGifts: (a, [id]) => without(a, id) }),
  saveDayNote: { kind: "hold", what: "day note",
    // sent later, the last one sent wins (the check for the other one's change needs service)
    prep: ([day, body, drawing]) => [day, body, drawing, undefined],
    result: ([day, body, drawing], c) => (!body.trim() && !drawing ? null : { day, body: body.trim(), drawing: drawing ?? null, updated_by: mine(c), updated_at: c.at }),
    apply: { list: (a, [day, body, drawing], [t], c) => { if (t !== "day_notes") return a; const l = (a || []).filter((n) => n.day !== day); const old = byId(a,
        null) || (a || []).find((n) => n.day === day);
      const keep = drawing === undefined ? old?.drawing || null : drawing;
      return !body.trim() && !keep ? l : [...l, { ...(old || { id: uuid(), created_at: c.at }), day, body: body.trim(), drawing: keep, updated_by: mine(c), updated_at: c.at }]; } } },

  // cycle, letters, games, pups, bucket list, marks
  addCycleStart: plain("cycle day", { listCycle: (a, [day], r, c) => ((a || []).some((x) => x.day === day) ? a : [...(a || []), { user_id: mine(c), day }].sort((x,
      y) => x.day.localeCompare(y.day))) }),
  removeCycleStart: plain("cycle day removed", { listCycle: (a, [day], r, c) => (a || []).filter((x) => !(x.day === day && x.user_id === mine(c))) }),
  writeLetter: plain("letter", { listLetters: (a, [row], r, c) => upsertBy(a, (l) => l.id === row.id, { ...row, from_user: mine(c), opened_at: null, created_at: c.at }) }),
  editLetter: plain("letter change", { listLetters: (a, [id, patch]) => patchRow(a, id, patch) }),
  deleteLetter: plain("letter deleted", { listLetters: (a, [id]) => without(a, id) }),
  startRound: plain("game", { listRounds: (a, [row], r, c) => ({ ...(a || {}), rounds: upsertBy(a?.rounds, (x) => x.id === row.id, { state: {}, ...row, started_by: mine(c),
      finished_at: null, created_at: c.at }) }) }),
  finishRound: plain("game finished", { listRounds: (a, [id], r, c) => ({ ...(a || {}), rounds: (a?.rounds || []).map((x) => (x.id === id && !x.finished_at ? { ...x, finished_at: c.at } : x)) }) }),
  roundEvent: plain("game move", { listRounds: (a, [row], r, c) => ({ ...(a || {}), events: upsertBy(a?.events, (x) => x.id === row.id, { data: {}, ...row, user_id: mine(c), created_at: c.at }) }) }),
  answerRound: plain("game answer", { listRounds: (a, [row], r, c) => ({ ...(a || {}), answers: upsertBy(a?.answers, (x) => x.id === row.id, { ...row, user_id: mine(c), created_at: c.at }),
    answered: [...(a?.answered || []), { round_id: row.round_id, user_id: mine(c) }] }) }),
  deleteDare: plain("dare deleted", { listRounds: (a, [round]) => ({ ...(a || {}), rounds: without(a?.rounds, round.id), events: (a?.events || []).filter((e) => e.round_id !== round.id) }) }),
  answerGame: plain("daily game", { listGames: (a, [row], r, c) => ({ ...(a || {}), answers: upsertBy(a?.answers, (x) => x.id === row.id, { guess: null, ...row, user_id: mine(c),
      created_at: c.at }) }) }),
  tagPup: plain("Pups", { listPups: (a, [id], r, c) => ({ ...(a || {}), tags: (a?.tags || []).some((t) => t.item_id === id) ? a.tags : [...(a?.tags || []), { item_id: id,
      tagged_by: mine(c), created_at: c.at }] }) }),
  untagPup: plain("out of Pups", { listPups: (a, [id]) => ({ ...(a || {}), tags: (a?.tags || []).filter((t) => t.item_id !== id) }) }),
  addPupMoment: plain("pup moment", { listPups: (a, [row], r, c) => ({ ...(a || {}), moments: upsertBy(a?.moments, (x) => x.id === row.id, { ...row, user_id: mine(c), created_at: c.at }) }) }),
  deletePupMoment: plain("pup moment deleted", { listPups: (a, [id]) => ({ ...(a || {}), moments: without(a?.moments, id) }) }),
  addBucket: plain("bucket list", { listBucket: (a, [row], r, c) => upsertBy(a, (x) => x.id === row.id,
    { emoji: "✨", ...row, created_by: mine(c), done_on: null, done_by: null, created_at: c.at }) }),
  updateBucket: plain("bucket list change", { listBucket: (a, [id, patch], r, c) => (a || []).map((b) => (b.id !== id ? b
    : { ...b, ...patch, ...("done_on" in patch ? { done_by: patch.done_on ? (b.done_on ? b.done_by : mine(c)) : null } : {}) })) }),
  deleteBucket: plain("bucket list deleted", { listBucket: (a, [id]) => without(a, id) }),
  addMarks: { kind: "hold", what: "seen marks", prep: ([rows]) => [rows.map((r) => ({ ...r, at: r.at || now() }))], result: () => undefined, quiet: true,
    apply: { listMarks: (a, [rows]) => { const have = new Set((a || []).map((m) => `${m.kind}/${m.item_id}`)); return [...(a || []), ...rows.filter((m) => !have.has(`${m.kind}/${m.item_id}`))]; } } },
  removeMark: { kind: "hold", what: "seen mark", quiet: true, result: () => undefined, apply: { listMarks: (a, [kind, id]) => (a || []).filter((m) => !(m.kind === kind && m.item_id === id)) } },
  openLetter: { kind: "hold", what: "letter opened",
    // opened offline from the copy kept on the phone (offline-sealed.sql); marked opened on the server once back
    result: ([id], c) => c.read("listLetters")?.find((l) => l.id === id)?.body ?? c.sealed(id) ?? null,
    apply: { listLetters: (a, [id], r, c) => (a || []).map((l) => (l.id === id ? { ...l, opened_at: l.opened_at || c.at, body: l.body ?? c.sealed(id) ?? null } : l)) } },
};
// What the rows look like, as the server would hand them back.
function photoRow(o, c) {
  return { id: o.pin.id, user_id: mine(c), day: o.day, caption: o.caption, path: o.pin.path, audio_path: o.pin.audio ?? o.previous?.audio_path ?? null,
    original_path: o.pin.original ?? null, edit: o.edit || null, mood: o.mood ?? null, place: o.place ?? null, question: o.question ?? null,
    created_at: o.pin.at, _waiting: true };
}
function movedRow(o, c) {
  const p = o.previous;
  return { id: o.pin.moved, user_id: mine(c), day: p.day, caption: p.caption || "", path: p.path, audio_path: p.audio_path || null,
    original_path: p.original_path || null, edit: p.edit || null, place: p.place || null, created_at: p.created_at, _waiting: true };
}
function extraRow(o, c) {
  return { id: o.pin.id, user_id: mine(c), day: o.day, caption: o.caption || "", path: o.pin.path, audio_path: o.pin.audio ?? null,
    original_path: o.pin.original ?? null, edit: o.edit || null, place: o.place ?? null, ...(o.countdown ? { countdown_id: o.countdown } : {}),
    created_at: o.pin.at, _waiting: true };
}
function videoRow(o, c) {
  return { id: o.pin.id, user_id: mine(c), day: o.day, caption: "", path: o.pin.path, video_path: o.pin.video, place: o.place ?? null,
    edit: o.edit ?? null, ...(o.countdown ? { countdown_id: o.countdown } : {}), created_at: o.pin.at, _waiting: true };
}
function reactionRow(o, c) {
  return { id: o.pin.id, user_id: mine(c), item_id: o.item.id, item_kind: o.item.kind, emoji: o.emoji ?? null, comment: o.comment ?? null,
    audio_path: o.pin.audio ?? null, ...(o.blur ? { blur: true } : {}), created_at: o.pin.at, _waiting: true };
}
function fillRow(table, row, c) {
  const r = { ...row, _waiting: true };
  if (table === "countdowns" || table === "trips") r.created_by ||= mine(c);
  if (table === "notes") r.from_user ||= mine(c);
  if (table === "reactions" || table === "messages") r.user_id ||= mine(c);
  if (table === "messages") r.from_user ||= r.user_id;
  return r;
}
function itemPatch(item, ch) {
  const p = {};
  if (ch.caption !== undefined) p.caption = ch.caption;
  if (ch.mood !== undefined) p.mood = ch.mood;
  if (ch.place !== undefined) p.place = ch.place;
  if (ch.edit !== undefined && !ch.blob) p.edit = ch.edit;
  if (ch.blob) { p.path = ch.pin.path; if (ch.keepOriginal) { p.original_path = Array.isArray(ch.edit?.layers) ? (item.original_path || item.path) : null; p.edit = ch.edit || null; } }
  if (ch.audio !== undefined) p.audio_path = ch.audio ? ch.pin.audio : null;
  return p;
}

// Reads: kept when they work, answered from the phone when there's no service. Anything not a save.
const READS = new Set(["getEmail", "listMembers", "listReactLooks", "listPhotos", "listExtras", "listWeather", "listCovers", "listCoverPicks",
  "listCoversHidden", "getCoupleSettings", "listMoods", "listSecrets", "surpriseOwners", "listReplies", "listGifts", "getPrefs", "listCycle",
  "listLetters", "listRounds", "listGames", "listPups", "listBucket", "listMarks", "list", "needsCode", "twoStepOn", "listAppNotices", "sealedForMe"]);
// Files: the phone's copy (shared.js keeps every photo it has shown); passed straight through.
const FILES = new Set(["loadImage", "reloadImage", "fetchFile", "removeFiles", "putFile", "putTogether", "uploadJpeg", "uploadAudio", "movePreviousToExtras"]);
// Not data at all (sign-in state, live updates): handled below or passed through.
const OTHER = new Set(["getUserId", "onAuthChange", "signOut", "subscribe", "unsubscribe", "resetDemo", "ensureSeeded", "save", "rows", "demoMoods",
  "demoAudio", "keptSignIn", "constructor"]);
/** Every backend method is a read, a save in HANDLERS, a file, or other: the check in tests lists any that isn't. */
export const unsorted = (backend) => Object.getOwnPropertyNames(Object.getPrototypeOf(backend))
  .filter((m) => typeof backend[m] === "function" && !READS.has(m) && !FILES.has(m) && !OTHER.has(m) && !Object.hasOwn(HANDLERS, m));

// ---------- the wrapper ----------
export class OfflineBackend {
  /** inner: the real backend. opts.holdAfter: ms a save may take before it's held (shortened by the checks). */
  constructor(inner, { holdAfter = 8000, readAfter = 10000, test = false } = {}) {
    this.inner = inner;
    this.mode = inner.mode;
    this.holdAfter = holdAfter;
    this.readAfter = readAfter;
    this.down = false;           // no service right now (decided by requests failing or timing out, not the phone's flag)
    this.downSince = 0;
    this.waiting = [];           // what's held, in order (a copy of the store's outbox)
    this.reads = new Map();      // the last answer of each read, by what was asked
    this.readJson = new Map();   // the same as text, to write to the phone only what changed
    this.stored = 0;             // lists written to the phone (the checks count them)
    this.sealed = new Map();     // sealed letters/surprises kept ahead for the one they're for (offline-sealed.sql)
    this.early = [];             // lines from before the app hands in the Problem log (opening)
    this.onChange = () => {};    // the app redraws (the bar, the waiting marks)
    this.lookup = () => null;    // the app hands in its current rows, for a change's full row
    this.sending = null;
    this.sender = false;         // set by the app page (main.js)
    this.probing = null;
    this.uid = null;
    this.onSent = null;
    this.heldCount = 0;
    this.test = test;            // checks only: goOffline()/goOnline() make every request fail like no service
    this.testDown = test && localStorage.getItem("daily-us-offtest-down") === "1"; // (the checks: opened with no service)
    this.ready = this.load();
    addEventListener?.("online", () => this.probe("the phone says it's online"));
    const check = async (why) => { if (this.sender) await this.reloadBox(); if (this.down || this.waiting.length) this.probe(why); };
    document?.addEventListener?.("visibilitychange", () => { if (document.visibilityState === "visible") check("back on screen"); });
    setInterval?.(() => check("every 30 s while waiting"), 30000);
    return new Proxy(this, {
      get: (t, prop) => {
        if (prop in t) return t[prop];
        const v = inner[prop];
        if (typeof v !== "function") return v;
        if (READS.has(prop)) return (...a) => t.read(prop, a);
        if (Object.hasOwn(HANDLERS, prop)) return (...a) => t.write(prop, a);
        return v.bind(inner);
      },
      set: (t, prop, val) => { if (prop === "mode") inner.mode = val; if (prop in t) t[prop] = val; else inner[prop] = val; return true; },
    });
  }

  /** The Problem log (set by the app); lines from before it's set are kept and handed over. */
  set log(fn) { this.logFn = fn; const e = this.early; this.early = []; e.forEach(([p, w]) => fn(p, w)); }
  get log() { return this.logFn || ((p, w) => { if (this.early.length < 40) this.early.push([p, w]); }); }

  async load() {
    try {
      const uid = localStorage.getItem(USER_KEY);
      const [reads, box] = await Promise.all([
        tx("reads", "readonly", (s) => req(s.getAll()).then((vals) => req(s.getAllKeys()).then((keys) => keys.map((k, i) => [k, vals[i]])))),
        tx("outbox", "readonly", (s) => req(s.getAll()))]);
      for (const [k, v] of reads) if (v && (!uid || !v.uid || v.uid === uid)) { this.reads.set(k, v); this.readJson.set(k, JSON.stringify(v.answer ?? null)); }
      this.waiting = box.filter((o) => o && (o.v || 1) <= FORMAT && (!uid || o.uid === uid)).sort((a, b) => a.seq - b.seq);
      for (const o of this.waiting) for (const [p, b] of this.filesOf(o)) await cachedBlob(p, async () => b).catch((e) => this.storeFull(e, "a waiting photo"));
      const sealed = this.reads.get("sealedForMe|[]")?.answer;
      if (Array.isArray(sealed)) sealed.forEach((s) => this.sealed.set(s.id, s.body));
      const loose = unsorted(this.inner); // a backend method this file doesn't know: passed straight through, never kept
      if (loose.length) this.log("offline: not sorted", loose.join(", "));
      if (this.waiting.length) this.log("offline: waiting to send", `${this.waiting.length} kept from before (${this.summary()})`);
    } catch (e) { this.log("offline: couldn't open the phone's store", e?.message || String(e)); }
  }

  ctx(at = now()) {
    const uid = this.uid || localStorage.getItem(USER_KEY);
    return { uid, at, lookup: (t, id) => this.lookup(t, id), read: (name, args = []) => this.answerOf(name, args), sealed: (id) => this.sealed.get(id) };
  }

  // ----- going down and coming back -----
  markDown(why) {
    if (this.down) return;
    this.down = true; this.downSince = Date.now();
    this.log("offline: no service", why);
    this.onChange();
  }
  markUp() {
    if (!this.down) return;
    const mins = Math.round((Date.now() - this.downSince) / 60000);
    this.down = false;
    this.log("offline: back online", `after ${mins < 60 ? `${mins} min` : `${Math.floor(mins / 60)} h ${mins % 60} min`}`);
    this.onChange();
  }
  isDown() { return this.down; }
  /** A small request to see if service is back; then sends what's waiting. */
  async probe(why) {
    if (this.probing) return this.probing;
    this.probing = (async () => {
      try {
        await this.timed(() => this.inner.listMembers(), this.readAfter);
        this.markUp();
        await this.flush(why);
      } catch (e) { if (this.isOffline(e)) this.markDown(e.message); }
      finally { this.probing = null; }
    })();
    return this.probing;
  }

  isOffline(e) { return e?.offline || e?.timeout || isNetworkError(e) || /fetch|network|timed out|offline/i.test(e?.message || ""); }
  /** run() is only started when there's a chance: in the checks' no-service mode it's never called, like a dropped request. */
  timed(run, ms) {
    if (this.test && this.testDown) return Promise.reject(Object.assign(new Error("Failed to fetch"), { offline: true }));
    const p = Promise.resolve().then(run);
    let t;
    p.catch(() => {}); // its failure is handled by the race below; this only stops a second report once it's timed out
    return Promise.race([p.finally(() => clearTimeout(t)), new Promise((_, rej) => { t = setTimeout(() => rej(Object.assign(new Error("no answer in time"), { timeout: true })), ms); })]);
  }

  // ----- reads -----
  key(name, args) { return `${name}|${JSON.stringify(args ?? [])}`; }
  answerOf(name, args) {
    const hit = this.reads.get(this.key(name, args));
    return hit ? this.overlay(name, args, structuredClone(hit.answer)) : undefined;
  }
  overlay(name, args, answer) {
    for (const op of this.waiting) {
      const h = HANDLERS[op.m], fn = h?.apply?.[name];
      if (fn) { try { answer = fn(answer, op.args, args, { ...this.ctx(op.at), at: op.at }); } catch (e) { this.log("offline: couldn't show a waiting save", `${op.m}: ${e?.message}`); } }
    }
    return answer;
  }
  async read(name, args) {
    await this.ready;
    const k = this.key(name, args);
    if (!this.down) {
      try {
        const answer = await this.timed(() => this.inner[name](...args), this.readAfter);
        // kept on the phone only when it changed: every refresh used to write the whole last copy again (lag on her phone)
        const json = JSON.stringify(answer ?? null), same = this.readJson.get(k) === json;
        this.reads.set(k, { answer, at: Date.now(), uid: this.ctx().uid });
        if (!same) {
          this.readJson.set(k, json);
          this.stored++;
          tx("reads", "readwrite", (s) => s.put({ answer, at: Date.now(), uid: this.ctx().uid }, k)).catch((e) => this.storeFull(e, "a list"));
        }
        if (name === "sealedForMe" && Array.isArray(answer)) { this.sealed.clear(); answer.forEach((s) => this.sealed.set(s.id, s.body)); }
        return this.overlay(name, args, structuredClone(answer));
      } catch (e) {
        if (!this.isOffline(e)) throw e;
        this.markDown(`${name}: ${e.message}`);
      }
    }
    // today's games: a new day with no service shows the last day's (what's on the phone)
    const kept = this.reads.get(k) || (name === "listGames" ? this.latest(name) : null);
    if (!kept) {
      if (name === "sealedForMe") return [];
      throw Object.assign(new Error("Needs service: this hasn't been loaded on this phone yet."), { offline: true, needsService: true });
    }
    let answer = this.overlay(name, args, structuredClone(kept.answer));
    // a surprise whose day has come with no service: its words were kept ahead (sealedForMe), so it opens on time
    if (name === "listSecrets" && Array.isArray(answer)) {
      const due = (this.reads.get("sealedForMe|[]")?.answer || []).filter((x) => x.kind === "surprise" && x.opens <= today()
        && !answer.some((s) => s.countdown_id === x.id && s.user_id !== this.ctx().uid));
      if (due.length) this.log("offline: surprise opened from the phone", `${due.length}`);
      const partner = (this.reads.get("listMembers|[]")?.answer || []).find((m) => m.user_id !== this.ctx().uid)?.user_id || "partner";
      answer = [...answer, ...due.map((x) => ({ countdown_id: x.id, user_id: partner, body: x.body, path: x.path, created_at: null }))];
    }
    return answer;
  }
  latest(name) { let best = null; for (const [k, v] of this.reads) if (k.startsWith(`${name}|`) && (!best || v.at > best.at)) best = v; return best; }
  /** When the last copy was saved (for the bar), or 0. */
  lastCopyAt() { return Math.max(0, ...[...this.reads.values()].map((v) => v.at || 0)); }

  // ----- who's signed in: kept, so an offline start isn't a sign-out -----
  async getUserId() {
    let uid = null;
    try { uid = await this.timed(() => this.inner.getUserId(), 4000); }
    catch (e) { if (!this.isOffline(e)) throw e; this.markDown(`sign-in check: ${e.message}`); }
    const kept = localStorage.getItem(USER_KEY);
    if (uid) {
      if (uid !== kept) {
        // another account than the one kept: nothing of the other's is shown or sent as this one (v359, offline audit 4)
        if (kept && (this.waiting.length || this.reads.size)) { this.log("offline: a different account signed in, cleared what was kept", "account"); await this.clear(); }
        localStorage.setItem(USER_KEY, uid);
      }
      this.uid = uid; return uid;
    }
    // No service (or a weak one): the sign-in couldn't renew, but it's still kept on the phone (the library only wipes it
    // on a real sign-out). Standalone until back online; it renews by itself then.
    if (kept && (this.down || !navigator.onLine || storedSession(kept))) {
      if (!this.down) this.markDown("sign-in couldn't renew, still working on the phone");
      this.uid = kept; return kept;
    }
    return uid;
  }
  async signOut() {
    localStorage.removeItem(USER_KEY);
    await this.clear();
    return this.inner.signOut();
  }
  /** Signed out by the server (from the other phone, or a password change), not here (v359, offline audit 4): the last
   *  copy goes. What's waiting stays, to send once you sign back in, unless nothing is. */
  async signedOutElsewhere() {
    if (!localStorage.getItem(USER_KEY)) return; // signed out here: already cleared
    if (!this.waiting.length) { localStorage.removeItem(USER_KEY); await this.clear(); return; }
    this.reads.clear(); this.sealed.clear();
    await tx("reads", "readwrite", (s) => s.clear()).catch((e) => this.storeFull(e, "clearing"));
    this.log(`offline: signed out from the server; ${this.waiting.length} waiting kept until you sign in again`, "signed out");
    this.onChange();
  }
  /** Everything kept for offline goes (sign-out). */
  async clear() {
    this.waiting = []; this.reads.clear(); this.sealed.clear();
    await Promise.all([tx("outbox", "readwrite", (s) => s.clear()), tx("reads", "readwrite", (s) => s.clear())]).catch((e) => this.storeFull(e, "clearing"));
    this.log("offline: cleared from this phone", "signed out");
    this.onChange();
  }

  // ----- saves -----
  whatOf(op) { const h = HANDLERS[op.m]; try { return (h.what_ ? h.what_(op.args) : h.what) || op.m; } catch { return op.m; } }
  filesOf(op) { const h = HANDLERS[op.m]; try { return (h.files?.(op.args) || []).filter(([p, b]) => p && b); } catch { return []; } }
  summary() {
    const n = new Map();
    for (const o of this.waiting) n.set(this.whatOf(o), (n.get(this.whatOf(o)) || 0) + 1);
    return [...n].map(([w, k]) => (k > 1 ? `${k} × ${w}` : w)).join(", ");
  }
  async write(m, args) {
    await this.ready;
    const h = HANDLERS[m];
    if (h.kind === "pass") return this.inner[m](...args);
    if (h.kind === "service" || h.kind === "skip") {
      if (this.down) {
        if (h.kind === "skip") return undefined;
        throw Object.assign(new Error("Needs service. Try again when you're back online."), { offline: true, needsService: true });
      }
      return this.inner[m](...args);
    }
    const c = this.ctx();
    const ready = h.prep ? h.prep(args, c) : args;
    // an item added and deleted while both still wait: neither is sent
    if (await this.cancelsOut(m, ready)) return h.result(ready, c);
    if (!this.down && !this.waiting.length) {
      try { return await this.timed(() => this.inner[m](...ready), this.holdAfter); }
      catch (e) {
        if (!this.isOffline(e)) throw e;
        // a slow one may still get there: the resend is then spotted as a repeat (same ids and file names)
        this.markDown(`${this.whatOf({ m, args: ready })}: ${e.message}`);
      }
    }
    return this.hold(m, ready, c);
  }
  async hold(m, args, c) {
    const h = HANDLERS[m];
    const op = { v: FORMAT, m, args, at: c.at, uid: c.uid, tries: 0 };
    for (const [p, b] of this.filesOf(op)) await cachedBlob(p, async () => b).catch((e) => this.storeFull(e, "a photo"));
    try { op.seq = await tx("outbox", "readwrite", (s) => req(s.add(op))); }
    catch (e) { this.storeFull(e, this.whatOf(op)); op.seq = Date.now(); }
    this.waiting.push(op);
    this.heldCount++;
    if (!h.quiet) {
      const size = h.size ? mb(h.size(args)) : "";
      if (this.heldCount <= 20) this.log("offline: saved for later", `${this.whatOf(op)}${size}`);
      else if (this.heldCount % 10 === 0) this.log("offline: saved for later", `${this.heldCount} things so far this time`);
    }
    this.onChange();
    if (!this.down) this.flush("held while slow"); // weak service: keep trying in the background
    return h.result(args, c);
  }
  async cancelsOut(m, args) {
    const gone = { deleteExtra: ["uploadExtra", "uploadVideoExtra"], remove: ["insert", "addReaction"], deleteBucket: ["addBucket"], deletePupMoment: ["addPupMoment"],
      deleteLetter: ["writeLetter"], deleteGift: ["saveGift"] }[m];
    if (!gone) return false;
    const id = m === "deleteExtra" ? args[0]?.id : m === "remove" ? args[1]?.id : args[0];
    const i = this.waiting.findIndex((o) => gone.includes(o.m) && (o.args[0]?.pin?.id === id || o.args[1]?.id === id || o.args[0]?.id === id));
    if (i < 0 || this.sending) return false;
    const [op] = this.waiting.splice(i, 1);
    // its later changes go too; only these are taken out of the stored list (another page's saves stay)
    const later = this.waiting.filter((o) => JSON.stringify(o.args).includes(id));
    this.waiting = this.waiting.filter((o) => !later.includes(o));
    await tx("outbox", "readwrite", (s) => { [op, ...later].forEach((o) => s.delete(o.seq)); }).catch((e) => this.storeFull(e, "the waiting list"));
    this.log("offline: not sent", `${this.whatOf(op)} added and deleted while waiting`);
    this.onChange();
    return true;
  }
  storeFull(e, what) {
    if (/quota|space|full/i.test(`${e?.name} ${e?.message}`)) this.log("offline: phone storage full", `couldn't keep ${what}`);
    else this.log("offline: couldn't keep on the phone", `${what}: ${e?.message || e}`);
  }

  /** Sends what's waiting, in order. One at a time, and only one sender (the app, not the widget or games pages). */
  async flush(why = "") {
    if (!this.sender) return undefined; // the games and widget pages keep saves; only the app sends them
    if (this.sending) return this.sending;
    const send = async () => {
      await this.reloadBox(); // saves kept by another page (games) since this one opened
      if (!this.waiting.length) return;
      const start = this.waiting.length;
      let sent = 0;
      this.log("offline: sending", `${start} waiting (${why})`);
      this.inner.resending = true;
      try {
        while (this.waiting.length) {
          const op = this.waiting[0];
          const what = this.whatOf(op);
          try {
            await this.timed(() => this.inner[op.m](...op.args), Math.max(this.holdAfter * 4, 30000));
            this.log("offline: sent", `${what} after ${ago(op.at)}`);
          } catch (e) {
            if (e?.code === "23505" || /already exists|duplicate/i.test(e?.message || "")) this.log("offline: already there, not sent twice", what);
            else if (this.isOffline(e) || /jwt|auth|token|401|5\d\d/i.test(`${e?.message} ${e?.status || ""}`)) {
              op.tries++;
              await tx("outbox", "readwrite", (s) => s.put(op)).catch((err) => this.storeFull(err, what));
              this.log("offline: couldn't send", `${what}: ${e?.message || e} (kept, try ${op.tries})`);
              if (this.isOffline(e)) this.markDown(e.message);
              break;
            } else this.log("offline: dropped", `${what}: ${e?.message || e}`);
          }
          this.waiting.shift(); sent++;
          await tx("outbox", "readwrite", (s) => s.delete(op.seq)).catch((e) => this.storeFull(e, `sent ${what}`));
          this.onChange();
        }
      } finally { this.inner.resending = false; }
      if (sent) this.log("offline: sent", `${sent} of ${start}${this.waiting.length ? `, ${this.waiting.length} still waiting` : ""}`);
      if (!this.waiting.length) this.onSent?.();
    };
    const run = () => (navigator.locks?.request ? navigator.locks.request("daily-us-outbox", { ifAvailable: true }, (lock) => (lock ? send() : null)) : send());
    this.sending = run().catch((e) => this.log("offline: sending stopped", e?.message || String(e))).finally(() => { this.sending = null; });
    return this.sending;
  }
  /** Brings in saves another page (the games page) kept in the stored list since this page read it. */
  async reloadBox() {
    try {
      const uid = this.ctx().uid;
      const box = await tx("outbox", "readonly", (s) => req(s.getAll()));
      const have = new Set(this.waiting.map((o) => o.seq));
      const fresh = box.filter((o) => o && !have.has(o.seq) && (o.v || 1) <= FORMAT && (!uid || o.uid === uid));
      if (!fresh.length) return;
      for (const o of fresh) for (const [p, b] of this.filesOf(o)) await cachedBlob(p, async () => b).catch((e) => this.storeFull(e, "a waiting photo"));
      this.waiting = [...this.waiting, ...fresh].sort((a, b) => a.seq - b.seq);
      this.log("offline: waiting to send", `${fresh.length} kept on another page`);
      this.onChange();
    } catch (e) { this.log("offline: couldn't read the waiting list", e?.message || String(e)); }
  }

  /** Settings → Waiting to send: take one out (it's never sent). */
  async drop(seq) {
    const i = this.waiting.findIndex((o) => o.seq === seq);
    if (i < 0) return;
    const [op] = this.waiting.splice(i, 1);
    await tx("outbox", "readwrite", (s) => s.delete(seq)).catch((e) => this.storeFull(e, "a removed one"));
    this.log("offline: removed before sending", this.whatOf(op));
    this.onChange();
  }
  /** What's waiting, for the screen (the quiet "seen" marks left out). */
  waitingList() {
    return this.waiting.filter((o) => !HANDLERS[o.m]?.quiet)
      .map((o) => ({ seq: o.seq, what: this.whatOf(o), at: o.at, size: HANDLERS[o.m]?.size?.(o.args)?.size || 0, tries: o.tries }));
  }

  // ----- checks only -----
  goOffline() { if (this.test) { this.testDown = true; } }
  goOnline() { if (this.test) { this.testDown = false; return this.probe("test"); } return null; }
}
/** The sign-in the Supabase library keeps on the phone, for this user. */
function storedSession(uid) {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (/^sb-.*-auth-token$/.test(k) && localStorage.getItem(k)?.includes(uid)) return true;
    }
  } catch {} // no storage: not kept
  return false;
}
function ago(at) {
  const m = Math.round((Date.now() - Date.parse(at)) / 60000);
  return m < 1 ? "less than a minute" : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}
export { wait };
