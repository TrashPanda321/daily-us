// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
package app.dailyus.android;

import android.annotation.SuppressLint;
import android.app.Notification;
import android.content.Context;
import android.content.pm.ServiceInfo;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.annotation.NonNull;
import androidx.concurrent.futures.CallbackToFutureAdapter;
import androidx.work.Constraints;
import androidx.work.ExistingWorkPolicy;
import androidx.work.ForegroundInfo;
import androidx.work.ListenableWorker;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
import androidx.work.OutOfQuotaPolicy;
import androidx.work.WorkManager;
import androidx.work.WorkerParameters;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import com.google.common.util.concurrent.ListenableFuture;

/**
 * Redraws the widgets while the app is closed: opens widget.html unseen (signed in as the app is,
 * since it shares the app's storage), which reads today's photos and draws the pictures. Its one write
 * is clearing the notifications it has just handed to the app (yours only). Runs when a photo is posted (PushService) and now and then (the widgets' timer).
 */
public class WidgetRefresh extends ListenableWorker {
  private static final long TIMEOUT_MS = 45_000;

  public WidgetRefresh(@NonNull Context c, @NonNull WorkerParameters p) { super(c, p); }

  /** Asks for a redraw. `now`: as soon as possible (a photo was just posted). */
  static void soon(Context c, boolean now) {
    OneTimeWorkRequest.Builder b = new OneTimeWorkRequest.Builder(WidgetRefresh.class)
        .setConstraints(new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build());
    if (now) b.setExpedited(OutOfQuotaPolicy.RUN_AS_NON_EXPEDITED_WORK_REQUEST);
    WorkManager.getInstance(c).enqueueUniqueWork("widget-refresh", ExistingWorkPolicy.REPLACE, b.build());
  }


  @NonNull @Override public ListenableFuture<Result> startWork() {
    return CallbackToFutureAdapter.getFuture((done) -> {
      new Handler(Looper.getMainLooper()).post(() -> run(done));
      return "widget refresh";
    });
  }

  @SuppressLint("SetJavaScriptEnabled")
  private void run(CallbackToFutureAdapter.Completer<Result> done) {
    // With the app open, its pages already keep the widgets up to date (and two pages refreshing the sign-in at once could clash).
    if (MainActivity.onScreen || !WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) { done.set(Result.success()); return; }
    Context c = getApplicationContext();
    WebView web = new WebView(c);
    Site.lockServiceWorkers();
    MainActivity.setUp(web.getSettings());
    web.getSettings().setGeolocationEnabled(false);
    Handler h = new Handler(Looper.getMainLooper());
    final boolean[] over = {false};
    Runnable finish = () -> {
      if (over[0]) return;
      over[0] = true;
      h.removeCallbacksAndMessages(null);
      web.stopLoading();
      web.destroy();
      done.set(Result.success());
    };
    if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
      WebViewCompat.addWebMessageListener(web, "DailyUsApp", Site.ORIGINS, new Bridge(c, (result) -> {
        if ("signed-out".equals(result)) WidgetStore.clear(c); // signed out: no photos left on the home screen
        h.post(finish);
      }));
    }
    web.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return true; } // it never goes anywhere else
      @Override public android.webkit.WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return CodeLock.check(r); } // the code lock and the connection lock
    });
    h.postDelayed(finish, TIMEOUT_MS);
    done.addCancellationListener(() -> h.post(finish), (r) -> h.post(r));
    web.loadUrl(Site.WIDGET_PAGE);
  }

  /** Before Android 12, a quick job shows a quiet notice while it runs. */
  @NonNull @Override public ListenableFuture<ForegroundInfo> getForegroundInfoAsync() {
    Notification n = new Notification.Builder(getApplicationContext(), "widget")
        .setSmallIcon(R.drawable.ic_stat).setContentTitle(getApplicationContext().getString(R.string.channel_widget)).build();
    return CallbackToFutureAdapter.getFuture((d) -> {
      d.set(new ForegroundInfo(7, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC));
      return "foreground";
    });
  }
}
