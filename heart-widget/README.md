# The heart widget

A small Android app with one home screen widget: a tap sends the other person of the home lists a heart, without opening anything. A web app can't put a widget on a home screen, so this is separate from the installed site.

- **Linking:** the app opens the heart page (`/heart/?widget=…`) with a fingerprint of a secret. The signed-in page gets a one-time code from the game server and hands it back, and the app trades code and secret for its own key. The key can only send hearts and see the last one. "Unlink" on the heart page or in the app cancels it.
- **Sending:** one heart is written down before it goes and has a number, so a lost answer never makes it two. With no signal, that one waits and Android sends it later. Taps within five seconds of the last one do nothing.
- **Permissions:** internet and network state. Android asks the person about neither.
- **Changes:** most of what the widget says can come from the server (`say` in the answer to `/api/widget`), so the app rarely needs a new version.

`build.sh` builds it without Google's tools, and `test/run.sh` runs its own code against a pretend phone and server. Neither shows what a real Android draws. The signing key is not in this repository.
