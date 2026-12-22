// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
package app.dailyus.android;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.os.Bundle;
import android.view.Gravity;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

/**
 * The widget's game screen: Tic-tac-toe and Four in a row (game.html) in a card over the home screen. It doesn't open
 * the app, so the app's lock stays as it was, and game.html shows nothing but the two games. Its back arrow, the back
 * gesture or a tap outside the card closes it, back to the home screen. Same code lock and connection lock as the app.
 */
public class GameActivity extends Activity {
  private WebView web;

  @SuppressLint("SetJavaScriptEnabled")
  @Override protected void onCreate(Bundle saved) {
    super.onCreate(saved);
    Site.lockServiceWorkers();
    FrameLayout root = new FrameLayout(this);
    root.setOnClickListener((v) -> finish()); // a tap on the dimmed home screen around it
    web = new WebView(this);
    MainActivity.setUp(web.getSettings());
    web.getSettings().setGeolocationEnabled(false);
    web.setBackgroundColor(Color.TRANSPARENT); // the page draws its own card
    web.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { finish(); return true; } // the back arrow, or anything else: home
      @Override public void onPageStarted(WebView v, String url, Bitmap icon) { if (!Site.GAME_PAGE.equals(url)) finish(); }
      @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return CodeLock.check(r); } // the code lock and the connection lock
    });
    float dp = getResources().getDisplayMetrics().density;
    int w = Math.min(getResources().getDisplayMetrics().widthPixels - Math.round(24 * dp), Math.round(460 * dp));
    int h = Math.min(Math.round(getResources().getDisplayMetrics().heightPixels * 0.82f), Math.round(640 * dp));
    root.addView(web, new FrameLayout.LayoutParams(w, h, Gravity.CENTER));
    setContentView(root);
    web.loadUrl(Site.GAME_PAGE);
  }

  @Override protected void onDestroy() {
    if (web != null) { web.stopLoading(); web.destroy(); web = null; }
    WidgetRefresh.soon(this, true); // the widget's games side shows the new state of the game
    super.onDestroy();
  }
}
