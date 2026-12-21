// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Loading everything from the server and refreshing it.
import { shareReactLook } from "./reactions.js";
import { api, state } from "./state.js";
import { setWeather, updateMyWeather } from "./weather.js";
import { friendlyError, toast, today } from "./helpers.js";
import { refreshOpenRound } from "./rounds.js";
import { celebrateMilestones } from "./cards.js";
import { syncChatReads } from "./chat.js";
import { refreshDayNote } from "./day.js";
import { showNewDrawings } from "./notes.js";
import { render } from "./views.js";
import { syncMarks } from "./marks.js";
import { applyPrefs } from "./prefs.js";

let marksDone = false; // what you've opened and solved comes from your account once each time the app opens

// ---------- data ----------

export async function loadAll() {
  // Asked together, not one after another, so opening the app waits for a few round trips, not a dozen.
  const has = (on, ask) => (on ? true : ask().catch(() => false)); // what this database supports; asked once
  try {
    const [members, photos, extras, weather, covers, voice, edit, mods, marks, prefs] = await Promise.all([api.listMembers(), api.listPhotos(), api.listExtras(),
      api.listWeather ? api.listWeather().catch(() => null) : null, api.listCovers().catch(() => null),
      has(state.voiceEnabled, () => api.voiceSupported()), has(state.editEnabled, () => api.editSupported()), has(state.mods, () => api.modsSupported()),
      marksDone ? undefined : api.listMarks().catch(() => undefined), // undefined: try again next time
      api.getPrefs().catch(() => undefined)]);
    if (prefs !== undefined) applyPrefs(prefs); // render() below shows any that changed on another phone
    if (marks !== undefined) { marksDone = true; syncMarks(marks); }
    state.members = members;
    state.photos = photos;
    state.extrasEnabled = extras !== null;
    state.extras = extras || [];
    state.loadError = null;
    setWeather(weather);
    if (covers) state.covers = Object.fromEntries(covers.filter((r) => r.cover).map((r) => [r.user_id, r.cover])); // a failed read keeps what's showing
    Object.assign(state, { voiceEnabled: voice, editEnabled: edit, mods });
    const shared = () => Promise.all([has(state.blurShared, () => api.sharedBlurSupported()),
      state.puzzleShared === "both" ? "both" : api.puzzleSharedSupported().catch(() => state.puzzleShared)]);
    if (state.editEnabled && !state.mods) [state.blurShared, state.puzzleShared] = await shared();
    const lists = ["reactions", "notes", "countdowns", "trips"];
    if (state.mods) {
      const [draw, noteReactions, [blurShared, puzzleShared], chat, organize, dayNotes, shadow, cdTime, cdSecret, ...rows] = await Promise.all([
        has(state.drawEnabled, () => api.drawingsSupported()), has(state.noteReactions, () => api.noteReactionsSupported()),
        state.editEnabled ? shared() : [state.blurShared, state.puzzleShared],
        has(state.chatEnabled, () => api.chatSupported()), has(state.organize, () => api.organizeSupported()),
        has(state.dayNotesEnabled, () => api.dayNotesSupported()),
        has(state.shadowEnabled, () => api.shadowSupported()), has(state.cdTime, () => api.countdownTimeSupported()), has(state.cdSecret, () => api.countdownSecretSupported()),
        ...lists.map((t) => api.list(t).catch(() => state[t]))]); // a dropped connection keeps what's showing
      Object.assign(state, { drawEnabled: draw, noteReactions, blurShared, puzzleShared, chatEnabled: chat, organize, dayNotesEnabled: dayNotes, shadowEnabled: shadow, cdTime, cdSecret });
      lists.forEach((t, i) => { state[t] = rows[i]; });
      if (state.cdSecret) [state.cdSecrets, state.cdSurprises] = await Promise.all([api.listSecrets().catch(() => state.cdSecrets), api.surpriseOwners().catch(() => state.cdSurprises)]);
    }
    const [messages, dayNotes, cycle, reactLooks, letters, bucket, pups, games, rounds] = await Promise.all([
      state.chatEnabled ? api.list("messages").catch(() => state.messages) : state.messages,
      state.dayNotesEnabled ? api.list("day_notes").catch(() => state.dayNotes) : state.dayNotes,
      state.mods ? api.listCycle().catch(() => undefined) : undefined, // undefined: keep what's showing
      state.mods ? api.listReactLooks().catch(() => undefined) : undefined,
      state.mods ? api.listLetters().catch(() => undefined) : undefined,
      state.mods ? api.listBucket().catch(() => undefined) : undefined,
      state.mods ? api.listPups().catch(() => undefined) : undefined,
      state.mods ? api.listGames(today()).catch(() => undefined) : undefined,
      state.mods ? api.listRounds().catch(() => undefined) : undefined]);
    if (rounds !== undefined) { Object.assign(state, { roundsEnabled: rounds !== null, rounds: rounds || { rounds: [], events: [], answers: [], answered: [] } }); refreshOpenRound(); }
    if (games !== undefined) Object.assign(state, { gamesEnabled: games !== null, gamesFive: !!games?.five, gameAnswers: games?.answers || [], gamesWaiting: games?.waiting || [] });
    if (pups !== undefined) Object.assign(state, { pupsEnabled: pups !== null, pupTags: pups?.tags || [], pupMoments: pups?.moments || [] });
    if (bucket !== undefined) Object.assign(state, { bucketEnabled: bucket !== null, bucket: bucket || [] });
    if (letters !== undefined) Object.assign(state, { lettersEnabled: letters !== null, letters: letters || [] });
    if (reactLooks !== undefined) { state.reactLooks = reactLooks; shareReactLook(); }
    if (cycle !== undefined) Object.assign(state, { cycleEnabled: cycle !== null, cycle: cycle || [] });
    if (state.chatEnabled) { state.messages = messages; syncChatReads(); }
    if (state.dayNotesEnabled) state.dayNotes = dayNotes;
  } catch (e) {
    // Keep showing what we already have; only block the screen if we have nothing.
    if (!state.members.length) state.loadError = friendlyError(e);
    throw e;
  }
}

/** Loads everything again. True if it worked. */
export async function refresh({ quiet = true } = {}) {
  try {
    await loadAll();
    render({ quiet: true }); // only what changed: a tap halfway through isn't lost
    refreshDayNote();
    celebrateMilestones();
    showNewDrawings();
    updateMyWeather(() => render({ quiet: true }));
    return true;
  } catch (e) {
    if (!quiet) toast(friendlyError(e));
    return false;
  }
}
