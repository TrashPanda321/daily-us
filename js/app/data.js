// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Loading everything from the server and refreshing it.
import { api, state } from "./state.js";
import { friendlyError, toast } from "./helpers.js";
import { celebrateMilestones } from "./cards.js";
import { syncChatReads } from "./chat.js";
import { refreshDayNote } from "./day.js";
import { showNewDrawings } from "./notes.js";
import { render } from "./views.js";

// ---------- data ----------

export async function loadAll() {
  try {
    const [members, photos, extras] = await Promise.all([api.listMembers(), api.listPhotos(), api.listExtras()]);
    state.members = members;
    state.photos = photos;
    state.extrasEnabled = extras !== null;
    state.extras = extras || [];
    state.loadError = null;
    if (!state.voiceEnabled) state.voiceEnabled = await api.voiceSupported().catch(() => false);
    if (!state.editEnabled) state.editEnabled = await api.editSupported().catch(() => false);
    if (!state.mods) state.mods = await api.modsSupported().catch(() => false);
    if (state.mods && !state.drawEnabled) state.drawEnabled = await api.drawingsSupported().catch(() => false);
    if (state.mods && !state.noteReactions) state.noteReactions = await api.noteReactionsSupported().catch(() => false);
    if (state.editEnabled && !state.blurShared) state.blurShared = await api.sharedBlurSupported().catch(() => false);
    if (state.mods && !state.chatEnabled) state.chatEnabled = await api.chatSupported().catch(() => false);
    if (state.mods && !state.organize) state.organize = await api.organizeSupported().catch(() => false);
    if (state.chatEnabled) { state.messages = await api.list("messages").catch(() => state.messages); syncChatReads(); }
    if (state.mods && !state.dayNotesEnabled) state.dayNotesEnabled = await api.dayNotesSupported().catch(() => false);
    if (state.dayNotesEnabled) state.dayNotes = await api.list("day_notes").catch(() => state.dayNotes);
    if (state.mods) {
      const [reactions, notes, countdowns, trips] = await Promise.all(
        ["reactions", "notes", "countdowns", "trips"].map((t) => api.list(t).catch(() => [])));
      Object.assign(state, { reactions, notes, countdowns, trips });
    }
  } catch (e) {
    // Keep showing what we already have; only block the screen if we have nothing.
    if (!state.members.length) state.loadError = friendlyError(e);
    throw e;
  }
}

export async function refresh({ quiet = true } = {}) {
  try {
    await loadAll();
    render();
    refreshDayNote();
    celebrateMilestones();
    showNewDrawings();
  } catch (e) {
    if (!quiet) toast(friendlyError(e));
  }
}
