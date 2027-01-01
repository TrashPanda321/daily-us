// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Every tap, change and form in the app, routed to the code that handles it.
import { isPicking } from "./photo-source.js";
import { checkAppUpdate } from "./update.js";
import { widgetChange } from "./widget-settings.js";
import { THEMES, activeHoliday, applyTheme, setHolidayAuto, shownTheme } from "../features/daily.js";
import { setSlidePrefs } from "../features/slideshow.js";
import { api, rememberTab, state } from "./state.js";
import { dayTitle, entries, friendlyError, me, nickKey, partner, partnerOwnName, toast, today, refreshOpenViews } from "./helpers.js";
import { appVersion } from "./native.js";
import { clearPeeks, revealed } from "./blur.js";
import { manageCountdowns, mySecret } from "./cards.js";
import { enterChat, readThisVisit, sendChat, vanishReadMessages } from "./chat.js";
import { closeOverlay, draft, openCompose } from "./compose.js";
import { loadAll, refresh } from "./data.js";
import { cancelEdit, editing } from "./edit.js";
import { cancelExtras, pendingExtras, takeAnother } from "./extras.js";
import { pickedExtras, preparePhoto } from "./media.js";
import { refreshMetaBox, setPlaceNote } from "./mood-place.js";
import { clipSheet, finishClipSheet, setClipSound } from "./music.js";
import { markSeen, newItems } from "./new-hearts.js";
import { hideShadows } from "./notes.js";
import { savePrefs, setTzPick } from "./push.js";
import { addComment, commentsOpen } from "./reactions.js";
import { toggleFold } from "./settings.js";
import { dayItems, playSlideshow, stopPreview, togglePreview } from "./slideshow.js";
import { openTrip } from "./trips.js";
import { openViewer, renderViewer, viewer } from "./viewer.js";
import { render } from "./views.js";
import { toggleVoiceNote } from "./voice.js";
import { setCycleShown } from "./cycle.js";
import { openNewOn, seeEarlier } from "./earlier-new.js";
import { playReview } from "./review.js";
import { huntPic } from "./rounds.js";
import { darePic, setExplicit, setNaughtyOn } from "./naughty.js";
import { pupPicPicked } from "./pups.js";

import * as games from "./games.js";
import * as rounds from "./rounds.js";
import * as naughty from "./naughty.js";
import * as pups from "./pups.js";
import * as bucket from "./bucket.js";
import * as letters from "./letters.js";
import * as day from "./day.js";
import * as checkin from "./checkin.js";
import * as notes from "./notes.js";
import * as cards from "./cards.js";
import * as trips from "./trips.js";
import * as edit from "./edit.js";
import * as extras from "./extras.js";
import * as music from "./music.js";
import * as reactions from "./reactions.js";
import * as offlineUi from "./offline-ui.js";
import * as xmas from "./xmas-tree.js";
import * as widget from "./widget-settings.js";
import * as viewerActs from "./viewer.js";
import * as collage from "./collage.js";
import * as compose from "./compose.js";
import * as settings from "./settings.js";
import * as coverSettings from "./cover-settings.js";
import * as savePhotos from "./save-photos.js";
import * as restore from "./restore.js";
import * as account from "./account.js";
import * as eventPhotos from "./event-photos.js";
import * as adventures from "./adventures.js";
import { accountSubmit } from "./account.js";
import { openSearch, runSearch } from "./search.js";
import { logFailure, note as noteStep, timed } from "./errors.js";
import { addRow, keepRows, putRow, resplitExtras, setScreen } from "./store.js";

const tabScroll = new Map(); // tab -> how far down it was

function goTab(to) {
  stopPreview();
  if (state.tab === "chat" && to !== "chat") vanishReadMessages();
  if (to === "chat" && state.tab !== "chat") enterChat();
  if (to !== "today") clearPeeks(); // photos peeked at on the front page blur again
  // each tab comes back where you left it (tapping the tab you're on goes to the top; chat opens at the newest)
  const from = state.tab;
  tabScroll.set(from, window.scrollY);
  setScreen({ tab: to }); render();
  window.scrollTo(0, to === "chat" ? document.body.scrollHeight : to === from ? 0 : tabScroll.get(to) || 0);
}

