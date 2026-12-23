# SignLane web client

The website: Next.js (App Router), Tailwind CSS, shadcn/ui, react-pdf and signature_pad. It talks to `esign-server` only through its web address.

## Run it

Start `esign-server` first. Then:

    pnpm install
    cp -n .env.example .env
    pnpm dev            # http://localhost:3200

Or in Docker. It joins the server's Docker network, so the server has to be running:

    docker compose up -d --build

## Settings

There is one: `API_URL`, the address where the backend answers. It is `http://localhost:4002` in `.env.example`, and written into the build, so build again after changing it. The browser never calls that address directly: the website passes `/api` on, which keeps login cookies on one address.

Everything else, such as the public address and where files are stored, is set in `esign-server`. The website asks for it while it runs.

In Docker you need no `.env` at all, because the backend is always called `api` there. When it runs on another machine, change that one address and the network in `docker-compose.yml`.

## Scripts

| Command | What it does |
|---|---|
| `pnpm build`, `pnpm start` | Builds and runs the website |
| `pnpm typecheck`, `pnpm test` | Checks |
| `pnpm test:e2e` | Browser tests of the whole product. They start the server project themselves and expect it at `../esign-server` (`SERVER_DIR` changes that). Do not run them together with the server's own tests, because they share ports |
| `pnpm shared:sync` | Copies `src/shared` from the server project. Never change that folder here |

## Folders

- `src/app`: the pages
- `src/components`: buttons, dialogs, the editor, the signing screens
- `src/lib`: small helpers
- `src/shared`: the rules both projects follow, copied from the server
- `e2e`, `test`: browser tests and unit tests. Screenshots go to `e2e/shots`
- `ops`: the Caddy settings for HTTPS

## Identity and embeds

The app logo and seal are in `public/brand`. The App Router serves the favicon, Apple icon and social images from `src/app`. Manifest icons are in `public/icons`. Bump the cache version in `public/sw.js` when changing the offline logo files.

Embedded frames send `{ source: "signlane", type, id }` to the allowed parent origin. Update existing host listeners to match this source and continue checking the sending origin and frame.
