// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Light or dark, set before the page draws so it never flashes the wrong colors.
// "auto" (the default) follows the phone's own setting; "light" and "dark" stick.
(function () {
  var KEY = "daily-us-mode";
  var media = window.matchMedia ? matchMedia("(prefers-color-scheme: dark)") : null;
  function apply() {
    var mode = "auto";
    try { mode = localStorage.getItem(KEY) || "auto"; } catch (e) {} // storage off: follow the phone
    var dark = mode === "dark" || (mode === "auto" && !!(media && media.matches));
    document.documentElement.classList.toggle("dark", dark);
  }
  apply();
  if (media) {
    if (media.addEventListener) media.addEventListener("change", apply);
    else if (media.addListener) media.addListener(apply);
  }
  window.dailyUsApplyMode = apply;
})();
