#!/usr/bin/env bash
# Keep signing independent of the web build and its dependencies.
set -euo pipefail
cd "$(dirname "$0")/.."
sdk=${ANDROID_HOME:-${ANDROID_SDK_ROOT:?Set ANDROID_HOME to an Android SDK}}
tools="$sdk/build-tools/35.0.0"
variant=${1:-preview}
out=android/out
umask 077
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
case "$variant" in
  preview)
    # Disposable preview ID and key. Never substitute this for a release key.
    ANDROID_KEYSTORE="$tmp/preview.p12"
    export ANDROID_KEYSTORE_PASSWORD="$(openssl rand -hex 32)"
    keytool -genkeypair -storetype PKCS12 -keystore "$ANDROID_KEYSTORE" -alias ggxiangqi \
      -storepass:env ANDROID_KEYSTORE_PASSWORD -keyalg RSA -keysize 2048 -validity 3650 \
      -dname "CN=ggxiangqi Preview"
    ;;
  release)
    : "${ANDROID_KEYSTORE_PASSWORD:?Missing release password}"
    if [[ -n "${ANDROID_KEYSTORE_BASE64:-}" ]]; then
      ANDROID_KEYSTORE="$tmp/keystore.p12"
      printf '%s' "$ANDROID_KEYSTORE_BASE64" | base64 --decode > "$ANDROID_KEYSTORE"
      unset ANDROID_KEYSTORE_BASE64
    fi
    : "${ANDROID_KEYSTORE:?Missing release keystore}"
    ;;
  *) echo "Usage: $0 [preview|release]" >&2; exit 2 ;;
esac
"$tools/apksigner" sign --ks "$ANDROID_KEYSTORE" --ks-key-alias ggxiangqi \
  --ks-pass env:ANDROID_KEYSTORE_PASSWORD --v4-signing-enabled false \
  --out "$tmp/ggxiangqi.apk" "$out/$variant-unsigned.apk"
"$tools/zipalign" -c 4 "$tmp/ggxiangqi.apk"
"$tools/apksigner" verify --verbose --print-certs "$tmp/ggxiangqi.apk"
mv "$tmp/ggxiangqi.apk" "$out/ggxiangqi.apk"
(cd "$out" && sha256sum ggxiangqi.apk > ggxiangqi.apk.sha256)
