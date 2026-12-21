package com.tabletcalendar.app;

import android.Manifest;
import android.content.ContentUris;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.provider.CalendarContract;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.TimeZone;

/** Read-only access to the device's calendars (Google accounts sync into these), plus the app's own events. */
final class Cal {
    private Cal() {}

    static final String PREFS = "widget";

    static boolean allowed(Context c) {
        return c.checkSelfPermission(Manifest.permission.READ_CALENDAR) == PackageManager.PERMISSION_GRANTED;
    }

    /** [{id, name, account, color:'#rrggbb', visible}] */
    static JSONArray calendars(Context c) {
        JSONArray out = new JSONArray();
        if (!allowed(c)) return out;
        String[] proj = {
            CalendarContract.Calendars._ID,
            CalendarContract.Calendars.CALENDAR_DISPLAY_NAME,
            CalendarContract.Calendars.ACCOUNT_NAME,
            CalendarContract.Calendars.CALENDAR_COLOR,
            CalendarContract.Calendars.VISIBLE
        };
        Cursor cur = null;
        try {
            cur = c.getContentResolver().query(CalendarContract.Calendars.CONTENT_URI, proj, null, null,
                CalendarContract.Calendars.ACCOUNT_NAME + " ASC");
            while (cur != null && cur.moveToNext()) {
                JSONObject o = new JSONObject();
                o.put("id", String.valueOf(cur.getLong(0)));
                o.put("name", cur.getString(1) == null ? "" : cur.getString(1));
                o.put("account", cur.getString(2) == null ? "" : cur.getString(2));
                o.put("color", hex(cur.getInt(3)));
                o.put("visible", cur.getInt(4) != 0);
                out.put(o);
            }
        } catch (Exception e) {
            // no calendar provider or no access: nothing to show
        } finally {
            if (cur != null) cur.close();
        }
        return out;
    }

    /** Event instances (recurrences expanded) overlapping [from, to), as epoch ms. */
    static JSONArray instances(Context c, long from, long to) {
        JSONArray out = new JSONArray();
        if (!allowed(c)) return out;
        Uri.Builder b = CalendarContract.Instances.CONTENT_URI.buildUpon();
        ContentUris.appendId(b, from);
        ContentUris.appendId(b, to);
        String[] proj = {
            CalendarContract.Instances.EVENT_ID,
            CalendarContract.Instances.BEGIN,
            CalendarContract.Instances.END,
            CalendarContract.Instances.ALL_DAY,
            CalendarContract.Instances.TITLE,
            CalendarContract.Instances.EVENT_LOCATION,
            CalendarContract.Instances.DESCRIPTION,
            CalendarContract.Instances.CALENDAR_ID,
            CalendarContract.Instances.DISPLAY_COLOR,
            CalendarContract.Instances.SELF_ATTENDEE_STATUS
        };
        // skip cancelled events and invitations the owner declined
        String sel = "(" + CalendarContract.Instances.STATUS + " IS NULL OR " + CalendarContract.Instances.STATUS + " != "
            + CalendarContract.Events.STATUS_CANCELED + ") AND " + CalendarContract.Instances.SELF_ATTENDEE_STATUS + " != "
            + CalendarContract.Attendees.ATTENDEE_STATUS_DECLINED;
        Cursor cur = null;
        try {
            cur = c.getContentResolver().query(b.build(), proj, sel, null, CalendarContract.Instances.BEGIN + " ASC");
            while (cur != null && cur.moveToNext()) {
                JSONObject o = new JSONObject();
                o.put("id", String.valueOf(cur.getLong(0)));
                o.put("begin", cur.getLong(1));
                o.put("end", cur.getLong(2));
                o.put("allDay", cur.getInt(3) != 0);
                o.put("title", cur.getString(4) == null ? "" : cur.getString(4));
                o.put("location", cur.getString(5) == null ? "" : cur.getString(5));
                String d = cur.getString(6);
                o.put("description", d == null ? "" : (d.length() > 2000 ? d.substring(0, 2000) : d));
                o.put("calendarId", String.valueOf(cur.getLong(7)));
                o.put("color", hex(cur.getInt(8)));
                out.put(o);
            }
        } catch (Exception e) {
            // nothing to show
        } finally {
            if (cur != null) cur.close();
        }
        return out;
    }

    static String hex(int argb) {
        return String.format(Locale.US, "#%06x", argb & 0xffffff);
    }

    /* ---------- items for the widget ---------- */

    static final class Item {
        String day;        // yyyy-MM-dd
        int start = -1;    // minutes from midnight, -1 for all day
        int end = -1;
        boolean allDay;
        String title;
        int color;
    }

    static String key(Calendar k) {
        return String.format(Locale.US, "%04d-%02d-%02d", k.get(Calendar.YEAR), k.get(Calendar.MONTH) + 1, k.get(Calendar.DAY_OF_MONTH));
    }

