// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Push notifications: turning them on and off, and their settings card.
import { api, isIOS, state } from "./state.js";
import { esc, friendlyError, me, partnerName, toast } from "./helpers.js";
import { isStandalone, render } from "./views.js";
import { icon } from "../features/look.js";
import { html } from "../features/html.js";
import { logFailure } from "./errors.js";
import { setScreen } from "./store.js";
import { appHas, appVersionReady, inApp, inIosApp, toApp } from "./native.js";

// ---------- push notifications ----------

export function b64urlToBytes(s) {
  s = s.replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}

export const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms))]);

export async function swRegistration() {
  return withTimeout(navigator.serviceWorker.ready, 5000);
}

/** The app's address for notifications (Firebase on Android, Apple's on the iPhone app), or "" when it has none yet.
 *  The iPhone app also gets the site's public key, to fetch the words itself (ios/Notify). */
const anon = () => ({ anon: window.DAILY_US_CONFIG?.supabaseAnonKey || "" });
const appAnswer = async () => (await toApp("push-token", anon())) || {};
const appToken = async () => (await appAnswer()).token || "";
const kind = () => (inIosApp ? "apns" : "fcm");
const saveApp = (r) => api.saveAppToken(r.token, kind(), inIosApp ? r.key : undefined);

// "1" while this phone wants notifications: kept through signing out, so signing back in turns them back on
const WANT_KEY = "daily-us-push-wanted";
/** Signs this phone up again (permission already given), as after signing back in. */
async function resubscribe(reg) {
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64urlToBytes(await api.getVapidKey()) });
  await api.savePushSubscription(sub);
  return sub;
}

export async function checkPush() {
  try {
    if (inIosApp) await appVersionReady();
    if (inIosApp && !appHas("applePush")) return setScreen({ push: "app-web" }); // sideloaded (free Apple ID): no Apple notifications
    if (inApp) { // the Android app: notifications come through the app itself, not the browser
      const r = await appAnswer();
      setScreen({ push: r.token ? "on" : inIosApp ? "off" : "app-none" });
      if (r.token) saveApp(r).catch(logFailure("push: app address"));
      return;
    }
    if (isIOS && !isStandalone()) setScreen({ push: "needs-install" });
    else if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) setScreen({ push: "unsupported" });
    else if (Notification.permission === "denied") setScreen({ push: "denied" });
    else if (Notification.permission !== "granted") setScreen({ push: "off" });
    else {
      const reg = await swRegistration();
      let sub = await reg.pushManager.getSubscription();
      if (!sub && api.mode !== "demo" && localStorage.getItem(WANT_KEY)) sub = await resubscribe(reg).catch((e) => { logFailure("push: back on after sign-in")(e); return null; });
      setScreen({ push: sub || api.mode === "demo" ? "on" : "off" });
      if (sub) { localStorage.setItem(WANT_KEY, "1"); api.savePushSubscription(sub).catch(logFailure("push: refresh")); } // keep the server's copy fresh
    }
  } catch {
    setScreen({ push: "unsupported" });
  }
}

export async function enablePush() {
  if (inIosApp && !appHas("applePush")) return checkPush().then(render);
  if (inIosApp) { // the iPhone app: iOS's own box, then Apple's address
    const r = await toApp("push-ask", anon(), 60000);
    if (!r?.ok) { setScreen({ push: r?.denied ? "denied" : "off" }); return render(); }
    await saveApp(r).catch(logFailure("push: app address"));
    setScreen({ push: "on" }); toast("Notifications on 🔔"); return render();
  }
  if (inApp) return checkPush().then(render);
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    setScreen({ push: permission === "denied" ? "denied" : "off" });
    return render();
  }
  try {
    if (api.mode !== "demo") {
      const reg = await swRegistration();
      const sub = (await reg.pushManager.getSubscription()) ||
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64urlToBytes(await api.getVapidKey()) }));
      await api.savePushSubscription(sub);
    }
    await savePrefs({});
    localStorage.setItem(WANT_KEY, "1");
    setScreen({ push: "on" });
    toast("Notifications on 🔔");
  } catch (e) {
    toast(`Couldn't turn on notifications: ${friendlyError(e)}`, 6000);
  }
  render();
}

/** Takes the app's notification address off the account (sign-out): nothing more comes to this phone. */
export async function appPushOff() {
  const token = await appToken();
  if (token) await api.removePushSubscription(`${kind()}:${token}`);
}

export async function disablePush() {
  try {
    if (inApp) { const token = await appToken(); if (token) await api.removePushSubscription(`${kind()}:${token}`); setScreen({ push: "off" }); render(); return; }
    const sub = await (await swRegistration()).pushManager.getSubscription();
    if (sub) {
      await api.removePushSubscription(sub.endpoint);
      await sub.unsubscribe();
    }
  } catch (e) { logFailure("push: turn off")(e); }
  localStorage.removeItem(WANT_KEY); // turned off on purpose: stays off
  setScreen({ push: "off" });
  render();
  toast("Notifications off on this phone");
}

