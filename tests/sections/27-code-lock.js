// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: the code lock. The Android app only uses files listed in integrity.json with a matching
// fingerprint, and only if integrity.json carries the owner's signature. Any change to the site that
// hasn't been signed (node tools/integrity.js sign <key>) fails here, before it can be pushed.
const { section } = require("../lib");
const { verify, servedFiles } = require("../../tools/integrity");

section("code-lock", async ({ t }) => {
  const v = verify();
  t("every file the site serves is listed, with its current fingerprint", v.current, "run: node tools/integrity.js sign <key>");
  t("the list carries the owner's signature", v.signed);
  const files = servedFiles();
  t("the app's pages and code are covered", ["index.html", "widget.html", "game.html", "js/main.js", "js/widget-main.js", "js/game-main.js", "sw.js"].every((f) => files.includes(f)));
  t("nothing private or unused is served", !files.some((f) => /^(tests|tools|android)\/|\.md$|integrity\./.test(f)));
});
