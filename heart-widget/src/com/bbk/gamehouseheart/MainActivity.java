package com.bbk.gamehouseheart;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.app.PendingIntent;
import android.content.ComponentName;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

/** The app's one screen: link the widget to a person, put it on the home screen, or unlink it. */
public class MainActivity extends Activity {
    private LinearLayout page;
    private String note = "";
    private boolean busy;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.setGravity(Gravity.CENTER);
        int p = dp(28);
        page.setPadding(p, dp(48), p, dp(48));
        ScrollView s = new ScrollView(this);
        s.setFillViewport(true);
        s.setBackgroundColor(Color.parseColor("#1c1a30"));
        s.addView(page);
        setContentView(s);
        // after a turn of the phone the same intent comes again, and its code is used up
        if (b == null) take(getIntent());
        draw();
    }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); take(i); draw(); }
    @Override protected void onResume() { super.onResume(); draw(); }

    /** Coming back from the heart page with a code. */
    private void take(Intent i) {
        Uri u = i == null ? null : i.getData();
        if (u == null || !"gamehouseheart".equals(u.getScheme()) || busy) return;
        final String code = u.getQueryParameter("code");
        busy = true; note = "Linking\u2026";
        new Thread() { @Override public void run() {
            final String wrong = Hearts.link(MainActivity.this, code);
            if (wrong == null) Hearts.go(MainActivity.this);
            HeartWidget.draw(MainActivity.this);
            runOnUiThread(new Runnable() { @Override public void run() { busy = false; note = wrong == null ? "" : wrong; draw(); } });
        } }.start();
    }

    private void draw() {
        page.removeAllViews();
        ImageView h = new ImageView(this);
        h.setImageResource(R.drawable.heart);
        page.addView(h, new LinearLayout.LayoutParams(dp(130), dp(130)));
        if (Hearts.linked(this)) {
            String me = Hearts.store(this).getString("me", ""), to = Hearts.store(this).getString("to", "");
            text(me.isEmpty() ? "Linked" : "Linked as " + me, 24, "#faf6e6");
            text("Each tap on the widget sends " + (to.isEmpty() ? "the other one" : to) + " a heart. With no signal, one heart waits and goes out by itself.", 16, "#c9c5e0");
            button("Put it on the home screen", new View.OnClickListener() { @Override public void onClick(View v) { pin(); } });
            button("Unlink this phone", new View.OnClickListener() { @Override public void onClick(View v) { unlink(); } });
        } else {
            text("Heart widget", 24, "#faf6e6");
            text("Link it once with the Game House. Your heart page opens, you tap Link, and you're back here.", 16, "#c9c5e0");
            button("Link with the Game House", new View.OnClickListener() { @Override public void onClick(View v) { link(); } });
        }
        if (!note.isEmpty()) text(note, 16, "#f0c040");
    }

    private void link() {
        try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(Hearts.linkPage(this)))); }
        catch (Exception e) { note = "No browser could open the heart page."; draw(); }
    }
    /** Android 8 and later can offer to place it. Not every home screen does, so the way by hand is said as well. */
    private void pin() {
        note = "If nothing shows up, hold an empty spot on your home screen, tap Widgets and pick Game House heart.";
        try {
            AppWidgetManager m = AppWidgetManager.getInstance(this);
            AppWidgetManager.class.getMethod("requestPinAppWidget", ComponentName.class, Bundle.class, PendingIntent.class).invoke(m, new ComponentName(this, HeartWidget.class), null, null);
        } catch (Exception e) { /* by hand, then */ }
        draw();
    }
    private void unlink() {
        if (busy) return;
        busy = true; note = "Unlinking\u2026"; draw();
        new Thread() { @Override public void run() {
            Hearts.unlink(MainActivity.this);
            HeartWidget.draw(MainActivity.this);
            runOnUiThread(new Runnable() { @Override public void run() { busy = false; note = ""; draw(); } });
        } }.start();
    }

    private void text(String s, int size, String color) {
        TextView t = new TextView(this);
        t.setText(s); t.setTextSize(size); t.setTextColor(Color.parseColor(color)); t.setGravity(Gravity.CENTER);
        t.setPadding(0, dp(10), 0, dp(6));
        page.addView(t);
    }
    private void button(String s, View.OnClickListener f) {
        Button b = new Button(this);
        b.setText(s); b.setAllCaps(false); b.setTextSize(16); b.setOnClickListener(f); b.setEnabled(!busy);
        page.addView(b, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(56)));
    }
    private int dp(int n) { return Math.round(n * getResources().getDisplayMetrics().density); }
}
