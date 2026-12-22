// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
package app.dailyus.android;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.util.Base64;
import android.view.View;
import android.widget.RemoteViews;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import org.json.JSONArray;
import org.json.JSONObject;

/** The widget pictures the pages drew: checked, kept in the app's own storage, and shown. */
final class WidgetStore {
  static final int WIDE_W = 960, WIDE_H = 480;
  static final String OPEN = "app.dailyus.android.OPEN"; // which half of the widget was tapped
  static final String FLIP = "app.dailyus.android.FLIP"; // the weather side was tapped: show the forecast, or back
  private static final String PREFS = "widget", LEFT = "left", RIGHT = "right", FLIPPED = "flipped";
  /** What a side can be (Settings → Widget); anything else is treated as "open the app". */
  private static final java.util.Set<String> SIDES = new java.util.HashSet<>(java.util.Arrays.asList(
      "weather", "games", "theirs", "mine", "note", "question", "memory", "bucket", "mood", "streak", "countdown", "none"));
  private static final int MAX_B64 = 6 * 1024 * 1024; // far more than a real picture needs
  private static final int[] LIGHTS = {R.id.light1, R.id.light2, R.id.light3, R.id.light4, R.id.light5, R.id.light6, R.id.light7,
    R.id.light8, R.id.light9, R.id.light10, R.id.light11, R.id.light12, R.id.light13, R.id.light14, R.id.light15, R.id.light16};
  /** Up to 3 full-size light pictures (app 1.8 pages), or up to 16 at half size (a smooth twinkle that still fits in memory). */
  private static final int FULL_MAX = 3, HALF_MAX = 16;

  private static File dir(Context c) {
    File d = new File(c.getFilesDir(), "widget");
    if (!d.isDirectory() && !d.mkdirs()) return c.getFilesDir();
    return d;
  }

  /** Saves a "widgets" message. False (and nothing changed) if anything in it isn't a picture of the right size. */
  static synchronized boolean save(Context c, JSONObject m) {
    try {
      byte[] wide = png(m.getString("wide"), WIDE_W, WIDE_H);
      byte[][] wl = pngs(m.optJSONArray("wideLights"), WIDE_W, WIDE_H);
      byte[] fc = m.has("forecast") ? png(m.getString("forecast"), WIDE_W, WIDE_H) : null; // the weather side's flip (pages from v285)
      if (wide == null || wl == null || (m.has("forecast") && fc == null)) return false;
      File d = dir(c);
      write(new File(d, "wide.png"), wide);
      writeOrDelete(new File(d, "forecast.png"), fc);
      String left = m.optString("left"), right = m.optString("right");
      c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
          .putString(LEFT, SIDES.contains(left) ? left : "").putString(RIGHT, SIDES.contains(right) ? right : "").apply();
      for (int i = 0; i < HALF_MAX; i++) {
        writeOrDelete(new File(d, "wide-light" + i + ".png"), i < wl.length ? wl[i] : null);
      }
      showAll(c);
      return true;
    } catch (Exception e) {
      return false;
    }
  }

  private static byte[][] pngs(JSONArray a, int w, int h) throws Exception {
    if (a == null) return new byte[0][];
    if (a.length() > HALF_MAX) return null;
    boolean half = a.length() > 0 && png(a.getString(0), w / 2, h / 2) != null; // all the same size, one way or the other
    if (!half && a.length() > FULL_MAX) return null;
    byte[][] out = new byte[a.length()][];
    for (int i = 0; i < a.length(); i++) if ((out[i] = half ? png(a.getString(i), w / 2, h / 2) : png(a.getString(i), w, h)) == null) return null;
    return out;
  }

  /** The bytes, if they're a PNG of exactly this size. */
  private static byte[] png(String b64, int w, int h) {
    if (b64 == null || b64.length() > MAX_B64) return null;
    byte[] b;
    try { b = Base64.decode(b64, Base64.DEFAULT); } catch (IllegalArgumentException e) { return null; }
    if (b.length < 8 || (b[0] & 0xff) != 0x89 || b[1] != 'P' || b[2] != 'N' || b[3] != 'G') return null;
    BitmapFactory.Options o = new BitmapFactory.Options();
    o.inJustDecodeBounds = true;
    BitmapFactory.decodeByteArray(b, 0, b.length, o);
    return o.outWidth == w && o.outHeight == h ? b : null;
  }

  private static void write(File f, byte[] b) throws IOException {
    File tmp = new File(f.getPath() + ".tmp");
    try (FileOutputStream out = new FileOutputStream(tmp)) { out.write(b); out.getFD().sync(); }
    if (!tmp.renameTo(f)) throw new IOException("rename");
  }
  private static void writeOrDelete(File f, byte[] b) throws IOException {
    if (b != null) write(f, b);
    else if (f.exists() && !f.delete()) throw new IOException("delete");
  }

