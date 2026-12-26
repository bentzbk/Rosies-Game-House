package android.content;
public abstract class BroadcastReceiver { public abstract void onReceive(Context c, Intent i); public PendingResult goAsync() { return null; } public static class PendingResult { public void finish() { } } }
