// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Makes the three files for an app update, to upload into the database's private "app" storage:
//   node tools/app-release.js <private key.pem> <the signed APK> <out folder>
// version.json: the version number, size and fingerprint of the APK; version.sig: the owner's signature on it
// (the same key as the code lock); daily-us.apk: the APK. The app installs nothing that doesn't match.
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const [keyFile, apkFile, out] = process.argv.slice(2);
if (!keyFile || !apkFile || !out) { console.error("usage: node tools/app-release.js <key.pem> <app.apk> <out folder>"); process.exit(2); }
const gradle = fs.readFileSync(path.join(__dirname, "../android/app/build.gradle"), "utf8");
const versionCode = Number(gradle.match(/versionCode\s+(\d+)/)[1]), versionName = gradle.match(/versionName\s+"([^"]+)"/)[1];
const apk = fs.readFileSync(apkFile);
const note = JSON.stringify({ versionCode, versionName, size: apk.length, sha256: crypto.createHash("sha256").update(apk).digest("hex") });
const sig = crypto.sign("sha256", Buffer.from(note), crypto.createPrivateKey(fs.readFileSync(keyFile))).toString("base64");
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, "version.json"), note);
fs.writeFileSync(path.join(out, "version.sig"), sig + "\n");
fs.copyFileSync(apkFile, path.join(out, "daily-us.apk"));
console.log(`app ${versionName} (${versionCode}) ready in ${out}`);
