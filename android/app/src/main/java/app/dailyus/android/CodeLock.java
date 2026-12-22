// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
package app.dailyus.android;

import android.net.Uri;
import android.util.Base64;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.KeyFactory;
import java.security.MessageDigest;
import java.security.PublicKey;
import java.security.Signature;
import java.security.spec.X509EncodedKeySpec;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Map;
import org.json.JSONObject;

/**
 * The code lock. Every file of the site is checked against integrity.json, which lists each file's
 * fingerprint and is signed with the owner's key (tools/integrity.js). Only files that match are
 * used; anything else (changed, unknown, or a manifest without a good signature) never reaches the
 * page. The public half of the key is below; the private half is never in the app or its repo.
 */
final class CodeLock {
  static final String PUBLIC_KEY = "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE65pR5RVLkWhIuanc33UWTKZqYtkLSsgE7goYAXeLzF8YSglyMUICJDT6by+XUmnGi6LtO34oJKwWmO9/JT+mbA==";
  private static final int MAX_FILE = 64 * 1024 * 1024, MAX_MANIFEST = 1024 * 1024;

  /** How files are fetched from the site (swapped out in tests). */
  interface Fetcher { byte[] get(String url, int max) throws Exception; }
  static Fetcher fetcher = CodeLock::download;
  static PublicKey key = parseKey(PUBLIC_KEY);

  private static Map<String, String> files = null; // path → fingerprint, from the last good manifest
  /** Files already checked, kept on the phone by their fingerprint, so opening the app only downloads what changed. */
  private static java.io.File kept = null;

  static void init(android.content.Context c) {
    kept = new java.io.File(c.getCacheDir(), "checked");
    if (!kept.isDirectory() && !kept.mkdirs()) kept = null;
  }

  static PublicKey parseKey(String b64) {
    try { return KeyFactory.getInstance("EC").generatePublic(new X509EncodedKeySpec(Base64.decode(b64, Base64.DEFAULT))); }
    catch (Exception e) { return null; }
  }

  /** The signed list, if its signature is good; null otherwise. */
  static Map<String, String> readManifest(byte[] json, byte[] sigB64) {
    try {
      Signature v = Signature.getInstance("SHA256withECDSA");
      v.initVerify(key);
      v.update(json);
      if (!v.verify(Base64.decode(new String(sigB64, StandardCharsets.US_ASCII).trim(), Base64.DEFAULT))) return null;
      JSONObject f = new JSONObject(new String(json, StandardCharsets.UTF_8)).getJSONObject("files");
      Map<String, String> out = new HashMap<>();
      for (Iterator<String> it = f.keys(); it.hasNext(); ) { String k = it.next(); out.put(k, f.getString(k)); }
      return out;
    } catch (Exception e) { return null; }
  }

  /** The last fetch of the signed list failed for want of a connection (not a bad signature). */
  private static volatile boolean offline = false;
  private static synchronized Map<String, String> manifest(boolean fresh) {
    if (files != null && !fresh) return files;
    offline = false;
    try {
      String ck = "?ck=" + System.currentTimeMillis();
      Map<String, String> m = readManifest(fetcher.get(Site.BASE + "integrity.json" + ck, MAX_MANIFEST), fetcher.get(Site.BASE + "integrity.sig" + ck, 4096));
      if (m != null) { files = m; tidy(m); }
      else if (fresh) files = null; // a bad signature: nothing from the site is used until a good one
      return files;
    } catch (Exception e) {
      offline = true;
      return fresh ? null : files; // offline: the page can't load anyway
    }
  }

  static String hex(byte[] b) {
    StringBuilder s = new StringBuilder();
    for (byte x : b) s.append(String.format("%02x", x));
    return s.toString();
  }

  /** The WebView asks here for every request: the site's files are checked, everything else goes through the connection lock. */
  static WebResourceResponse check(WebResourceRequest r) {
    Uri u = r.getUrl();
    if (u == null || !"trashpanda321.github.io".equals(u.getHost())) return Site.check(r);
    if (!Site.ours(u) || !"GET".equals(r.getMethod())) return Site.blocked();
    String rel = u.getPath().substring("/daily-us/".length());
    if (rel.isEmpty()) rel = "index.html";
    return serve(rel, r.isForMainFrame());
  }

