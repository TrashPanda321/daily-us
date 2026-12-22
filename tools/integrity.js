// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// The code lock. integrity.json lists every file the site serves with its fingerprint (SHA-256), and
// integrity.sig is the owner's signature on it. The Android app checks both before it uses any file
// from the site, so code that wasn't signed never runs in it.
//   node tools/integrity.js sign <private key.pem>   (before every push: the key is NOT in this repo)
//   node tools/integrity.js site <folder>            (the publish step copies only the served files)
const fs = require("fs"), path = require("path"), crypto = require("crypto"), { execFileSync } = require("child_process");
const ROOT = path.resolve(__dirname, "..");

/** Every file the site serves to the app: what's in the repo, minus tests, tools, the Android project and notes. */
function servedFiles() {
  const all = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], { cwd: ROOT, encoding: "utf8" }).split("\n").filter(Boolean);
  return [...new Set(all)].filter((f) => !/^(tests|tools|android|\.github)\//.test(f) && !/\.md$/.test(f)
    && !["integrity.json", "integrity.sig", ".gitignore", "LICENSE", ".nojekyll"].includes(f) && fs.existsSync(path.join(ROOT, f))).sort();
}

const sha256 = (f) => crypto.createHash("sha256").update(fs.readFileSync(path.join(ROOT, f))).digest("hex");
const version = () => fs.readFileSync(path.join(ROOT, "js/app/state.js"), "utf8").match(/APP_VERSION\s*=\s*"?(\d+)/)[1];

/** The manifest's exact bytes, for the files as they are now. */
function manifest() {
  return JSON.stringify({ version: Number(version()), files: Object.fromEntries(servedFiles().map((f) => [f, sha256(f)])) });
}

/** The app's public key (in the Android app's CodeLock.java), to check the signature. */
function publicKey() {
  const src = fs.readFileSync(path.join(ROOT, "android/app/src/main/java/app/dailyus/android/CodeLock.java"), "utf8");
  return crypto.createPublicKey({ key: Buffer.from(src.match(/PUBLIC_KEY = "([A-Za-z0-9+/=]+)"/)[1], "base64"), format: "der", type: "spki" });
}

function verify() {
  const m = fs.readFileSync(path.join(ROOT, "integrity.json")), sig = Buffer.from(fs.readFileSync(path.join(ROOT, "integrity.sig"), "utf8").trim(), "base64");
  return { current: m.toString() === manifest(), signed: crypto.verify("sha256", m, publicKey(), sig) };
}

/** Copies just the served files (plus the signed list) into `dir`, for publishing. */
function site(dir) {
  for (const f of [...servedFiles(), "integrity.json", "integrity.sig", ".nojekyll"]) {
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.copyFileSync(path.join(ROOT, f), path.join(dir, f));
  }
}

if (require.main === module) {
  const [cmd, keyFile] = process.argv.slice(2);
  if (cmd === "site" && keyFile) { site(path.resolve(keyFile)); console.log("site ready"); process.exit(0); }
  if (cmd !== "sign" || !keyFile) { console.error("usage: node tools/integrity.js sign <private key.pem> | site <folder>"); process.exit(2); }
  const m = manifest(), key = crypto.createPrivateKey(fs.readFileSync(keyFile));
  const sig = crypto.sign("sha256", Buffer.from(m), key).toString("base64");
  if (!crypto.verify("sha256", Buffer.from(m), publicKey(), Buffer.from(sig, "base64"))) { console.error("that key doesn't match the app's"); process.exit(1); }
  fs.writeFileSync(path.join(ROOT, "integrity.json"), m);
  fs.writeFileSync(path.join(ROOT, "integrity.sig"), sig + "\n");
  console.log(`signed ${servedFiles().length} files, v${version()}`);
}

module.exports = { servedFiles, manifest, verify };
