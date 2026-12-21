// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Sign-in security: changing your password (12 characters or more) and two-step sign-in, where signing in
// on a new phone also asks for a code from an authenticator app. The database enforces the second step
// (public.is_member), so a password alone can't open anything once it's on.
import { api } from "./state.js";
import { friendlyError, toast } from "./helpers.js";
import { closeOverlay, openOverlay } from "./compose.js";
import { setScreen } from "./store.js";
import { render } from "./views.js";
import { logFailure } from "./errors.js";
import { html } from "../features/html.js";
import { icon } from "../features/look.js";
import { isAndroid } from "./media.js";

export const MIN_PASSWORD = 12;
// Supabase refuses a password without one of each (Authentication → Email → Password requirements)
const KINDS = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^a-zA-Z0-9]/];
let enrolling = null; // { factorId } while turning two-step sign-in on

/** Settings: the card. */
export function accountCard() {
  return html`<div class="card"><h2>${icon("key", "🔑")} Sign-in security</h2>
    <form id="password-form" class="form">
      <label>New password<input name="password" type="password" autocomplete="new-password" minlength="${MIN_PASSWORD}" required></label>
      <label>Again<input name="again" type="password" autocomplete="new-password" minlength="${MIN_PASSWORD}" required></label>
      <p class="muted small">At least ${MIN_PASSWORD} characters, with a capital letter, a small letter, a number and a symbol.
        A few random words with a number and a symbol is easy to remember: Maple Kite Ocean 7!</p>
      <button class="btn" type="submit">Change password</button>
    </form>
    <div class="row-buttons"><button class="btn" data-action="two-step">Two-step sign-in…</button></div>
  </div>`;
}

const head = html`<div class="sheet-head"><button class="link" data-action="close-overlay">Close</button><b>Two-step sign-in</b><span></span></div>`;

/** The two-step sheet: on or off, and turning it on or off. */
async function openTwoStep() {
  openOverlay(html`${head}<p class="muted">Checking…</p>`);
  let on;
  try { on = await api.twoStepOn(); } catch (e) { openOverlay(html`${head}<p class="muted">${friendlyError(e)}</p>`); return; }
  openOverlay(html`${head}<div class="sheet-scroll exp-body">${on
    ? html`<p><b>It's on.</b> Signing in on a new phone asks for a code from your authenticator app as well as your password.</p>
      <button class="btn" data-action="two-step-off">Turn it off</button>`
    : html`<p>Signing in on a new phone will also ask for a 6-digit code from an authenticator app (like Google Authenticator,
      Microsoft Authenticator or the iPhone's built-in Passwords app), so a password alone isn't enough.</p>
      <button class="btn primary wide" data-action="two-step-start">Turn it on</button>`}</div>`);
}

async function startTwoStep() {
  let s;
  try { s = await api.startTwoStep(); } catch (e) { toast(friendlyError(e), 5000); return; }
  enrolling = { factorId: s.factorId };
  // one tap: the phone's code app opens with the account filled in (iPhone: Passwords; Android: an authenticator app)
  const link = `otpauth://totp/Daily%20Us:Daily%20Us?secret=${encodeURIComponent(s.secret)}&issuer=Daily%20Us`;
  openOverlay(html`${head}<div class="sheet-scroll exp-body">
    <a class="btn primary wide" id="two-step-add" href="${link}">${isAndroid ? "Add to Google Authenticator" : "Add to Passwords"}</a>
    <p class="muted small">${isAndroid
      ? "Install Google Authenticator from the Play Store first if it isn't on this phone."
      : "Pick your Daily Us password when it asks, then come back here: the code fills in by itself."}</p>
    <form id="two-step-form" class="form">
      <label>The 6-digit code<input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required></label>
      <button class="btn primary" type="submit">Turn it on</button>
    </form>
    <details class="muted small"><summary>Setting it up on another phone?</summary>
      <img class="qr" src="${s.qr}" alt="QR code for your authenticator app" width="200" height="200">
      <p>Scan this, or type in the key: <code class="secret">${s.secret}</code></p>
    </details></div>`);
}

async function stopTwoStep() {
  if (!confirm("Turn off two-step sign-in? Signing in will only need your password.")) return;
  try { await api.stopTwoStep(); } catch (e) { toast(friendlyError(e), 5000); return; }
  closeOverlay(); toast("Two-step sign-in is off");
}

/** Form submits that belong here; true if it was one of them. */
export async function accountSubmit(form, data) {
  if (form.id === "password-form") {
    if (data.password.length < MIN_PASSWORD) { toast(`It needs at least ${MIN_PASSWORD} characters.`); return true; }
    if (!KINDS.every((re) => re.test(data.password))) { toast("It needs a capital letter, a small letter, a number and a symbol.", 4000); return true; }
    if (data.password !== data.again) { toast("The two don't match."); return true; }
    await api.changePassword(data.password);
    form.reset(); toast("Password changed");
    return true;
  }
  if (form.id === "two-step-form") {
    await api.verifyCode(data.code.trim(), enrolling?.factorId);
    enrolling = null; closeOverlay(); toast("Two-step sign-in is on", 4000);
    return true;
  }
  if (form.id === "code-form") {
    await api.verifyCode(data.code.trim());
    setScreen({ codeNeeded: false });
    document.dispatchEvent(new Event("daily-us-code-ok")); // main.js carries on signing in
    return true;
  }
  return false;
}

/** Signing in: true (and the code screen shows) when this account needs its second step first. */
export async function askForCode() {
  const need = await api.needsCode().catch((e) => { logFailure("two-step: check")(e); return false; }); // can't tell: the database still refuses without it
  if (need) { setScreen({ codeNeeded: true }); render(); }
  return need;
}

/** The sign-in screen's second step. */
export function viewCode() {
  return html`<main class="auth">
    <div class="logo">${icon("key", "🔑")}</div>
    <h1>One more step</h1>
    <p class="muted">Enter the 6-digit code from your authenticator app.</p>
    <form id="code-form" class="card form">
      <label>Code<input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required></label>
      <button class="btn primary" type="submit">Continue</button>
    </form>
    <button class="link" data-action="signout">Use a different account</button>
  </main>`;
}

export const actions = {
  "two-step": () => { openTwoStep(); },
  "two-step-start": () => { startTwoStep(); },
  "two-step-off": () => { stopTwoStep(); },
};
