#!/usr/bin/env bash
# Builds android/dist/calendar.apk without Gradle, using the Ubuntu/Debian Android tools:
#   sudo apt-get install android-sdk-platform-23 aapt dalvik-exchange zipalign apksigner
# Signing key: android/keystore.jks with its password in android/keystore.pass or $KEYSTORE_PASS
# (both ignored by git; created on the first build). Keep them: Android installs an update over the
# old app only when both are signed with the same key. In GitHub Actions they come from repository
# secrets (see .github/workflows/android.yml).
# Version: VERSION_NAME=1.2.0 ./android/build.sh (versionCode is derived: 1.2.0 -> 10200).
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/.." && pwd)"
SDK="${ANDROID_SDK:-/usr/lib/android-sdk}"
JAR="$SDK/platforms/android-23/android.jar"
OUT="$HERE/build"
DIST="$HERE/dist"
KS="${KEYSTORE:-$HERE/keystore.jks}"
KS_PASS="${KEYSTORE_PASS:-}"
[ -z "$KS_PASS" ] && [ -f "$HERE/keystore.pass" ] && KS_PASS="$(cat "$HERE/keystore.pass")"
VERSION_NAME="${VERSION_NAME:-}"
VERSION_ARGS=()
if [ -n "$VERSION_NAME" ]; then
  VERSION_NAME="${VERSION_NAME#v}"
  IFS=. read -r MA MI PA <<<"$VERSION_NAME"
  VERSION_ARGS=(--replace-version --version-name "$VERSION_NAME" --version-code "$(( ${MA:-0} * 10000 + ${MI:-0} * 100 + ${PA:-0} ))")
fi

for tool in aapt dalvik-exchange zipalign apksigner javac keytool; do
  command -v "$tool" >/dev/null || { echo "missing: $tool" >&2; exit 1; }
done
[ -f "$JAR" ] || { echo "missing: $JAR (apt-get install android-sdk-platform-23)" >&2; exit 1; }

rm -rf "$OUT"
mkdir -p "$OUT/gen" "$OUT/classes" "$OUT/assets/www" "$OUT/dex" "$DIST"

# 1. the web app, with bundled fonts instead of Google Fonts
cp -r "$ROOT/css" "$ROOT/js" "$OUT/assets/www/"
mkdir -p "$OUT/assets/www/fonts"
cp "$HERE/fonts/"*.woff2 "$HERE/fonts/fonts.css" "$OUT/assets/www/fonts/"
python3 - "$ROOT/index.html" "$OUT/assets/www/index.html" <<'PY'
import re, sys
html = open(sys.argv[1], encoding='utf-8').read()
html = re.sub(r'\s*<link rel="preconnect"[^>]*>', '', html)
html = re.sub(r'<link rel="stylesheet" href="https://fonts\.googleapis\.com[^>]*>', '<link rel="stylesheet" href="fonts/fonts.css">', html)
html = re.sub(r'\s*<link rel="(manifest|icon|apple-touch-icon)"[^>]*>', '', html)
assert 'fonts/fonts.css' in html
open(sys.argv[2], 'w', encoding='utf-8').write(html)
PY

# 2. resources -> R.java
aapt package -f -m -J "$OUT/gen" -M "$HERE/AndroidManifest.xml" -S "$HERE/res" -I "$JAR"

# 3. Java 8 bytecode -> classes.dex
javac -nowarn -Xlint:-options -source 8 -target 8 -encoding UTF-8 -bootclasspath "$JAR" -d "$OUT/classes" \
  $(find "$HERE/src" "$OUT/gen" -name '*.java')
dalvik-exchange --dex --min-sdk-version=23 --output="$OUT/dex/classes.dex" "$OUT/classes"

# 4. package, align, sign
aapt package -f -M "$HERE/AndroidManifest.xml" -S "$HERE/res" -A "$OUT/assets" -I "$JAR" ${VERSION_ARGS[@]+"${VERSION_ARGS[@]}"} -F "$OUT/unsigned.apk"
(cd "$OUT/dex" && aapt add "$OUT/unsigned.apk" classes.dex >/dev/null)
zipalign -f -p 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"

if [ ! -f "$KS" ]; then
  [ -n "$KS_PASS" ] || { KS_PASS="$(head -c 24 /dev/urandom | base64 | tr -d '/+=')"; printf '%s' "$KS_PASS" > "$HERE/keystore.pass"; chmod 600 "$HERE/keystore.pass"; }
  keytool -genkeypair -keystore "$KS" -storepass "$KS_PASS" -keypass "$KS_PASS" -alias calendar \
    -keyalg RSA -keysize 3072 -validity 10000 -dname "CN=Tablet calendar" >/dev/null 2>&1
  echo "created signing key: $KS (password in android/keystore.pass). Back both up."
fi
[ -n "$KS_PASS" ] || { echo "set KEYSTORE_PASS or create android/keystore.pass for $KS" >&2; exit 1; }
apksigner sign --ks "$KS" --ks-pass "pass:$KS_PASS" --ks-key-alias calendar \
  --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true \
  --out "$DIST/calendar.apk" "$OUT/aligned.apk"
apksigner verify "$DIST/calendar.apk"
echo "built: $DIST/calendar.apk ($(du -h "$DIST/calendar.apk" | cut -f1))"
