// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
package app.dailyus.android;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;

/** The wide widget: both of today's photos and the weather line. */
public class UsWidget extends AppWidgetProvider {
  @Override public void onUpdate(Context c, AppWidgetManager wm, int[] ids) {
    for (int id : ids) wm.updateAppWidget(id, WidgetStore.views(c, wm.getAppWidgetOptions(id)));
    WidgetRefresh.soon(c, false); // every half hour or so, and when it's first added
    WidgetStore.noteStale(c);
  }

  /** Resized: the live clock is placed again for the new size. */
  @Override public void onAppWidgetOptionsChanged(Context c, AppWidgetManager wm, int id, android.os.Bundle o) {
    wm.updateAppWidget(id, WidgetStore.views(c, o));
  }

  @Override public void onReceive(Context c, Intent i) {
    if (WidgetStore.FLIP.equals(i.getAction())) { WidgetStore.flip(c); return; } // the weather side: forecast, or back
    super.onReceive(c, i);
  }
}
