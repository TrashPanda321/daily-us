// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
package app.dailyus.android;

import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import androidx.annotation.NonNull;
import androidx.webkit.ServiceWorkerClientCompat;
import androidx.webkit.ServiceWorkerControllerCompat;
import androidx.webkit.WebViewFeature;
import java.io.ByteArrayInputStream;
import java.util.Collections;
import java.util.HashMap;
import java.util.Set;

/** Where the app's pages live. Nothing else is ever opened inside the app. */
final class Site {
  static final String ORIGIN = "https://trashpanda321.github.io";
  static final String BASE = ORIGIN + "/daily-us/";
  static final String WIDGET_PAGE = BASE + "widget.html";
  static final String GAME_PAGE = BASE + "game.html"; // the widget's game screen (GameActivity)
  /** Only pages from here get the channel to the app (the browser checks this, not the page). */
  static final Set<String> ORIGINS = Collections.singleton(ORIGIN);

  /** True for the app's own pages. */
  static boolean ours(Uri u) {
    if (u == null) return false;
    String path = u.getPath();
    return "https".equals(u.getScheme()) && "trashpanda321.github.io".equals(u.getHost()) && u.getPort() == -1
        && path != null && path.startsWith("/daily-us/") && !path.contains("..");
  }

  /** True only for the unseen widget page. */
  static boolean isWidgetPage(Uri u) { return ours(u) && "/daily-us/widget.html".equals(u.getPath()); }

  // ---------- the connection lock: the only places the app's pages can reach ----------
  static final String SUPABASE = "mmpvzpnvqdztxpmqedpy.supabase.co"; // the database (also in the page's CSP)
  static final String WEATHER = "api.weather.gov";                   // NOAA, for the weather line

  /** True only for the approved places: the app's own pages, the database, NOAA. */
  static boolean allowed(Uri u) {
    if (u == null) return false;
    String s = u.getScheme();
    if ("data".equals(s) || "blob".equals(s)) return true; // made by the page itself
    if (!"https".equals(s) || u.getPort() != -1) return false;
    String h = u.getHost();
    if ("trashpanda321.github.io".equals(h)) return ours(u);
    return SUPABASE.equals(h) || WEATHER.equals(h);
  }

  /** For the WebView: null lets an approved request through; anything else gets an empty "blocked". */
  static WebResourceResponse check(WebResourceRequest r) { return allowed(r.getUrl()) ? null : blocked(); }

  static WebResourceResponse blocked() {
    return new WebResourceResponse("text/plain", "utf-8", 403, "Blocked", new HashMap<>(), new ByteArrayInputStream(new byte[0]));
  }

  /** No service workers in the app: they could keep and serve files outside the code lock. The page doesn't start one
   *  in the app (main.js), and if anything tried, it couldn't fetch a thing. */
  static void lockServiceWorkers() {
    if (!WebViewFeature.isFeatureSupported(WebViewFeature.SERVICE_WORKER_BASIC_USAGE)
        || !WebViewFeature.isFeatureSupported(WebViewFeature.SERVICE_WORKER_SHOULD_INTERCEPT_REQUEST)) return;
    ServiceWorkerControllerCompat.getInstance().setServiceWorkerClient(new ServiceWorkerClientCompat() {
      @Override public WebResourceResponse shouldInterceptRequest(@NonNull WebResourceRequest r) { return blocked(); }
    });
  }

  private Site() {}
}