// Tabs switch when the finger lifts, not on "click": the screen can redraw mid-tap (a message,
// the weather, the other one moving), and the phone then drops the click.
let tabDown = null, tabTapAt = 0;
document.addEventListener("pointerdown", (ev) => {
  const el = ev.target.closest?.(".tabbar [data-action=tab]");
  tabDown = el ? { tab: el.dataset.tab, x: ev.clientX, y: ev.clientY } : null;
});
document.addEventListener("pointerup", (ev) => {
  const d = tabDown; tabDown = null;
  if (!d || Math.hypot(ev.clientX - d.x, ev.clientY - d.y) > 12) return;
  const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest(".tabbar [data-action=tab]");
  if (!el || el.dataset.tab !== d.tab) return;
  tabTapAt = Date.now();
  goTab(d.tab);
});
document.addEventListener("pointercancel", () => { tabDown = null; });

const coreActions = {
  "tab": (el) => {
    if (Date.now() - tabTapAt < 700) return; // already switched on the finger lifting
    goTab(el.dataset.tab);
  },
  "toggle-auth": () => { setScreen({ authMode: state.authMode === "signin" ? "signup" : "signin" }); render(); },
  "open-new": (el) => {
    const items = newItems();
    if (items.length) openViewer(items, Math.min(Number(el.dataset.index) || 0, items.length - 1), !el.classList.contains("more"));
  },
  "play-review": (el) => { playReview(Number(el.dataset.year)); },
  "earlier-see": (el) => { seeEarlier(Number(el.dataset.index) || 0); },
  "seen-all": () => { markSeen(newItems().map((i) => i.id)); toast("All caught up 💗"); },
  "search": () => { openSearch(); },
  "mem-view": (el) => { setScreen({ memView: el.dataset.view }); render(); },
  "mem-year": (el) => { setScreen({ memYear: state.memYear === el.dataset.year ? null : el.dataset.year }); render(); },
  "close-overlay": () => {
    // Done on a countdown you changed saves it, so a new time or message isn't lost
    const cd = document.querySelector("[data-countdown-form][data-dirty]");
    if (cd && (cd.dataset.id || cd.elements.title.value.trim())) { cd.dataset.close = "1"; cd.requestSubmit(); return; }
    if (pendingExtras) cancelExtras(); else if (editing) cancelEdit(); else if (clipSheet) finishClipSheet(false);
    else { const wasBucket = !!document.querySelector("#overlay .bucket, #overlay .games"); closeOverlay(); if (wasBucket) render(); } // the Today count
  },
  "play-voice": (el) => { toggleVoiceNote(el.dataset.path, el); },
  "play-day": (el) => { playSlideshow(dayItems(el.dataset.day), dayTitle(el.dataset.day)); },
  "delete-photo": async (el) => {
    const photo = state.photos.find((p) => p.id === el.dataset.id);
    if (!photo || !confirm("Delete this photo?")) return;
    try {
      await api.deletePhoto(photo);
      keepRows("photos", (p) => p.id !== photo.id);
      resplitExtras();
      closeOverlay(); render(); toast("Deleted");
    } catch (e) { toast(friendlyError(e)); }
  },
  "retry": async () => { await refresh({ quiet: false }); },
  "refresh": async () => { // in the Android app: a newer app too, and it says what it found
    const app = checkAppUpdate(true);
    if (await refresh({ quiet: false })) toast("Up to date");
    const r = await app;
    if (r === "installing") toast("Installing the new app version");
    else if (r === "failed") toast("Couldn't update the app. It's in the Problem log");
    else if (r === "busy") toast("Already checking for an app update");
    else if (r === "current" && appVersion()) toast(`The app is up to date (${appVersion()})`);
  },
};

// Each feature keeps the taps it handles (its own `actions`); put together on the first tap,
// once every file has loaded.
const FEATURES = [
  games,
  checkin,
  naughty,
  rounds,
  pups,
  bucket,
  letters,
  day,
  notes,
  cards,
  trips,
  edit,
  extras,
  music,
  reactions,
  xmas,
  viewerActs,
  collage,
  compose,
  settings,
  coverSettings,
  savePhotos,
  restore,
  account,
  eventPhotos,
  adventures,
  widget,
  offlineUi
];
let ACTIONS = null;
document.addEventListener("click", async (ev) => {
  const el = ev.target.closest("[data-action]");
  if (!el) return;
  ACTIONS ||= Object.assign({}, coreActions, ...FEATURES.map((m) => m.actions));
  await ACTIONS[el.dataset.action]?.(el, ev);
});