    static int parseColor(String s, int fallback) {
        try { return 0xff000000 | Integer.parseInt(s.replace("#", ""), 16); } catch (Exception e) { return fallback; }
    }

    /** Every day an item covers between [fromKey, toKey]: device instances plus the app's own events (sent by the page). */
    static List<Item> items(Context c, Calendar from, int days) {
        List<Item> out = new ArrayList<Item>();
        String fromKey = key(from);
        Calendar endCal = (Calendar) from.clone();
        endCal.add(Calendar.DAY_OF_MONTH, days);
        String toKey = key(endCal);

        // device calendars, only those visible in the calendar app
        if (allowed(c)) {
            JSONArray cals = calendars(c);
            java.util.HashSet<String> visible = new java.util.HashSet<String>();
            SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            String hidden = "," + p.getString("hiddenCals", "") + ",";
            for (int i = 0; i < cals.length(); i++) {
                JSONObject o = cals.optJSONObject(i);
                if (o != null && o.optBoolean("visible") && !hidden.contains("," + o.optString("id") + ",")) visible.add(o.optString("id"));
            }
            boolean deviceOn = p.getBoolean("deviceOn", true);
            JSONArray inst = deviceOn ? instances(c, from.getTimeInMillis() - 86400000L, endCal.getTimeInMillis() + 86400000L) : new JSONArray();
            TimeZone utc = TimeZone.getTimeZone("UTC");
            for (int i = 0; i < inst.length(); i++) {
                JSONObject o = inst.optJSONObject(i);
                if (o == null || !visible.contains(o.optString("calendarId"))) continue;
                boolean allDay = o.optBoolean("allDay");
                long begin = o.optLong("begin"), end = o.optLong("end");
                Calendar s = Calendar.getInstance(allDay ? utc : TimeZone.getDefault());
                s.setTimeInMillis(begin);
                Calendar e = Calendar.getInstance(allDay ? utc : TimeZone.getDefault());
                e.setTimeInMillis(Math.max(begin, end - 1));
                Calendar day = Calendar.getInstance();
                day.clear();
                day.set(s.get(Calendar.YEAR), s.get(Calendar.MONTH), s.get(Calendar.DAY_OF_MONTH));
                String last = String.format(Locale.US, "%04d-%02d-%02d", e.get(Calendar.YEAR), e.get(Calendar.MONTH) + 1, e.get(Calendar.DAY_OF_MONTH));
                for (int guard = 0; guard < 400; guard++) {
                    String k = key(day);
                    if (k.compareTo(last) > 0 || k.compareTo(toKey) > 0) break;
                    if (k.compareTo(fromKey) >= 0) {
                        Item it = new Item();
                        it.day = k;
                        it.allDay = allDay || guard > 0;
                        if (!it.allDay) {
                            it.start = s.get(Calendar.HOUR_OF_DAY) * 60 + s.get(Calendar.MINUTE);
                            if (k.equals(last)) it.end = e.get(Calendar.HOUR_OF_DAY) * 60 + e.get(Calendar.MINUTE) + 1;
                        }
                        it.title = o.optString("title");
                        it.color = parseColor(o.optString("color"), 0xff3b6cf6);
                        out.add(it);
                    }
                    day.add(Calendar.DAY_OF_MONTH, 1);
                }
            }
        }

        // the app's own events, already expanded by the page: [{d, s, e, a, t, c}]
        try {
            JSONArray local = new JSONArray(c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("local", "[]"));
            for (int i = 0; i < local.length(); i++) {
                JSONObject o = local.optJSONObject(i);
                if (o == null) continue;
                String d = o.optString("d");
                if (d.compareTo(fromKey) < 0 || d.compareTo(toKey) > 0) continue;
                Item it = new Item();
                it.day = d;
                it.allDay = o.optInt("a") == 1;
                if (!it.allDay) {
                    it.start = minutes(o.optString("s"));
                    it.end = o.has("e") ? minutes(o.optString("e")) : -1;
                }
                it.title = o.optString("t");
                it.color = parseColor(o.optString("c"), 0xff3b6cf6);
                out.add(it);
            }
        } catch (Exception e) {
            // no data from the page yet
        }

        Collections.sort(out, new Comparator<Item>() {
            @Override public int compare(Item a, Item b) {
                int d = a.day.compareTo(b.day);
                if (d != 0) return d;
                if (a.allDay != b.allDay) return a.allDay ? -1 : 1;
                return a.start - b.start;
            }
        });
        return out;
    }

    static int minutes(String hm) {
        try {
            String[] p = hm.split(":");
            return Integer.parseInt(p[0]) * 60 + Integer.parseInt(p[1]);
        } catch (Exception e) {
            return -1;
        }
    }
}
