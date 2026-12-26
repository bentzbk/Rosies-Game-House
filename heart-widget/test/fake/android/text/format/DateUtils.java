package android.text.format;
public class DateUtils { public static final int FORMAT_SHOW_TIME = 1, FORMAT_SHOW_DATE = 16, FORMAT_ABBREV_MONTH = 65536, FORMAT_NO_YEAR = 8; public static boolean isToday(long t) { return System.currentTimeMillis() - t < 43200000L; } public static String formatDateTime(android.content.Context c, long t, int f) { return (f & 1) == 1 ? "12:34" : "Dec 1"; } }