  /** Forgets the pictures (signed out). */
  static synchronized void clear(Context c) {
    c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().clear().apply();
    File[] fs = dir(c).listFiles();
    if (fs != null) for (File f : fs) //noinspection ResultOfMethodCallIgnored
      f.delete();
    showAll(c);
  }

  static void showAll(Context c) {
    AppWidgetManager wm = AppWidgetManager.getInstance(c);
    for (int id : wm.getAppWidgetIds(new ComponentName(c, UsWidget.class))) wm.updateAppWidget(id, views(c));
  }

  /** The weather side was tapped (or the forecast, to go back): flip it. */
  static synchronized void flip(Context c) {
    android.content.SharedPreferences sp = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    sp.edit().putBoolean(FLIPPED, !sp.getBoolean(FLIPPED, false) && new File(dir(c), "forecast.png").isFile()).apply();
    showAll(c);
  }

  private static final int FLAGS = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;
  /** What a tap on one side does: the game screen, the weather flip, or the app (whose lock comes first). */
  private static PendingIntent tapFor(Context c, String side, String kind, boolean forecast, Intent open) {
    int n = "left".equals(side) ? 0 : 1;
    if ("games".equals(kind)) return PendingIntent.getActivity(c, 10 + n,
        new Intent(c, GameActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK), FLAGS);
    if ("weather".equals(kind) && forecast) return flipTap(c, 12 + n);
    return PendingIntent.getActivity(c, 2 + n, new Intent(open).putExtra(OPEN, side), FLAGS);
  }
  private static PendingIntent flipTap(Context c, int code) {
    return PendingIntent.getBroadcast(c, code, new Intent(c, UsWidget.class).setAction(FLIP), FLAGS);
  }

  /** The widget: the picture, its lights, and what each side does when tapped. */
  static RemoteViews views(Context c) {
    File d = dir(c);
    android.content.SharedPreferences sp = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    boolean forecast = new File(d, "forecast.png").isFile(), flipped = forecast && sp.getBoolean(FLIPPED, false);
    String p = flipped ? "forecast" : "wide";
    RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_us);
    Intent open = new Intent(c, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
    v.setOnClickPendingIntent(R.id.root, PendingIntent.getActivity(c, 1, open, FLAGS));
    if (flipped) { // the forecast: a tap anywhere goes back
      v.setOnClickPendingIntent(R.id.tap_left, flipTap(c, 14));
      v.setOnClickPendingIntent(R.id.tap_right, flipTap(c, 15));
    } else { // each half does its own thing, from her choices; no photos without the app (and its lock)
      v.setOnClickPendingIntent(R.id.tap_left, tapFor(c, "left", sp.getString(LEFT, ""), forecast, open));
      v.setOnClickPendingIntent(R.id.tap_right, tapFor(c, "right", sp.getString(RIGHT, ""), forecast, open));
    }
    Bitmap base = BitmapFactory.decodeFile(new File(d, p + ".png").getPath());
    if (base == null) {
      v.setViewVisibility(R.id.empty, View.VISIBLE);
      v.setViewVisibility(R.id.base, View.GONE);
      v.setViewVisibility(R.id.still, View.GONE);
      v.setViewVisibility(R.id.twinkle, View.GONE);
      v.setViewVisibility(R.id.taps, View.GONE);
      return v;
    }
    v.setViewVisibility(R.id.empty, View.GONE);
    v.setViewVisibility(R.id.base, View.VISIBLE);
    v.setViewVisibility(R.id.taps, View.VISIBLE);
    v.setImageViewBitmap(R.id.base, base);
    int n = 0;
    while (!flipped && n < HALF_MAX && new File(d, "wide-light" + n + ".png").isFile()) n++; // the lights twinkle round the photos side
    p = "wide";
    v.setViewVisibility(R.id.still, n == 1 ? View.VISIBLE : View.GONE);
    v.setViewVisibility(R.id.twinkle, n > 1 ? View.VISIBLE : View.GONE);
    if (n == 1) v.setImageViewBitmap(R.id.still, BitmapFactory.decodeFile(new File(d, p + "-light0.png").getPath()));
    if (n > 1) {
      Bitmap[] lights = new Bitmap[n]; // each decoded once; the same picture in two places is kept once
      for (int i = 0; i < n; i++) lights[i] = BitmapFactory.decodeFile(new File(d, p + "-light" + i + ".png").getPath());
      for (int i = 0; i < LIGHTS.length; i++) v.setImageViewBitmap(LIGHTS[i], lights[i % n]);
      v.setInt(R.id.twinkle, "setFlipInterval", n > FULL_MAX ? 120 : 650); // 16 soft steps quickly, or the old 3 slowly
    }
    return v;
  }

  private WidgetStore() {}
}
