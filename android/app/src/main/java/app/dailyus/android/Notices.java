// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
package app.dailyus.android;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Shows the app's notifications. Firebase only wakes the phone with a blank signal; the words are
 * fetched from Daily Us's own server by the unseen widget page and handed over here. Anything that
 * doesn't look right (too long, too many, not text) is dropped, and anything from while the app was
 * open on screen is skipped (she has already seen it).
 */
final class Notices {
  static final class Item {
    final String title, body, tag; final long at;
    Item(String title, String body, String tag, long at) { this.title = title; this.body = body; this.tag = tag; this.at = at; }
  }
  private static final String PREFS = "push", SEEN = "seen";

  /** The notices worth showing, checked. */
  static List<Item> parse(JSONArray list, long seen) {
    List<Item> out = new ArrayList<>();
    if (list == null || list.length() > 10) return out;
    for (int i = 0; i < list.length(); i++) {
      JSONObject n = list.optJSONObject(i);
      if (n == null) continue;
      Object title = n.opt("title"), body = n.opt("body"), tag = n.opt("tag");
      long at = n.optLong("at", 0);
      if (!(title instanceof String) || !(body instanceof String) || (tag != null && !(tag instanceof String))) continue;
      String t = clean((String) title), b = clean((String) body), g = tag == null ? "" : clean((String) tag);
      if (t.isEmpty() || t.length() > 120 || b.length() > 240 || g.length() > 100 || at <= seen) continue;
      out.add(new Item(t, b, g, at));
    }
    return out;
  }
  private static String clean(String s) { return s.replaceAll("[\\p{Cc}\\p{Cf}&&[^\\u200d\\ufe0f]]", "").trim(); }

  static boolean show(Context c, JSONArray list) {
    List<Item> items = parse(list, c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getLong(SEEN, 0));
    if (Build.VERSION.SDK_INT >= 33 && c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return true;
    NotificationManager nm = c.getSystemService(NotificationManager.class);
    Intent open = new Intent(c, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
    PendingIntent tap = PendingIntent.getActivity(c, 3, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    for (Item n : items) {
      Notification note = new Notification.Builder(c, "news").setSmallIcon(R.drawable.ic_stat).setColor(0xFFF4577E)
          .setContentTitle(n.title).setContentText(n.body).setStyle(new Notification.BigTextStyle().bigText(n.body))
          .setWhen(n.at).setShowWhen(true).setAutoCancel(true).setContentIntent(tap).build();
      nm.notify(n.tag.isEmpty() ? null : n.tag, n.tag.isEmpty() ? (int) (n.at % 100000) : 1, note);
    }
    return true;
  }

  /** The app was on screen until now: anything up to here has been seen. */
  static void markSeen(Context c) {
    c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putLong(SEEN, System.currentTimeMillis()).apply();
  }

  private Notices() {}
}
