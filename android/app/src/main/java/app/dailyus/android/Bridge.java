// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
package app.dailyus.android;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.net.Uri;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.WebView;
import androidx.annotation.NonNull;
import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebMessageCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;
import org.json.JSONObject;

/**
 * The one channel between the app's pages and the app ("DailyUsApp" in the page). The WebView only
 * gives it to pages from Site.ORIGIN, and every message is checked again here. What a page can ask:
 *  widgets      new widget pictures (checked: PNGs of the exact sizes)
 *  widget-done  the unseen widget page has finished
 *  file-*       save a photo, video or zip into the phone, in pieces
 *  push-token   this phone's address for Firebase's blank "wake up" signal
 *  notices      notifications to show (only from the widget page; the words never pass through Google)
 *  insets       how much the status and button bars cover (the app's own page only)
 *  bars         light or dark bar icons to suit the page (the app's own page only)
 *  update-*     a newer version of the app, from the private storage (signed by the owner; Updater checks it)
 *  app-version  this app's version, shown at the bottom of Settings
 *  bio-*        her fingerprint or face for the app lock (yes or no only; the app's own page only)
 *  app-log      what went wrong inside the app since last time, for the Problem log (the app's own page only)
 */
final class Bridge implements WebViewCompat.WebMessageListener {
  /** What this app can do, by name (app 2.8 on): the page asks for these instead of guessing from the version. The same
   *  names as APP_FEATURES in js/app/native.js (a phone test keeps the two in step). */
  static final String[] FEATURES = {"twinkle", "fingerprint", "flip", "liveClock", "timeOnly", "multiPick", "photoChooser", "storeUpdates"};
  /** What this build says it has: "storeUpdates" only in the Google Play one (v360), where Play does the app updates. */
  static java.util.List<String> features() {
    java.util.List<String> l = new java.util.ArrayList<>(java.util.Arrays.asList(FEATURES));
    if (BuildConfig.SELF_UPDATE) l.remove("storeUpdates");
    return l;
  }

  interface Done { void done(String result); }

  private static final Pattern MIME = Pattern.compile("^(image/(jpeg|png|webp|gif|heic)|video/(mp4|webm|quicktime)|audio/(mp4|mpeg|webm|ogg|aac)|application/zip)$");
  private static final long MAX_FILE = 4L * 1024 * 1024 * 1024;
  private final Context ctx;
  private final Done onDone;
  private final Map<String, Saving> files = new HashMap<>();

  private static final class Saving { Uri uri; OutputStream out; long size; }

  Bridge(Context ctx, Done onDone) { this.ctx = ctx.getApplicationContext(); this.onDone = onDone; }

