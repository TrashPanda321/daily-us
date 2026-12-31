// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Runs right after the Supabase library: if it didn't load (blocked or cut off), say so on screen instead of a frozen
// loading screen, and never open the guest app in its place (v338: the app did that on a real sign-in).
(function () {
  var cfg = window.DAILY_US_CONFIG || {};
  if (window.supabase || !cfg.supabaseUrl || /[?&]demo\b/.test(location.search)) return;
  window.dailyUsNoLibrary = true;
  function show() {
    var box = document.createElement("div");
    box.className = "boot-failed";
    box.setAttribute("role", "alert");
    box.textContent = "Couldn't load the app's connection to your account. Close the app fully and open it again.";
    document.body.appendChild(box);
  }
  if (document.body) show(); else addEventListener("DOMContentLoaded", show);
})();
