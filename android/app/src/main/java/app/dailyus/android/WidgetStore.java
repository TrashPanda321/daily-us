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
  private static final String PREFS = "widget", LEFT = "left", RIGHT = "right", FLIPPED = "flipped", CLOCK = "clock";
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
      JSONObject head = m.optJSONObject("head"), clock = clockFrom(head);
      noteClock(c, head, clock);
      c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putLong(SAVED_AT, System.currentTimeMillis()).putBoolean(STALE_NOTED, false)
          .putString(LEFT, SIDES.contains(left) ? left : "").putString(RIGHT, SIDES.contains(right) ? right : "")
          .putString(CLOCK, clock == null ? "" : clock.toString()).apply();
      for (int i = 0; i < HALF_MAX; i++) {
        writeOrDelete(new File(d, "wide-light" + i + ".png"), i < wl.length ? wl[i] : null);
      }
      showAll(c);
      return true;
    } catch (Exception e) {
      return false;
    }
  }

  /** The live clock's spot from the page (pages from v323): checked, and only what's needed kept. Null: none (the picture has the time). */
  static JSONObject clockFrom(JSONObject head) {
    JSONObject k = head == null ? null : head.optJSONObject("clock");
    if (k == null) return null;
    if (k.optBoolean("timeOnly")) return timeOnlyFrom(k);
    try {
      String name = k.getString("name"), sep = k.optString("sep"), tz = k.getString("tz");
      double x = k.getDouble("x"), top = k.getDouble("top"), h = k.getDouble("h"), size = k.getDouble("size"), big = k.getDouble("big");
      boolean ok = name.length() <= 80 && (sep.isEmpty() || " – ".equals(sep)) && java.util.Arrays.asList(java.util.TimeZone.getAvailableIDs()).contains(tz)
          && x >= 0 && x < WIDE_W && top >= 0 && h > 0 && top + h <= WIDE_H && size > 0 && size <= WIDE_H && big >= 1 && big <= 2;
      Integer color = colorOf(k.optString("color"));
      if (!ok || color == null) return null;
      return new JSONObject().put("name", name).put("sep", sep).put("tz", tz).put("x", x).put("top", top).put("h", h)
          .put("size", size).put("big", big).put("color", (int) color);
    } catch (Exception e) {
      return null;
    }
  }
  /** Pages for app 2.6+: the name is in the picture; only the time is the phone's, after it, with the room up to the date. */
  static JSONObject timeOnlyFrom(JSONObject k) {
    try {
      String tz = k.getString("tz");
      double x = k.getDouble("x"), room = k.getDouble("room"), top = k.getDouble("top"), h = k.getDouble("h"), size = k.getDouble("size");
      boolean ok = java.util.Arrays.asList(java.util.TimeZone.getAvailableIDs()).contains(tz) && x >= 0 && x < WIDE_W && room > 0
          && x + room <= WIDE_W && top >= 0 && h > 0 && top + h <= WIDE_H && size > 0 && size <= WIDE_H;
      Integer color = colorOf(k.optString("color"));
      if (!ok || color == null) return null;
      return new JSONObject().put("timeOnly", true).put("tz", tz).put("x", x).put("room", room).put("top", top).put("h", h)
          .put("size", size).put("color", (int) color);
    } catch (Exception e) {
      return null;
    }
  }
  /** The phone's own script font, which the home screen draws (it won't use the app's): the time is measured in it. */
  static final android.graphics.Typeface SCRIPT = android.graphics.Typeface.create("cursive", android.graphics.Typeface.NORMAL);
  /** The time's size: as big as the page asks, shrunk until the widest time ("12:58 PM") fits the room before the date. */
  static float timeSize(float size, float room) {
    android.graphics.Paint p = new android.graphics.Paint();
    p.setTypeface(SCRIPT);
    for (float z = size; z > 1; z -= 0.5f) { p.setTextSize(z); if (p.measureText("12:58 PM") <= room) return z; }
    return 1;
  }
  // ---------- the Problem log: what the widget did, so a stale picture, a fallback or a missing font can be seen ----------
  static final String SAVED_AT = "savedAt", STALE_NOTED = "staleNoted";
  static final long STALE_MS = 6 * 3600_000L;
  /** Once a day per key, so the log doesn't fill up. */
  static void noteOnce(Context c, String key, String kind, String what) {
    android.content.SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    String day = new java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).format(new java.util.Date());
    if (day.equals(p.getString("noted-" + key, ""))) return;
    p.edit().putString("noted-" + key, day).apply();
    AppLog.add(kind, what);
  }
  /** The clock: why the page's clock spot wasn't used, when it wasn't (the time is drawn in the picture instead). */
  static void noteClock(Context c, JSONObject head, JSONObject clock) {
    if (head == null || clock != null) return;
    if (head.optJSONObject("clock") != null) noteOnce(c, "clock-refused", "widget clock", "the page's clock spot was refused (" + whyRefused(head.optJSONObject("clock")) + "), drew the time in the picture instead");
    else if (!head.isNull("tz") && !head.optString("tz").isEmpty()) noteOnce(c, "clock-none", "widget clock", "no clock spot from the page (older page), drew the time in the picture instead");
  }
  /** A short reason for the log; never the name or anything shown. */
  static String whyRefused(JSONObject k) {
    if (!java.util.Arrays.asList(java.util.TimeZone.getAvailableIDs()).contains(k.optString("tz"))) return "unknown time zone";
    if (colorOf(k.optString("color")) == null) return "unreadable color";
    double x = k.optDouble("x", -1), top = k.optDouble("top", -1), h = k.optDouble("h", -1);
    if (x < 0 || x >= WIDE_W || top < 0 || h <= 0 || top + h > WIDE_H || k.optDouble("x", 0) + k.optDouble("room", 0) > WIDE_W) return "off the picture";
    return "missing or out-of-range values";
  }
  /** The picture: no new one for 6 hours or more (checked each half hour, logged once until a new one comes). */
  static void noteStale(Context c) {
    android.content.SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    long at = p.getLong(SAVED_AT, 0), now = System.currentTimeMillis();
    if (at == 0 || now - at < STALE_MS || p.getBoolean(STALE_NOTED, false)) return;
    p.edit().putBoolean(STALE_NOTED, true).apply();
    String last = java.text.DateFormat.getTimeInstance(java.text.DateFormat.SHORT).format(new java.util.Date(at));
    AppLog.add("widget", "no new picture for " + ((now - at) / 3600_000L) + " hours (last at " + last + ")");
  }
  /** Whether this phone has a script font at all: without one, "cursive" is just the plain font. */
  static boolean hasScriptFont() {
    android.graphics.Paint a = new android.graphics.Paint(), b = new android.graphics.Paint();
    a.setTypeface(SCRIPT); b.setTypeface(android.graphics.Typeface.DEFAULT); a.setTextSize(100); b.setTextSize(100);
    return SCRIPT != android.graphics.Typeface.DEFAULT && Math.abs(a.measureText("12:58 PM") - b.measureText("12:58 PM")) > 0.5f;
  }
  /** "#rrggbb", or "rgba(r, g, b, a)" as a canvas gives it back. */
  static Integer colorOf(String s) {
    if (s == null) return null;
    java.util.regex.Matcher hex = java.util.regex.Pattern.compile("#([0-9a-fA-F]{6})").matcher(s);
    if (hex.matches()) return 0xff000000 | Integer.parseInt(hex.group(1), 16);
    java.util.regex.Matcher rgba = java.util.regex.Pattern.compile("rgba?\\((\\d{1,3}), ?(\\d{1,3}), ?(\\d{1,3})(?:, ?([01]?(?:\\.\\d+)?))?\\)").matcher(s);
    if (!rgba.matches()) return null;
    int r = Integer.parseInt(rgba.group(1)), g = Integer.parseInt(rgba.group(2)), b = Integer.parseInt(rgba.group(3));
    double a = rgba.group(4) == null || rgba.group(4).isEmpty() ? 1 : Double.parseDouble(rgba.group(4));
    if (r > 255 || g > 255 || b > 255 || a > 1) return null;
    return ((int) Math.round(a * 255) << 24) | (r << 16) | (g << 8) | b;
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
    for (int id : wm.getAppWidgetIds(new ComponentName(c, UsWidget.class))) wm.updateAppWidget(id, views(c, wm.getAppWidgetOptions(id)));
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

  static RemoteViews views(Context c) { return views(c, null); }

  /** The widget: the picture, its lights, the live clock (placed for this widget's size), and what each side does when tapped. */
  static RemoteViews views(Context c, android.os.Bundle size) {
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
    showClock(c, v, flipped ? null : sp.getString(CLOCK, ""), size);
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

  /** The widget's size on screen, in pixels: the launcher gives a range; upright it's the narrowest width and the tallest height. */
  static float[] sizePx(Context c, android.os.Bundle o) {
    if (o == null) return null;
    boolean land = c.getResources().getConfiguration().orientation == android.content.res.Configuration.ORIENTATION_LANDSCAPE;
    int w = o.getInt(land ? AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH : AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH);
    int h = o.getInt(land ? AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT : AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT);
    float d = c.getResources().getDisplayMetrics().density;
    return w > 0 && h > 0 ? new float[] {w * d, h * d} : null;
  }

  /** The name and a ticking clock over the spot the picture left for them: the picture is fitted in the middle of the
   *  widget (fitCenter), so the spot is scaled and moved the same way. No size or no spot: hidden. */
  static void showClock(Context c, RemoteViews v, String saved, android.os.Bundle size) {
    float[] px = sizePx(c, size);
    JSONObject k = null;
    try { if (saved != null && !saved.isEmpty()) k = new JSONObject(saved); } catch (Exception ignored) { } // unreadable: no clock
    if (k == null || px == null) { v.setViewVisibility(R.id.clock_box, View.GONE); return; }
    float s = Math.min(px[0] / WIDE_W, px[1] / WIDE_H), offX = (px[0] - WIDE_W * s) / 2, offY = (px[1] - WIDE_H * s) / 2;
    double top = k.optDouble("top"), h = k.optDouble("h"), size0 = k.optDouble("size"), big = k.optDouble("big");
    int color = k.optInt("color");
    // the row is centered on the spot, with half the spot's height spare above and below, so a font that sits lower than
    // the picture's (some phones draw it in their own font) isn't cut off at the bottom
    float spare = (float) h * s / 2;
    v.setViewPadding(R.id.clock_box, Math.round(offX + (float) k.optDouble("x") * s), Math.max(0, Math.round(offY + (float) top * s - spare)), 0,
        Math.max(0, Math.round(px[1] - offY - (float) (top + h) * s - spare)));
    if (k.optBoolean("timeOnly")) { // the name is in the picture: just the time, in the phone's script font, fitted to the room
      v.setTextViewText(R.id.clock_name, ""); v.setTextViewText(R.id.clock_sep, "");
      v.setViewVisibility(R.id.clock_name, View.GONE); v.setViewVisibility(R.id.clock_sep, View.GONE);
      v.setTextViewTextSize(R.id.clock_time, android.util.TypedValue.COMPLEX_UNIT_PX,
          timeSize((float) size0 * s, (float) k.optDouble("room") * s));
      v.setTextColor(R.id.clock_time, color);
      v.setString(R.id.clock_time, "setTimeZone", k.optString("tz"));
      v.setViewVisibility(R.id.clock_box, View.VISIBLE);
      noteOnce(c, "font", "widget font", hasScriptFont() ? "time drawn in the phone's script font" : "no script font on this phone, time shows in plain letters");
      return;
    }
    v.setViewVisibility(R.id.clock_name, View.VISIBLE); v.setViewVisibility(R.id.clock_sep, View.VISIBLE);
    v.setTextViewText(R.id.clock_name, k.optString("name"));
    v.setTextViewText(R.id.clock_sep, k.optString("sep"));
    v.setTextViewTextSize(R.id.clock_name, android.util.TypedValue.COMPLEX_UNIT_PX, (float) size0 * s);
    v.setTextViewTextSize(R.id.clock_sep, android.util.TypedValue.COMPLEX_UNIT_PX, (float) (size0 * big) * s);
    v.setTextViewTextSize(R.id.clock_time, android.util.TypedValue.COMPLEX_UNIT_PX, (float) (size0 * big) * s);
    for (int id : new int[] {R.id.clock_name, R.id.clock_sep, R.id.clock_time}) v.setTextColor(id, color);
    v.setString(R.id.clock_time, "setTimeZone", k.optString("tz"));
    v.setViewVisibility(R.id.clock_box, View.VISIBLE);
  }

  private WidgetStore() {}
}
