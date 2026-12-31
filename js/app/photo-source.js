// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// The Android app: every photo box offers Camera AND Album (v341). On its own the app opens only one of them (a box
// marked for the camera opens only the camera, every other box only Android's upload screen), and a photo picked from
// a one-photo box could come back as nothing. So on Android a tap on any photo box opens this small chooser instead:
// Camera, or Album (always the several-photo way, the one that works there). The photo(s) then go into the box she
// tapped, as if picked there, so every screen's own code carries on unchanged. Each step goes to the Problem log, and
// "nothing came back" is said on screen, never silent.
import { appHas, inApp } from "./native.js";
import { note } from "./errors.js";
import { toast } from "./helpers.js";
import { icon } from "../features/look.js";
import { html } from "../features/html.js";
import { setHTML } from "./patch.js";

const android = /Android/i.test(navigator.userAgent);
let picking = null; // { box, how, at }: a camera or album is open for this box
let target = null;  // the photo box she tapped

/** True while the camera or album is open (nothing should close, redraw or reload the screen then). */
export const isPicking = () => !!picking && Date.now() - picking.at < 10 * 60e3;

const boxName = (input) => [...input.attributes].map((a) => a.name).find((n) => n.startsWith("data-") && !/day|id|n$|countdown/.test(n))
  ?.replace("data-", "") || "photo box";

function close() { document.querySelector(".pick-src")?.remove(); }

function open(box) {
  close();
  target = box;
  const several = appHas("multiPick") || box.multiple;
  const wrap = document.createElement("div");
  wrap.className = "pick-src";
  setHTML(wrap, html`<div class="pick-src-back" data-pick-src-cancel></div>
    <div class="pick-src-sheet" role="dialog" aria-label="Add a photo">
      <div class="take-choice">
        <label class="btn primary">${icon("camera", "📷")} Camera
          <input class="file" type="file" accept="image/*" capture="environment" data-src="camera"></label>
        <label class="btn primary">${icon("library", "🖼️")} Album
          <input class="file" type="file" accept="${box.accept || "image/*"}" ${several ? "multiple" : ""} data-src="album"></label>
      </div>
      <button class="link pick-src-cancel" data-pick-src-cancel>Cancel</button>
    </div>`);
  document.body.append(wrap);
  note("photo: chooser", boxName(box));
}

/** The picked photo(s) go into the box she tapped (one if it takes one), then its own code runs as usual. */
function arrived(input) {
  const files = [...(input.files || [])], box = target, how = input.dataset.src;
  picking = null;
  close();
  if (!box || !files.length) { note("photo: nothing came back", `${box ? boxName(box) : "?"} · ${how}`); return; }
  const keep = box.multiple ? files : files.slice(0, 1);
  note("photo: came back", `${boxName(box)} · ${how} · ${files.length} · ${files.map((f) => `${f.type || "no type"} ${Math.round((f.size || 0) / 1e5) / 10} MB`).join(", ")}`);
  try {
    const dt = new DataTransfer();
    keep.forEach((f) => dt.items.add(f));
    box.files = dt.files;
  } catch (e) { note("photo: couldn't hand it over", e?.message || e); toast("Couldn't add that photo. Try again."); return; }
  deliver(box);
}

/** The box's own section code gets the photo, even if its screen was redrawn or closed meanwhile (v342): a box no
 *  longer on the page is put back, hidden, just long enough for the page's change handler to see it. */
function deliver(box) {
  if (!box.isConnected) {
    note("photo: box was gone", boxName(box));
    const hold = document.createElement("div");
    hold.hidden = true;
    hold.append(box);
    document.body.append(hold);
    setTimeout(() => hold.remove(), 60e3);
  }
  box.dispatchEvent(new Event("change", { bubbles: true }));
}

/** App 2.8 (its own sheet) and video boxes: mark the pick, and catch the photo on the box itself in case its screen
 *  went away while the camera or gallery was open. */
function watch(box, how) {
  picking = { box: boxName(box), how, at: Date.now() };
  box.addEventListener("change", (ev) => {
    picking = null;
    if (box.isConnected) return; // on the page: the page's own handler takes it as usual
    ev.stopImmediatePropagation();
    deliver(box);
  }, { once: true });
}

if (inApp && android) {
  // a tap on any photo box (or its label) opens the chooser instead of one picker
  document.addEventListener("click", (ev) => {
    const input = ev.target;
    if (!(input instanceof HTMLInputElement) || input.type !== "file") return;
    const src = input.closest(".pick-src"), choice = input.closest(".take-choice");
    if (src || choice) { picking = { box: src ? boxName(target) : boxName(input), how: input.dataset.src || "sheet", at: Date.now() }; return; }
    if (!/image/.test(input.accept || "")) { watch(input, "video"); return; } // video-only boxes keep their own camera
    if (appHas("photoChooser")) { watch(input, "app"); return; } // app 2.8 shows its own Camera + Gallery sheet
    ev.preventDefault();
    open(input);
  }, true);
  document.addEventListener("click", (ev) => { if (ev.target.closest?.("[data-pick-src-cancel]")) close(); });
  // the chooser's own boxes: hand over, and keep the screen's handlers from seeing them
  document.addEventListener("change", (ev) => {
    if (ev.target.closest?.(".take-choice")) picking = null;
    if (!ev.target.closest?.(".pick-src")) return;
    ev.stopImmediatePropagation();
    arrived(ev.target);
  }, true);
  // app 2.8 says what its own sheet did
  addEventListener("dailyus-pick", (e) => note("photo (app)", String(e.detail || "").slice(0, 200)));
  // back from the camera or album with nothing: say so (Android gives no sign otherwise)
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible" || !picking) return;
    const was = picking;
    setTimeout(() => {
      if (picking !== was) return;
      picking = null;
      close();
      note("photo: nothing came back", `${was.box} · ${was.how}`);
      toast("No photo came back. Try again, or pick it from Album.");
    }, 4000);
  });
}
