// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
package app.dailyus.android;

import android.content.Context;
import androidx.annotation.NonNull;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

/**
 * Firebase's blank "wake up" signal from the Daily Us server: the only thing in it is "refresh".
 * The widget page then redraws the widget and fetches any notification words straight from Daily Us.
 */
public class PushService extends FirebaseMessagingService {
  private static final String PREFS = "push", TOKEN = "token";

  @Override public void onMessageReceived(@NonNull RemoteMessage m) {
    if ("refresh".equals(m.getData().get("type"))) WidgetRefresh.soon(this, true);
  }

  @Override public void onNewToken(@NonNull String token) { saveToken(this, token); }

  static void saveToken(Context c, String token) {
    c.getSharedPreferences(PREFS, MODE_PRIVATE).edit().putString(TOKEN, token).apply();
  }
  /** This phone's address for messages, or "" before Firebase is set up. */
  static String token(Context c) { return c.getSharedPreferences(PREFS, MODE_PRIVATE).getString(TOKEN, ""); }
}
