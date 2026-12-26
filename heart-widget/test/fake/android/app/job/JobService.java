package android.app.job;
public abstract class JobService extends android.content.Context { public volatile Boolean again; public abstract boolean onStartJob(JobParameters p); public abstract boolean onStopJob(JobParameters p); public void jobFinished(JobParameters p, boolean more) { again = more; } }
