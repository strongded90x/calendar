<p align="center">
  <img src="docs/hero.png" alt="Tablet calendar on a tablet in landscape and on a phone in dark mode, with two home-screen widgets" width="100%">
</p>

<h1 align="center">Tablet calendar</h1>

<p align="center">
  One calendar that fits any screen: a tear-off date tile, a week strip, a month card,<br>
  a portrait planner or a landscape wall calendar. Same app, chosen by the space it gets.
</p>

<p align="center">
  <a href="https://github.com/strongded90x/calendar/releases/latest/download/calendar.apk"><img alt="Download the APK" src="https://img.shields.io/badge/Download-APK-e5412d?style=for-the-badge&logo=android&logoColor=white"></a>
  &nbsp;
  <a href="https://strongded90x.github.io/calendar/"><img alt="Open the web app" src="https://img.shields.io/badge/Open-web%20app-17171a?style=for-the-badge&logo=googlechrome&logoColor=white"></a>
</p>

<p align="center">
  <a href="https://github.com/strongded90x/calendar/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/strongded90x/calendar?color=e5412d&label=release"></a>
  <img alt="Android 6 and later" src="https://img.shields.io/badge/Android-6%2B-3ddc84?logo=android&logoColor=white">
  <img alt="Installable web app" src="https://img.shields.io/badge/PWA-offline-5a0fc8">
  <img alt="No dependencies" src="https://img.shields.io/badge/dependencies-none-17171a">
</p>

<p align="center"><b>English</b> · <a href="README.ru.md">Русский</a></p>

---

## Highlights

- **Adapts to its own box, not the screen.** The same page becomes a tile, a strip, a card, a portrait planner or a landscape wall calendar, so it works full screen, beside other apps or embedded at any size.
- **Android app with a home-screen widget** that resizes the same way, plus your device's calendars, Google accounts included.
- **Made for touch.** Swipe between months, tap a day for its agenda, press and hold to add an event, and every target is at least 44 px.
- **Repeating, all-day and multi-day events,** seven colours, notes, undo, and `.ics` import and export.
- **Speaks your language.** Month and weekday names, week start, weekends and the 12/24-hour clock follow the device. The interface is in English, Russian and Uzbek.
- **Wall calendar mode:** keep the screen awake, go full screen, and the date rolls over at midnight by itself.
- **Light and dark, offline, private.** There's no account, no server and no tracking.

## One calendar, five shapes

<p align="center">
  <img src="docs/layouts.png" alt="The calendar at five sizes: tile, week strip, month card, portrait and landscape" width="100%">
</p>

| Shape | When | What you see |
| --- | --- | --- |
| **Tile** | under about 240 px | weekday, a big date, the clock and the next event |
| **Week strip** | wide and short | the date tile, this week's seven days and what's next |
| **Month card** | medium squares | the month with coloured dots; tap a day for its events |
| **Portrait** | tall screens | a date band, the month grid, then the agenda and "coming up" |
| **Landscape** | wide screens | the date tile and agenda beside a month grid with event labels |

Inside each shape, sizes keep scaling: the big date, the type, and how many event labels fit in a day.

## Install

### Android (phone or tablet)

1. [Download `calendar.apk`](https://github.com/strongded90x/calendar/releases/latest/download/calendar.apk) on the device and open it.
2. Allow installing from that source when Android asks. Play Protect may warn about an unknown developer; choose **Install anyway**.
3. Open **Calendar** and allow calendar access to see your Google and other synced calendars.
4. To add the widget, long-press the home screen → **Widgets** → **Calendar**, then resize it as you like.

### iPad and any other tablet (web app)

Open the [web app](https://strongded90x.github.io/calendar/), then:

- **iPad (Safari):** Share → **Add to Home Screen**.
- **Android (Chrome):** ⋮ → **Install app**.

It opens full screen from its own icon and works offline.

## Home-screen widget (Android)

| Size | Shows |
| --- | --- |
| Small | a red date tile with the next event |
| Wide | the tile and your next events |
| Narrow and tall | a date band with a list |
| Large | a date band and the month grid with event dots |

Tap a day to open the app on that day. The widget refreshes every 30 minutes, after midnight and whenever your events change.

## Your calendars

| Where it runs | Events from |
| --- | --- |
| Android app | events you add in the app, plus every calendar synced to the device (Google and others), read-only |
| Web app | events you add, stored in that browser; `.ics` import and export to move them |
| As a Claude artifact | events you add, synced to your Claude account, plus your Google Calendar through the Google Calendar connector, read-only |

## Privacy

Nothing leaves your device. The Android app asks only to *read* calendars, and the web app keeps events in the browser's own storage. Each person who opens a shared copy sees only their own events.

## Build from source

The web app is plain HTML, CSS and JavaScript with no build step:

```sh
python3 -m http.server 8000   # open http://localhost:8000
```

The Android app builds on Ubuntu or Debian without Android Studio or Gradle:

```sh
sudo apt-get install android-sdk-platform-23 aapt dalvik-exchange zipalign apksigner default-jdk
./android/build.sh                       # -> android/dist/calendar.apk
VERSION_NAME=1.1.0 ./android/build.sh    # set the version
```

### Releases

Publishing a release on GitHub with a tag like `v1.1.0` runs [`.github/workflows/android.yml`](.github/workflows/android.yml). It builds the APK with that version, signs it and attaches it to the release as `calendar.apk`. Release notes live in [`.github/release-notes/`](.github/release-notes/).

Signing uses two repository secrets, under **Settings → Secrets and variables → Actions**:

| Secret | Value |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | the signing key, `android/keystore.jks`, encoded as base64 |
| `ANDROID_KEYSTORE_PASSWORD` | its password |

Every release has to be signed with the same key: Android only installs an update over an app signed with the key it was installed with. The key is never committed to this repository.

## Project layout

```
index.html, css/, js/   the calendar (web app, PWA and Claude artifact)
  js/app.js             layouts, rendering, events, recurrence, gestures
  js/ics.js             .ics reader and writer
  js/gcal.js            Google Calendar through a Claude connector
  js/devicecal.js       device calendars through the Android app
android/                WebView app, calendar bridge, home-screen widget, build.sh
docs/                   images for this page
```

## Credits

The typeface is [Archivo](https://fonts.google.com/specimen/Archivo) by Omnibus-Type, under the SIL Open Font License. The Android app bundles a copy for offline use.
