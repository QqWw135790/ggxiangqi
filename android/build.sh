#!/usr/bin/env bash
# Package the production site with the standard Android SDK. No Gradle dependencies.
set -euo pipefail
cd "$(dirname "$0")/.."
sdk=${ANDROID_HOME:-${ANDROID_SDK_ROOT:?Set ANDROID_HOME to an Android SDK}}
tools="$sdk/build-tools/35.0.0"
platform="$sdk/platforms/android-35/android.jar"
app=android/app/src/main
out="$PWD/android/out"
variant=${1:-preview}
version=${VERSION_NAME:-$(node -p 'require("./package.json").version')}
code=${VERSION_CODE:-$(($(date +%s) - 1704067200))}
[[ "$code" =~ ^[1-9][0-9]{0,9}$ && "$code" -lt 2100000000 ]]
[[ "$version" =~ ^[0-9][a-zA-Z0-9.+_-]*$ ]]
[[ -f "$platform" && -x "$tools/aapt2" ]] || { echo "Install platforms;android-35 and build-tools;35.0.0" >&2; exit 1; }
mkdir -p "$out"
tmp=$(mktemp -d "$out/tmp.XXXXXXXX")
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp"/{classes,dex,assets}
cp -R "$app/res" "$tmp/res"
id=com.ggxiangqi.app
case "$variant" in
  preview)
    id+=.preview
    version+=-preview
    sed -i 's/>暮光棋室</>暮光棋室 · 预览</' "$tmp/res/values/room.xml"
    ;;
  release) ;;
  *) echo "Usage: $0 [preview|release]" >&2; exit 2 ;;
esac

npm run build
cp -R dist "$tmp/assets/web"
"$tools/aapt2" compile --dir "$tmp/res" -o "$tmp/res.zip"
"$tools/aapt2" link -I "$platform" --manifest "$app/AndroidManifest.xml" \
  --version-code "$code" --version-name "$version" --rename-manifest-package "$id" \
  -A "$tmp/assets" -o "$tmp/unsigned.apk" "$tmp/res.zip"
java -m jdk.compiler/com.sun.tools.javac.Main -source 8 -target 8 -Xlint:-options -encoding UTF-8 -bootclasspath "$tools/core-lambda-stubs.jar:$platform" \
  -d "$tmp/classes" "$app/java/com/ggxiangqi/app/MainActivity.java"
"$tools/d8" --release --min-api 26 --lib "$platform" --output "$tmp/dex" \
  "$tmp/classes/com/ggxiangqi/app/"*.class
zip -q -j -0 "$tmp/unsigned.apk" "$tmp/dex/classes.dex"
"$tools/zipalign" -f 4 "$tmp/unsigned.apk" "$out/$variant-unsigned.apk"
