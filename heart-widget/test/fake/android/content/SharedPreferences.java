package android.content;
public interface SharedPreferences { boolean contains(String k); String getString(String k, String d); long getLong(String k, long d); Editor edit(); interface Editor { Editor putString(String k, String v); Editor putLong(String k, long v); Editor remove(String k); Editor clear(); boolean commit(); } }
