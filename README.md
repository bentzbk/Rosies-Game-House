# Rosie's Game House

A React, TypeScript and Vite collection of mini-games set in Rosie's house. Every push to `main` builds the site and publishes it as an app at https://home-dashboard-bs.web.app/ (Firebase Hosting). The old address, https://bentzbk.github.io/Rosies-Game-House/, forwards there.

## Build locally

Use Node.js 22 and npm. From this directory:

```sh
npm ci
npm run lint
npm run build        # or npm run build:site for the full site with /home/
npm run preview
```

Use `npm run dev` for development. The output is in `dist/`. The `#/` hash router and relative asset paths work from a static host or repository subpath. Use `/?chess-demo#/play/chess` to open chess for two players on one device.

## Where things live

- `src/games/<id>/`: one folder per game, with `meta.ts` (title, room, map spot, blurb) and `index.tsx`. Games are registered in `src/games/registry.ts`.
- `src/map/`: the house map. `layout.ts` holds the rooms and the game spots.
- `src/shared/`: shared code, including saved progress (`storage.ts`), optional cloud sync (`sync.ts`), the language (`kidsMode.ts`) and the owners' own version (`extras.ts`).
- `src/online/`: sign-in, invite links and online games for two devices. `server/` is the server behind it, see [server/README.md](server/README.md).
- `scripts/check-*.ts`: checks for the map and each game. Run one with `npx tsx scripts/check-map.ts`.
- `public/assets/`: pictures and sounds. Credits are in `CREDITS.md`.
- `home/`: the household dashboard (`2-index.html`), which is the phone in the living room. `heart.html` only sends an old address on to it. `demo.js` is made-up data for the test copy only (`home/?demo`).
- `public/dashboards/finance/`: the household's finance page. `?demo` shows made-up data. Real data is only in Firestore, behind the rule in `finance-rules/`, brought there by `finance-sync/`, and never in this repository: no shop names, sorting rules or amounts.
- `lists-sync/`: the hourly Google script that brings household bills and shared events into the phone's lists. See its README.
- `.github/workflows/`: `deploy-app.yml` puts the app live, `deploy-pages.yml` keeps the old address forwarding, and the checks that run on every pull request.

## How changes land

AI assistants: read `AGENTS.md` first.

Work on a branch and open a pull request. The checks (type check, every `scripts/check-*.ts`, and a production build) run on the pull request. Merging to `main` publishes the site.

## The installable app

`npm run build:app` makes the same site as an app that installs from the browser, works offline and updates itself. That is what goes live. `npm run build:site` makes the old address: a page that forwards, and the dashboards.

- `app/build.mjs` adds the household dashboard at `/home/`, brings the fonts and the Firebase code into the site, adds `app/app.js` to every page and lists every file in `sw.js`.
- `app/sw.js` keeps all of it on the device. A new version is fetched in the background, only the files that changed, and the page switches over on the house map or on a dashboard, never in the middle of a game.
- `app/app.js` handles updates, installing, alerts and the bar at the bottom (the house is always first), and refreshes the home lists while someone is on the games.
- Everything starts from the house map. All settings are on one page, `src/settings/Settings.tsx` (`#/settings`). Don't add a switch anywhere else: a new kind of alert gets a line there and a name in `AlertKind`.
- `node app/test.mjs dist` plays the whole thing through: install, no connection, a new version.
- `public/dashboards/finance/finance.css` repeats the look of `home/2-index.html` (colours, cards, buttons). Change them together.
- A dashboard that reads from Drive keeps its last copy with `public/dashboards/shared/offline-copy.js`. Use the same file for a new dashboard.
- The branch `claude/phone-app` can be put at a test address in Firebase (`.github/workflows/test-app.yml`, commit message with `[publish]`).

### A trip in the app

The phone's Trips page shows entries of type `trip` from the private lists. Nothing about a real trip belongs in this repo, and `home/demo.js` only has a made-up one. An entry has `text` (its name), `from` and `to` (days, like `2030-01-31`) and two pieces of JSON kept as text:

