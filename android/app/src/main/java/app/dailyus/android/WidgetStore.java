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
  static final int WIDE_W = 960, WIDE_H = 480, SMALL = 480;
  private static final int MAX_B64 = 6 * 1024 * 1024; // far more than a real picture needs
  private static final int[] LIGHTS = {R.id.light1, R.id.light2, R.id.light3};

  private static File dir(Context c) {
    File d = new File(c.getFilesDir(), "widget");
    if (!d.isDirectory() && !d.mkdirs()) return c.getFilesDir();
    return d;
  }

  /** Saves a "widgets" message. False (and nothing changed) if anything in it isn't a picture of the right size. */
  static synchronized boolean save(Context c, JSONObject m) {
    try {
      byte[] wide = png(m.getString("wide"), WIDE_W, WIDE_H), small = png(m.getString("small"), SMALL, SMALL);
      byte[][] wl = pngs(m.optJSONArray("wideLights"), WIDE_W, WIDE_H), sl = pngs(m.optJSONArray("smallLights"), SMALL, SMALL);
      if (wide == null || small == null || wl == null || sl == null) return false;
      File d = dir(c);
      write(new File(d, "wide.png"), wide);
      write(new File(d, "small.png"), small);
      for (int i = 0; i < 3; i++) {
        writeOrDelete(new File(d, "wide-light" + i + ".png"), i < wl.length ? wl[i] : null);
        writeOrDelete(new File(d, "small-light" + i + ".png"), i < sl.length ? sl[i] : null);
      }
      showAll(c);
      return true;
    } catch (Exception e) {
      return false;
    }
  }

  private static byte[][] pngs(JSONArray a, int w, int h) throws Exception {
    if (a == null) return new byte[0][];
    if (a.length() > 3) return null;
    byte[][] out = new byte[a.length()][];
    for (int i = 0; i < a.length(); i++) if ((out[i] = png(a.getString(i), w, h)) == null) return null;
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
    File[] fs = dir(c).listFiles();
    if (fs != null) for (File f : fs) //noinspection ResultOfMethodCallIgnored
      f.delete();
    showAll(c);
  }

  static void showAll(Context c) {
    AppWidgetManager wm = AppWidgetManager.getInstance(c);
    for (int id : wm.getAppWidgetIds(new ComponentName(c, UsWidget.class))) wm.updateAppWidget(id, views(c, true));
    for (int id : wm.getAppWidgetIds(new ComponentName(c, ThemWidget.class))) wm.updateAppWidget(id, views(c, false));
  }

  /** One widget: the picture, its lights, and a tap that opens the app. */
  static RemoteViews views(Context c, boolean wide) {
    String p = wide ? "wide" : "small";
    RemoteViews v = new RemoteViews(c.getPackageName(), wide ? R.layout.widget_us : R.layout.widget_them);
    Intent open = new Intent(c, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
    v.setOnClickPendingIntent(R.id.root, PendingIntent.getActivity(c, wide ? 1 : 2, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
    File d = dir(c);
    Bitmap base = BitmapFactory.decodeFile(new File(d, p + ".png").getPath());
    if (base == null) {
      v.setViewVisibility(R.id.empty, View.VISIBLE);
      v.setViewVisibility(R.id.base, View.GONE);
      v.setViewVisibility(R.id.still, View.GONE);
      v.setViewVisibility(R.id.twinkle, View.GONE);
      return v;
    }
    v.setViewVisibility(R.id.empty, View.GONE);
    v.setViewVisibility(R.id.base, View.VISIBLE);
    v.setImageViewBitmap(R.id.base, base);
    int n = 0;
    while (n < 3 && new File(d, p + "-light" + n + ".png").isFile()) n++;
    v.setViewVisibility(R.id.still, n == 1 ? View.VISIBLE : View.GONE);
    v.setViewVisibility(R.id.twinkle, n > 1 ? View.VISIBLE : View.GONE);
    if (n == 1) v.setImageViewBitmap(R.id.still, BitmapFactory.decodeFile(new File(d, p + "-light0.png").getPath()));
    if (n > 1) for (int i = 0; i < 3; i++) v.setImageViewBitmap(LIGHTS[i], BitmapFactory.decodeFile(new File(d, p + "-light" + (i % n) + ".png").getPath()));
    return v;
  }

  private WidgetStore() {}
}
