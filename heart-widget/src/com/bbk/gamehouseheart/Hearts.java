package com.bbk.gamehouseheart;

import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.text.format.DateUtils;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.security.SecureRandom;
import org.json.JSONObject;

/**
 * What the widget knows and does. It holds one key, which can send hearts as one person and nothing else, in this app's private storage.
 * A heart is written down before it is sent and crossed out once the server has it. The server knows each heart by its number,
 * so asking twice after a bad connection never sends two.
 */
final class Hearts {
    static final String PAGE = "https://home-dashboard-bs.web.app/heart/";
    /** Tests point this at a pretend server. */
    static String server = "https://rosies-game-house-play.ben-baichmankass.workers.dev/api/";
    static final long PAUSE = 5000;
    private static final int JOB = 1;
    /** One request at a time, so a tap and Android's own retry don't trip over each other. */
    private static final Object LINE = new Object();

    static final String GOING = "going", SENT = "sent", WAITING = "waiting", KEPT = "kept", REFUSED = "refused";

    static SharedPreferences store(Context c) { return c.getSharedPreferences("heart", Context.MODE_PRIVATE); }
    static boolean linked(Context c) { return store(c).contains("key"); }

    // ---------------------------------------------------------------- a tap

    /** Writes a heart down. False when nothing new should go: the last one has just gone, or one is still waiting. */
    static synchronized boolean tap(Context c, long now) {
        SharedPreferences s = store(c);
        if (!linked(c)) return false;
        if (s.contains("heart")) return true; // the one that waits is tried again, no second one
        long since = now - s.getLong("tapped", 0);
        if (since >= 0 && since < PAUSE) return false;
        s.edit().putString("heart", hex(random(12))).putLong("tapped", now).putString("state", GOING).commit();
        return true;
    }

    /** Sends the heart that waits, or only looks what came. False when it has to be tried again later. */
    static boolean go(Context c) {
        synchronized (LINE) {
            SharedPreferences s = store(c);
            String key = s.getString("key", null), heart = s.getString("heart", null);
            if (key == null) return true;
            Reply r;
            try {
                JSONObject ask = new JSONObject();
                if (heart != null) ask.put("id", heart);
                r = post("widget", key, ask);
            } catch (Exception e) { r = null; }
            SharedPreferences.Editor to = s.edit();
            if (r != null && r.status == 401) { forget(c); return true; } // cancelled on the heart page
            if (r == null || r.status >= 500 || r.body == null) {
                if (heart == null) return true;
                to.putString("state", WAITING).commit();
                return false;
            }
            if (r.status != 200) {
                if (heart != null) to.remove("heart").putString("state", REFUSED).putLong("done", System.currentTimeMillis()).putString("why", r.body.optString("error")).commit();
                return true;
            }
            to.putString("me", r.body.optString("me")).putString("to", r.body.optString("to"));
            JSONObject last = r.body.optJSONObject("last");
            if (last != null) to.putString("from", last.optString("first")).putLong("came", last.optLong("at"));
            if (heart != null) to.remove("heart").putString("state", r.body.optBoolean("told") ? SENT : KEPT).putLong("done", System.currentTimeMillis())
                // the server may send its own words, so they can change without a new app
                .putString("why", r.body.optString("say", r.body.optBoolean("on") ? "" : "alerts off"));
            to.commit();
            return true;
        }
    }

    /** Android calls SendJob as soon as there is a connection, also with the phone locked. */
    static void later(Context c) {
        JobInfo.Builder b = new JobInfo.Builder(JOB, new ComponentName(c, SendJob.class)).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
            .setBackoffCriteria(30_000, JobInfo.BACKOFF_POLICY_EXPONENTIAL);
        ((JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE)).schedule(b.build());
    }

    // ---------------------------------------------------------------- what the widget says

