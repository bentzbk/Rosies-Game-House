# The game server

Accounts, invite links and two-player games for the site. It is one Cloudflare Worker, `rosies-game-house-play`, with two kinds of Durable Object:

- `Players` (`src/players.ts`), one for everybody: names, sign-ins and each player's list of games.
- `Table` (`src/table.ts`), one for each game: both seats, whose turn it is, the clock and the last turn.

It runs on Cloudflare's free plan, which allows 100,000 requests a day. Over the limit it stops until midnight UTC, and nothing is charged.

## What it keeps

A player's name, a salted hash made from the password (never the password), sign-ins, and the games. No email address or phone number. Unused invites go after 30 days, finished games after 60, and games nobody has touched for a year.

## How a game works

1. A signed-in player makes a table and gets a link, `#/t/<id>`. The first signed-in person to accept takes the other seat, and then the link only opens the game for those two.
2. "By turns" and "live" are the same game. Every turn is stored before it is passed on, so either player can leave and come back. Live adds a start when both are present, and clocks in chess.
3. The server checks every chess move with the site's own rules (`src/games/chess/rules.ts`). A Slugs turn comes from the phone of the player whose turn it is. The server checks whose turn it is and passes the result on.

What the two sides say to each other is in `src/online/protocol.ts`.

## Run and test it

```sh
cd server
npx wrangler@4 dev                                   # http://localhost:8787
node test/two-players.mjs http://localhost:8787      # plays whole games between two connections
```

To use a local server from the site: `VITE_GAME_SERVER=http://localhost:8787 npm run dev`. The Checks workflow runs the same test on every pull request.

## Publish it

Merging to `main` publishes the site, but not this server. Publish it from this folder with `npx wrangler@4 deploy`, signed in to the Cloudflare account that owns it. Publish the server before the site when both change. Players and games stay as they are.

The optional `SITE` setting makes the server also show a test copy of the site at its own address, from a folder of built files. Leave it out when there is nothing to try.
