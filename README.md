# Rosie's Game House | migration snapshot

A React, TypeScript and Vite collection of mini-games. This ZIP is based on the source recovered for the December 10, 2026 rehost. It is a clean starting point for a new repository, not a mirror of the old repository or a backup of the production service.

## Build locally

Use Node.js 22 and npm. From this directory:

```sh
npm ci
npm run lint
npm run build
npm run preview
```

Use `npm run dev` for development. The output is in `dist/`. The `#/` hash router and relative asset paths work from a static host or repository subpath. Use `/?chess-demo#/play/chess` to test the local chess demo. `src/games/` contains games; `src/map/` contains the house map; `scripts/check-*.ts` contains game checks. For example: `npx tsx scripts/check-map.ts`.

## What's out of this copy

- No Git history, remotes, branches, tags, release data, CI workflow, or Android project tree. This is a web source snapshot. Start a fresh repository if migrating it. `capacitor.config.ts` is retained for reference only.
- The 49 original image, sound and video files weren't in the recovered source. Generic image placeholders, silent audio and neutral clips stand in for the public runtime paths; see `MISSING-ASSETS.txt`. Replace them with reviewed assets. Keep third-party credits in `CREDITS.md` if restoring original sound effects.
- The private household dashboard, its records, production identifiers, and account details are not included. The house and neighborhood maps and identifying route details were replaced or generalized for this copy. It does not include the later, unreleased nudge fix.
- Cloud sync and online chess are off by default. The sample environment file has no values. To migrate cloud features, create a separate project, replace the legacy event-provenance design, and implement and test private Firestore rules and sign-in allowlists before connecting. Do not reuse the household backend, copy its data, or enable automatic notifications from legacy records. Vite's `VITE_` settings go into the browser bundle; never use them for server secrets. Use only test identities for development.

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