document.addEventListener("change", async (ev) => {
  const cdForm = ev.target.closest?.("[data-countdown-form]");
  if (cdForm) cdForm.dataset.dirty = "1";
  if (ev.target.matches("[data-pup-pic]")) { pupPicPicked(ev.target); return; }
  if (ev.target.matches("[data-cd-pic]")) { cards.cdPicPicked(ev.target); return; }
  if (ev.target.matches("[data-gift-pic]")) { xmas.giftPicPicked(ev.target); return; }
  if (ev.target.matches("[data-hunt-pic]")) { huntPic(ev.target); return; }
  if (ev.target.matches("[data-dare-pic]")) { darePic(ev.target); return; }
  if (ev.target.matches("[data-blur-for]")) {
    const on = ev.target.checked, t = ev.target.dataset.blurFor;
    if (t === "draft" && draft) draft.blur = on;
    if (t === "edit" && editing) editing.blur = on;
    if (t === "extras" && pendingExtras) pendingExtras.blur = on;
    return;
  }
  if (ev.target.matches("[data-puzzle-for]")) {
    const on = ev.target.checked, t = ev.target.dataset.puzzleFor;
    if (t === "draft" && draft) draft.puzzle = on;
    if (t === "edit" && editing) editing.puzzle = on;
    if (t === "extras" && pendingExtras) pendingExtras.puzzle = on;
    return;
  }
  if (ev.target.matches("[data-widget]")) { widgetChange(ev.target); render({ quiet: true }); return; }
  if (ev.target.matches("[data-tz-pick]")) { setTzPick(ev.target.value); render({ quiet: true }); return; }
  if (ev.target.matches("[data-naughty-on]")) { setNaughtyOn(ev.target.checked); render(); return; }
  if (ev.target.matches("[data-explicit-on]")) { setExplicit(ev.target).then(() => render()); return; }
  if (ev.target.matches("[data-cycle-show]")) {
    setCycleShown(ev.target.checked); render();
    return;
  }
  if (ev.target.matches("[data-holiday-auto]")) {
    setHolidayAuto(ev.target.checked); applyTheme(); render();
    const h = activeHoliday();
    toast(ev.target.checked
      ? (h
      ? `${THEMES.find((t) => t.id === h.id)?.label || "Holiday"} theme on 🎉`
      : "On, it'll switch for the next holiday")
      : "Holiday switching off");
    return;
  }
  if (ev.target.matches("[data-slide-music]")) {
    stopPreview();
    setSlidePrefs({ music: ev.target.value });
    render();
    if (ev.target.value !== "off") togglePreview(); // let them hear it right away
    return;
  }
  const pref = ev.target.closest("[data-pref]");
  if (pref) {
    const key = pref.dataset.pref;
    const value = key === "notify_partner" ? pref.checked : pref.value === "" ? null : Number(pref.value);
    try { await savePrefs({ [key]: value }); toast("Saved"); }
    catch (e) { toast(friendlyError(e)); await refresh(); }
    return;
  }
  const input = ev.target;
  if (input.matches("[data-clip-sound]")) {
    setClipSound(input.checked);
    return;
  }
  if (input.matches("[data-take-another]") && input.files?.length) {
    const files = [...input.files];
    input.value = "";
    noteStep("event: took another", `${files.length} · ${files.map((f) => `${f.type || "no type"} ${Math.round((f.size || 0) / 1e5) / 10} MB`).join(", ")}`);
    takeAnother(files);
    return;
  }
  if (input.matches("[data-pick-extra]") && input.files?.length) {
    const files = [...input.files];
    input.value = "";
    noteStep(input.dataset.countdown ? "event: picked" : "add: picked", `${files.length} · ${files.map((f) => `${f.type || "no type"} ${Math.round((f.size || 0) / 1e5) / 10} MB`).join(", ")}`);
    if (input.closest(".take-choice")) closeOverlay();
    pickedExtras(files, input.dataset.day, input.dataset.countdown || null);
    return;
  }
  if (!input.matches("[data-pick]") || !input.files?.[0]) return;
  const file = input.files[0];
  input.value = "";
  try { openCompose(await preparePhoto(file), input.dataset.day || null); }
  catch (e) { toast(friendlyError(e)); }
});

