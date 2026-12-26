package android.appwidget;
import android.widget.RemoteViews; public class AppWidgetManager { public static volatile RemoteViews shown; public static AppWidgetManager getInstance(android.content.Context c) { return new AppWidgetManager(); } public void updateAppWidget(android.content.ComponentName n, RemoteViews v) { shown = v; } }
