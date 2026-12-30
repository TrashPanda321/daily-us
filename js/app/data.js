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

export async function loadAll() {
  // Asked together, not one after another, so opening the app waits for a few round trips, not a dozen.
  // A list that fails to load keeps what's showing (undefined); the next refresh tries again.
  const keep = (p) => p.catch(logged("load: a list", undefined)); // the error names which
  try {
    const lists = ["reactions", "notes", "countdowns", "trips", "messages", "day_notes"];
    const [members, photos, extras, weather, covers, marks, prefs, secrets, surprises, replies, cycle, reactLooks, letters, bucket, pups, games, rounds, gifts,
      coverPicks, coversHidden, moods, couple, ...rows] = await Promise.all([
      api.listMembers(), api.listPhotos(), api.listExtras(),
      api.listWeather ? api.listWeather().catch(logged("load: weather")) : null, api.listCovers().catch(logged("load: covers")),
      marksDone ? undefined : keep(api.listMarks()), // undefined: try again next time
      keep(api.getPrefs()), keep(api.listSecrets()), keep(api.surpriseOwners()), keep(api.listReplies()),
      keep(api.listCycle()), keep(api.listReactLooks()), keep(api.listLetters()), keep(api.listBucket()),
      keep(api.listPups()), keep(api.listGames(today())), keep(api.listRounds()), keep(api.listGifts()), keep(api.listCoverPicks()),
      keep(api.listCoversHidden()), keep(api.listMoods()), keep(api.getCoupleSettings()),
      ...lists.map((t) => keep(api.list(t)))]);
    if (prefs !== undefined) applyPrefs(prefs); // render() below shows any that changed on another phone
    if (marks !== undefined) { marksDone = true; syncMarks(marks); }
    setRows("members", members);
    keepTimeZone();
    setRows("photos", photos);
    setExtrasRows(extras);
    setScreen({ loadError: null });
    setWeather(weather);
    if (coverPicks) setRows("coverPicks", coverPicks); // missing (SQL not run yet): the one cover each, as before
    if (coversHidden) setRows("coversHidden", coversHidden); // missing (checkin-covers-question.sql not run yet): no "Show me" switches
    if (moods) setRows("moods", moods);
    if (couple) setRows("couple", couple); // missing (explicit.sql not run yet): Steamy stays hot but tasteful // missing (not run yet): moods come from the photos, as before
    if (covers) setRows("covers", Object.fromEntries(covers.filter((r) => r.cover).map((r) => [r.user_id, r.cover]))); // a failed read keeps what's showing
    const [reactions, notes, countdowns, trips, messages, dayNotes] = rows;
    if (reactions) setRows("reactions", reactions);
    if (notes) setRows("notes", notes);
    if (countdowns) setRows("countdowns", countdowns);
    if (trips) setRows("trips", trips);
    if (secrets) setRows("cdSecrets", secrets);
    if (surprises) setRows("cdSurprises", surprises);
    if (replies) setRows("cdReplies", replies); // missing (SQL not run yet): no answer box
    if (rounds) { setRows("rounds", rounds); refreshOpenRound(); refreshNaughty(); }
    if (games) { setRows("gameAnswers", games.answers); setRows("gamesWaiting", games.waiting); setRows("gameSets", games.sets || {}); }
    if (pups) { setRows("pupTags", pups.tags); setRows("pupMoments", pups.moments); clearEventPupTags(); }
    if (bucket) setRows("bucket", bucket);
    if (letters) setRows("letters", letters);
    if (gifts) setRows("gifts", gifts); // missing (SQL not run yet): no gift
    if (reactLooks) { setRows("reactLooks", reactLooks); shareReactLook(); }
    if (cycle) setRows("cycle", cycle);
    if (messages) { setRows("messages", messages); syncChatReads(); }
    if (dayNotes) setRows("dayNotes", dayNotes);
    setTimeout(() => checkAppUpdate(), 3000); // the Android app: a newer version, once a session, after the first load
  } catch (e) {
    // Keep showing what we already have; only block the screen if we have nothing.
    if (!state.members.length) setScreen({ loadError: friendlyError(e) });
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
