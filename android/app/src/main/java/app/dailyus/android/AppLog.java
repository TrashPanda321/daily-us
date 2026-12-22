// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
package app.dailyus.android;

import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * What went wrong inside the app itself (a file the code lock refused, a page that failed, a script error,
 * the page's engine crashing). Kept on the phone, then handed to the page the next time it loads, which puts
 * it in the shared Problem log. Only what failed and where: never anything typed or shown.
 */
final class AppLog {
  private static final int MAX = 30, MAX_TEXT = 300;
  private static SharedPreferences store; // only the log's own storage is kept, never the app itself

  static void init(Context c) { store = c.getApplicationContext().getSharedPreferences("app-log", Context.MODE_PRIVATE); }

  private static SharedPreferences prefs() { return store; }

  static synchronized void add(String kind, String what) {
    if (store == null) return;
    try {
      JSONArray list = new JSONArray(prefs().getString("list", "[]"));
      String text = String.valueOf(what);
      if (text.length() > MAX_TEXT) text = text.substring(0, MAX_TEXT);
      list.put(new JSONObject().put("at", System.currentTimeMillis()).put("kind", kind).put("what", text).put("app", BuildConfig.VERSION_NAME));
      while (list.length() > MAX) list.remove(0);
      prefs().edit().putString("list", list.toString()).apply();
    } catch (Exception e) { /* a log that can't be written just isn't kept */ }
  }

  /** Everything waiting, and empties the list. */
  static synchronized JSONArray take() {
    if (store == null) return new JSONArray();
    try {
      JSONArray list = new JSONArray(prefs().getString("list", "[]"));
      prefs().edit().remove("list").apply();
      return list;
    } catch (Exception e) { return new JSONArray(); }
  }

  private AppLog() {}
}
