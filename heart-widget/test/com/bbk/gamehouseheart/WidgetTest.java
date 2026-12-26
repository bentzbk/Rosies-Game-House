package com.bbk.gamehouseheart;

import android.app.job.JobParameters;
import android.appwidget.AppWidgetManager;
import android.content.Context;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpHandler;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

/** The widget's own code against a pretend server and a pretend phone (test/fake). It shows what the app does, not that Android draws it. */
public class WidgetTest {
    static int passed;
    static void ok(boolean v, String what) { if (!v) { System.err.println("FAILED: " + what + " | shown: " + say() + " | asked: " + asked); System.exit(1); } passed++; }
    static final List<String> asked = new CopyOnWriteArrayList<>();
    static volatile int status = 200; static volatile String body; static volatile boolean loseAnswer;
    static final String GOOD = "{\"me\":\"Ben\",\"to\":\"Shay\",\"on\":true,\"told\":true,\"last\":{\"first\":\"Shay\",\"at\":1},\"waiting\":0}";
    static CharSequence say() { return AppWidgetManager.shown == null ? "" : (CharSequence) AppWidgetManager.shown.set.get(R.id.say); }
    static int picture() { return (Integer) AppWidgetManager.shown.set.get(R.id.heart); }
    static void until(String text) throws Exception { for (int i = 0; i < 100 && !say().toString().startsWith(text); i++) Thread.sleep(20); ok(say().toString().startsWith(text), "the widget says " + text); }
    static void tap(Context c) { ok(AppWidgetManager.shown.tap.to == TapReceiver.class, "a tap sends"); new TapReceiver().onReceive(c, null); }
    static void later(Context c) { c.kept.put("tapped", 0L); }
    static int hearts() { int n = 0; for (String a : asked) if (a.contains("\"id\"")) n++; return n; }

    public static void main(String[] a) throws Exception {
        HttpServer web = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        web.createContext("/", new HttpHandler() { @Override public void handle(HttpExchange x) throws java.io.IOException {
            java.io.ByteArrayOutputStream b = new java.io.ByteArrayOutputStream(); int k; while ((k = x.getRequestBody().read()) >= 0) b.write(k);
            asked.add(x.getRequestURI().getPath() + " " + x.getRequestHeaders().getFirst("Authorization") + " " + b);
            if (loseAnswer) { x.close(); return; }
            byte[] r = body.getBytes("UTF-8"); x.sendResponseHeaders(status, r.length); x.getResponseBody().write(r); x.close();
        } });
        web.setExecutor(java.util.concurrent.Executors.newCachedThreadPool()); web.start();
        String real = "http://127.0.0.1:" + web.getAddress().getPort() + "/"; Hearts.server = real;
        Context c = new Context();

        // ---- before it is linked
        HeartWidget.draw(c); ok(say().equals("Tap to link") && AppWidgetManager.shown.tap.to == MainActivity.class, "a new widget opens the app");
        new TapReceiver().onReceive(c, null); Thread.sleep(50); ok(asked.isEmpty() && !Hearts.store(c).contains("heart"), "and sends nothing");
        String page = Hearts.linkPage(c), secret = Hearts.store(c).getString("secret", "");
        ok(page.equals("https://home-dashboard-bs.web.app/heart/?widget=" + Hearts.sha(secret)) && !page.contains(secret) && secret.length() == 64, "the page gets a fingerprint, not the secret");
        status = 400; body = "{\"error\":\"That link ran out. Tap Link again.\"}"; ok(Hearts.link(c, "x").contains("ran out") && !Hearts.linked(c), "a refused code links nothing");
        status = 200; body = "{\"key\":\"K1\"}"; ok(Hearts.link(c, "CODE") == null && Hearts.linked(c) && !Hearts.store(c).contains("secret"), "linked, and the secret is gone");
        ok(asked.get(1).contains("widget/link") && asked.get(1).contains("\"code\":\"CODE\"") && asked.get(1).contains(secret), "the code goes with the secret"); asked.clear();
        body = GOOD.replace("\"told\":true", "\"told\":false"); new HeartWidget().onUpdate(c, null, null); until("Send Shay a heart"); ok(asked.size() == 1 && hearts() == 0 && asked.get(0).contains("Bearer K1"), "drawing it sends no heart");
        ok(AppWidgetManager.shown.set.get(R.id.from).equals("From Shay Dec 1"), "it shows the last heart that came"); asked.clear();

        // ---- a tap
        body = GOOD; tap(c); until("Sent 12:34"); ok(hearts() == 1 && !Hearts.store(c).contains("heart") && picture() == R.drawable.heart_sent, "one tap, one heart, with a tick");
        tap(c); tap(c); Thread.sleep(80); ok(hearts() == 1, "more taps right after it send nothing");
        Thread.sleep(5200); ok(picture() == R.drawable.heart, "the tick goes away");
        SendJob job = new SendJob(); job.kept.putAll(c.kept); ok(!job.onStartJob(new JobParameters()), "nothing is left for later"); asked.clear();

        // ---- the answer gets lost, then there is no connection, then there is
        later(c); loseAnswer = true; tap(c); until("Waiting for signal"); String heart = Hearts.store(c).getString("heart", ""); ok(heart.length() == 24 && c.jobs.waiting == 1 && picture() == R.drawable.heart_wait, "the heart waits, and Android is asked to try later");
        later(c); tap(c); until("Waiting for signal"); Thread.sleep(150); ok(heart.equals(Hearts.store(c).getString("heart", "")), "another tap adds no second heart");
        for (String s : asked) ok(s.contains(heart), "it is the same heart every time");
        Hearts.server = "http://127.0.0.1:1/"; ok(!Hearts.go(c) && Hearts.store(c).contains("heart"), "still there with no connection at all");
        Hearts.server = real; loseAnswer = false; status = 200; body = "<html>Log in to the hotel Wi-Fi</html>"; ok(!Hearts.go(c) && Hearts.store(c).contains("heart"), "a Wi-Fi sign-in page isn't taken for an answer");
        status = 500; body = "{}"; ok(!Hearts.go(c) && Hearts.store(c).contains("heart"), "nor is a server in trouble");
        status = 200; body = GOOD; asked.clear(); job = new SendJob(); job.kept.putAll(c.kept); ok(job.onStartJob(new JobParameters()), "Android calls back"); until("Sent"); for (int i = 0; i < 50 && job.again == null; i++) Thread.sleep(20);
        ok(hearts() == 1 && asked.get(0).contains(heart) && Boolean.FALSE.equals(job.again) && !job.kept.containsKey("heart"), "then it goes, once, by itself"); c.kept.clear(); c.kept.putAll(job.kept); asked.clear();

        // ---- other answers
        later(c); body = "{\"me\":\"Ben\",\"to\":\"Shay\",\"on\":false,\"told\":false,\"last\":null,\"waiting\":0}"; tap(c); until("Saved. Shay's alerts are off");
        later(c); body = GOOD.replace("\"told\":true", "\"told\":false"); tap(c); until("Saved in the app");
        later(c); body = GOOD.replace("\"told\":true", "\"told\":false,\"say\":\"New words\""); tap(c); until("New words");
        later(c); status = 429; body = "{\"error\":\"That's 200 hearts in a day.\"}"; tap(c); until("Didn't go"); ok(!Hearts.store(c).contains("heart"), "a refused heart isn't tried again");
        later(c); status = 401; body = "{\"error\":\"x\"}"; tap(c); until("Tap to link"); ok(!Hearts.linked(c) && c.kept.isEmpty(), "a cancelled widget forgets its key");
        System.out.println(passed + " widget checks passed"); System.exit(0);
    }
}
