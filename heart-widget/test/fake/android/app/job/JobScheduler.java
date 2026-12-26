package android.app.job;
public class JobScheduler { public volatile int waiting; public int schedule(JobInfo j) { waiting = 1; return 1; } }
