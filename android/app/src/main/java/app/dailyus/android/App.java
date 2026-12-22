// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
package app.dailyus.android;

import android.app.Application;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import com.google.firebase.FirebaseApp;
import com.google.firebase.FirebaseOptions;
import com.google.firebase.messaging.FirebaseMessaging;

public class App extends Application {
  @Override public void onCreate() {
    super.onCreate();
    AppLog.init(this);
    CodeLock.init(this);
    try { android.net.http.HttpResponseCache.install(new java.io.File(getCacheDir(), "site"), 64L * 1024 * 1024); } // the site's files, kept between opens
    catch (java.io.IOException ignored) { /* without it every open just downloads again */ }
    NotificationManager nm = getSystemService(NotificationManager.class);
    nm.createNotificationChannel(new NotificationChannel("news", getString(R.string.channel_news), NotificationManager.IMPORTANCE_HIGH));
    NotificationChannel quiet = new NotificationChannel("widget", getString(R.string.channel_widget), NotificationManager.IMPORTANCE_MIN);
    quiet.setShowBadge(false);
    nm.createNotificationChannel(quiet);
    startPush();
  }

  /** Firebase, only when its project details are filled in (strings.xml); without them the widgets update when the app opens. */
  private void startPush() {
    String appId = getString(R.string.fb_app_id);
    if ("unset".equals(appId)) return;
    FirebaseOptions o = new FirebaseOptions.Builder().setApplicationId(appId).setApiKey(getString(R.string.fb_api_key))
        .setProjectId(getString(R.string.fb_project_id)).setGcmSenderId(getString(R.string.fb_sender_id)).build();
    if (FirebaseApp.getApps(this).isEmpty()) FirebaseApp.initializeApp(this, o);
    FirebaseMessaging.getInstance().setAutoInitEnabled(true);
    FirebaseMessaging.getInstance().getToken().addOnSuccessListener((t) -> PushService.saveToken(this, t));
  }
}
