// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Data layer. Two implementations with the same interface:
//  - SupabaseBackend (supabase-backend.js): the real thing, shared between your two phones.
//  - DemoBackend (demo-backend.js): everything in this browser, with a pretend partner, for trying the app out.
import { SupabaseBackend } from "./supabase-backend.js";
import { DemoBackend } from "./demo-backend.js";
export { clearLocalMedia, dayKey, isNetworkError } from "./shared.js";

export function createBackend() {
  const cfg = window.DAILY_US_CONFIG || {};
  const forceDemo = new URLSearchParams(location.search).has("demo");
  if (forceDemo || !cfg.supabaseUrl || !cfg.supabaseAnonKey) return new DemoBackend();
  // Set up for the real account: never Demo mode by accident. Without the Supabase library (not loaded yet, or blocked)
  // this stops with an error that's shown and logged, instead of quietly opening the guest app (v338: it did, on his login).
  if (!window.supabase) throw new Error("The Supabase library isn't loaded, so the app can't reach your account.");
  return new SupabaseBackend(cfg.supabaseUrl, cfg.supabaseAnonKey);
}
