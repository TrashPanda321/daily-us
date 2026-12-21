// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
package app.dailyus.android;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;

/** The wide widget: both of today's photos and the weather line. */
public class UsWidget extends AppWidgetProvider {
  @Override public void onUpdate(Context c, AppWidgetManager wm, int[] ids) {
    for (int id : ids) wm.updateAppWidget(id, WidgetStore.views(c, true));
    WidgetRefresh.soon(c, false); // every half hour or so, and when it's first added
  }
}
