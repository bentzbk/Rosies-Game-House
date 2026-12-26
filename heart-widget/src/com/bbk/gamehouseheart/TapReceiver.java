package com.bbk.gamehouseheart;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** One tap on the widget: write the heart down, send it, show how it went. */
public class TapReceiver extends BroadcastReceiver {
    @Override public void onReceive(final Context c, Intent i) {
        if (!Hearts.tap(c, System.currentTimeMillis())) return;
        HeartWidget.draw(c);
        // set before trying, so the heart still goes if Android stops the app halfway
        Hearts.later(c);
        final PendingResult r = goAsync();
        new Thread() { @Override public void run() {
            try {
                Hearts.go(c);
                HeartWidget.draw(c);
                // the tick stays for a moment, then the plain heart is back
                if (!Hearts.store(c).contains("heart")) { try { Thread.sleep(Hearts.PAUSE); } catch (InterruptedException e) { /* draw now */ } HeartWidget.draw(c); }
            } finally { if (r != null) r.finish(); }
        } }.start();
    }
}
