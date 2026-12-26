package com.bbk.gamehouseheart;

import android.app.job.JobParameters;
import android.app.job.JobService;

/** Sends a heart that waited for a connection. */
public class SendJob extends JobService {
    @Override public boolean onStartJob(final JobParameters p) {
        if (!Hearts.store(this).contains("heart")) return false;
        new Thread() { @Override public void run() {
            boolean done = Hearts.go(SendJob.this);
            HeartWidget.draw(SendJob.this);
            jobFinished(p, !done);
        } }.start();
        return true;
    }
    @Override public boolean onStopJob(JobParameters p) { return Hearts.store(this).contains("heart"); }
}
