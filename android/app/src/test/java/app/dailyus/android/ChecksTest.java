// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
package app.dailyus.android;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import android.content.Context;
import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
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
  private static JSONObject widgets(String wide, int lights) throws Exception {
    JSONArray wl = new JSONArray();
    for (int i = 0; i < lights; i++) wl.put(png(960, 480));
    return new JSONObject().put("wide", wide).put("wideLights", wl);
  }

  @Test public void takesOnlyPicturesOfTheRightSize() throws Exception {
    File dir = new File(c.getFilesDir(), "widget");
    assertTrue(WidgetStore.save(c, widgets(png(960, 480), 3)));
    assertTrue(new File(dir, "wide.png").isFile());
    assertTrue(new File(dir, "wide-light2.png").isFile());
    // still lights: the other two pictures go
    assertTrue(WidgetStore.save(c, widgets(png(960, 480), 1)));
    assertFalse(new File(dir, "wide-light1.png").exists());
    long before = new File(dir, "wide.png").lastModified();
    assertFalse(WidgetStore.save(c, widgets(png(961, 480), 0)));       // wrong size
    assertFalse(WidgetStore.save(c, widgets("bm90IGEgcGljdHVyZQ==", 0))); // not a picture
    assertFalse(WidgetStore.save(c, widgets(png(960, 480), 4)));       // too many full-size lights
    JSONObject mixed = widgets(png(960, 480), 0); mixed.getJSONArray("wideLights").put(png(480, 240)).put(png(960, 480));
    assertFalse(WidgetStore.save(c, mixed));                                           // half and full mixed
    JSONObject tooMany = widgets(png(960, 480), 0);
    for (int i = 0; i < 17; i++) tooMany.getJSONArray("wideLights").put(png(480, 240));
    assertFalse(WidgetStore.save(c, tooMany));                                         // more than 16
    assertFalse(WidgetStore.save(c, new JSONObject().put("wideLights", new JSONArray())));  // missing the picture
    assertEquals(before, new File(dir, "wide.png").lastModified());                    // nothing changed
  }

  @Test public void takesSixteenHalfSizeLightsForASmoothTwinkle() throws Exception {
    File dir = new File(c.getFilesDir(), "widget");
    JSONObject m = widgets(png(960, 480), 0);
    for (int i = 0; i < 16; i++) m.getJSONArray("wideLights").put(png(480, 240));
    assertTrue(WidgetStore.save(c, m));
    assertTrue(new File(dir, "wide-light15.png").isFile());
    assertTrue(WidgetStore.save(c, widgets(png(960, 480), 3)));                        // back to 3: the rest go
    assertFalse(new File(dir, "wide-light3.png").exists());
  }

  @Test public void signingOutEmptiesTheWidgets() throws Exception {
    assertTrue(WidgetStore.save(c, widgets(png(960, 480), 3)));
    WidgetStore.clear(c);
    File[] left = new File(c.getFilesDir(), "widget").listFiles();
    assertTrue(left == null || left.length == 0);
    assertNotNull(WidgetStore.views(c)); // shows "Open Daily Us…" instead
  }

  private static WebResourceRequest req(String url, boolean page) {
    return new WebResourceRequest() {
      public Uri getUrl() { return Uri.parse(url); }
      public boolean isForMainFrame() { return page; }
      public boolean isRedirect() { return false; }
      public boolean hasGesture() { return false; }
      public String getMethod() { return "GET"; }
      public java.util.Map<String, String> getRequestHeaders() { return new java.util.HashMap<>(); }
    };
  }
  private static String body(WebResourceResponse r) throws Exception { return new String(r.getData().readAllBytes(), "UTF-8"); }

  /** App 2.9: with no service it starts from the whole checked copy (signature and files checked again), never from a
   *  half-done or changed one, and says so once in the Problem log without calling it an error. */
  @Test public void startsOfflineFromTheCheckedCopy() throws Exception {
    java.security.KeyPairGenerator g = java.security.KeyPairGenerator.getInstance("EC");
    g.initialize(256);
    java.security.KeyPair kp = g.generateKeyPair();
    java.security.PublicKey realKey = CodeLock.key;
    CodeLock.Fetcher realFetch = CodeLock.fetcher;
    try {
      CodeLock.key = kp.getPublic();
      CodeLock.forget();
      byte[] page = "<p>app</p>".getBytes("UTF-8"), js = "console.log(1)".getBytes("UTF-8");
      java.security.MessageDigest d = java.security.MessageDigest.getInstance("SHA-256");
      String ps = CodeLock.hex(d.digest(page)), jsum = CodeLock.hex(d.digest(js));
      byte[] manifest = ("{\"version\":358,\"files\":{\"index.html\":\"" + ps + "\",\"js/main.js\":\"" + jsum + "\"}}").getBytes("UTF-8");
      java.security.Signature s = java.security.Signature.getInstance("SHA256withECDSA");
      s.initSign(kp.getPrivate()); s.update(manifest);
      byte[] sig = java.util.Base64.getEncoder().encode(s.sign());
      final boolean[] down = {false};
      CodeLock.fetcher = (url, max) -> {
        if (down[0]) throw new java.net.UnknownHostException("no service");
        return url.contains("integrity.json") ? manifest : url.contains("integrity.sig") ? sig : url.contains("main.js") ? js : page;
      };
      AppLog.take();
      // online once: the page opens and the whole copy is kept in the background
      assertEquals("<p>app</p>", body(CodeLock.check(req("https://trashpanda321.github.io/daily-us/", true))));
      CodeLock.waitForCopy();
      assertNotNull(CodeLock.readCopy());
      // no service: the page and its files come from the checked copy
      down[0] = true;
      assertEquals("<p>app</p>", body(CodeLock.check(req("https://trashpanda321.github.io/daily-us/", true))));
      assertEquals("console.log(1)", body(CodeLock.check(req("https://trashpanda321.github.io/daily-us/js/main.js", false))));
      String log = AppLog.take().toString();
      assertTrue(log, log.contains("started offline from the checked copy (v358)"));
      assertTrue(log, !log.contains("code lock"));                                                // no "couldn't download" errors
      // a kept file changed on the phone: refused, never used
      java.io.File f = new java.io.File(new java.io.File(org.robolectric.RuntimeEnvironment.getApplication().getFilesDir(), "checked"), jsum);
      java.nio.file.Files.write(f.toPath(), "evil()".getBytes("UTF-8"));
      assertEquals(403, CodeLock.check(req("https://trashpanda321.github.io/daily-us/js/main.js", false)).getStatusCode());
      // a checked copy whose list was changed: its signature fails, so nothing starts from it
      java.nio.file.Files.write(new java.io.File(f.getParentFile(), CodeLock.COPY).toPath(), "{\"files\":{}}".getBytes("UTF-8"));
      assertEquals(null, CodeLock.readCopy());
    } finally {
      CodeLock.key = realKey; CodeLock.fetcher = realFetch; CodeLock.forget();
    }
  }

  @Test public void usesOnlySignedFiles() throws Exception {
    java.security.KeyPairGenerator g = java.security.KeyPairGenerator.getInstance("EC");
    g.initialize(256);
    java.security.KeyPair kp = g.generateKeyPair();
    java.security.PublicKey realKey = CodeLock.key;
    CodeLock.Fetcher realFetch = CodeLock.fetcher;
    try {
      CodeLock.key = kp.getPublic();
      byte[] js = "console.log('approved')".getBytes("UTF-8");
      String sum = CodeLock.hex(java.security.MessageDigest.getInstance("SHA-256").digest(js));
      byte[] manifest = ("{\"version\":1,\"files\":{\"js/main.js\":\"" + sum + "\",\"index.html\":\"" + sum + "\"}}").getBytes("UTF-8");
      java.security.Signature s = java.security.Signature.getInstance("SHA256withECDSA");
      s.initSign(kp.getPrivate()); s.update(manifest);
      byte[] sig = java.util.Base64.getEncoder().encode(s.sign());
      final byte[][] served = {js};
      final byte[][] sigNow = {sig};
      CodeLock.fetcher = (url, max) -> url.contains("integrity.json") ? manifest : url.contains("integrity.sig") ? sigNow[0] : served[0];

      assertNotNull(CodeLock.check(req("https://trashpanda321.github.io/daily-us/", true)));   // loads the signed list
      CodeLock.waitForCopy();                                                                     // (the checked copy for offline, in the background)
      WebResourceResponse ok = CodeLock.check(req("https://trashpanda321.github.io/daily-us/js/main.js?v=2", false));
      assertEquals(200, ok.getStatusCode());
      assertEquals("console.log('approved')", body(ok));
      assertEquals("text/javascript", ok.getMimeType());

      served[0] = "console.log('changed')".getBytes("UTF-8");                                  // changed on the site, not signed
      assertEquals("console.log('approved')", body(CodeLock.check(req("https://trashpanda321.github.io/daily-us/js/main.js", false)))); // the kept, checked copy
      CodeLock.forget();                                                                          // nothing kept: the site's changed copy is refused
      assertEquals(403, CodeLock.check(req("https://trashpanda321.github.io/daily-us/js/main.js", false)).getStatusCode());
      assertTrue(body(CodeLock.check(req("https://trashpanda321.github.io/daily-us/", true))).contains("hasn't been approved"));
      served[0] = js;
      assertEquals(403, CodeLock.check(req("https://trashpanda321.github.io/daily-us/js/other.js", false)).getStatusCode()); // not on the list

      sigNow[0] = java.util.Base64.getEncoder().encode(new byte[64]);                            // a bad signature
      assertTrue(body(CodeLock.check(req("https://trashpanda321.github.io/daily-us/", true))).contains("couldn't check"));
      assertEquals(403, CodeLock.check(req("https://trashpanda321.github.io/daily-us/js/main.js", false)).getStatusCode());

      assertEquals(403, CodeLock.check(req("https://evil.example/x.js", false)).getStatusCode());      // the connection lock still applies
      assertEquals(null, CodeLock.check(req("https://api.weather.gov/points/1,2", false)));
    } finally {
      CodeLock.key = realKey; CodeLock.fetcher = realFetch;
    }
    assertNotNull(CodeLock.parseKey(CodeLock.PUBLIC_KEY)); // the real key in the app is a good key
  }

  @Test public void installsOnlySignedNewerUpdates() throws Exception {
    java.security.KeyPairGenerator g = java.security.KeyPairGenerator.getInstance("EC");
    g.initialize(256);
    java.security.KeyPair kp = g.generateKeyPair(), other = g.generateKeyPair();
    java.security.PublicKey realKey = CodeLock.key;
    try {
      CodeLock.key = kp.getPublic();
      String sha = "ab".repeat(32);
      byte[] newer = ("{\"versionCode\":9,\"size\":1000,\"sha256\":\"" + sha + "\"}").getBytes(java.nio.charset.StandardCharsets.UTF_8);
      byte[] older = ("{\"versionCode\":2,\"size\":1000,\"sha256\":\"" + sha + "\"}").getBytes(java.nio.charset.StandardCharsets.UTF_8);
      assertNotNull("a newer version signed by the owner", Updater.check(newer, sign(kp, newer), 5));
      assertNull("signed by someone else", Updater.check(newer, sign(other, newer), 5));
      assertNull("not newer", Updater.check(older, sign(kp, older), 5));
      byte[] tampered = ("{\"versionCode\":9,\"size\":1000,\"sha256\":\"" + "cd".repeat(32) + "\"}").getBytes(java.nio.charset.StandardCharsets.UTF_8);
      assertNull("changed after signing", Updater.check(tampered, sign(kp, newer), 5));
    } finally { CodeLock.key = realKey; }
  }

  /** Only the Play version says Play does its updates ("storeUpdates"), so the page never offers it a file (v360 audit). */
  @Test public void onlyPlaySaysStoreUpdates() {
    assertEquals(!BuildConfig.SELF_UPDATE, Bridge.features().contains("storeUpdates"));
  }

  /** The Play version never takes an update itself (Play's rule; v360); the file version still does. */
  @Test public void playVersionHasNoSelfUpdate() {
    if (BuildConfig.SELF_UPDATE) return; // the file version: covered by the check above
    assertFalse("the Play version refuses an offered update", Updater.offered("{\"versionCode\":99,\"size\":1,\"sha256\":\"00\"}", "x"));
    assertFalse("and can't install one", Updater.finish(org.robolectric.RuntimeEnvironment.getApplication()));
  }

  private static String sign(java.security.KeyPair kp, byte[] data) throws Exception {
    java.security.Signature s = java.security.Signature.getInstance("SHA256withECDSA");
    s.initSign(kp.getPrivate()); s.update(data);
    return android.util.Base64.encodeToString(s.sign(), android.util.Base64.NO_WRAP);
  }

  @Test public void reachesOnlyTheApprovedPlaces() {
    for (String ok : new String[]{"https://trashpanda321.github.io/daily-us/js/main.js", "https://mmpvzpnvqdztxpmqedpy.supabase.co/rest/v1/photos",
        "https://api.weather.gov/points/1,2", "data:image/png;base64,AA==", "blob:https://trashpanda321.github.io/1234"})
      assertTrue(ok, Site.allowed(Uri.parse(ok)));
    for (String no : new String[]{"https://evil.example/", "http://api.weather.gov/", "https://api.weather.gov:444/", "https://other.supabase.co/",
        "https://mmpvzpnvqdztxpmqedpy.supabase.co.evil.example/", "https://trashpanda321.github.io/other/", "https://fonts.googleapis.com/x",
        "file:///etc/hosts", "javascript:alert(1)", "content://x"})
      assertFalse(no, Site.allowed(Uri.parse(no)));
    assertFalse(Site.allowed(null));
  }

  @Test public void showsOnlyNotificationsThatLookRight() throws Exception {
    long now = System.currentTimeMillis();
    JSONArray ok = new JSONArray().put(new JSONObject().put("title", "Alex posted today's photo 💌").put("body", "Post yours to see it").put("tag", "photo-1").put("at", now));
    assertEquals(1, Notices.parse(ok, 0).size());
    assertEquals(0, Notices.parse(ok, now).size());                                    // from while the app was open: already seen
    JSONArray bad = new JSONArray()
        .put(new JSONObject().put("title", "x".repeat(121)).put("body", "").put("at", now))     // too long
        .put(new JSONObject().put("title", "").put("body", "b").put("at", now))                 // no title
        .put(new JSONObject().put("title", 5).put("body", "b").put("at", now))                  // not text
        .put(new JSONObject().put("title", "t").put("body", "b").put("tag", new JSONObject()).put("at", now));
    assertEquals(0, Notices.parse(bad, 0).size());
    JSONArray many = new JSONArray();
    for (int i = 0; i < 11; i++) many.put(ok.get(0));
    assertEquals(0, Notices.parse(many, 0).size());                                    // too many: none
    assertEquals(0, Notices.parse(null, 0).size());
    assertFalse(Site.isWidgetPage(Uri.parse("https://trashpanda321.github.io/daily-us/")));
    assertTrue(Site.isWidgetPage(Uri.parse("https://trashpanda321.github.io/daily-us/widget.html")));
  }

  @Test public void widgetsBuildWithAndWithoutLights() throws Exception {
    for (int n : new int[]{0, 1, 3}) {
      assertTrue(WidgetStore.save(c, widgets(png(960, 480), n)));
      RemoteViews wide = WidgetStore.views(c);
      assertNotNull(wide);
      assertNotNull(wide.apply(c, null));
    }
  }

  private static JSONObject clock() throws Exception {
    return new JSONObject().put("name", "Sam").put("sep", " – ").put("tz", "America/Denver").put("x", 24).put("top", 24).put("h", 57.6)
        .put("size", 46).put("big", 1.25).put("color", "#fff7f8");
  }

  /** The live clock: only a checked spot is kept, and it lands over the picture's empty spot, scaled with the picture. */
  @Test public void theLiveClockSitsOverItsSpot() throws Exception {
    JSONObject head = new JSONObject().put("clock", clock());
    assertNotNull(WidgetStore.clockFrom(head));
    assertNull(WidgetStore.clockFrom(new JSONObject()));                                          // older pages: none
    assertNull(WidgetStore.clockFrom(new JSONObject().put("clock", clock().put("tz", "Mars/Base")))); // not a real zone
    assertNull(WidgetStore.clockFrom(new JSONObject().put("clock", clock().put("top", 470))));        // off the picture
    assertNull(WidgetStore.clockFrom(new JSONObject().put("clock", clock().put("color", "red; x"))));
    assertEquals(Integer.valueOf(0xfffff7f8), WidgetStore.colorOf("#fff7f8"));
    assertEquals(Integer.valueOf(0x80102030), WidgetStore.colorOf("rgba(16, 32, 48, 0.5)"));
    assertNull(WidgetStore.colorOf("rgb(300, 0, 0)"));

    assertTrue(WidgetStore.save(c, widgets(png(960, 480), 0).put("head", head)));
    float d = c.getResources().getDisplayMetrics().density;
    android.os.Bundle size = new android.os.Bundle();                                              // 400 x 250 dp: wider than the picture is tall,
    size.putInt(android.appwidget.AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 400);               // so it's fitted to the width
    size.putInt(android.appwidget.AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 250);
    android.view.View v = WidgetStore.views(c, size).apply(c, null);
    android.view.View box = v.findViewById(R.id.clock_box);
    assertEquals(android.view.View.VISIBLE, box.getVisibility());
    float s = 400 * d / 960, offY = (250 * d - 480 * s) / 2;
    assertEquals(Math.round(24 * s), box.getPaddingLeft());
    float spare = 57.6f * s / 2;                                                                    // room above and below: never cut off
    assertEquals(Math.max(0, Math.round(offY + 24 * s - spare)), box.getPaddingTop());
    assertEquals(Math.max(0, Math.round(250 * d - offY - 81.6f * s - spare)), box.getPaddingBottom());
    assertEquals("Sam", ((android.widget.TextView) v.findViewById(R.id.clock_name)).getText().toString());
    android.widget.TextClock t = v.findViewById(R.id.clock_time);
    assertEquals("America/Denver", t.getTimeZone());
    assertEquals("h:mm a", t.getFormat24Hour().toString());                                         // no 24-hour time, ever
    assertEquals("h:mm a", t.getFormat12Hour().toString());
    assertEquals(46 * 1.25f * s, t.getTextSize(), 0.5f);
    assertEquals(android.view.View.GONE, WidgetStore.views(c).apply(c, null).findViewById(R.id.clock_box).getVisibility()); // no size known
    assertTrue(WidgetStore.save(c, widgets(png(960, 480), 0)));                                    // pages that draw it in again
    assertEquals(android.view.View.GONE, WidgetStore.views(c, size).apply(c, null).findViewById(R.id.clock_box).getVisibility());
  }

  /** App 2.6: the name is in the picture; the phone draws only the time, in its script font, after it, fitted to the room. */
  @Test public void theTimeAloneFitsBeforeTheDate() throws Exception {
    JSONObject t = new JSONObject().put("timeOnly", true).put("tz", "America/New_York").put("x", 230).put("room", 200)
        .put("top", 24).put("h", 57.6).put("size", 60).put("color", "#fff7f8");
    assertNotNull(WidgetStore.clockFrom(new JSONObject().put("clock", t)));
    assertNull(WidgetStore.clockFrom(new JSONObject().put("clock", new JSONObject(t.toString()).put("room", 900))));  // past the edge
    assertNull(WidgetStore.clockFrom(new JSONObject().put("clock", new JSONObject(t.toString()).put("tz", "Mars/Base"))));
    assertTrue(WidgetStore.save(c, widgets(png(960, 480), 0).put("head", new JSONObject().put("clock", t))));
    float d = c.getResources().getDisplayMetrics().density;
    android.os.Bundle size = new android.os.Bundle();
    size.putInt(android.appwidget.AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 400);
    size.putInt(android.appwidget.AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 250);
    android.view.View v = WidgetStore.views(c, size).apply(c, null);
    float s = 400 * d / 960;
    assertEquals(android.view.View.VISIBLE, v.findViewById(R.id.clock_box).getVisibility());
    assertEquals(android.view.View.GONE, v.findViewById(R.id.clock_name).getVisibility());       // the name is in the picture
    assertEquals(android.view.View.GONE, v.findViewById(R.id.clock_sep).getVisibility());
    assertEquals(Math.round(230 * s), v.findViewById(R.id.clock_box).getPaddingLeft());
    android.widget.TextClock clock = v.findViewById(R.id.clock_time);
    assertEquals("America/New_York", clock.getTimeZone());
    assertEquals("h:mm a", clock.getFormat24Hour().toString());
    android.graphics.Paint p = new android.graphics.Paint(); p.setTypeface(WidgetStore.SCRIPT); p.setTextSize(clock.getTextSize());
    assertTrue(p.measureText("12:58 PM") <= 200 * s + 0.5f);                                         // never runs into the date
    assertTrue(clock.getTextSize() <= 60 * s + 0.01f);
    // the older kind (name and time both the phone's) still shows the name
    assertTrue(WidgetStore.save(c, widgets(png(960, 480), 0).put("head", new JSONObject().put("clock", clock()))));
    assertEquals(android.view.View.VISIBLE, WidgetStore.views(c, size).apply(c, null).findViewById(R.id.clock_name).getVisibility());
  }

  /** The app's list of what it can do has the same names as the page's table (js/app/native.js APP_FEATURES), so the
   *  page never asks for one the app calls something else. */
  @Test public void theFeatureListMatchesThePage() throws Exception {
    String js = new String(java.nio.file.Files.readAllBytes(java.nio.file.Paths.get("../../js/app/native.js")), "UTF-8");
    java.util.regex.Matcher m = java.util.regex.Pattern.compile("APP_FEATURES = \\{([^}]*)\\}").matcher(js);
    assertTrue("APP_FEATURES in native.js", m.find());
    java.util.Set<String> page = new java.util.TreeSet<>();
    java.util.regex.Matcher k = java.util.regex.Pattern.compile("(\\w+):").matcher(m.group(1));
    while (k.find()) page.add(k.group(1));
    assertEquals(page, new java.util.TreeSet<>(java.util.Arrays.asList(Bridge.FEATURES)));
  }

  /** Picking several photos or videos (or one from a box that allows several) hands them all to the page. */
  @Test public void pickingSeveralGivesThemAll() {
    android.net.Uri a = android.net.Uri.parse("content://media/1"), b = android.net.Uri.parse("content://media/2");
    android.content.Intent several = new android.content.Intent();
    android.content.ClipData clip = android.content.ClipData.newRawUri("", a); clip.addItem(new android.content.ClipData.Item(b));
    several.setClipData(clip);
    assertArrayEquals(new android.net.Uri[]{a, b}, MainActivity.picked(several));
    android.content.Intent one = new android.content.Intent(); one.setClipData(android.content.ClipData.newRawUri("", a));
    assertArrayEquals(new android.net.Uri[]{a}, MainActivity.picked(one));                         // one, handed back as a list
    assertArrayEquals(new android.net.Uri[]{b}, MainActivity.picked(new android.content.Intent().setData(b)));
    assertNull(MainActivity.picked(new android.content.Intent()));
    assertNull(MainActivity.picked(null));
  }

  private android.content.SharedPreferences widgetPrefs() { return c.getSharedPreferences("widget", Context.MODE_PRIVATE); }

  @Test public void theWeatherSideFlipsOnlyWithAForecast() throws Exception {
    File dir = new File(c.getFilesDir(), "widget");
    assertTrue(WidgetStore.save(c, widgets(png(960, 480), 0)));                        // no forecast
    WidgetStore.flip(c);
    assertFalse(widgetPrefs().getBoolean("flipped", false));                           // nothing to flip to
    assertTrue(WidgetStore.save(c, widgets(png(960, 480), 0).put("forecast", png(960, 480))));
    assertTrue(new File(dir, "forecast.png").isFile());
    WidgetStore.flip(c);
    assertTrue(widgetPrefs().getBoolean("flipped", false));
    assertNotNull(WidgetStore.views(c).apply(c, null));                                // the forecast side draws
    WidgetStore.flip(c);
    assertFalse(widgetPrefs().getBoolean("flipped", false));                           // and back
    assertTrue(WidgetStore.save(c, widgets(png(960, 480), 0)));                        // pages stop sending it
    assertFalse(new File(dir, "forecast.png").exists());
    WidgetStore.flip(c);
    assertFalse(widgetPrefs().getBoolean("flipped", false));
  }

  @Test public void aBadForecastChangesNothing() throws Exception {
    File dir = new File(c.getFilesDir(), "widget");
    assertTrue(WidgetStore.save(c, widgets(png(960, 480), 0).put("forecast", png(960, 480))));
    long before = new File(dir, "wide.png").lastModified();
    assertFalse(WidgetStore.save(c, widgets(png(960, 480), 0).put("forecast", png(480, 480))));  // wrong size
    assertFalse(WidgetStore.save(c, widgets(png(960, 480), 0).put("forecast", "bm90IGEgcGljdHVyZQ==")));
    assertEquals(before, new File(dir, "wide.png").lastModified());
    assertTrue(new File(dir, "forecast.png").isFile());                                // the good one stays
  }

  @Test public void keepsOnlyKnownSideChoices() throws Exception {
    assertTrue(WidgetStore.save(c, widgets(png(960, 480), 0).put("left", "games").put("right", "weather")));
    assertEquals("games", widgetPrefs().getString("left", null));
    assertEquals("weather", widgetPrefs().getString("right", null));
    assertTrue(WidgetStore.save(c, widgets(png(960, 480), 0).put("left", "javascript:alert(1)").put("right", "../x")));
    assertEquals("", widgetPrefs().getString("left", null));                          // unknown: just opens the app
    assertEquals("", widgetPrefs().getString("right", null));
    for (String side : new String[]{"games", "weather", "mine", "note", "none", ""}) {    // every kind of tap builds
      assertTrue(WidgetStore.save(c, widgets(png(960, 480), 0).put("forecast", png(960, 480)).put("left", side).put("right", side)));
      assertNotNull(WidgetStore.views(c).apply(c, null));
    }
  }

  @Test public void signingOutForgetsTheChoicesAndTheFlip() throws Exception {
    assertTrue(WidgetStore.save(c, widgets(png(960, 480), 0).put("forecast", png(960, 480)).put("left", "games")));
    WidgetStore.flip(c);
    WidgetStore.clear(c);
    assertFalse(widgetPrefs().contains("left"));
    assertFalse(widgetPrefs().contains("flipped"));
    WidgetStore.flip(c);
    assertFalse(widgetPrefs().getBoolean("flipped", false));                           // no forecast left to flip to
  }
}