document.addEventListener("input", (ev) => {
  const cdForm = ev.target.closest?.("[data-countdown-form]");
  if (cdForm) cdForm.dataset.dirty = "1";
  if (ev.target.id === "chat-input") setScreen({ chatDraft: ev.target.value });
  if (ev.target.matches?.("[data-search]")) runSearch(ev.target.value);
  if (ev.target.closest("[data-place-form]")) setPlaceNote(ev.target.value.trim());
});
window.addEventListener("pagehide", () => { if (state.tab === "chat") vanishReadMessages(); });

const sendingComment = new Set(); // one send per comment box at a time (a second tap would post it twice)
document.addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const form = ev.target;
  const data = Object.fromEntries(new FormData(form));
  const button = form.querySelector("button[type=submit]");
  if (!button) return;
  button.disabled = true;
  try {
    if (form.matches("[data-gift-form]")) { await xmas.saveGift(form); return; }
    if (form.matches("[data-chat-form]")) {
      const text = (data.m || "").trim();
      if (text) await sendChat(text);
      return;
    }
    if (form.matches("[data-comment-form]")) {
      const text = (data.c || "").trim();
      const id = form.dataset.id, box = () => document.querySelector(`form[data-comment-form][data-id="${CSS.escape(id)}"] input[name=c]`);
      if (!text || sendingComment.has(id)) return;
      sendingComment.add(id);
      form.querySelector("input[name=c]").value = ""; // gone from the box the moment it's sent (a redraw would bring it back)
      try { await timed("comment: send", () => addComment(id, form.dataset.kind, text)); if (box()?.value === text) box().value = ""; }
      catch (e) { if (box() && !box().value) box().value = text; logFailure("comment: couldn't send")(e); throw e; } // didn't send: keep it to try again
      finally { sendingComment.delete(id); }
      return;
    }
    if (form.matches("[data-place-form]")) {
      setPlaceNote((data.p || "").trim());
      refreshMetaBox();
      return;
    }
    if (form.matches("[data-note-form]")) {
      const body = (data.body || "").trim();
      if (!body || !partner()) return;
      const shadow = !!data.shadow;
      const note = await api.insert("notes", { to_user: partner().user_id, day: today(), body, ...(shadow ? { shadow: true } : {}) });
      addRow("notes", note);
      closeOverlay(); render(); toast(shadow ? "Shadow message sent 🌫️" : "Love note sent 💌");
      return;
    }
    if (form.matches("[data-countdown-form]")) {
      const row = { title: data.title.trim(), day: data.day, emoji: data.emoji || "📅" };
      row.at_time = data.at_time || null;
      const old = state.countdowns.find((x) => x.id === form.dataset.id);
      if (form.dataset.id) {
        const c = await api.update("countdowns", form.dataset.id, row);
        putRow("countdowns", c);
      } else {
        if (!row.at_time) delete row.at_time;
        addRow("countdowns", await api.insert("countdowns", row));
      }
      const id = form.dataset.id || state.countdowns[state.countdowns.length - 1].id;
      // Your own surprise in it: only you see it until it hits zero.
      if ("secret" in data) {
        const mine = mySecret(old), body = data.secret.trim() || null, file = data.secret_photo;
        let path = mine?.path || null, added = null;
        if (file && file.size) { toast("Hiding your photo…", 60000); added = path = await api.uploadSecretPhoto(await preparePhoto(file)); }
        else if (data.secret_remove) path = null;
        if (body !== (mine?.body || null) || path !== (mine?.path || null)) {
          try {
            const saved = await api.saveSecret(id, body, path);
            const isMine = (s) => s.countdown_id === id && s.user_id === state.userId;
            keepRows("cdSecrets", (s) => !isMine(s)); keepRows("cdSurprises", (s) => !isMine(s));
            if (saved) { addRow("cdSecrets", saved); addRow("cdSurprises", { countdown_id: id, user_id: state.userId }); }
            if (mine?.path && mine.path !== path) api.removeFiles?.([mine.path])?.catch(logFailure("countdown: remove the old picture"));
          } catch (e) {
            if (added) api.removeFiles?.([added])?.catch(logFailure("countdown: remove an unused picture"));
            manageCountdowns(id); render(); toast(`Saved the countdown, but not your surprise: ${friendlyError(e)}`, 5000);
            return;
          }
        }
      }
      if (form.dataset.close) closeOverlay(); else manageCountdowns();
      render(); toast(form.dataset.id ? "Countdown saved ⏳" : "Countdown added ⏳");
      return;
    }
    if (form.matches("[data-trip-form]")) {
      const row = { name: data.name.trim(), start_day: data.start_day, end_day: data.end_day, emoji: data.emoji || "✈️" };
      if (row.end_day < row.start_day) { toast("The last day can't be before the first day."); return; }
      if (form.dataset.id) {
        const updated = await api.update("trips", form.dataset.id, row);
        putRow("trips", updated);
        openTrip(updated.id);
      } else {
        const trip = await api.insert("trips", row);
        addRow("trips", trip);
        openTrip(trip.id);
      }
      render(); toast("Trip saved ✈️");
      return;
    }
    if (await accountSubmit(form, data)) return;
    if (form.id === "auth-form") {
      if (state.authMode === "signup") {
        const { needsConfirmation } = await api.signUp(data.email.trim(), data.password, data.name.trim());
        if (needsConfirmation) {
          setScreen({ authMode: "signin" }); render();
          toast("Check your email to confirm your account, then sign in here.", 8000);
        }
      } else {
        await api.signIn(data.email.trim(), data.password);
      }
    } else if (form.id === "name-form") {
      const name = data.name.trim();
      if (!name) return;
      if ("nick" in data) {
        const nick = data.nick.trim().slice(0, 40);
        if (nick && nick !== partnerOwnName()) localStorage.setItem(nickKey(), nick); else localStorage.removeItem(nickKey());
      }
      if (name !== me()?.display_name) { await api.updateName(name); await loadAll(); }
      render(); toast("Saved");
    }
  } catch (e) {
    toast(friendlyError(e), 5000);
  } finally {
    button.disabled = false;
  }
});

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  setScreen({ installPrompt: e });
  if (state.userId) render();
});

