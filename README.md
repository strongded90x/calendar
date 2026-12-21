# calendar

A calendar widget for tablets that changes its layout to fit whatever space it gets: a full screen in landscape or portrait, a phone, or a small tile embedded in a dashboard.

It's plain HTML, CSS and JavaScript, with no build step and no dependencies. It works offline once installed, and it follows the device's language and its light or dark mode.

## Layouts

The widget measures its own box (not the screen), so it adapts the same way whether it fills the tablet or sits in a small iframe.

| Layout | When | What it shows |
| --- | --- | --- |
| **split** | landscape, at least 640 px wide | red date tile with clock and next event, the selected day's agenda and what's coming up on the left; month grid with event chips on the right |
| **stack** | portrait tablets and phones | date band across the top, month grid, then agenda and "coming up" side by side when there's room |
| **card** | medium squares, up to about 640 × 680 | month grid with coloured dots; tap a day to open its events |
| **strip** | wide and short, under 300 px tall | date tile, this week's seven days, and the next events |
| **mini** | tiny tiles, under 240 px | a tear-off style date tile: weekday, big date, clock and next event |

Inside each layout, sizes scale with the box: the big date, the type, and how many event chips fit in a day cell (it falls back to dots when cells get small).

## Features

- **Events**: add, edit and delete, with all-day and multi-day events, start and end times, seven colours and notes. Events can repeat daily, weekly, monthly or yearly, and a single occurrence can be deleted on its own. Deleting can be undone.
- **Touch first**: swipe the month left or right, tap a day to see its agenda, long-press a day to add an event, and tap the month title to jump to any month or year. All tap targets are at least 44 px.
- **Keyboard**: arrow keys move the selected day, PageUp/PageDown change month, `T` goes to today, `N` adds an event, Enter opens the selected day.
- **Locale aware**: month and weekday names, the first day of the week, weekends and the 12/24-hour clock all come from the device's locale. The interface is translated into English, Russian and Uzbek, and settings can override each of these.
- **Wall calendar mode**: *Keep screen awake* (Screen Wake Lock) and *Full screen* in settings, a live clock, and the day rolls over at midnight on its own.
- **.ics import and export**: open files from Google Calendar, Apple Calendar or Outlook (summary, times, all-day and multi-day events, daily/weekly/monthly/yearly repeats with `INTERVAL`, `BYDAY`, `UNTIL`, `COUNT` and `EXDATE`). Export writes everything back out.
- **Light and dark** follow the system.
- **Google Calendar** (when opened as a Claude artifact): your Google events appear next to your own events, each in its calendar's colour. They refresh every few minutes, and you can switch each calendar on or off in settings. They are read-only: tap one to see its details or open it in Google Calendar.

## Put it on a tablet

The app has to be served over HTTPS before a tablet can install it. The simplest host is GitHub Pages:

1. In this repository, open **Settings → Pages**, set *Source* to **Deploy from a branch**, pick the branch and `/ (root)`, and save.
2. Open the Pages URL on the tablet.
3. Install it:
   - **iPad (Safari):** Share → **Add to Home Screen**.
   - **Android (Chrome):** ⋮ menu → **Install app** (or **Add to Home screen**).

It then opens full screen from its own icon and works offline. To use it as a wall calendar, open ⋯ → Settings and turn on **Keep screen awake**.

To run it locally:

```sh
python3 -m http.server 8000
# then open http://localhost:8000
```

## Android app (APK)

`android/` wraps the same page in a small native Android app (Android 6 or later). It adds:

- **A home-screen widget** that resizes like the page does:
  - small: a red date tile with the next event
  - wide: the tile plus upcoming events
  - narrow and tall: a date band with a list
  - large: a date band plus a month grid with event dots
  Tap a day to open the app on that day. The widget updates every 30 minutes, after midnight and whenever the app's events change.
- **Your device's calendars**, including every Google account synced to the tablet. They're read-only, and the app asks once for calendar access. Tap an event to open it in the Calendar app.
- **Offline use**: fonts are bundled. **Keep screen awake** and **Full screen** work through Android, and **Export .ics** opens Android's save dialog.

Events you add in the app are stored in the app itself; the widget shows them too.

Build it on Ubuntu or Debian, with no Android Studio or Gradle needed:

```sh
sudo apt-get install android-sdk-platform-23 aapt dalvik-exchange zipalign apksigner default-jdk
./android/build.sh        # -> android/dist/calendar.apk
```

The first build creates a signing key at `android/keystore.jks` (ignored by git). Keep it: Android only installs an update over the existing app if both are signed with the same key. To install, copy the APK to the tablet, open it, and allow installs from that source when asked.

## Embed it as a widget

Because the layout follows the size of its own box, any iframe size works:

```html
<iframe src="https://YOUR-PAGES-URL/" style="width:420px;height:200px;border:0;border-radius:24px"></iframe>
```

This works in kiosk browsers and dashboard tools (for example a webpage card in a home dashboard). Each iframe gets the layout that fits it: a small square shows the date tile, a wide strip shows the week, and a big panel shows the month.

## Google Calendar

When the page runs as a Claude artifact, it reads Google Calendar through the viewer's own Google Calendar connector on claude.ai. It uses only two read tools, `list_calendars` and `list_events`, and the code is in `js/gcal.js`. Nothing is copied into the page or saved with it: each person who opens it sees their own calendar.

- To set it up, connect **Google Calendar** on claude.ai under **Settings → Connectors**, open the calendar page, and allow the connector when Claude asks.
- **Live months:** the current and next two months, plus the month on screen. Each person's month refreshes every 5 minutes, other months every 15, and nothing refreshes while the tab is hidden.
- **Calendars shown:** the ones selected in Google Calendar. You can switch each on or off in ⋯ → Settings.
- **When something goes wrong** (not connected, needs reconnecting, not allowed), a note at the top of the agenda and a dot on the ⋯ button say what to do. If a refresh fails, the last events stay on screen.

Hosted on its own (GitHub Pages, a local server), the page can't reach a Claude connector, so the Google section stays hidden. To bring Google events into that version, export an .ics file from Google Calendar and import it.

## Where events are stored

Events are saved in the browser's local storage on that device, and the app asks the browser to keep that storage persistent. Use **Export .ics** to back them up or move them to another device.

When the page runs as a Claude artifact, events are also synced to the viewer's own private storage in their Claude account, so they follow that person across devices.

## Files

```
index.html            markup, dialogs, icon sprite
css/app.css           layouts, theme, components
js/app.js             rendering, layout picking, events, recurrence, sync, gestures
js/ics.js             .ics reader and writer
js/gcal.js            Google Calendar through the viewer's Claude connector (read-only)
js/devicecal.js       device calendars through the Android app's bridge (read-only)
android/              Android app: WebView shell, calendar bridge, home-screen widget, build.sh
sw.js                 offline cache
manifest.webmanifest  install metadata
icons/                app icons (SVG source plus PNG sizes)
```
