// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
package app.dailyus.android;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.provider.MediaStore;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.GeolocationPermissions;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import androidx.activity.ComponentActivity;
import androidx.activity.OnBackPressedCallback;
import androidx.core.content.FileProvider;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import java.io.File;
import java.lang.ref.WeakReference;
import java.util.ArrayList;
import java.util.List;

/** The app: the live Daily Us site, full screen, with the few things a web page can't do on its own. */
public class MainActivity extends ComponentActivity {
  /** While this is on screen, the pages keep the widgets up to date themselves. */
  static volatile boolean onScreen = false;
  /** How much of the screen the status bar (top) and the button bar (bottom) cover, in page pixels; the page pads itself by these. */
  static volatile int insetTop = 0, insetBottom = 0;
  private static WeakReference<MainActivity> shown = new WeakReference<>(null);

  private static final int PICK = 1, ASK_MEDIA = 2, ASK_PLACE = 3, ASK_CAMERA = 4, ASK_NOTIFY = 5;
  private WebView web;
  private Bridge bridge;
  private View offline;
  private ValueCallback<Uri[]> picking;
  private WebChromeClient.FileChooserParams pickParams;
  private boolean pickVideo, cameraAsked;
  private Uri cameraShot;
  private File cameraFile;
  private PermissionRequest mediaAsk;
  private GeolocationPermissions.Callback placeAsk;
  private String placeOrigin;

  /** Which half of the widget was tapped ("left" or "right"), until the page asks for it. Only those two words. */
  private static volatile String opened = null;
  static String takeOpened() { String o = opened; opened = null; return o; }
  private static void noteOpened(Intent i) {
    String o = i == null ? null : i.getStringExtra(WidgetStore.OPEN);
    if ("left".equals(o) || "right".equals(o)) opened = o;
  }
  /** The open screen, for Android's fingerprint prompt (it needs one to sit on). */
  static MainActivity showing() { MainActivity a = shown.get(); return a != null && onScreen ? a : null; }
  @Override protected void onNewIntent(Intent i) {
    super.onNewIntent(i); setIntent(i); noteOpened(i);
    // already open: tell the page straight away (it asks which half), rather than waiting on it to notice it's visible
    if (opened != null && web != null) web.evaluateJavascript("dispatchEvent(new Event('dailyus-open'))", null);
  }

