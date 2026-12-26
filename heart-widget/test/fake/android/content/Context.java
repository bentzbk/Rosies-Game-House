package android.content;
import java.util.*;
/** A phone's private storage and its scheduler, for one app. */
public class Context { public static final int MODE_PRIVATE = 0; public static final String JOB_SCHEDULER_SERVICE = "jobscheduler";
  public final Map<String, Object> kept = Collections.synchronizedMap(new HashMap<String, Object>()); public final android.app.job.JobScheduler jobs = new android.app.job.JobScheduler();
  public String getPackageName() { return "com.bbk.gamehouseheart"; } public Object getSystemService(String s) { return jobs; }
  public SharedPreferences getSharedPreferences(String n, int m) { return new SharedPreferences() {
    public boolean contains(String k) { return kept.containsKey(k); } public String getString(String k, String d) { return kept.containsKey(k) ? (String) kept.get(k) : d; } public long getLong(String k, long d) { return kept.containsKey(k) ? (Long) kept.get(k) : d; }
    public Editor edit() { final Map<String, Object> to = new HashMap<>(); final boolean[] wipe = { false }; return new Editor() {
      public Editor putString(String k, String v) { to.put(k, v); return this; } public Editor putLong(String k, long v) { to.put(k, v); return this; } public Editor remove(String k) { to.put(k, null); return this; } public Editor clear() { wipe[0] = true; return this; }
      public boolean commit() { if (wipe[0]) kept.clear(); for (Map.Entry<String, Object> e : to.entrySet()) if (e.getValue() == null) kept.remove(e.getKey()); else kept.put(e.getKey(), e.getValue()); return true; } }; } }; } }
