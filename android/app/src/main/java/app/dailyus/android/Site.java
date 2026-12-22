// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
package app.dailyus.android;

import android.net.Uri;
import java.util.Collections;
import java.util.Set;

/** Where the app's pages live. Nothing else is ever opened inside the app. */
final class Site {
  static final String ORIGIN = "https://trashpanda321.github.io";
  static final String BASE = ORIGIN + "/daily-us/";
  static final String WIDGET_PAGE = BASE + "widget.html";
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

  private Site() {}
}