  @Override
  public void onPostMessage(@NonNull WebView view, @NonNull WebMessageCompat message, @NonNull Uri origin, boolean mainFrame, @NonNull JavaScriptReplyProxy reply) {
    if (!mainFrame || !Site.ORIGIN.equals(origin.toString()) || !Site.ours(Uri.parse(String.valueOf(view.getUrl())))) return;
    JSONObject m, r = new JSONObject();
    try {
      String data = message.getData();
      if (data == null || data.length() > 8 * 1024 * 1024) return;
      m = new JSONObject(data);
      r.put("id", m.optInt("id"));
      boolean ok;
      switch (m.optString("type")) {
        case "widgets": ok = WidgetStore.save(ctx, m); break;
        case "widget-signed-out": WidgetStore.clear(ctx); ok = true; break;
        case "widget-done": if (onDone != null) onDone.done(m.optString("result")); ok = true; break;
        case "file-start": ok = start(m, r); break;
        case "file-part": ok = part(m); break;
        case "file-end": ok = end(m.optString("file")); break;
        case "file-cancel": cancel(m.optString("file")); ok = true; break;
        case "push-token": r.put("token", PushService.token(ctx)); ok = true; break;
        case "notices": ok = Site.isWidgetPage(Uri.parse(String.valueOf(view.getUrl()))) && Notices.show(ctx, m.optJSONArray("list")); break; // only the unseen widget page
        case "insets": ok = !Site.isWidgetPage(Uri.parse(String.valueOf(view.getUrl())));
          if (ok) { r.put("top", MainActivity.insetTop); r.put("bottom", MainActivity.insetBottom); } break;
        case "bars": ok = !Site.isWidgetPage(Uri.parse(String.valueOf(view.getUrl())));
          if (ok) MainActivity.barIcons(m.optBoolean("dark")); break;
        case "update-offer": ok = mainPage(view) && Updater.offered(m.optString("version"), m.optString("sig")); r.put("want", ok); ok = true; break;
        case "update-part": ok = mainPage(view) && Updater.part(m.optString("data")); break;
        case "update-end": ok = mainPage(view) && Updater.finish(ctx); break;
        case "bio-off": ok = mainPage(view); if (ok) { Biometric.stopListening(); Biometric.forget(); } break;
        case "bio-stop": ok = mainPage(view); if (ok) Biometric.stopListening(); break;
        case "bio-listen": { // answers later: when her finger opens it, or why it won't
          if (!mainPage(view)) { ok = false; break; }
          final int lid = m.optInt("id");
          Biometric.listen(ctx, (passed, why) -> {
            try {
              JSONObject later = new JSONObject().put("id", lid).put("ok", true).put("passed", passed).put("why", why);
              if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) reply.postMessage(later.toString());
            } catch (Exception e) { /* the page has gone */ }
          });
          return;
        }
        case "bio-ready": ok = mainPage(view); if (ok) r.put("ready", Biometric.ready(ctx)); break;
        case "bio-ask": // answers later, once she's used the prompt
          if (!mainPage(view)) { ok = false; break; }
          final int id = m.optInt("id");
          Biometric.ask(MainActivity.showing(), m.optBoolean("setUp"), (passed, why) -> {
            try {
              JSONObject later = new JSONObject().put("id", id).put("ok", true).put("passed", passed).put("why", why);
              if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) reply.postMessage(later.toString());
            } catch (Exception e) { /* the page has gone */ }
          });
          return;
        case "app-version": r.put("version", BuildConfig.VERSION_NAME).put("features", new org.json.JSONArray(features()));
          ok = true; break;
        case "app-open": ok = mainPage(view); if (ok) { String o = MainActivity.takeOpened(); if (o != null) r.put("open", o); } break; // which half of the widget opened the app
        case "app-log": ok = !Site.isWidgetPage(Uri.parse(String.valueOf(view.getUrl())));
          if (ok) r.put("list", AppLog.take()); break;
        default: ok = false;
      }
      r.put("ok", ok);
    } catch (Exception e) {
      try { r.put("ok", false); } catch (Exception ignored) { /* can't happen with a plain key */ }
    }
    if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) reply.postMessage(r.toString());
  }

  private static boolean mainPage(WebView view) { return !Site.isWidgetPage(Uri.parse(String.valueOf(view.getUrl()))); }

  // ---------- saving a file into the phone: Pictures/Daily Us, Movies/Daily Us or Download ----------
  private boolean start(JSONObject m, JSONObject r) throws Exception {
    String mime = m.optString("mime"), name = m.optString("name").replaceAll("[^\\w .()-]", "-");
    if (!MIME.matcher(mime).matches() || name.isEmpty() || name.length() > 120 || files.size() > 20) return false;
    ContentValues v = new ContentValues();
    v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
    v.put(MediaStore.MediaColumns.MIME_TYPE, mime);
    v.put(MediaStore.MediaColumns.IS_PENDING, 1);
    Uri where;
    if (mime.startsWith("image/")) { where = MediaStore.Images.Media.EXTERNAL_CONTENT_URI; v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/Daily Us"); }
    else if (mime.startsWith("video/")) { where = MediaStore.Video.Media.EXTERNAL_CONTENT_URI; v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_MOVIES + "/Daily Us"); }
    else { where = MediaStore.Downloads.EXTERNAL_CONTENT_URI; v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS); }
    ContentResolver cr = ctx.getContentResolver();
    Saving s = new Saving();
    s.uri = cr.insert(where, v);
    if (s.uri == null) return false;
    s.out = cr.openOutputStream(s.uri);
    if (s.out == null) { cr.delete(s.uri, null, null); return false; }
    String id = UUID.randomUUID().toString();
    files.put(id, s);
    r.put("file", id);
    return true;
  }

  private boolean part(JSONObject m) throws Exception {
    Saving s = files.get(m.optString("file"));
    if (s == null) return false;
    byte[] b = Base64.decode(m.optString("data"), Base64.DEFAULT);
    if ((s.size += b.length) > MAX_FILE) { cancel(m.optString("file")); return false; }
    s.out.write(b);
    return true;
  }

  private boolean end(String id) throws Exception {
    Saving s = files.remove(id);
    if (s == null) return false;
    s.out.close();
    ContentValues v = new ContentValues();
    v.put(MediaStore.MediaColumns.IS_PENDING, 0);
    ctx.getContentResolver().update(s.uri, v, null, null);
    return true;
  }

  private void cancel(String id) {
    Saving s = files.remove(id);
    if (s == null) return;
    try { s.out.close(); } catch (Exception ignored) { /* deleting it next anyway */ }
    ctx.getContentResolver().delete(s.uri, null, null);
  }

  /** The page went away halfway through a file: don't leave a half-written one behind. */
  void dropUnfinished() { for (String id : files.keySet().toArray(new String[0])) cancel(id); }
}
