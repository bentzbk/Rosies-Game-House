# The game server

Accounts, invite links and two-player games for the site. It is one Cloudflare Worker, `rosies-game-house-play`, with two kinds of Durable Object:

- `Players` (`src/players.ts`), one for everybody: accounts, sign-ins, each player's list of games, and the way to the house's lights and vacuum.
- `Table` (`src/table.ts`), one for each game: both seats, whose turn it is, the clock and the last turn.

It runs on Cloudflare's free plan, which allows 100,000 requests a day. Over the limit it stops until midnight UTC, and nothing is charged.

## Signing in

Google is the only way in. There are no passwords.

1. The page makes a secret, keeps it, and opens `/api/google/start` with the secret's fingerprint. The server sends the browser on to Google and asks only for name and email.
2. Google posts a signed statement to `/api/google/done`. The server checks it (`src/google.ts`) and sends the browser back to the page with a one-time code. That works only at the site's own addresses, listed as `HOMES` in `src/worker.ts`.
3. The page trades the code and its secret for a sign-in, which it keeps in the browser.

A new account waits until an admin approves it on the page `#/players`. Only admins can load that list, because it holds each person's Google name and email. The owner's accounts are admins and can make any approved player one. Admins approve, decline and remove players. Only the owner makes and unmakes admins, removes one, or deletes an account, and nobody can change the owner's accounts. The server checks all of this in `decide` (`src/players.ts`). Everyone else sees the name a player picked.

It keeps Google's number for the account, name, email, the player's name, sign-ins and games. Unused invites go after 30 days, finished games after 60, and games nobody has touched for a year. Change `public/privacy.html` when any of this changes.

## How a game works

1. An approved player makes a table and gets a link, `#/t/<id>`. The first approved player to accept takes the other seat, and then the link only opens the game for those two.
2. "By turns" and "live" are the same game. Every turn is stored before it is passed on, so either player can leave and come back. Live adds a start when both are present, and clocks in chess.
3. The server checks every chess move with the site's own rules (`src/games/chess/rules.ts`). A Slugs turn comes from the phone of the player whose turn it is. The server checks whose turn it is and passes the result on.

What the two sides say to each other is in `src/online/protocol.ts`.

## Run and test it

```sh
cd server
npx wrangler@4 dev --var GOOGLE_CLIENT:test-client --var OWNERS:owner@example.com,second@example.com:he --var FAKE_GOOGLE:http://localhost:8799 --var LINE_MS:1000
node test/two-players.mjs http://localhost:8787      # plays whole games between two connections
# alerts, and lights and vacuum: start the server with --var LISTS_PROJECT:test-lists too, and wait ten seconds between tests
node test/alerts.mjs http://localhost:8787
node test/devices.mjs http://localhost:8787
```

To use a local server from the site: `VITE_GAME_SERVER=http://localhost:8787 npm run dev`. The Checks workflow runs the same test on every pull request.

The settings are for tests: they swap Google for a pretend one that the test runs itself (`test/fake-google.mjs`), and make the line to the phone at home quicker. Never set `FAKE_GOOGLE` on the published server, because then anyone could sign in as anyone.

## Settings on the published server

- `HOME`, in `wrangler.jsonc`: the site's address. Pages opened at the server's own address go there.
- `GOOGLE_CLIENT`, in `wrangler.jsonc`: the client ID from the Google Cloud project "Rosie's Game House". Its one redirect address is this server's `/api/google/done`. There is no client secret.
- `OWNERS`: the owners' Google addresses, separated by commas, each with the language it starts in if you like (`someone@example.com:he`). Owners are equal: they approve everyone else, choose the admins, get the extra texts and pictures (`GET /api/extras`), and nobody can change or block them. This is a secret: `npx wrangler@4 secret put OWNERS`. Never write it in the repository.

## Alerts

Each phone chooses what it hears about (`AlertKind` in `src/push.ts`). Someone signed in to the home lists is signed in for the games too (`POST /api/home/player`), and is approved like anyone else.

Phones that ask for it hear about their turn, a taken invite, a rematch and the end of a game, unless they have that game open. The home lists' page can also tell the rest of the household what was added to the shopping list (`/api/home/added`). It shows its Firebase sign-in, and the server asks the lists themselves whether that account may read them. The same two people can send each other a heart (`/api/home/heart`). Hearts are kept for 90 days, so one that no phone took still shows in the app, and goes out as an alert once the other one turns alerts on. A phone counts by its Google account: whether it was signed up from the lists or from the games, hearts and shopping reach it.

What is sent can be read only by the phone (`src/push.ts`), and it goes only to browsers' own delivery services.

The server makes the pair of keys that alerts are signed with the first time they are needed, and keeps them in `Players`. If they are ever lost, everyone has to turn alerts on again. `LISTS_PROJECT` in `wrangler.jsonc` is the Firebase project of the lists.

## Lights and vacuum

Google shows a home's devices only to an app on an Android phone that is signed in to that home. So one phone at home is the link, and everyone else just uses the page (`src/devices.ts`, and `#devices` in `home/2-index.html`). No device is named in this repository, and nothing shows on the page until a link has sent its list. A device added to the home later shows up by itself.

1. The link makes a secret of 32 random bytes, written as 64 hex letters, and keeps it. It opens `home/#devices/link/<SHA-256 of that text>`, and someone of the household says yes there. The secret itself never leaves the phone except to this server. There is one link at a time; a new one takes over.
2. The link opens a WebSocket at `/api/link/ws` with `Authorization: Bearer <secret>`. It gets a 401 until step 1 is done.
3. It sends `{"t":"all","devices":[...]}` when it connects and when devices come or go, and `{"t":"one","device":{...}}` when one changes. A device is `{id, name, room, kind, online, on, doing, acts}`. `kind` is `light`, `plug`, `switch`, `fan`, `vacuum` or `other`; `acts` are the ones it can do of `on`, `off`, `start`, `pause`, `dock`; `doing` is for vacuums: `docked`, `cleaning`, `paused`, `returning`, `stuck`. The server drops everything else, so locks, doors, alarms and ovens can't get onto the page.
4. A tap comes as `{"t":"do","n":...,"id":...,"act":...,"until":...}`. The link does it only before `until` (milliseconds since 1970), and answers `{"t":"did","n":...,"ok":true}`, or `"ok":false` with `"why":"offline"` if the device can't be reached. Taps aren't kept for later: with the link offline, the page says so.
5. The link may send the text `ping` at any time and gets `pong`. The server sends `{"t":"hi"}` about once a minute, so the line isn't dropped while the phone sleeps. The link ignores it, and anything else it doesn't know.

Pages ask at `POST /api/home/devices` with their Firebase sign-in, like the hearts, so only the household can look or switch. The body is empty to look, `{id, act}` to switch, `{link}` or `{unlink: true}`. The server keeps the devices' names, rooms and last state until the phone is unlinked.

## Publish it

Merging to `main` publishes the site, but not this server. Publish it from this folder with `npx wrangler@4 deploy`, signed in to the Cloudflare account that owns it. Publish the server before the site when both change. Players and games stay as they are.
