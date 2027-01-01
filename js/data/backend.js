// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Data layer. Two implementations with the same interface:
//  - SupabaseBackend (supabase-backend.js): the real thing, shared between your two phones.
//  - DemoBackend (demo-backend.js): everything in this browser, with a pretend partner, for trying the app out.
import { SupabaseBackend } from "./supabase-backend.js";
import { DemoBackend } from "./demo-backend.js";
import { OfflineBackend } from "./offline.js";
export { clearLocalMedia, dayKey, isNetworkError } from "./shared.js";

export function createBackend() {
  const cfg = window.DAILY_US_CONFIG || {};
  const forceDemo = new URLSearchParams(location.search).has("demo");
  // Demo mode keeps everything on the phone already; only the checks put offline mode around it (?demo&offtest),
  // with a switch that makes every request fail like no service.
  if (forceDemo || !cfg.supabaseUrl || !cfg.supabaseAnonKey) {
    const demo = new DemoBackend();
    return new URLSearchParams(location.search).has("offtest") ? new OfflineBackend(demo, { holdAfter: 400, readAfter: 600, test: true }) : demo;
  }
  // Set up for the real account: never Demo mode by accident. Without the Supabase library (not loaded yet, or blocked)
  // this stops with an error that's shown and logged, instead of quietly opening the guest app (v338: it did, on his login).
  if (!window.supabase) throw new Error("The Supabase library isn't loaded, so the app can't reach your account.");
  // Offline mode (offline.js): the last copy when there's no service, and saves kept and sent later.
  return new OfflineBackend(new SupabaseBackend(cfg.supabaseUrl, cfg.supabaseAnonKey));
}
