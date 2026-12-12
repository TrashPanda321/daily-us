// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Shared app state: the data both phones see, plus the page's main elements.
import { createBackend } from "../data/backend.js";

export const api = createBackend();
export const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
export const $app = document.getElementById("app");
export const $overlay = document.getElementById("overlay");
export const $toast = document.getElementById("toast");

export const state = {
  userId: null,
  email: "",
  members: [],
  photos: [],
  tab: "today",
  authMode: "signin",
  posting: false,
  installPrompt: null,
  loadError: null,
  push: "checking", // checking | unsupported | needs-install | denied | off | on
  extras: [],
  extrasEnabled: true, // false until the extras table exists
  memView: "days",     // days | weeks | months
  openDayKey: null,
  adding: false,
  voiceEnabled: false, // true once supabase/voice.sql has been run
  editEnabled: false,  // true once supabase/edit.sql has been run
  mods: false,         // true once supabase/mods.sql has been run
  drawEnabled: false,  // true once supabase/drawings.sql has been run
  noteReactions: false, // true once supabase/note-reactions.sql has been run
  blurShared: false, // true once supabase/blur.sql has been run: either of you can blur/unblur any photo
  chatEnabled: false,  // true once supabase/chat.sql has been run
  dayNotesEnabled: false, // true once supabase/day-notes.sql has been run
  dayNotes: [],        // "What we did": one shared note per day
  organize: false,     // true once supabase/organize.sql has been run
  messages: [],
  chatDraft: "",
  reactions: [],
  notes: [],
  countdowns: [],
  trips: [],
};
export const imageUrls = new Map(); // path -> object URL

export const APP_VERSION = 84; // keep in step with VERSION in sw.js