- `data`: `{stops, pack}`. A stop has `id`, `name`, `icon`, `from`, `to` and `days`, and may have `city` (for the map links), `at` (`[latitude, longitude]` with one decimal, for the weather), `who`, `main` (gives it the big card), `line`, `stay` (a name, then lines), `open` (what isn't settled) and `know`. A day is `[day, title, [[time, what, note, state], ...]]`, and a state is `booked`, `idea`, `open` or nothing.
- `places`: `[[stop id, kind, name, where, hours, note], ...]`.

The phone's first page shows the weather and what to wear, then the next seven days, then to-dos. The weather comes from Open-Meteo (free without a key for a private page with no ads; the credit line has to stay) for this phone's own location if someone turned that on, else this person's stop on a trip, else home. Home is an entry of type `place` with `text` and `at` (`"latitude,longitude"`).

A to-do's `status` is empty for open, or a key of `STATUS` in `home/2-index.html` (`hold` today). Add a line there for a new one. A bill has `text`, `due`, `amount`, `currency`, `link`, `done` and `paid` (the day). An entry with a `src` comes from `lists-sync/` and can't be deleted on the phone.

Leave out booking codes, prices, phone numbers and the addresses of private homes.

## History of this copy

This repository started on December 14, 2026 from a recovered source snapshot, without the old repository's history. Since then the original pictures and sounds, the original map and the dashboard redirect have been restored. The Android project and the old `docs` folder are not in this copy; `capacitor.config.ts` is kept for reference only.

Everyone signs in with Google, and Ben, Shay or an admin lets each new person in once, on the Users tab (`#/players`). There are no passwords. `public/privacy.html` tells players what is kept: change it whenever that changes.

Cloud sync and the old Firebase chess board (`src/games/chess/household.tsx`) are off by default, and the sample environment file has no values. To turn on cloud features, use a separate project with private Firestore rules and a sign-in allowlist tested first. Do not reuse the household backend or copy its data. Vite's `VITE_` settings go into the browser bundle, so never use them for secrets.

### House map and dashboard

The game map uses the original hand-drawn floor-plan layout. No other real-world household data (addresses, routes, venues, accounts) belongs in this repo.

The household dashboard is `home/2-index.html`, live at https://home-dashboard-bs.web.app/home/. It has its own Google sign-in, and its lists are in Firestore, never in this repository.

## One app for everybody

There is one address, https://home-dashboard-bs.web.app/. Who you are decides what you see (`src/online/Gate.tsx`, `server/src/players.ts`):

| Who | Sees |
| --- | --- |
| Signed out, waiting for a yes, or blocked | The sign-in or waiting page, nothing of the house |
| Allowed | Every game, alone and online, in the clean version |
| Admin | The same, plus the Users tab, to allow and block people |
| Owner (Ben and Shay) | Everything: the phone with the home lists, and their own version of the games. Both are equal, they choose the admins, and nobody can change or block them |

- **The gate stops** people at the front door of the app, online play, the Users tab and the owners' texts, and the game server checks each of those itself. The home lists have their own rules in Firestore. **It doesn't hide the games' code and pictures**: this repository and the site's files are public, so keep anything private or not fit for children out of both.
- **Clean is the only version in here.** Ben and Shay's own jokes are a small pack on the game server that only they can load (`src/shared/extras.ts`, `GET /api/extras`). It stays in memory, so signed out, offline or unknown always means clean, and so do online games. `npx tsx scripts/check-clean.ts` looks for words and pictures that don't belong here.
- **English and Hebrew.** Every text is `t('English', 'עברית')` from `src/shared/kidsMode.ts`. People choose in Settings or on the sign-in page; it is remembered on the device (`gh-lang`) and on the account. Right-to-left comes with it. Run a check in Hebrew with `GH_LANG=he npx tsx scripts/check-<id>.ts`. The household's finance page is in English only.
- An old `?kids=1` link opens the same app.
- To look at the house without signing in while developing, put a player in the browser's storage: `localStorage.setItem('rg-player', JSON.stringify({ token: '', me: { id: 'x', name: 'Dev', standing: 'ok', admin: false, owner: false } }))`.
