// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Every tap, change and form in the app, routed to the code that handles it.
import { THEMES, THEME_KEY, activeHoliday, applyTheme, pauseHoliday, setHolidayAuto, shownTheme, toggleHolidaySkip } from "../features/daily.js";
import { isDrawing } from "../features/draw.js";
import { saveZip } from "../features/export.js";
import { changeLock, disableLock, previewLock, setLockArt, setupLock } from "../features/lock.js";
import { setSlidePrefs } from "../features/slideshow.js";
import { api, rememberTab, state } from "./state.js";
import { dayTitle, entries, friendlyError, isHidden, itemsOf, me, nickKey, partner, partnerOwnName, toast, today, refreshOpenViews } from "./helpers.js";
import { arrangeDay, makeMain } from "./arrange.js";
import { clearPeeks, revealed, toggleBlur } from "./blur.js";
import { startPuzzle, togglePuzzle } from "./puzzles.js";
import { closeParty, manageCountdowns, mySecret, openSurprise, openMilestone } from "./cards.js";
import { enterChat, readThisVisit, sendChat, vanishReadMessages } from "./chat.js";
import { openRecap, saveRecap } from "./collage.js";
import { closeOverlay, composeBack, decorate, draft, openCompose, post } from "./compose.js";
import { loadAll, refresh } from "./data.js";
import { dayNoteCard, drawDayNote, forgetDayNoteDraft, openDay, saveDayNote, undrawDayNote, viewDayNoteDrawing } from "./day.js";
import { exportJob, runExport, startExport } from "./download.js";
import { cancelEdit, editDecorate, editVoice, editing, openEditItem, saveEdit } from "./edit.js";
import { addExtras, cancelExtras, decorateExtra, pendingExtras, renderExtrasReview } from "./extras.js";
import { openTakeChoice, pickedExtras, preparePhoto } from "./media.js";
import { openWeather, pingWeather } from "./weather.js";
import { clearLocation, locate, metaTarget, refreshMetaBox, setPlaceNote } from "./mood-place.js";
import { changeClipMusic, clipSheet, finishClipSheet, pickClipMusic, pickPhotoMusic, playClipWithMusic, setClipSound,
  togglePhotoMusic } from "./music.js";
import { markSeen, newItems } from "./new-hearts.js";
import { allNotes, drawNote, hideShadows, noteSheet, revealShadow, notesView, openNote, starNote, watchDrawing, writeNote } from "./notes.js";
import { disablePush, enablePush, savePrefs } from "./push.js";
import { addComment, commentsOpen, removeReaction, shareReactLook, toggleCommentHide, toggleReaction, voiceReaction } from "./reactions.js";
import { daySave, giveFiles, savePhoto, saveSet, setSaved } from "./save-photos.js";
import { clearPlaces, setMode, signOutNow, toggleFold } from "./settings.js";
import { dayItems, playSlideshow, stopPreview, togglePreview } from "./slideshow.js";
import { openTrip, tripForm, tripItemsOf } from "./trips.js";
import { closeViewer, openViewer, renderViewer, toggleViewerMore, viewer } from "./viewer.js";
import { render } from "./views.js";
import { recordFor, refreshComposeVoice, toggleVoiceNote } from "./voice.js";
import { setLook } from "../features/look.js";
import { logCycleStart, removeCycleStart, setCycleShown } from "./cycle.js";
import { openNewOn, seeEarlier } from "./earlier-new.js";
import { playReview } from "./review.js";
import { boardMove, huntPic, huntReady, newRound, sendSentence, showRound, triviaAnswer, triviaMark, triviaSave, triviaSend, triviaWrite, ttPick } from "./rounds.js";
import { flipCard, gamesEdit, gamesFav, gmPick, sendKnow, sendWyr, showGames, showKnow, showWyr, startMemory } from "./games.js";
import { deleteMoment, momentForm, momentPhoto, openPupPhoto, pupPicPicked, saveMoment, togglePup } from "./pups.js";
import { addStarter, bucketForm, deleteBucket, markBucket, openBucket, pickBucketEmoji, saveBucket, showBucket, surpriseBucket } from "./bucket.js";
import { askLetter, deleteLetter, openLetter, pickIdea, readLetter, saveLetter, showLetters, writeLetter } from "./letters.js";

