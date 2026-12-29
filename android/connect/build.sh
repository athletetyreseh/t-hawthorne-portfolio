#!/bin/sh
set -eu
cd "$(dirname "$0")"
: "${BT:?Android build tools directory}" "${PLATFORM:?path to android.jar}" "${SIGNING_DIR:?path to protected PKCS12 and passphrase}"
out=$(mktemp -d)
mkdir -p "$out/classes"
"$BT/aapt2" compile --dir res -o "$out/res.zip"
"$BT/aapt2" link -I "$PLATFORM" --manifest AndroidManifest.xml -o "$out/unsigned.apk" "$out/res.zip"
java -m jdk.compiler/com.sun.tools.javac.Main -source 8 -target 8 -bootclasspath "$PLATFORM" -d "$out/classes" MainActivity.java
java -m jdk.jartool/sun.tools.jar.Main cf "$out/app.jar" -C "$out/classes" .
"$BT/d8" --min-api 26 --lib "$PLATFORM" --output "$out" "$out/app.jar"
(cd "$out" && zip -q unsigned.apk classes.dex)
"$BT/zipalign" -f 4 "$out/unsigned.apk" "$out/aligned.apk"
"$BT/apksigner" sign --ks "$SIGNING_DIR/release.p12" --ks-pass "file:$SIGNING_DIR/password" --out "$out/OnWatch-Connect.apk" "$out/aligned.apk"
"$BT/apksigner" verify --verbose "$out/OnWatch-Connect.apk"
"$BT/aapt" dump badging "$out/OnWatch-Connect.apk" | head -12
cp "$out/OnWatch-Connect.apk" "$SIGNING_DIR/OnWatch-Connect.apk"
sha256sum "$SIGNING_DIR/OnWatch-Connect.apk"
