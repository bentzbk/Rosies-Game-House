package android.app.job;
public class JobInfo { public static final int NETWORK_TYPE_ANY = 1, BACKOFF_POLICY_EXPONENTIAL = 1; public static class Builder { public Builder(int i, android.content.ComponentName n) { } public Builder setRequiredNetworkType(int t) { return this; } public Builder setBackoffCriteria(long m, int p) { return this; } public JobInfo build() { return new JobInfo(); } } }
