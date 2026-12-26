# The game server

Accounts, invite links and two-player games for the site. It is one Cloudflare Worker, `rosies-game-house-play`, with two kinds of Durable Object:

- `Players` (`src/players.ts`), one for everybody: accounts, sign-ins and each player's list of games.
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
npx wrangler@4 dev --var GOOGLE_CLIENT:test-client --var OWNERS:owner@example.com --var FAKE_GOOGLE:http://localhost:8799
node test/two-players.mjs http://localhost:8787      # plays whole games between two connections
# alerts: start the server with --var LISTS_PROJECT:test-lists too, then
node test/alerts.mjs http://localhost:8787
```

To use a local server from the site: `VITE_GAME_SERVER=http://localhost:8787 npm run dev`. The Checks workflow runs the same test on every pull request.

The three settings are for tests: they swap Google for a pretend one that the test runs itself (`test/fake-google.mjs`). Never set `FAKE_GOOGLE` on the published server, because then anyone could sign in as anyone.

## Settings on the published server

- `HOME`, in `wrangler.jsonc`: the site's address. Pages opened at the server's own address go there.
- `GOOGLE_CLIENT`, in `wrangler.jsonc`: the client ID from the Google Cloud project "Rosie's Game House". Its one redirect address is this server's `/api/google/done`. There is no client secret.
- `OWNERS`: the owner's Google addresses, separated by commas. They approve everyone else and choose the admins. This is a secret: `npx wrangler@4 secret put OWNERS`. Never write it in the repository.

## Alerts

Each phone chooses what it hears about (`AlertKind` in `src/push.ts`). Someone signed in to the home lists is signed in for the games too (`POST /api/home/player`), and is approved like anyone else.

Phones that ask for it hear about their turn, a taken invite, a rematch and the end of a game, unless they have that game open. The home lists' page can also tell the rest of the household what was added to the shopping list (`/api/home/added`). It shows its Firebase sign-in, and the server asks the lists themselves whether that account may read them. The same two people can send each other a heart (`/api/home/heart`). Hearts are kept for 90 days, so one that no phone took still shows in the app, and goes out as an alert once the other one turns alerts on.

The Android widget (`heart-widget/`) sends hearts without a page. The signed-in heart page asks for a one-time code (`/api/home/widget`), and the app trades it, with a secret only it has, for a key of its own (`/api/widget/link`). The key can send hearts and see the last one, nothing else (`/api/widget`). The server keeps only its fingerprint, and the heart page can cancel it.

What is sent can be read only by the phone (`src/push.ts`), and it goes only to browsers' own delivery services.

The server makes the pair of keys that alerts are signed with the first time they are needed, and keeps them in `Players`. If they are ever lost, everyone has to turn alerts on again. `LISTS_PROJECT` in `wrangler.jsonc` is the Firebase project of the lists.

## Publish it

Merging to `main` publishes the site, but not this server. Publish it from this folder with `npx wrangler@4 deploy`, signed in to the Cloudflare account that owns it. Publish the server before the site when both change. Players and games stay as they are.