  @SuppressLint("SetJavaScriptEnabled")
  @Override protected void onCreate(Bundle saved) {
    super.onCreate(saved);
    if (saved == null) noteOpened(getIntent());
    if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
      Toast.makeText(this, "Please update Android System WebView from the Play Store.", Toast.LENGTH_LONG).show();
    }
    web = new WebView(this);
    WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);
    setUp(web.getSettings());
    bridge = new Bridge(this, null);
    if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) WebViewCompat.addWebMessageListener(web, "DailyUsApp", Site.ORIGINS, bridge);
    Site.lockServiceWorkers();
    web.setWebViewClient(new Client());
    web.setWebChromeClient(new Chrome());
    web.setBackgroundColor(Color.parseColor("#1a0d10")); // dark like her look: no white flash before the page draws
    offline = offlineView();
    FrameLayout root = new FrameLayout(this);
    root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    root.addView(offline, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    setContentView(root);
    // edge to edge: the page draws under the status and button bars (no white strip), and pads itself by their size
    WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
    getWindow().setStatusBarContrastEnforced(false);
    getWindow().setNavigationBarContrastEnforced(false);
    getWindow().setStatusBarColor(Color.TRANSPARENT); // older Android paints the bars itself unless told not to
    getWindow().setNavigationBarColor(Color.TRANSPARENT);
    ViewCompat.setOnApplyWindowInsetsListener(root, (v, in) -> {
      Insets b = in.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
      float d = getResources().getDisplayMetrics().density;
      insetTop = Math.round(b.top / d);
      insetBottom = Math.round(b.bottom / d);
      return in;
    });
    shown = new WeakReference<>(this);
    if (saved == null || web.restoreState(saved) == null) web.loadUrl(Site.BASE);
    askForNotifications();
    getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
      @Override public void handleOnBackPressed() { back(); }
    });
  }

  /** Light status and button icons over a dark page (dark mode, the lock screen), dark ones over a light page. */
  static void barIcons(boolean darkPage) {
    MainActivity a = shown.get();
    if (a == null) return;
    a.runOnUiThread(() -> {
      androidx.core.view.WindowInsetsControllerCompat c = WindowCompat.getInsetsController(a.getWindow(), a.getWindow().getDecorView());
      c.setAppearanceLightStatusBars(!darkPage);
      c.setAppearanceLightNavigationBars(!darkPage);
    });
  }

  /** The same settings for the app and the unseen widget page: no file access, no mixed content. */
  @SuppressLint("SetJavaScriptEnabled")
  static void setUp(WebSettings s) {
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setDatabaseEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setAllowFileAccess(false);
    s.setAllowContentAccess(false);
    s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
    s.setSupportMultipleWindows(false);
    s.setJavaScriptCanOpenWindowsAutomatically(false);
    s.setGeolocationEnabled(true);
    s.setSafeBrowsingEnabled(true);
    s.setUserAgentString(s.getUserAgentString() + " DailyUsApp/1");
  }

  private View offlineView() {
    LinearLayout box = new LinearLayout(this);
    box.setOrientation(LinearLayout.VERTICAL);
    box.setGravity(android.view.Gravity.CENTER);
    box.setPadding(64, 64, 64, 64);
    box.setBackgroundColor(Color.parseColor("#1a0d10"));
    TextView t = new TextView(this);
    t.setText(R.string.offline);
    t.setTextSize(18);
    t.setTextColor(Color.parseColor("#f5e6ea"));
    t.setGravity(android.view.Gravity.CENTER);
    Button b = new Button(this);
    b.setText(R.string.try_again);
    b.setOnClickListener((v) -> { box.setVisibility(View.GONE); web.reload(); });
    box.addView(t);
    box.addView(b);
    box.setVisibility(View.GONE);
    return box;
  }

  private final class Client extends WebViewClient {
    /** The page's engine crashed or was stopped: note it and start the screen again instead of closing the app. */
    @Override public boolean onRenderProcessGone(WebView v, android.webkit.RenderProcessGoneDetail d) {
      AppLog.add("engine", d.didCrash() ? "the page's engine crashed" : "the page's engine was stopped (low memory)");
      recreate();
      return true;
    }
    /** The code lock (only signed files from the site) and the connection lock (only the database and NOAA besides). */
    @Override public android.webkit.WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) { return CodeLock.check(req); }

    /** The app's own pages open here; any other link opens in the phone's browser (https only). */
    @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
      Uri u = req.getUrl();
      if (Site.ours(u)) return false;
      if ("https".equals(u.getScheme()) && req.isForMainFrame()) {
        try { startActivity(new Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE)); } catch (ActivityNotFoundException e) { /* no browser */ }
      }
      return true;
    }
    @Override public void onReceivedError(WebView v, WebResourceRequest req, WebResourceError err) {
      int code = err.getErrorCode(); // no internet: the offline screen says so; not an app problem, so nothing for the log
      boolean offlineNow = code == ERROR_HOST_LOOKUP || code == ERROR_CONNECT || code == ERROR_TIMEOUT;
      if (!offlineNow) AppLog.add("load", String.valueOf(req.getUrl().getPath()) + ": " + err.getDescription());
      if (req.isForMainFrame()) offline.setVisibility(View.VISIBLE);
    }
    @Override public void onPageFinished(WebView v, String url) {
      if (!Site.ours(Uri.parse(url)) && !"about:blank".equals(url)) v.loadUrl(Site.BASE); // never sit on anything else
    }
  }

  private final class Chrome extends WebChromeClient {
    /** Script errors go to the Problem log (just the error and where; the page's own log catches most of them too). */
    @Override public boolean onConsoleMessage(android.webkit.ConsoleMessage m) {
      if (m.messageLevel() == android.webkit.ConsoleMessage.MessageLevel.ERROR) {
        String src = String.valueOf(m.sourceId()).replaceAll("^https?://[^/]+", "");
        AppLog.add("script", m.message() + " @ " + src + ":" + m.lineNumber());
      }
      return false;
    }
    /** No grey "play" picture while a video loads (WebView's default poster): a clear one instead. */
    @Override public android.graphics.Bitmap getDefaultVideoPoster() {
      return android.graphics.Bitmap.createBitmap(1, 1, android.graphics.Bitmap.Config.ARGB_8888);
    }
    /** Every photo or video box (app 2.8): one Android sheet with the camera AND the gallery/files together, whatever
     *  the box asked for. Before 2.8 a "capture" box opened only the camera (and nothing at all once the camera was
     *  refused) and every other box only the upload screen. */
    @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
      if (picking != null) picking.onReceiveValue(null);
      picking = cb;
      pickParams = p;
      cameraShot = null; cameraFile = null;
      pickVideo = true;
      for (String a : p.getAcceptTypes()) if (a.isEmpty() || a.startsWith("image")) pickVideo = false;
      pickLog("opened a " + (pickVideo ? "video" : "photo") + " box" + (p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE ? " (several)" : " (one)"));
      if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED && !cameraAsked) {
        cameraAsked = true;
        requestPermissions(new String[]{Manifest.permission.CAMERA}, ASK_CAMERA);
        return true;
      }
      openPicker();
      return true;
    }

    /** The microphone for voice notes (and the camera, if a page asks), only for the app's own pages. */
    @Override public void onPermissionRequest(PermissionRequest r) {
      if (!Site.ORIGIN.equals(stripSlash(r.getOrigin().toString()))) { r.deny(); return; }
      List<String> need = new ArrayList<>();
      for (String res : r.getResources()) {
        if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res)) need.add(Manifest.permission.RECORD_AUDIO);
        else if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(res)) need.add(Manifest.permission.CAMERA);
        else { r.deny(); return; }
      }
      List<String> missing = new ArrayList<>();
      for (String n : need) if (checkSelfPermission(n) != PackageManager.PERMISSION_GRANTED) missing.add(n);
      if (missing.isEmpty()) { r.grant(r.getResources()); return; }
      mediaAsk = r;
      requestPermissions(missing.toArray(new String[0]), ASK_MEDIA);
    }

    /** Location for the weather, only for the app's own pages. */
    @Override public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback cb) {
      if (!Site.ORIGIN.equals(stripSlash(origin))) { cb.invoke(origin, false, false); return; }
      if (checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED) { cb.invoke(origin, true, false); return; }
      placeAsk = cb; placeOrigin = origin;
      requestPermissions(new String[]{Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION}, ASK_PLACE);
    }
  }

  private static String stripSlash(String s) { return s.endsWith("/") ? s.substring(0, s.length() - 1) : s; }

  /** The sheet: the gallery/files, plus the camera when it's allowed. */
  private void openPicker() {
    if (picking == null || pickParams == null) return;
    Intent gallery = pickParams.createIntent();
    if (pickParams.getMode() == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE) gallery.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
    List<Intent> cameras = new ArrayList<>();
    if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
      Intent cam = cameraIntent();
      if (cam != null) cameras.add(cam);
    }
    Intent sheet = Intent.createChooser(gallery, pickVideo ? "Add a video" : "Add a photo");
    sheet.putExtra(Intent.EXTRA_INITIAL_INTENTS, cameras.toArray(new Intent[0]));
    pickLog(cameras.isEmpty() ? "showing the gallery (camera not allowed)" : "showing camera and gallery");
    try { startActivityForResult(sheet, PICK); }
    catch (ActivityNotFoundException e) { finishPick(null, "no gallery or camera on this phone"); }
  }

  /** The camera, saving the photo into the app's own folder (a video comes back on its own). Null if it can't. */
  private Intent cameraIntent() {
    if (pickVideo) return new Intent(MediaStore.ACTION_VIDEO_CAPTURE).putExtra(MediaStore.EXTRA_DURATION_LIMIT, 30);
    try {
      File dir = new File(getCacheDir(), "camera");
      if (!dir.isDirectory() && !dir.mkdirs()) throw new IllegalStateException("no room");
      cameraFile = File.createTempFile("shot", ".jpg", dir);
      cameraShot = FileProvider.getUriForFile(this, getPackageName() + ".files", cameraFile);
      Intent i = new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, cameraShot)
          .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
      i.setClipData(android.content.ClipData.newRawUri("", cameraShot)); // the camera may write there, also from the sheet
      return i;
    } catch (Exception e) {
      cameraShot = null; cameraFile = null;
      pickLog("camera unavailable: " + e.getMessage());
      return null;
    }
  }

  /** Hands the pick to the page (one for a one-photo box), and says what came back in the Problem log. */
  private void finishPick(Uri[] got, String why) {
    if (got != null && pickParams != null && pickParams.getMode() != WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE && got.length > 1)
      got = new Uri[]{got[0]};
    pickLog(got != null ? "came back with " + got.length : "came back with nothing" + (why != null ? " (" + why + ")" : ""));
    if (picking != null) picking.onReceiveValue(got);
    picking = null; pickParams = null;
  }

  /** A step of a pick, for the page's Problem log. */
  private void pickLog(String what) {
    if (web != null) web.evaluateJavascript("dispatchEvent(new CustomEvent('dailyus-pick',{detail:" + org.json.JSONObject.quote(what) + "}))", null);
  }

  /** Camera refused for good: say so, with a way to turn it on; the gallery still opens. */
  private void cameraOff() {
    new android.app.AlertDialog.Builder(this)
        .setTitle("The camera is off for The Daily Us")
        .setMessage("To take photos in the app, turn on Camera in its settings. You can still pick from your gallery.")
        .setPositiveButton("Open settings", (d, w) -> {
          finishPick(null, "camera off, opened settings");
          startActivity(new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName())));
        })
        .setNegativeButton("Gallery", (d, w) -> openPicker())
        .setOnCancelListener((d) -> openPicker())
        .show();
  }

  @Override protected void onActivityResult(int code, int result, Intent data) {
    super.onActivityResult(code, result, data);
    if (code != PICK || picking == null) return;
    Uri[] got = null;
    if (result == RESULT_OK) {
      got = picked(data);
      if (got == null && cameraShot != null && cameraFile != null && cameraFile.length() > 0) got = new Uri[]{cameraShot}; // the camera's photo
    }
    finishPick(got, result == RESULT_OK ? null : "cancelled");
  }

  /** What was picked: several (the photo picker hands those back as a list, ClipData, which parseResult ignores, so
   *  picking several, or one from a box that allows several, used to come back empty), else the one. Null: nothing. */
  static Uri[] picked(Intent data) {
    if (data == null) return null;
    android.content.ClipData clip = data.getClipData();
    if (clip != null && clip.getItemCount() > 0) {
      List<Uri> all = new ArrayList<>();
      for (int i = 0; i < clip.getItemCount(); i++) { Uri u = clip.getItemAt(i).getUri(); if (u != null) all.add(u); }
      if (!all.isEmpty()) return all.toArray(new Uri[0]);
    }
    return data.getData() != null ? new Uri[]{data.getData()} : null;
  }

  @Override public void onRequestPermissionsResult(int code, String[] names, int[] results) {
    super.onRequestPermissionsResult(code, names, results);
    boolean all = results.length > 0;
    for (int r : results) all &= r == PackageManager.PERMISSION_GRANTED;
    if (code == ASK_MEDIA && mediaAsk != null) { if (all) mediaAsk.grant(mediaAsk.getResources()); else mediaAsk.deny(); mediaAsk = null; }
    if (code == ASK_PLACE && placeAsk != null) {
      boolean some = false;
      for (int r : results) some |= r == PackageManager.PERMISSION_GRANTED;
      placeAsk.invoke(placeOrigin, some, false); placeAsk = null;
    }
    if (code == ASK_CAMERA && picking != null) {
      pickLog(all ? "camera allowed" : "camera refused");
      if (all || shouldShowRequestPermissionRationale(Manifest.permission.CAMERA)) openPicker(); else cameraOff();
    }
  }

  private void askForNotifications() {
    if (android.os.Build.VERSION.SDK_INT < 33 || "unset".equals(getString(R.string.fb_app_id))) return; // older phones don't ask; no push set up yet: nothing to ask for
    if (checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
      requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, ASK_NOTIFY);
  }

  private void back() { if (web.canGoBack()) web.goBack(); else moveTaskToBack(true); }
  @Override protected void onResume() {
    super.onResume(); onScreen = true; web.onResume();
    getSystemService(android.app.NotificationManager.class).cancelAll(); // she's looking at it now
  }
  @Override protected void onPause() { onScreen = false; Biometric.stopListening(); Notices.markSeen(this); web.onPause(); super.onPause(); }
  @Override protected void onSaveInstanceState(Bundle out) { super.onSaveInstanceState(out); web.saveState(out); }
  @Override protected void onDestroy() {
    bridge.dropUnfinished();
    web.destroy();
    super.onDestroy();
  }
}