import { showProblemLog } from "./errors.js";
import { openSearch, runSearch } from "./search.js";

const tabScroll = new Map(); // tab -> how far down it was

function goTab(to) {
  stopPreview();
  if (state.tab === "chat" && to !== "chat") vanishReadMessages();
  if (to === "chat" && state.tab !== "chat") enterChat();
  if (to !== "today") clearPeeks(); // photos peeked at on the front page blur again
  // each tab comes back where you left it (tapping the tab you're on goes to the top; chat opens at the newest)
  const from = state.tab;
  tabScroll.set(from, window.scrollY);
  state.tab = to; render();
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

document.addEventListener("click", async (ev) => {
  const el = ev.target.closest("[data-action]");
  if (!el) return;
  const action = el.dataset.action;
  switch (action) {
    case "tab":
      if (Date.now() - tabTapAt < 700) break; // already switched on the finger lifting
      goTab(el.dataset.tab);
      break;
    case "toggle-auth":
      state.authMode = state.authMode === "signin" ? "signup" : "signin"; render(); break;
    case "open-day":
      openDay(el.dataset.day, el.dataset.back || null); break;
    case "open-new": {
      const items = newItems();
      if (items.length) openViewer(items, Math.min(Number(el.dataset.index) || 0, items.length - 1), !el.classList.contains("more"));
      break;
    }
    case "recap-all":
      document.querySelector("#overlay .recap-all")?.scrollIntoView({ behavior: "smooth", block: "start" }); break;
    case "games":
      showGames(); break;
    case "round-open":
      showRound(el.dataset.kind); break;
    case "round-new":
      newRound(el.dataset.kind, el); break;
    case "board-move":
      boardMove(el); break;
    case "sentence-send":
      sendSentence(el); break;
    case "tt-pick":
      ttPick(el); break;
    case "hunt-ready":
      huntReady(el); break;
    case "trivia-write":
      triviaWrite(); break;
    case "trivia-save":
      triviaSave(el); break;
    case "trivia-answer":
      triviaAnswer(el.dataset.id); break;
    case "trivia-send":
      triviaSend(el); break;
    case "trivia-mark":
      triviaMark(el); break;
    case "games-edit":
      gamesEdit(); break;
    case "games-fav":
      gamesFav(el.dataset.k); break;
    case "game-know":
      showKnow(); break;
    case "game-wyr":
      showWyr(); break;
    case "game-memory":
      startMemory(); break;
    case "gm-pick":
      gmPick(el); break;
    case "gm-know-send":
      sendKnow(el); break;
    case "gm-wyr":
      sendWyr(el); break;
    case "gm-flip":
      flipCard(el); break;
    case "viewer-more":
      toggleViewerMore(); break;
    case "pup-view":
      state.pupView = el.dataset.view; render(); break;
    case "pup-open":
      openPupPhoto(Number(el.dataset.index) || 0); break;
    case "pup-tag":
      togglePup(el.dataset.id, () => { renderViewer(); render(); }); break;
    case "pup-moment-new":
      momentForm(); break;
    case "pup-moment-save":
      saveMoment(el, render); break;
    case "pup-moment-delete":
      deleteMoment(el.dataset.id, render); break;
    case "pup-moment-pic":
      momentPhoto(el.dataset.id); break;
    case "bucket":
      showBucket(); break;
    case "bucket-add":
      bucketForm(); break;
    case "bucket-edit":
      bucketForm(el.dataset.id); break;
    case "bucket-emoji":
      pickBucketEmoji(el); break;
    case "bucket-save":
      saveBucket(el); break;
    case "bucket-starter":
      addStarter(el); break;
    case "bucket-open":
      openBucket(el.dataset.id); break;
    case "bucket-tick":
      openBucket(el.dataset.id); break;
    case "bucket-done":
      markBucket(el.dataset.id, el, true); break;
    case "bucket-undo":
      markBucket(el.dataset.id, el, false); break;
    case "bucket-delete":
      deleteBucket(el.dataset.id); break;
    case "bucket-surprise":
      surpriseBucket(el.dataset.last || ""); break;
    case "open-when":
      showLetters(); break;
    case "letter-write":
      writeLetter(el.dataset.id || null); break;
    case "letter-idea":
      pickIdea(el.dataset.v); break;
    case "letter-save":
      saveLetter(el); break;
    case "letter-delete":
      deleteLetter(el.dataset.id); break;
    case "letter-ask":
      askLetter(el.dataset.id); break;
    case "letter-open":
      openLetter(el.dataset.id, el); break;
    case "letter-read":
      readLetter(el.dataset.id); break;
    case "play-review":
      playReview(Number(el.dataset.year)); break;
    case "earlier-see":
      seeEarlier(Number(el.dataset.index) || 0); break;
    case "seen-all":
      markSeen(newItems().map((i) => i.id)); toast("All caught up 💗"); break;
    case "day-back": {
      const [kind, key] = [state.dayBack.back.slice(0, state.dayBack.back.indexOf(":")), state.dayBack.back.slice(state.dayBack.back.indexOf(":") + 1)];
      state.dayBack = null;
      openRecap(kind, key);
      break;
    }
    case "day-note-draw":
      drawDayNote(el.dataset.day); break;
    case "day-note-undraw":
      undrawDayNote(el.dataset.day); break;
    case "day-note-view-drawing":
      viewDayNoteDrawing(el.dataset.day, !!el.closest(".day-note.editing")); break;
    case "day-note-edit": {
      forgetDayNoteDraft();
      const card = document.getElementById("day-note");
      if (card) { card.outerHTML = dayNoteCard(el.dataset.day, true); const ta = document.getElementById("day-note-text"); ta?.focus(); ta?.setSelectionRange(ta.value.length, ta.value.length); }
      break;
    }
    case "day-note-cancel": {
      forgetDayNoteDraft();
      const card = document.getElementById("day-note");
      if (card) card.outerHTML = dayNoteCard(el.dataset.day);
      break;
    }
    case "day-note-save":
      saveDayNote(el.dataset.day, el); break;
    case "search":
      openSearch(); break;
    case "search-pups":
      closeOverlay(); state.memView = "pups"; render(); break;
    case "mem-view":
      state.memView = el.dataset.view; render(); break;
    case "open-recap":
      openRecap(el.dataset.kind, el.dataset.key); break;
    case "period-go": {
      const scroller = document.querySelector("#overlay .sheet-scroll");
      openRecap(el.dataset.kind, el.dataset.key);
      if (scroller) document.querySelector("#overlay .sheet-scroll")?.scrollTo(0, 0);
      break;
    }
    case "compose-back":
      composeBack(); break;
    case "save-recap":
      saveRecap(el.dataset.kind, el.dataset.key, el); break;
    case "open-recap-photo":
      openViewer(state.recapItems || [], Number(el.dataset.index)); break;
    case "open-viewer": {
      const items = itemsOf(el.dataset.day, el.dataset.user).filter((i) => !isHidden(i));
      openViewer(items, Math.max(0, items.findIndex((i) => i.id === el.dataset.id)));
      break;
    }
    case "viewer-close":
      closeViewer(); break;
    case "viewer-prev":
      viewer.index--; renderViewer(); break;
    case "viewer-next":
      viewer.index++; renderViewer(); break;
    case "delete-extra": {
      const extra = state.extras.find((x) => x.id === el.dataset.id);
      if (!extra || !confirm("Delete this photo?")) return;
      try {
        await api.deleteExtra(extra);
        state.extras = state.extras.filter((x) => x.id !== extra.id);
        if (viewer) {
          viewer.items = viewer.items.filter((i) => i.id !== extra.id);
          viewer.index = Math.min(viewer.index, viewer.items.length - 1);
          if (!viewer.items.length) closeViewer(); else renderViewer();
        }
        render();
        if (state.openDayKey) openDay(state.openDayKey);
        toast("Deleted");
      } catch (e) { toast(friendlyError(e)); }
      break;
    }
    case "close-overlay": {
      // Done on a countdown you changed saves it, so a new time or message isn't lost
      const cd = document.querySelector("[data-countdown-form][data-dirty]");
      if (cd && (cd.dataset.id || cd.elements.title.value.trim())) { cd.dataset.close = "1"; cd.requestSubmit(); break; }
    }
    // falls through
      if (pendingExtras) cancelExtras(); else if (editing) cancelEdit(); else if (clipSheet) finishClipSheet(false);
      else { const wasBucket = !!document.querySelector("#overlay .bucket, #overlay .games"); closeOverlay(); if (wasBucket) render(); } // the Today count
      break;
    case "post":
      post(); break;
    case "decorate":
      decorate(); break;
    case "record-voice":
      if (draft) recordFor(draft, refreshComposeVoice);
      break;
    case "extras-voice": {
      const it = pendingExtras?.items[Number(el.dataset.i)];
      if (it) recordFor(it, renderExtrasReview);
      break;
    }
    case "edit-item": {
      const list = el.dataset.kind === "main" ? state.photos : state.extras;
      const found = list.find((x) => x.id === el.dataset.id);
      if (found) openEditItem({ ...found, kind: el.dataset.kind });
      break;
    }
    case "react":
      toggleReaction(el.dataset.id, el.dataset.kind, el.dataset.emoji); break;
    case "react-voice":
      voiceReaction(el.dataset.id, el.dataset.kind); break;
    case "unreact":
      removeReaction(el.dataset.rid); break;
    case "write-note":
      writeNote(); break;
    case "open-note": {
      // opened from a day page in Memories: show it opened there too
      const onDay = el.closest("#overlay") && state.openDayKey;
      const isText = !isDrawing(state.notes.find((x) => x.id === el.dataset.id)?.drawing);
      Promise.resolve(openNote(el.dataset.id)).then(() => { if (onDay && isText && state.openDayKey === onDay) openDay(onDay); });
      break;
    }
    case "draw-note":
      drawNote(); break;
    case "view-drawing": {
      const n = state.notes.find((x) => x.id === el.dataset.id);
      if (n && isDrawing(n.drawing)) { closeOverlay(); watchDrawing(n); }
      break;
    }
    case "unblur":
      revealed.add(el.dataset.id); renderViewer(); break;
    case "comment-hide":
      toggleCommentHide(el.dataset.id); refreshOpenViews(); document.querySelector(`form[data-comment-form][data-id="${CSS.escape(el.dataset.id)}"] input`)?.focus({ preventScroll: true }); break;
    case "toggle-blur":
      toggleBlur(el.dataset.id); break;
    case "toggle-puzzle":
      togglePuzzle(el.dataset.id); break;
    case "puzzle": {
      const item = viewer?.items.find((x) => x.id === el.dataset.id);
      startPuzzle(item, () => { revealed.add(item.id); render(); renderViewer(); });
      break;
    }
    case "star-note":
      starNote(el.dataset.id); break;
    case "notes-reorder":
      allNotes(notesView.show, !notesView.reorder); break;
    case "arrange-day":
      arrangeDay(el.dataset.day); break;
    case "open-day-again":
      openDay(el.dataset.day); break;
    case "make-main":
      if (confirm("Make this your main photo for the day? Your current main photo moves into the extras.")) makeMain(el.dataset.id, el.dataset.day);
      break;
    case "note-sheet":
      noteSheet(el.dataset.id, el.dataset.fromDay || null); break;
    case "all-notes":
      // tabs inside the list keep "Reorder" on; the buttons on Today always open it fresh
      allNotes(el.dataset.show || "all", notesView.reorder && !!el.dataset.show && !el.closest(".notes-card")); break;
    case "milestone":
      openMilestone(el.dataset.id); break;
    case "manage-countdowns":
      manageCountdowns(); break;
    case "edit-countdown":
      manageCountdowns(el.dataset.id);
      document.querySelector("[data-countdown-form]")?.scrollIntoView({ behavior: "smooth", block: "start" });
      break;
    case "cd-surprise":
      openSurprise(el.dataset.id); break;
    case "cd-party-close":
      closeParty(); render(); break;
    case "delete-countdown": {
      const c = state.countdowns.find((x) => x.id === el.dataset.id);
      if (!c || !confirm(`Delete "${c.title}"?`)) return;
      state.countdowns = state.countdowns.filter((x) => x.id !== c.id);
      try {
        await api.remove("countdowns", c);
        const mine = mySecret(c);
        if (mine?.path) api.removeFiles?.([mine.path])?.catch(() => {});
        state.cdSecrets = state.cdSecrets.filter((s) => s.countdown_id !== c.id);
      } catch (e) { state.countdowns.push(c); toast(friendlyError(e)); }
      manageCountdowns(); render();
      break;
    }
    case "set-mood": {
      const t = metaTarget();
      if (t) { t.mood = t.mood === el.dataset.v ? null : el.dataset.v; refreshMetaBox(); }
      break;
    }
    case "clear-place":
      clearLocation(); break;
    case "locate":
      locate(el); break;
    case "reveal-shadow":
      revealShadow(el.dataset.shadow); break;
    case "ping-weather":
      pingWeather(el); break;
    case "open-weather":
      openWeather(); break;
    case "fold":
      toggleFold(el); break;
    case "theme":
      localStorage.setItem(THEME_KEY, el.dataset.v); pauseHoliday(); applyTheme(); render(); break;
    case "holiday-skip":
      toggleHolidaySkip(el.dataset.v); applyTheme(); render(); break;
    case "new-trip":
      tripForm(); break;
    case "open-trip":
      openTrip(el.dataset.id); break;
    case "edit-trip":
      tripForm(state.trips.find((x) => x.id === el.dataset.id)); break;
    case "delete-trip": {
      const tr = state.trips.find((x) => x.id === el.dataset.id);
      if (!tr || !confirm(`Delete the trip "${tr.name}"? Your photos stay.`)) return;
      try { await api.remove("trips", tr); } catch (e) { toast(friendlyError(e)); break; }
      state.trips = state.trips.filter((x) => x.id !== tr.id);
      closeOverlay(); render();
      break;
    }
    case "play-trip": {
      const tr = state.trips.find((x) => x.id === el.dataset.id);
      if (tr) playSlideshow(tripItemsOf(tr), `${tr.emoji} ${tr.name}`);
      break;
    }
    case "edit-decorate":
      editDecorate(); break;
    case "edit-voice":
      editVoice(); break;
    case "edit-save":
      saveEdit(); break;
    case "edit-cancel":
      cancelEdit(); break;
    case "play-voice":
      toggleVoiceNote(el.dataset.path, el); break;
    case "extras-decorate":
      decorateExtra(Number(el.dataset.i)); break;
    case "extras-remove":
      pendingExtras?.items.splice(Number(el.dataset.i), 1); renderExtrasReview(); break;
    case "extras-add":
      addExtras(); break;
    case "extras-cancel":
      cancelExtras(); break;
    case "play-day":
      playSlideshow(dayItems(el.dataset.day), dayTitle(el.dataset.day)); break;
    case "play-recap":
      playSlideshow(state.recapItems || [], el.dataset.title); break;
    case "take-choice":
      openTakeChoice(el.dataset.day); break;
    case "clear-places":
      clearPlaces(); break;
    case "cycle-add":
      logCycleStart(document.querySelector("[data-cycle-date]")?.value, render); break;
    case "cycle-remove":
      removeCycleStart(el.dataset.day, render); break;
    case "clip-music":
      pickClipMusic(el.dataset.v); break;
    case "photo-music":
      { const target = el.dataset.for === "edit" ? editing : draft; if (target) pickPhotoMusic(el.dataset.v, target); }
      break;
    case "photo-play":
      togglePhotoMusic(el); break;
    case "clip-save":
      finishClipSheet(true); break;
    case "clip-cancel":
      finishClipSheet(false); break;
    case "clip-play":
      playClipWithMusic(); break;
    case "clip-change-music":
      changeClipMusic(el.dataset.id); break;
    case "preview-sound":
      togglePreview(); break;
    case "slide-delay":
      setSlidePrefs({ delay: Number(el.dataset.v) }); render(); break;
    case "slide-music":
      setSlidePrefs({ music: el.dataset.v }); render(); break;
    case "save-set":
      saveSet(el.dataset.set, el); break;
    case "save-set-now": {
      if (daySave?.id !== el.dataset.set) { saveSet(el.dataset.set, el); break; }
      const how = await giveFiles(daySave.files);
      if (how !== "needs-tap") setSaved(how);
      break;
    }
    case "save-photo":
      savePhoto(el.dataset.path, el.dataset.day, el); break;
    case "delete-photo": {
      const photo = state.photos.find((p) => p.id === el.dataset.id);
      if (!photo || !confirm("Delete this photo?")) return;
      try {
        await api.deletePhoto(photo);
        state.photos = state.photos.filter((p) => p.id !== photo.id);
        closeOverlay(); render(); toast("Deleted");
      } catch (e) { toast(friendlyError(e)); }
      break;
    }
    case "push-on":
      enablePush(); break;
    case "push-off":
      disablePush(); break;
    case "push-nudge-dismiss":
      localStorage.setItem("daily-us-push-nudge-dismissed", "1"); render(); break;
    case "push-test":
      try {
        const r = await api.sendTestPush();
        toast(r?.sent ? "Test sent. It should arrive in a moment." : "No phone is registered yet. Try turning notifications off and on.", 5000);
      } catch (e) { toast(`Test failed: ${friendlyError(e)}`, 5000); }
      break;
    case "retry":
      await refresh({ quiet: false }); break;
    case "refresh":
      if (await refresh({ quiet: false })) toast("Up to date"); break;
    case "problem-log":
      showProblemLog(); break;
    case "signout":
      await signOutNow(); break;
    case "export-start":
      startExport(); break;
    case "export-save": {
      const j = exportJob;
      if (!j?.ready) break;
      const how = await saveZip(j.ready.blob, j.ready.name);
      if (how === "cancelled" || exportJob !== j) break;
      j.ready = null;
      runExport(); break;
    }
    case "export-cancel":
      closeOverlay(); break;
    case "lock-on":
      if (await setupLock()) { render(); toast("App lock is on 🔒"); } break;
    case "lock-change":
      if (await changeLock()) { render(); toast("Passcode changed 🔒"); } break;
    case "lock-off":
      if (await disableLock()) { render(); toast("App lock is off"); } break;
    case "mode":
      setMode(el.dataset.v); render(); break;
    case "lock-art":
      setLockArt(el.dataset.v); render(); break;
    case "look":
      setLook(el.dataset.part, el.dataset.v); shareReactLook(); render(); break;
    case "lock-preview":
      previewLock(); break;
    case "reset-demo":
      await api.resetDemo(); location.reload(); break;
    case "install":
      state.installPrompt?.prompt(); state.installPrompt = null; render(); break;
  }
});

document.addEventListener("change", async (ev) => {
  const cdForm = ev.target.closest?.("[data-countdown-form]");
  if (cdForm) cdForm.dataset.dirty = "1";
  if (ev.target.matches("[data-pup-pic]")) { pupPicPicked(ev.target); return; }
  if (ev.target.matches("[data-hunt-pic]")) { huntPic(ev.target); return; }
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
  if (ev.target.matches("[data-cycle-show]")) {
    setCycleShown(ev.target.checked); render();
    return;
  }
  if (ev.target.matches("[data-holiday-auto]")) {
    setHolidayAuto(ev.target.checked); applyTheme(); render();
    const h = activeHoliday();
    toast(ev.target.checked ? (h ? `${THEMES.find((t) => t.id === h.id)?.label || "Holiday"} theme on 🎉` : "On, it'll switch for the next holiday") : "Holiday switching off");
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
  if (input.matches("[data-pick-extra]") && input.files?.length) {
    const files = [...input.files];
    input.value = "";
    if (input.closest(".take-choice")) closeOverlay();
    pickedExtras(files, input.dataset.day);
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
  if (ev.target.id === "chat-input") state.chatDraft = ev.target.value;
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
      try { await addComment(id, form.dataset.kind, text); if (box()?.value === text) box().value = ""; }
      catch (e) { if (box() && !box().value) box().value = text; throw e; } // didn't send: keep it to try again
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
      const shadow = !!data.shadow && state.shadowEnabled;
      const note = await api.insert("notes", { to_user: partner().user_id, day: today(), body, ...(shadow ? { shadow: true } : {}) });
      state.notes.push(note);
      closeOverlay(); render(); toast(shadow ? "Shadow message sent 🌫️" : "Love note sent 💌");
      return;
    }
    if (form.matches("[data-countdown-form]")) {
      const row = { title: data.title.trim(), day: data.day, emoji: data.emoji || "📅" };
      if (state.cdTime) row.at_time = data.at_time || null;
      const old = state.countdowns.find((x) => x.id === form.dataset.id);
      if (form.dataset.id) {
        const c = await api.update("countdowns", form.dataset.id, row);
        state.countdowns = state.countdowns.map((x) => (x.id === c.id ? c : x));
      } else {
        if (!row.at_time) delete row.at_time;
        state.countdowns.push(await api.insert("countdowns", row));
      }
      const id = form.dataset.id || state.countdowns[state.countdowns.length - 1].id;
      // Your own surprise in it: only you see it until it hits zero.
      if (state.cdSecret && "secret" in data) {
        const mine = mySecret(old), body = data.secret.trim() || null, file = data.secret_photo;
        let path = mine?.path || null, added = null;
        if (file && file.size) { toast("Hiding your photo…", 60000); added = path = await api.uploadSecretPhoto(await preparePhoto(file)); }
        else if (data.secret_remove) path = null;
        if (body !== (mine?.body || null) || path !== (mine?.path || null)) {
          try {
            const saved = await api.saveSecret(id, body, path);
            state.cdSecrets = state.cdSecrets.filter((s) => !(s.countdown_id === id && s.user_id === state.userId)).concat(saved ? [saved] : []);
            state.cdSurprises = state.cdSurprises.filter((s) => !(s.countdown_id === id && s.user_id === state.userId)).concat(saved ? [{ countdown_id: id, user_id: state.userId }] : []);
            if (mine?.path && mine.path !== path) api.removeFiles?.([mine.path])?.catch(() => {});
          } catch (e) {
            if (added) api.removeFiles?.([added])?.catch(() => {});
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
        state.trips = state.trips.map((x) => (x.id === updated.id ? updated : x));
        openTrip(updated.id);
      } else {
        const trip = await api.insert("trips", row);
        state.trips.push(trip);
        openTrip(trip.id);
      }
      render(); toast("Trip saved ✈️");
      return;
    }
    if (form.id === "auth-form") {
      if (state.authMode === "signup") {
        const { needsConfirmation } = await api.signUp(data.email.trim(), data.password, data.name.trim());
        if (needsConfirmation) {
          state.authMode = "signin"; render();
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
  state.installPrompt = e;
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
  try { await navigator.clearAppBadge?.(); } catch {}
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    // the reminder stays until today's photo is in, so Android keeps its dot
    const posted = !!entries(today()).mine;
    (await reg?.getNotifications?.())?.forEach((n) => { if (posted || n.tag !== "reminder") n.close(); });
  } catch {}
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") {
    rememberTab(); // the phone may close the app while it's away
    markUnposted();
    if (state.tab === "chat") vanishReadMessages();
    if (viewer && revealed.size) { revealed.clear(); renderViewer(); } // blurred photos hide again
    if (commentsOpen.size) { commentsOpen.clear(); refreshOpenViews(); } // hidden comments blur again
    const smoke = hideShadows(), peeks = clearPeeks();
    if (smoke || peeks) render(); // the smoke comes back over shadow messages, and peeked photos blur again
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
  try { navigator.setAppBadge?.(1)?.catch?.(() => {}); } catch {}
}

// a settings group's title opens and closes from the keyboard too
document.addEventListener("keydown", (ev) => {
  const h = ev.target.closest?.("[data-action=fold]");
  if (h && (ev.key === "Enter" || ev.key === " ")) { ev.preventDefault(); toggleFold(h); }
});
