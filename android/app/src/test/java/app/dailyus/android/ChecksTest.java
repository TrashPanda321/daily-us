// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
package app.dailyus.android;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;

import android.content.Context;
import android.net.Uri;
import android.widget.RemoteViews;
import org.robolectric.RuntimeEnvironment;
import java.io.ByteArrayOutputStream;
import java.io.File;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.GraphicsMode;
import org.robolectric.annotation.SQLiteMode;

/** The checks that keep the app safe: which pages it opens, and what it accepts as widget pictures. */
@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35)
@GraphicsMode(GraphicsMode.Mode.LEGACY)
@SQLiteMode(SQLiteMode.Mode.LEGACY)
public class ChecksTest {
  private final Context c = RuntimeEnvironment.getApplication();

  @Test public void opensOnlyItsOwnPages() {
    assertTrue(Site.ours(Uri.parse("https://trashpanda321.github.io/daily-us/")));
    assertTrue(Site.ours(Uri.parse("https://trashpanda321.github.io/daily-us/widget.html?x=1")));
    assertFalse(Site.ours(Uri.parse("http://trashpanda321.github.io/daily-us/")));        // not secure
    assertFalse(Site.ours(Uri.parse("https://trashpanda321.github.io/other/")));          // another site on the same host
    assertFalse(Site.ours(Uri.parse("https://trashpanda321.github.io.evil.com/daily-us/")));
    assertFalse(Site.ours(Uri.parse("https://evil.com/daily-us/")));
    assertFalse(Site.ours(Uri.parse("https://trashpanda321.github.io:444/daily-us/")));
    assertFalse(Site.ours(Uri.parse("https://trashpanda321.github.io/daily-us/../other/")));
    assertFalse(Site.ours(Uri.parse("javascript:alert(1)")));
    assertFalse(Site.ours(Uri.parse("file:///data/data/app.dailyus.android/")));
    assertFalse(Site.ours(null));
  }

  /** A blank PNG of this size, written by hand (the test machine draws nothing). */
  private static String png(int w, int h) throws Exception {
    ByteArrayOutputStream out = new ByteArrayOutputStream();
    out.write(new byte[]{(byte) 0x89, 'P', 'N', 'G', 13, 10, 26, 10});
    java.nio.ByteBuffer ihdr = java.nio.ByteBuffer.allocate(13).putInt(w).putInt(h).put((byte) 8).put((byte) 6).put((byte) 0).put((byte) 0).put((byte) 0);
    chunk(out, "IHDR", ihdr.array());
    ByteArrayOutputStream raw = new ByteArrayOutputStream();
    try (java.util.zip.DeflaterOutputStream z = new java.util.zip.DeflaterOutputStream(raw)) { z.write(new byte[(w * 4 + 1) * h]); }
    chunk(out, "IDAT", raw.toByteArray());
    chunk(out, "IEND", new byte[0]);
    return java.util.Base64.getEncoder().encodeToString(out.toByteArray());
  }
  private static void chunk(ByteArrayOutputStream out, String type, byte[] data) throws Exception {
    java.util.zip.CRC32 crc = new java.util.zip.CRC32();
    byte[] t = type.getBytes("US-ASCII");
    crc.update(t); crc.update(data);
    out.write(java.nio.ByteBuffer.allocate(4).putInt(data.length).array());
    out.write(t); out.write(data);
    out.write(java.nio.ByteBuffer.allocate(4).putInt((int) crc.getValue()).array());
  }
  private static JSONObject widgets(String wide, String small, int lights) throws Exception {
    JSONArray wl = new JSONArray(), sl = new JSONArray();
    for (int i = 0; i < lights; i++) { wl.put(png(960, 480)); sl.put(png(480, 480)); }
    return new JSONObject().put("wide", wide).put("small", small).put("wideLights", wl).put("smallLights", sl);
  }

  @Test public void takesOnlyPicturesOfTheRightSize() throws Exception {
    File dir = new File(c.getFilesDir(), "widget");
    assertTrue(WidgetStore.save(c, widgets(png(960, 480), png(480, 480), 3)));
    assertTrue(new File(dir, "wide.png").isFile());
    assertTrue(new File(dir, "small-light2.png").isFile());
    // still lights: the other two pictures go
    assertTrue(WidgetStore.save(c, widgets(png(960, 480), png(480, 480), 1)));
    assertFalse(new File(dir, "wide-light1.png").exists());
    long before = new File(dir, "wide.png").lastModified();
    assertFalse(WidgetStore.save(c, widgets(png(961, 480), png(480, 480), 0)));       // wrong size
    assertFalse(WidgetStore.save(c, widgets(png(960, 480), "bm90IGEgcGljdHVyZQ==", 0))); // not a picture
    assertFalse(WidgetStore.save(c, widgets(png(960, 480), png(480, 480), 4)));       // too many lights
    assertFalse(WidgetStore.save(c, new JSONObject().put("wide", png(960, 480))));     // missing the small one
    assertEquals(before, new File(dir, "wide.png").lastModified());                    // nothing changed
  }

  @Test public void signingOutEmptiesTheWidgets() throws Exception {
    assertTrue(WidgetStore.save(c, widgets(png(960, 480), png(480, 480), 3)));
    WidgetStore.clear(c);
    File[] left = new File(c.getFilesDir(), "widget").listFiles();
    assertTrue(left == null || left.length == 0);
    assertNotNull(WidgetStore.views(c, true)); // shows "Open Daily Us…" instead
  }

  @Test public void widgetsBuildWithAndWithoutLights() throws Exception {
    for (int n : new int[]{0, 1, 3}) {
      assertTrue(WidgetStore.save(c, widgets(png(960, 480), png(480, 480), n)));
      RemoteViews wide = WidgetStore.views(c, true), small = WidgetStore.views(c, false);
      assertNotNull(wide); assertNotNull(small);
      assertNotNull(wide.apply(c, null)); assertNotNull(small.apply(c, null));
    }
  }
}