    static String say(Context c) {
        SharedPreferences s = store(c);
        if (!linked(c)) return "Tap to link";
        String to = s.getString("to", ""), them = to.isEmpty() ? "them" : to, state = s.getString("state", ""), why = s.getString("why", "");
        if (s.contains("heart")) return WAITING.equals(state) ? "Waiting for signal" : "Sending\u2026";
        String at = when(c, s.getLong("done", 0));
        if (SENT.equals(state)) return "Sent " + at;
        if (KEPT.equals(state)) return "alerts off".equals(why) ? "Saved. " + (to.isEmpty() ? "Their" : to + "'s") + " alerts are off" : why.isEmpty() ? "Saved in the app" : why;
        if (REFUSED.equals(state)) return "Didn't go " + at;
        return "Send " + them + " a heart";
    }
    static String from(Context c) {
        SharedPreferences s = store(c);
        return linked(c) && s.contains("came") ? "From " + s.getString("from", "") + " " + when(c, s.getLong("came", 0)) : "";
    }
    static int picture(Context c, long now) {
        SharedPreferences s = store(c);
        if (!linked(c)) return R.drawable.heart_wait;
        if (s.contains("heart")) return WAITING.equals(s.getString("state", "")) ? R.drawable.heart_wait : R.drawable.heart_going;
        return SENT.equals(s.getString("state", "")) && now - s.getLong("done", 0) < PAUSE ? R.drawable.heart_sent : R.drawable.heart;
    }
    /** 20:41 today, Dec 26 on any other day. */
    static String when(Context c, long at) {
        return DateUtils.formatDateTime(c, at, DateUtils.isToday(at) ? DateUtils.FORMAT_SHOW_TIME : DateUtils.FORMAT_SHOW_DATE | DateUtils.FORMAT_ABBREV_MONTH | DateUtils.FORMAT_NO_YEAR);
    }

    // ---------------------------------------------------------------- linking

    /** The page to open. Only this app has the secret behind the fingerprint in the address, so only this app can use the code that comes back. */
    static String linkPage(Context c) throws Exception {
        String secret = hex(random(32));
        store(c).edit().putString("secret", secret).commit();
        return PAGE + "?widget=" + sha(secret);
    }
    /** Null when it worked, otherwise what to tell the person. */
    static String link(Context c, String code) {
        synchronized (LINE) {
            String secret = store(c).getString("secret", null);
            if (secret == null || code == null) return "That link ran out. Tap Link again.";
            try {
                Reply r = post("widget/link", null, new JSONObject().put("code", code).put("proof", secret));
                String key = r.body == null ? "" : r.body.optString("key");
                if (r.status != 200 || key.isEmpty()) return r.body == null || r.body.optString("error").isEmpty() ? "The server didn't answer. Try again." : r.body.optString("error");
                store(c).edit().clear().putString("key", key).commit();
                return null;
            } catch (Exception e) { return "No connection. Try again."; }
        }
    }
    static void forget(Context c) { store(c).edit().clear().commit(); }
    static void unlink(Context c) {
        synchronized (LINE) {
            try { post("widget", store(c).getString("key", ""), new JSONObject().put("off", true)); } catch (Exception e) { /* the heart page can cancel it too */ }
            forget(c);
        }
    }

    // ---------------------------------------------------------------- the server

    private static final class Reply { int status; JSONObject body; }
    private static Reply post(String path, String key, JSONObject body) throws Exception {
        HttpURLConnection h = (HttpURLConnection) new URL(server + path).openConnection();
        try {
            h.setConnectTimeout(6000); h.setReadTimeout(8000); h.setInstanceFollowRedirects(false); h.setUseCaches(false);
            h.setRequestMethod("POST"); h.setDoOutput(true); h.setRequestProperty("Content-Type", "application/json");
            if (key != null) h.setRequestProperty("Authorization", "Bearer " + key);
            OutputStream out = h.getOutputStream();
            out.write(body.toString().getBytes("UTF-8")); out.close();
            Reply r = new Reply();
            r.status = h.getResponseCode();
            InputStream in = r.status >= 400 ? h.getErrorStream() : h.getInputStream();
            ByteArrayOutputStream all = new ByteArrayOutputStream();
            byte[] b = new byte[4096];
            for (int n; in != null && all.size() < 100_000 && (n = in.read(b)) > 0; ) all.write(b, 0, n);
            try { r.body = new JSONObject(all.toString("UTF-8")); } catch (Exception e) { r.body = null; }
            return r;
        } finally { h.disconnect(); }
    }
    private static byte[] random(int n) { byte[] b = new byte[n]; new SecureRandom().nextBytes(b); return b; }
    private static String hex(byte[] b) { StringBuilder s = new StringBuilder(); for (byte x : b) s.append(String.format("%02x", x & 255)); return s.toString(); }
    static String sha(String s) throws Exception { return hex(MessageDigest.getInstance("SHA-256").digest(s.getBytes("UTF-8"))); }
}
