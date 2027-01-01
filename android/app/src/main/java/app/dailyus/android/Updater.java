// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
package app.dailyus.android;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.os.Build;
import android.util.Base64;
import androidx.core.content.IntentCompat;
import java.io.ByteArrayOutputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.Signature;
import org.json.JSONObject;

/**
 * The app updates itself. New versions sit in the private "app" folder of the database's storage (only the two of
 * you can read it): version.json (the version number and the APK's fingerprint), version.sig (the owner's signature
 * on it, the same key as the code lock) and daily-us.apk. The signed-in page downloads them and hands them over here;
 * nothing is installed unless the signature is good, the version is newer and the APK matches the fingerprint.
 * Android itself also only accepts an update signed with the app's own key.
 */
final class Updater {
  static final int MAX_APK = 64 * 1024 * 1024;

  /** A newer version that's been offered and checked: what the APK must match. */
  static final class Offer { final int code; final String sha256; final long size; Offer(int c, String s, long z) { code = c; sha256 = s; size = z; } }

  private static Offer offer;
  private static ByteArrayOutputStream apk;

  /** The offered version, if the owner signed it and it's newer than this app (null otherwise). */
  static Offer check(byte[] versionJson, String sigB64, int current) {
    try {
      Signature v = Signature.getInstance("SHA256withECDSA");
      v.initVerify(CodeLock.key);
      v.update(versionJson);
      if (!v.verify(Base64.decode(sigB64.trim(), Base64.DEFAULT))) return null;
      JSONObject j = new JSONObject(new String(versionJson, StandardCharsets.UTF_8));
      int code = j.getInt("versionCode");
      String sha = j.getString("sha256").toLowerCase(java.util.Locale.ROOT);
      long size = j.getLong("size");
      if (code <= current || !sha.matches("^[0-9a-f]{64}$") || size <= 0 || size > MAX_APK) return null;
      return new Offer(code, sha, size);
    } catch (Exception e) { return null; }
  }

  static synchronized boolean offered(String versionJson, String sigB64) {
    if (!BuildConfig.SELF_UPDATE) return false; // the Play version: Play does the updates (v360)
    offer = check(versionJson.getBytes(StandardCharsets.UTF_8), sigB64, BuildConfig.VERSION_CODE);
    apk = offer == null ? null : new ByteArrayOutputStream();
    return offer != null;
  }

  static synchronized boolean part(String b64) {
    if (offer == null || apk == null) return false;
    byte[] b = Base64.decode(b64, Base64.DEFAULT);
    if (apk.size() + b.length > offer.size) { offer = null; apk = null; return false; }
    apk.write(b, 0, b.length);
    return true;
  }

  /** All of it has arrived: check it against the signed fingerprint, then hand it to Android. */
  static synchronized boolean finish(Context ctx) {
    if (!BuildConfig.SELF_UPDATE || offer == null || apk == null) return false;
    byte[] file = apk.toByteArray();
    Offer o = offer;
    offer = null; apk = null;
    try {
      if (file.length != o.size || !CodeLock.hex(MessageDigest.getInstance("SHA-256").digest(file)).equals(o.sha256)) {
        AppLog.add("update", "version " + o.code + " didn't match its signed fingerprint");
        return false;
      }
      install(ctx.getApplicationContext(), file);
      return true;
    } catch (Exception e) { AppLog.add("update", "couldn't install: " + e.getMessage()); return false; }
  }

  private static void install(Context c, byte[] file) throws Exception {
    PackageInstaller pi = c.getPackageManager().getPackageInstaller();
    PackageInstaller.SessionParams p = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
    p.setAppPackageName(c.getPackageName());
    if (Build.VERSION.SDK_INT >= 31) p.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
    int id = pi.createSession(p);
    try (PackageInstaller.Session s = pi.openSession(id)) {
      try (OutputStream out = s.openWrite("daily-us.apk", 0, file.length)) { out.write(file); s.fsync(out); }
      Intent done = new Intent(c, Done.class);
      s.commit(PendingIntent.getBroadcast(c, id, done, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_MUTABLE).getIntentSender());
    }
  }

  /** Android's answer: asks her to confirm when it has to (the first time), notes any failure for the Problem log. */
  public static final class Done extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
      int status = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
      if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
        Intent confirm = IntentCompat.getParcelableExtra(i, Intent.EXTRA_INTENT, Intent.class);
        if (confirm != null) {
          try { c.startActivity(confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); }
          catch (Exception e) { AppLog.add("update", "couldn't ask to confirm: " + e.getMessage()); }
        }
      } else if (status != PackageInstaller.STATUS_SUCCESS) {
        AppLog.add("update", "not installed: " + i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE));
      }
    }
  }

  private Updater() {}
}
