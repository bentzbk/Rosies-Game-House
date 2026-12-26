package com.bbk.gamehouseheart;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.view.View;
import android.widget.RemoteViews;

/** The heart on the home screen. */
public class HeartWidget extends AppWidgetProvider {
    /** When it is added, after a restart, and once an hour: draws it and looks what came. */
    @Override public void onUpdate(final Context c, AppWidgetManager m, int[] ids) {
        draw(c);
        if (!Hearts.linked(c)) return;
        final BroadcastReceiver.PendingResult r = goAsync();
        new Thread() { @Override public void run() {
            try { if (!Hearts.go(c)) Hearts.later(c); draw(c); } finally { if (r != null) r.finish(); }
        } }.start();
    }

    static void draw(Context c) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
        String say = Hearts.say(c), from = Hearts.from(c);
        v.setImageViewResource(R.id.heart, Hearts.picture(c, System.currentTimeMillis()));
        v.setTextViewText(R.id.say, say);
        v.setTextViewText(R.id.from, from);
        v.setViewVisibility(R.id.from, from.isEmpty() ? View.GONE : View.VISIBLE);
        v.setContentDescription(R.id.heart, "Send a heart. " + say);
        v.setOnClickPendingIntent(R.id.card, Hearts.linked(c)
            ? PendingIntent.getBroadcast(c, 0, new Intent(c, TapReceiver.class), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE)
            : PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        AppWidgetManager.getInstance(c).updateAppWidget(new ComponentName(c, HeartWidget.class), v);
    }
}