// ---------- your time zone: the phone's own (Automatic), or one picked by hand ----------
export const TZ_PICK_KEY = "daily-us-tz-pick"; // "" or unset: Automatic; otherwise a zone name (kept with your settings, prefs.js)
const phoneTz = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
const validZone = (z) => { try { return typeof z === "string" && z.length < 64 && !!new Intl.DateTimeFormat("en", { timeZone: z }); } catch { return false; } };
const tzPick = () => { try { const z = localStorage.getItem(TZ_PICK_KEY); return z && validZone(z) ? z : ""; } catch { return ""; } };
/** The time zone your account goes by: the one you picked, or this phone's (it moves when you travel and open the app). */
export const myTz = () => tzPick() || phoneTz();
const zoneName = (z) => z.replace(/_/g, " ").replace(/\//g, " / ");
const zoneTime = (z) => new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit", timeZone: z });
const ZONES = (() => { try { return Intl.supportedValuesOf("timeZone"); } catch { return []; } })();

export function timeZoneCard() {
  const pick = tzPick(), list = ZONES.includes(pick) || !pick ? ZONES : [pick, ...ZONES];
  return html`<div class="card notif tz-settings"><h2>${icon("hourglass", "🕒")} Your time zone</h2>
    <label>Time zone<select data-tz-pick>
      <option value="" ${pick ? "" : "selected"}>Automatic: ${esc(zoneName(phoneTz()))} (${esc(zoneTime(phoneTz()))})</option>
      ${list.map((z) => html`<option value="${esc(z)}" ${z === pick ? "selected" : ""}>${esc(zoneName(z))}</option>`).joinHtml("")}
    </select></label>
    <p class="muted small">The time ${esc(partnerName())} sees for you on the widget, and when your reminders and surprises come. Automatic follows this
      phone: when you travel, it switches the first time you open Daily Us there.</p></div>`;
}
export function setTzPick(z) {
  try { if (z && validZone(z)) localStorage.setItem(TZ_PICK_KEY, z); else localStorage.removeItem(TZ_PICK_KEY); } catch {} // storage off: stays Automatic
  keepTimeZone();
  toast(z ? `Time zone: ${zoneName(z)}` : "Time zone: automatic");
}

export async function savePrefs(prefs) {
  const tz = myTz();
  const all = { ...prefs, tz };
  await api.updatePrefs(all);
  Object.assign(me() || {}, all);
}

/** Keeps the account's time zone the phone's own (it moves when you travel), or the one picked in Settings: reminders and "today" in notifications go by it,
 * and so does when a countdown surprise opens for you (supabase/done/countdown-local.sql). */
export function keepTimeZone() {
  const tz = myTz();
  if (me() && me().tz !== tz) savePrefs({}).catch(logFailure("save the time zone"));
}

export function hourOptions(selected) {
  let opts = html`<option value="" ${selected == null ? "selected" : ""}>Off</option>`;
  for (let h = 6; h <= 23; h++) {
    const label = new Date(2000, 0, 1, h).toLocaleTimeString(undefined, { hour: "numeric" });
    opts = html`${opts}${html`<option value="${h}" ${selected === h ? "selected" : ""}>${esc(label)}</option>`}`;
  }
  return opts;
}

export function notificationsCard() {
  const m = me() || {};
  let inner;
  switch (state.push) {
    case "needs-install":
      inner = html`<p class="muted">On iPhone, notifications work once Daily Us is on your Home Screen.
        Tap <b>Share</b> → <b>Add to Home Screen</b>, then open it from the icon.</p>`;
      break;
    case "app-none":
      inner = html`<p class="muted">Notifications in this app aren't set up yet. Keep Daily Us in Chrome for them until then.</p>`;
      break;
    case "app-web":
      inner = html`<p class="muted">Pop-ups come through the Daily Us on your Home Screen (the web app): turn them on there. This app has the widget.</p>`;
      break;
    case "unsupported":
      inner = html`<p class="muted">This browser can't show notifications. On Android use Chrome; on iPhone add Daily Us to your Home Screen.</p>`;
      break;
    case "denied":
      inner = html`<p class="muted">Notifications are blocked for Daily Us. ${isIOS
        ? html`Open the iPhone <b>Settings</b> app → <b>Notifications</b> → <b>Daily Us</b> and allow them.`
        : html`Long-press the Daily Us icon → <b>App info</b> → <b>Notifications</b> and allow them.`}</p>`;
      break;
    case "on":
      inner = html`
        <label class="switch-row"><span>When ${esc(partnerName())} posts</span>
          <input type="checkbox" class="switch" data-pref="notify_partner" ${m.notify_partner !== false ? "checked" : ""}></label>
        <label class="switch-row"><span>Daily reminder</span>
          <select data-pref="remind_hour">${hourOptions(m.remind_hour ?? null)}</select></label>
        <p class="muted small-text">The reminder is skipped on days you've already posted.</p>
        <div class="row-buttons">
          <button class="btn small" data-action="push-test">Send a test</button>
          <button class="btn small" data-action="push-off">Turn off on this phone</button>
        </div>`;
      break;
    default:
      inner = html`<p class="muted">Get a nudge when ${esc(partnerName())} posts, and an optional daily reminder.</p>
        <button class="btn primary" data-action="push-on">${icon("bell", "🔔")} Turn on notifications</button>`;
  }
  return html`<div class="card notif"><h2>${icon("bell", "🔔")} Notifications</h2>${inner}</div>`;
}

