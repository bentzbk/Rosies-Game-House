# Rosie's Game House

A React, TypeScript and Vite collection of mini-games set in Rosie's house. Every push to `main` builds the site and publishes it to GitHub Pages at https://bentzbk.github.io/Rosies-Game-House/.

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
- `src/shared/`: shared code, including saved progress (`storage.ts`), optional cloud sync (`sync.ts`) and kids mode (`kidsMode.ts`).
- `src/online/`: sign-in, invite links and online games for two devices. `server/` is the server behind it, see [server/README.md](server/README.md).
- `scripts/check-*.ts`: checks for the map and each game. Run one with `npx tsx scripts/check-map.ts`.
- `public/assets/`: pictures and sounds. Credits are in `CREDITS.md`.
- `home/`: the `/home/` redirect to the household dashboard, plus `2-index.html`, a reference copy of the dashboard page that is not deployed from here.
- `.github/workflows/`: the GitHub Pages deploy, and the checks that run on every pull request.

## How changes land

AI assistants: read `AGENTS.md` first.

Work on a branch and open a pull request. The checks (type check, every `scripts/check-*.ts`, and a production build) run on the pull request. Merging to `main` publishes the site.

## History of this copy

This repository started on December 14, 2026 from a recovered source snapshot, without the old repository's history. Since then the original pictures and sounds, the original map and the dashboard redirect have been restored. The Android project and the old `docs` folder are not in this copy; `capacitor.config.ts` is kept for reference only.

Everyone can play as a guest. Signing in with Google is only for playing a friend on another device, and the owner or an admin approves each account on the page `#/players`. There are no passwords. `public/privacy.html` tells players what is kept: change it whenever that changes.

Cloud sync and the old Firebase chess board (`src/games/chess/household.tsx`) are off by default, and the sample environment file has no values. To turn on cloud features, use a separate project with private Firestore rules and a sign-in allowlist tested first. Do not reuse the household backend or copy its data. Vite's `VITE_` settings go into the browser bundle, so never use them for secrets.

### The shopping list in Chop List

Chop List is the one place where this site talks to the household dashboard, at Ben's request. `src/games/chop-list/household.ts` asks the dashboard's Firebase project for the open items of the Shopping list, after a sign-in with a Google account that the dashboard already accepts. It is read only, the items stay in memory while the game is open, and guests get a made-up practice list. The dashboard's own database rules decide who may read. For the sign-in window to open, the site's address has to be on that project's list of authorized domains (Firebase, Authentication, Settings). Never put real list items in this repo, its tests or a pull request.

### House map and dashboard

The game map uses the original hand-drawn floor-plan layout. No other real-world household data (addresses, routes, venues, accounts) belongs in this repo.

The `/home/` route forwards to the existing household dashboard at https://home-dashboard-bs.web.app/home/, which keeps its own Google sign-in. The dashboard app itself is not part of this public build.

## Kids mode (example)

Add `?kids=1` to the URL (e.g. `/?kids=1#/`) for a kids' version: the house
map shows only Cabinet Breaker, Roomba Fling, Tidy the Closet, Turtle vs
Bunny Race, Rosie's Big Walk, Garden Defense, Jerusalem Boulevard Runner and
Squeegee Survival; other games cannot be opened even by direct link; the
home-dashboard link is hidden; and Tidy the Closet's bonus thong becomes a
golden bone (art, sound and text), its time-out trivia questions are friendly
ones, and the whole kids' version is in Hebrew (RTL, `t(en, he)` in
`src/shared/kidsMode.ts`). Without the parameter the regular version
is unchanged (English). See `src/shared/kidsMode.ts`.
