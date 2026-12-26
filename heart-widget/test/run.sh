#!/bin/sh
# Runs the widget's own code on this computer, without a phone: sudo apt-get install libandroid-json-java; heart-widget/test/run.sh
set -eu
HERE=$(cd "$(dirname "$0")/.." && pwd); W=$(mktemp -d); JSON=${JSON_JAR:-/usr/share/java/com.android.json.jar}
# MainActivity is only screens, so an empty one stands in for it; the numbers in R don't matter here
mkdir -p "$W/com/bbk/gamehouseheart"
echo 'package com.bbk.gamehouseheart; public class MainActivity { }' > "$W/com/bbk/gamehouseheart/MainActivity.java"
echo 'package com.bbk.gamehouseheart; class R { static class drawable { static final int heart = 1, heart_wait = 2, heart_going = 3, heart_sent = 4; } static class id { static final int card = 11, heart = 12, say = 13, from = 14; } static class layout { static final int widget = 21; } }' > "$W/com/bbk/gamehouseheart/R.java"
S="$HERE/src/com/bbk/gamehouseheart"
javac -nowarn -d "$W/out" -cp "$JSON" $(find "$HERE/test" "$W/com" -name '*.java') "$S/Hearts.java" "$S/HeartWidget.java" "$S/TapReceiver.java" "$S/SendJob.java"
java -Djava.net.useSystemProxies=false -cp "$W/out:$JSON" com.bbk.gamehouseheart.WidgetTest
