#!/bin/sh
# Builds the widget app without Google's own tools:
#   sudo apt-get install aapt apksigner zipalign dalvik-exchange libandroid-23-java
#   KEYSTORE=/private/heart.jks KEYPASS_FILE=/private/heart.pass heart-widget/build.sh out/
# The key that signs it is never in this repository. An update installs over the old app only when the same key signs it.
set -eu
HERE=$(cd "$(dirname "$0")" && pwd); mkdir -p "$1"; OUT=$(cd "$1" && pwd); W=$(mktemp -d)
SDK=${ANDROID_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}
CODE=1; NAME=1.0
mkdir "$W/gen" "$W/classes"
aapt package -f -m -J "$W/gen" -M "$HERE/AndroidManifest.xml" -S "$HERE/res" -I "$SDK" -0 arsc \
  --min-sdk-version 26 --target-sdk-version 34 --version-code $CODE --version-name $NAME -F "$W/app.apk"
javac -nowarn -Xlint:-options -source 8 -target 8 -encoding UTF-8 -bootclasspath "$SDK" -d "$W/classes" \
  "$W"/gen/com/bbk/gamehouseheart/R.java "$HERE"/src/com/bbk/gamehouseheart/*.java
dalvik-exchange --dex --min-sdk-version=26 --output="$W/classes.dex" "$W/classes"
(cd "$W" && aapt add app.apk classes.dex >/dev/null)
zipalign -f 4 "$W/app.apk" "$W/aligned.apk"
apksigner sign --ks "$KEYSTORE" --ks-pass "file:$KEYPASS_FILE" --min-sdk-version 26 --out "$OUT/GameHouseHeart-$NAME.apk" "$W/aligned.apk"
cp -r "$W/classes" "$OUT/"
apksigner verify --min-sdk-version 26 "$OUT/GameHouseHeart-$NAME.apk" && ls -l "$OUT/GameHouseHeart-$NAME.apk"