navigator.serviceWorker?.addEventListener("message", (e) => {
  if (e.data?.type === "refresh") {
    clearNotifications();
    if (state.userId) refresh().then(() => { if (e.data.open) openNewOn(e.data.open); });
  }
});

// Once the app is on screen, the notifications have done their job: clear them
// from the notification list and remove the number/dot on the app icon.
export async function clearNotifications() {
  if (document.visibilityState !== "visible") return;
  try { await navigator.clearAppBadge?.(); } catch {} // no app badge on this phone
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    // the reminder stays until today's photo is in, so Android keeps its dot
    const posted = !!entries(today()).mine;
    (await reg?.getNotifications?.())?.forEach((n) => { if (posted || n.tag !== "reminder") n.close(); });
  } catch {} // no notifications on this phone
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") {
    rememberTab(); // the phone may close the app while it's away
    markUnposted();
    if (state.tab === "chat") vanishReadMessages();
    if (viewer && revealed.size) { revealed.clear(); renderViewer(); } // blurred photos hide again
    if (commentsOpen.size) { commentsOpen.clear(); refreshOpenViews(); } // hidden comments blur again
    const smoke = hideShadows(), peeks = clearPeeks();
    if (smoke || peeks) render(isPicking() ? { quiet: true } : undefined); // smoke back, peeks blur again; mid-pick the photo boxes stay (v342)
    return;
  }
  if (state.tab === "chat") readThisVisit.clear();
  if (document.documentElement.dataset.theme !== shownTheme()) applyTheme(); // a holiday started or ended
  clearNotifications();
  if (state.userId) refresh();
});
window.addEventListener("focus", clearNotifications);
window.addEventListener("pagehide", markUnposted);

// Leaving the app without today's photo puts the heart back on the app icon.
function markUnposted() {
  if (!state.userId || entries(today()).mine) return;
  try { navigator.setAppBadge?.(1)?.catch?.(() => {}); } catch {} // no app badge on this phone
}

// a settings group's title opens and closes from the keyboard too
document.addEventListener("keydown", (ev) => {
  const h = ev.target.closest?.("[data-action=fold]");
  if (h && (ev.key === "Enter" || ev.key === " ")) { ev.preventDefault(); toggleFold(h); }
});
