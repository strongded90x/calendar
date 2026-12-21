package com.tabletcalendar.app;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ContentUris;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.CalendarContract;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

import java.io.OutputStream;
import java.nio.charset.Charset;

/** Full-screen WebView around the calendar page (bundled in assets/www), with a small bridge to Android. */
public class MainActivity extends Activity {
    private static final int REQ_FILE = 1, REQ_SAVE = 2, REQ_PERM = 3;
    private static final String START = "file:///android_asset/www/index.html";

    private WebView web;
    private ValueCallback<Uri[]> fileCallback;
    private String pendingSave;
    private String pendingDate;
    private boolean pageReady;
    private boolean fullscreen;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        setContentView(web);
        applyBars();

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setTextZoom(100);
        s.setSupportZoom(false);
        s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);

        web.addJavascriptInterface(new Bridge(), "AndroidCal");
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                Intent pick = new Intent(Intent.ACTION_GET_CONTENT);
                pick.addCategory(Intent.CATEGORY_OPENABLE);
                pick.setType("*/*");
                pick.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"text/calendar", "text/x-vcalendar", "application/octet-stream", "text/plain"});
                try {
                    startActivityForResult(Intent.createChooser(pick, null), REQ_FILE);
                } catch (ActivityNotFoundException e) {
                    fileCallback = null;
                    return false;
                }
                return true;
            }
        });
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return openOutside(url);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                pageReady = true;
                sendTheme();
                if (pendingDate != null) { js("window.__androidOpenDate && __androidOpenDate('" + pendingDate + "')"); pendingDate = null; }
            }
        });

        readDate(getIntent());
        web.loadUrl(START);
    }

    private boolean openOutside(String url) {
        if (url.startsWith("https://") || url.startsWith("http://")) {
            try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (ActivityNotFoundException ignored) { }
            return true;
        }
        return !url.startsWith("file:///android_asset/");
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        readDate(intent);
        if (pageReady && pendingDate != null) { js("window.__androidOpenDate && __androidOpenDate('" + pendingDate + "')"); pendingDate = null; }
    }

    private void readDate(Intent intent) {
        String d = intent == null ? null : intent.getStringExtra("date");
        if (d != null && d.matches("\\d{4}-\\d{2}-\\d{2}")) pendingDate = d;
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        if (pageReady) js("window.__androidCal && __androidCal('resume')");
        if (fullscreen) applyFullscreen(true);
    }

    @Override
    protected void onPause() {
        web.onPause();
        WidgetProvider.updateAll(this);
        super.onPause();
    }

    @Override
    public void onConfigurationChanged(Configuration c) {
        super.onConfigurationChanged(c);
        applyBars();
        sendTheme();
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("window.__androidBack ? __androidBack() : false", new ValueCallback<String>() {
            @Override public void onReceiveValue(String handled) {
                if (!"true".equals(handled)) MainActivity.super.onBackPressed();
            }
        });
    }

    @Override
    protected void onActivityResult(int req, int result, Intent data) {
        super.onActivityResult(req, result, data);
        if (req == REQ_FILE) {
            if (fileCallback != null) {
                Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
                fileCallback.onReceiveValue(uri == null ? null : new Uri[]{uri});
                fileCallback = null;
            }
        } else if (req == REQ_SAVE) {
            if (result == RESULT_OK && data != null && data.getData() != null && pendingSave != null) {
                OutputStream os = null;
                boolean ok = false;
                try {
                    os = getContentResolver().openOutputStream(data.getData());
                    if (os != null) { os.write(pendingSave.getBytes(Charset.forName("UTF-8"))); ok = true; }
                } catch (Exception ignored) {
                } finally {
                    try { if (os != null) os.close(); } catch (Exception ignored) { }
                }
                js("window.__androidSaved && __androidSaved(" + ok + ")");
            }
            pendingSave = null;
        }
    }

    @Override
    public void onRequestPermissionsResult(int req, String[] perms, int[] results) {
        super.onRequestPermissionsResult(req, perms, results);
        if (req == REQ_PERM) {
            js("window.__androidCal && __androidCal('permission')");
            WidgetProvider.updateAll(this);
        }
    }

    /* ---------- look ---------- */

    private boolean night() {
        return (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
    }

    private void sendTheme() {
        if (pageReady) js("window.__androidTheme && __androidTheme('" + (night() ? "dark" : "light") + "')");
    }

    private void applyBars() {
        boolean dark = night();
        int bg = dark ? Color.parseColor("#121316") : Color.WHITE;
        Window w = getWindow();
        w.setStatusBarColor(bg);
        web.setBackgroundColor(bg);
        int flags = 0;
        if (!dark) flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
        if (Build.VERSION.SDK_INT >= 27) {
            w.setNavigationBarColor(bg);
            if (!dark) flags |= 0x10; // SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
        } else {
            w.setNavigationBarColor(Color.BLACK);
        }
        if (fullscreen) flags |= fullscreenFlags();
        w.getDecorView().setSystemUiVisibility(flags);
    }

    private static int fullscreenFlags() {
        return View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_FULLSCREEN
            | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN;
    }

    private void applyFullscreen(boolean on) {
        fullscreen = on;
        applyBars();
    }

    private void js(final String code) {
        web.post(new Runnable() {
            @Override public void run() { web.evaluateJavascript(code, null); }
        });
    }

    /* ---------- bridge: window.AndroidCal ---------- */

    public final class Bridge {
        private final Context ctx = getApplicationContext();

        @JavascriptInterface public boolean hasCalendarPermission() { return Cal.allowed(ctx); }

        @JavascriptInterface public void requestCalendarPermission() {
            runOnUiThread(new Runnable() {
                @Override public void run() { requestPermissions(new String[]{Manifest.permission.READ_CALENDAR}, REQ_PERM); }
            });
        }

        @JavascriptInterface public String calendars() { return Cal.calendars(ctx).toString(); }

        @JavascriptInterface public String events(double from, double to) { return Cal.instances(ctx, (long) from, (long) to).toString(); }

        @JavascriptInterface public void openEvent(final String id, final double begin, final double end) {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    try {
                        Intent i = new Intent(Intent.ACTION_VIEW, ContentUris.withAppendedId(CalendarContract.Events.CONTENT_URI, Long.parseLong(id)));
                        i.putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, (long) begin);
                        i.putExtra(CalendarContract.EXTRA_EVENT_END_TIME, (long) end);
                        startActivity(i);
                    } catch (Exception ignored) { }
                }
            });
        }

        @JavascriptInterface public void keepAwake(final boolean on) {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                    else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                }
            });
        }

        @JavascriptInterface public void setFullscreen(final boolean on) {
            runOnUiThread(new Runnable() {
                @Override public void run() { applyFullscreen(on); }
            });
        }

        @JavascriptInterface public boolean isFullscreen() { return fullscreen; }

        @JavascriptInterface public boolean night() { return MainActivity.this.night(); }

        @JavascriptInterface public void saveFile(final String name, final String text) {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    pendingSave = text;
                    Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                    i.addCategory(Intent.CATEGORY_OPENABLE);
                    i.setType("text/calendar");
                    i.putExtra(Intent.EXTRA_TITLE, name);
                    try { startActivityForResult(i, REQ_SAVE); } catch (ActivityNotFoundException e) { pendingSave = null; }
                }
            });
        }

        /** The page's own events for the widget, plus which device calendars it shows. */
        @JavascriptInterface public void setWidgetData(String json) {
            try {
                JSONObject o = new JSONObject(json);
                ctx.getSharedPreferences(Cal.PREFS, MODE_PRIVATE).edit()
                    .putString("local", o.optJSONArray("local") == null ? "[]" : o.optJSONArray("local").toString())
                    .putBoolean("deviceOn", o.optBoolean("deviceOn", true))
                    .putString("hiddenCals", o.optString("hiddenCals", ""))
                    .apply();
                WidgetProvider.updateAll(ctx);
            } catch (Exception ignored) { }
        }
    }
}