  static WebResourceResponse serve(String rel, boolean page) {
    Map<String, String> m = manifest(page);
    if (m == null && !offline) AppLog.add("code lock", rel + ": the signed list's signature is bad"); // offline: nothing to log
    if (m == null) return page ? note("Daily Us couldn't check this version. Check your connection and try again.") : Site.blocked();
    String want = m.get(rel);
    if (want == null) AppLog.add("code lock", rel + ": not on the signed list");
    if (want == null) return page ? note("That page isn't part of Daily Us.") : Site.blocked();
    try {
      byte[] body = fromPhone(want);
      if (body == null) body = fetcher.get(Site.BASE + rel + "?ck=" + want.substring(0, 12), MAX_FILE);
      if (!hex(MessageDigest.getInstance("SHA-256").digest(body)).equals(want)) {
        AppLog.add("code lock", rel + ": doesn't match the signed list");
        return page ? note("This version of Daily Us hasn't been approved yet. It'll open once it is.") : Site.blocked();
      }
      keep(want, body);
      Map<String, String> h = new HashMap<>();
      h.put("Cache-Control", "no-store");
      String type = type(rel);
      return new WebResourceResponse(type, type.startsWith("text/") || type.endsWith("json") ? "utf-8" : null, 200, "OK", h, new ByteArrayInputStream(body));
    } catch (Exception e) {
      AppLog.add("code lock", rel + ": couldn't download (" + e.getMessage() + ")");
      return page ? note("Daily Us couldn't load. Check your connection and try again.") : Site.blocked();
    }
  }

  /** A file checked before, by its fingerprint (it's checked again on every use, so a damaged copy is never used). */
  private static byte[] fromPhone(String sha) {
    if (kept == null) return null;
    java.io.File f = new java.io.File(kept, sha);
    try { return f.isFile() ? java.nio.file.Files.readAllBytes(f.toPath()) : null; } catch (Exception e) { return null; }
  }

  private static void keep(String sha, byte[] body) {
    if (kept == null) return;
    java.io.File f = new java.io.File(kept, sha);
    if (f.isFile()) return;
    java.io.File tmp = new java.io.File(kept, sha + ".part");
    try { java.nio.file.Files.write(tmp.toPath(), body); if (!tmp.renameTo(f)) tmp.delete(); } catch (Exception e) { tmp.delete(); }
  }

  /** Empties the kept files (tests). */
  static void forget() { tidy(new HashMap<>()); }

  /** Drops kept files that aren't on the signed list any more. */
  private static void tidy(Map<String, String> m) {
    java.io.File[] all = kept == null ? null : kept.listFiles();
    if (all == null) return;
    java.util.Set<String> want = new java.util.HashSet<>(m.values());
    for (java.io.File f : all) if (!want.contains(f.getName())) f.delete();
  }

  /** A plain page with a message and a way to try again (no scripts). */
  private static WebResourceResponse note(String msg) {
    String html = "<!DOCTYPE html><meta name=viewport content='width=device-width'><meta http-equiv=Content-Security-Policy content=\"default-src 'none'; style-src 'unsafe-inline'\">"
        + "<body style='font:18px sans-serif;margin:40px 24px;color:#2b1f24;background:#fff7f8'><p>" + msg + "</p><p><a href='./' style='color:#f4577e'>Try again</a></p>";
    return new WebResourceResponse("text/html", "utf-8", 200, "OK", new HashMap<>(), new ByteArrayInputStream(html.getBytes(StandardCharsets.UTF_8)));
  }

  static String type(String f) {
    String e = f.substring(f.lastIndexOf('.') + 1).toLowerCase(java.util.Locale.ROOT);
    switch (e) {
      case "html": return "text/html";
      case "js": return "text/javascript";
      case "css": return "text/css";
      case "json": return "application/json";
      case "webmanifest": return "application/manifest+json";
      case "png": return "image/png";
      case "webp": return "image/webp";
      case "jpg": case "jpeg": return "image/jpeg";
      case "svg": return "image/svg+xml";
      case "gif": return "image/gif";
      case "ico": return "image/x-icon";
      case "mp4": return "video/mp4";
      case "mp3": return "audio/mpeg";
      case "m4a": return "audio/mp4";
      case "woff2": return "font/woff2";
      case "txt": return "text/plain";
      default: return "application/octet-stream";
    }
  }

  private static byte[] download(String url, int max) throws Exception {
    HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
    c.setInstanceFollowRedirects(false);
    c.setConnectTimeout(15000); c.setReadTimeout(30000);
    try {
      if (c.getResponseCode() != 200) throw new Exception("HTTP " + c.getResponseCode());
      try (InputStream in = c.getInputStream()) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[64 * 1024];
        for (int n; (n = in.read(buf)) > 0; ) { out.write(buf, 0, n); if (out.size() > max) throw new Exception("too big"); }
        return out.toByteArray();
      }
    } finally { c.disconnect(); }
  }

  private CodeLock() {}
}
