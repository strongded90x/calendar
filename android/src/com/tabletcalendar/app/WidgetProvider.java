package com.tabletcalendar.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.os.Bundle;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.style.ForegroundColorSpan;
import android.text.style.RelativeSizeSpan;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Home-screen widget. Like the page, it picks its layout from its own size:
 *   tile   small square: weekday, big date, month, next event
 *   agenda wide and short: date tile + upcoming events
 *   tall   narrow and tall: date band + upcoming events
 *   month  large: date band + month grid with event dots (tap a day to open it)
 */
public class WidgetProvider extends AppWidgetProvider {
    static final String ACTION_TICK = "com.tabletcalendar.app.TICK";
    private static final int IMMUTABLE = 0x04000000; // PendingIntent.FLAG_IMMUTABLE

    static void updateAll(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, WidgetProvider.class));
        for (int id : ids) update(c, m, id);
        if (ids.length > 0) scheduleMidnight(c);
    }

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) update(c, m, id);
        scheduleMidnight(c);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle options) {
        update(c, m, id);
    }

    @Override
    public void onReceive(Context c, Intent i) {
        super.onReceive(c, i);
        String a = i.getAction();
        if (ACTION_TICK.equals(a) || Intent.ACTION_TIMEZONE_CHANGED.equals(a) || Intent.ACTION_TIME_CHANGED.equals(a)
            || Intent.ACTION_DATE_CHANGED.equals(a) || Intent.ACTION_LOCALE_CHANGED.equals(a)) {
            updateAll(c);
        }
    }

    @Override
    public void onDisabled(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am != null) am.cancel(tick(c));
    }

    private static PendingIntent tick(Context c) {
        Intent i = new Intent(c, WidgetProvider.class);
        i.setAction(ACTION_TICK);
        return PendingIntent.getBroadcast(c, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | IMMUTABLE);
    }

    /** Wake shortly after midnight so the date rolls over (inexact, no special permission). */
    static void scheduleMidnight(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        Calendar k = Calendar.getInstance();
        k.add(Calendar.DAY_OF_MONTH, 1);
        k.set(Calendar.HOUR_OF_DAY, 0);
        k.set(Calendar.MINUTE, 0);
        k.set(Calendar.SECOND, 30);
        am.set(AlarmManager.RTC, k.getTimeInMillis(), tick(c));
    }

    /* ---------- building the views ---------- */

    static void update(Context c, AppWidgetManager m, int id) {
        Bundle o = m.getAppWidgetOptions(id);
        boolean land = c.getResources().getConfiguration().orientation == Configuration.ORIENTATION_LANDSCAPE;
        int w = o.getInt(land ? AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH : AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH);
        int h = o.getInt(land ? AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT : AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT);
        if (w <= 0) w = 250;
        if (h <= 0) h = 110;

        Calendar today = Calendar.getInstance();
        Calendar from = (Calendar) today.clone();
        from.set(Calendar.HOUR_OF_DAY, 0); from.set(Calendar.MINUTE, 0); from.set(Calendar.SECOND, 0); from.set(Calendar.MILLISECOND, 0);

        RemoteViews v;
        try {
            if (w < 150 || (w < 190 && h < 190)) v = tile(c, from, w, h);
            else if (h < 200) v = list(c, R.layout.widget_agenda, from, w, h, (h - 34) / 42);
            else if (w < 250) v = list(c, R.layout.widget_tall, from, w, h, (h - 120) / 44);
            else v = month(c, from, w, h);
        } catch (Exception e) {
            v = tile(c, from, w, h);
        }
        m.updateAppWidget(id, v);
    }

    private static String cap(String s) {
        return s == null || s.isEmpty() ? s : s.substring(0, 1).toUpperCase(Locale.getDefault()) + s.substring(1);
    }

    private static String fmt(String pattern, Calendar k) {
        SimpleDateFormat f = new SimpleDateFormat(pattern, Locale.getDefault());
        return f.format(k.getTime());
    }

    private static String time(Context c, int minutes) {
        Calendar k = Calendar.getInstance();
        k.set(Calendar.HOUR_OF_DAY, minutes / 60);
        k.set(Calendar.MINUTE, minutes % 60);
        return android.text.format.DateFormat.getTimeFormat(c).format(k.getTime());
    }

    private static PendingIntent open(Context c, String day, int code) {
        Intent i = new Intent(c, MainActivity.class);
        i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        if (day != null) i.putExtra("date", day);
        return PendingIntent.getActivity(c, code, i, PendingIntent.FLAG_UPDATE_CURRENT | IMMUTABLE);
    }

    private static int dp(Context c, float v) {
        return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, c.getResources().getDisplayMetrics());
    }

    /** Upcoming items from now: today's that haven't ended, then later days. */
    private static List<Cal.Item> upcoming(Context c, Calendar from, int max) {
        List<Cal.Item> all = Cal.items(c, from, 45);
        List<Cal.Item> out = new ArrayList<Cal.Item>();
        String todayKey = Cal.key(from);
        Calendar now = Calendar.getInstance();
        int nowM = now.get(Calendar.HOUR_OF_DAY) * 60 + now.get(Calendar.MINUTE);
        java.util.HashSet<String> seen = new java.util.HashSet<String>();
        for (Cal.Item it : all) {
            if (it.day.equals(todayKey) && !it.allDay && (it.end >= 0 ? it.end : it.start + 60) <= nowM) continue;
            String k = it.title + "|" + it.start + "|" + it.color;
            if (it.allDay && seen.contains(k)) continue; // a multi-day event shows once
            seen.add(k);
            out.add(it);
            if (out.size() >= max) break;
        }
        return out;
    }

    private static String whenLabel(Context c, Cal.Item it, Calendar from) {
        Calendar tomorrow = (Calendar) from.clone();
        tomorrow.add(Calendar.DAY_OF_MONTH, 1);
        String day;
        if (it.day.equals(Cal.key(from))) day = c.getString(R.string.today);
        else if (it.day.equals(Cal.key(tomorrow))) day = c.getString(R.string.tomorrow);
        else {
            Calendar k = Calendar.getInstance();
            String[] p = it.day.split("-");
            k.set(Integer.parseInt(p[0]), Integer.parseInt(p[1]) - 1, Integer.parseInt(p[2]));
            day = cap(fmt("EEE d", k)).replace(".", "");
        }
        return it.allDay ? day : day + " · " + time(c, it.start);
    }

    private static void fillDate(Context c, RemoteViews v, Calendar today) {
        v.setTextViewText(R.id.wd, cap(fmt("EEEE", today)));
        v.setTextViewText(R.id.mon, cap(fmt("LLLL yyyy", today)));
        v.setTextViewText(R.id.num, String.valueOf(today.get(Calendar.DAY_OF_MONTH)));
    }

    private static RemoteViews tile(Context c, Calendar today, int w, int h) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_tile);
        fillDate(c, v, today);
        v.setTextViewTextSize(R.id.num, TypedValue.COMPLEX_UNIT_DIP, Math.max(36, Math.min(h * 0.46f, w * 0.52f)));
        List<Cal.Item> next = h >= 150 ? upcoming(c, today, 1) : new ArrayList<Cal.Item>();
        if (next.isEmpty()) v.setViewVisibility(R.id.next, View.GONE);
        else {
            v.setViewVisibility(R.id.next, View.VISIBLE);
            Cal.Item it = next.get(0);
            v.setTextViewText(R.id.next, whenLabel(c, it, today) + "  " + title(c, it));
        }
        v.setOnClickPendingIntent(R.id.root, open(c, null, 1));
        return v;
    }

    private static String title(Context c, Cal.Item it) {
        return it.title == null || it.title.trim().isEmpty() ? c.getString(R.string.no_title) : it.title;
    }

    private static RemoteViews list(Context c, int layout, Calendar today, int w, int h, int rows) {
        RemoteViews v = new RemoteViews(c.getPackageName(), layout);
        fillDate(c, v, today);
        if (layout == R.layout.widget_agenda) v.setTextViewTextSize(R.id.num, TypedValue.COMPLEX_UNIT_DIP, Math.max(40, Math.min(h * 0.42f, 76)));
        rows = Math.max(1, Math.min(rows, 6));
        List<Cal.Item> items = upcoming(c, today, rows);
        for (int i = 0; i < 6; i++) {
            int row = id(c, "r" + i);
            if (i >= items.size()) { v.setViewVisibility(row, View.GONE); continue; }
            Cal.Item it = items.get(i);
            v.setViewVisibility(row, View.VISIBLE);
            v.setTextColor(id(c, "d" + i), it.color);
            v.setTextViewText(id(c, "t" + i), title(c, it));
            v.setTextViewText(id(c, "s" + i), whenLabel(c, it, today));
            v.setOnClickPendingIntent(row, open(c, it.day, 100 + i));
        }
        v.setViewVisibility(R.id.empty, items.isEmpty() ? View.VISIBLE : View.GONE);
        v.setOnClickPendingIntent(R.id.root, open(c, null, 1));
        return v;
    }

    private static int id(Context c, String name) {
        return c.getResources().getIdentifier(name, "id", c.getPackageName());
    }

    private static RemoteViews month(Context c, Calendar today, int w, int h) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_month);
        fillDate(c, v, today);
        List<Cal.Item> next = upcoming(c, today, 1);
        if (next.isEmpty()) v.setViewVisibility(R.id.next, View.GONE);
        else {
            v.setViewVisibility(R.id.next, View.VISIBLE);
            v.setTextViewText(R.id.next, whenLabel(c, next.get(0), today) + "  " + title(c, next.get(0)));
        }

        int ink = c.getColor(R.color.w_ink), faint = c.getColor(R.color.w_faint), weekend = c.getColor(R.color.w_weekend), white = 0xffffffff;
        Calendar first = (Calendar) today.clone();
        first.set(Calendar.DAY_OF_MONTH, 1);
        int fdow = Calendar.getInstance(Locale.getDefault()).getFirstDayOfWeek();
        int offset = (first.get(Calendar.DAY_OF_WEEK) - fdow + 7) % 7;
        int dim = first.getActualMaximum(Calendar.DAY_OF_MONTH);
        int rows = (offset + dim + 6) / 7;
        Calendar start = (Calendar) first.clone();
        start.add(Calendar.DAY_OF_MONTH, -offset);

        // which days have events, and in which colours
        Map<String, List<Integer>> dots = new HashMap<String, List<Integer>>();
        for (Cal.Item it : Cal.items(c, start, rows * 7)) {
            List<Integer> l = dots.get(it.day);
            if (l == null) { l = new ArrayList<Integer>(); dots.put(it.day, l); }
            if (l.size() < 3) l.add(it.color);
        }

        boolean narrow = (w - 16) / 7 < 34;
        for (int j = 0; j < 7; j++) {
            Calendar d = (Calendar) start.clone();
            d.add(Calendar.DAY_OF_MONTH, j);
            String name = cap(fmt("EEE", d)).replace(".", "");
            if (narrow && name.length() > 2) name = name.substring(0, 1);
            int dow = d.get(Calendar.DAY_OF_WEEK);
            v.setTextViewText(id(c, "h" + j), name);
            v.setTextColor(id(c, "h" + j), dow == Calendar.SATURDAY || dow == Calendar.SUNDAY ? weekend : faint);
        }

        String todayKey = Cal.key(today);
        for (int r = 0; r < 6; r++) v.setViewVisibility(id(c, "w" + r), r < rows ? View.VISIBLE : View.GONE);
        for (int i = 0; i < rows * 7; i++) {
            Calendar d = (Calendar) start.clone();
            d.add(Calendar.DAY_OF_MONTH, i);
            String k = Cal.key(d);
            int cell = id(c, "c" + i);
            boolean out = d.get(Calendar.MONTH) != today.get(Calendar.MONTH);
            boolean isToday = k.equals(todayKey);
            int dow = d.get(Calendar.DAY_OF_WEEK);
            int color = isToday ? white : out ? faint : (dow == Calendar.SATURDAY || dow == Calendar.SUNDAY) ? weekend : ink;

            SpannableStringBuilder sb = new SpannableStringBuilder(String.valueOf(d.get(Calendar.DAY_OF_MONTH)));
            sb.setSpan(new ForegroundColorSpan(color), 0, sb.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            List<Integer> l = dots.get(k);
            if (l != null && !l.isEmpty() && h >= 260) {
                sb.append('\n');
                for (Integer col : l) {
                    int s0 = sb.length();
                    sb.append('●');
                    sb.setSpan(new ForegroundColorSpan(isToday ? white : (out ? (col & 0x00ffffff) | 0x66000000 : col)), s0, sb.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
                    sb.setSpan(new RelativeSizeSpan(0.55f), s0, sb.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
                }
            } else if (l != null && !l.isEmpty()) { // small: underline the number with one dot
                int s0 = sb.length();
                sb.append(" ●");
                sb.setSpan(new ForegroundColorSpan(isToday ? white : l.get(0)), s0, sb.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
                sb.setSpan(new RelativeSizeSpan(0.45f), s0, sb.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            }
            v.setTextViewText(cell, sb);
            v.setInt(cell, "setBackgroundResource", isToday ? R.drawable.w_today : 0);
            v.setOnClickPendingIntent(cell, open(c, k, 1000 + i));
        }
        v.setOnClickPendingIntent(R.id.band, open(c, null, 1));
        return v;
    }
}
