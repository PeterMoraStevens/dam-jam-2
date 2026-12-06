# DamJam

Your music library. Search YouTube, add songs, then play, queue, favorite and organize them into playlists.
Start a **jam** to listen with friends: everyone adds songs, likes push songs up the queue, there's a chat and a
leaderboard, and an awards ceremony when the host ends it.
Built with Next.js, Convex (database, sync, file storage, auth) and the [8bit](https://8bit.cnlibs.com/docs) UI library.

## How it works

```
browser ──(Convex sync)──► Convex ◄──(subscribe / claim jobs)── worker (yt-dlp + ffmpeg)
                             │                                      │
                             └──────── file storage ◄── upload m4a ─┘
```

- **Convex** stores users, a shared `songs` catalog (one row per YouTube video, so audio is downloaded once
  for everyone), libraries, favorites, playlists, and each user's queue and player state. The audio lives in
  Convex file storage.
- **The worker** (`worker/index.mts`) is a small Node process. Convex functions can't run binaries, so the
  worker subscribes to `worker.pending`, claims search and download jobs, runs `yt-dlp`, and uploads the audio
  to Convex.
- **Prefetching:** every queue change (`convex/lib.ts` → `prefetchQueue`) moves the current song and the next
  3 to the front of the download line (priority 0 and 1, ahead of library downloads at 2). The player also
  preloads the next track's audio in the browser.

## Running it

Requirements: Node 20+, `ffmpeg`, and a **recent** `yt-dlp` (YouTube changes often. Old versions fail with
`HTTP Error 403`, so update with `pip install -U "yt-dlp[default]"` or `brew upgrade yt-dlp`).

Run these in three terminals:

```bash
npm run convex   # Convex backend (pushes convex/ on save)
npm run dev      # Next.js on http://localhost:3000
npm run worker   # yt-dlp worker: needed for searching and downloading
```

The worker reads `NEXT_PUBLIC_CONVEX_URL` and `WORKER_SECRET` from `.env.local`. The same `WORKER_SECRET` must
be set on the Convex deployment (`npx convex env set WORKER_SECRET <value>`).

Optional worker settings (env vars): `YT_DLP_PATH`, `DOWNLOAD_CONCURRENCY` (default 2),
`MAX_DURATION_SEC` (default 1800), `SEARCH_RESULTS` (default 12), and `YT_DLP_JS_RUNTIME` (defaults to the
Node running the worker; YouTube extraction needs a JS runtime).

## Jams

- Playback is server-driven: the jam stores the current entry and when it started (`convex/jams.ts`). Every
  listener seeks to the shared position (`components/jam/useJamAudio.ts`, which corrects for clock skew), and a
  scheduled function moves on when the song ends. Songs that are still downloading start when the worker
  finishes them.
- The queue is a priority queue: `rank = likes × 1e13 − addedAt`, so the most-liked songs play first and ties go
  to whoever queued first. A song that's already queued or playing can't be added again, and you can't like your
  own pick.
- Ending a jam computes the awards (Crowd Favorite, Most Loved, Head Selector, Biggest Fan, Chatterbox). They show
  up in the ceremony and as trophies on profiles.

## Deploying (Coolify + self-hosted Convex)

1. **Convex functions:** `npm run convex:prod -- deploy`. This reads `CONVEX_SELF_HOSTED_URL` and
   `CONVEX_SELF_HOSTED_ADMIN_KEY` from the repo root `.env`. Any other CLI command works the same way, for example
   `npm run convex:prod -- logs` or `npm run convex:prod -- env list`. Re-run the deploy whenever `convex/` changes.
2. **App + worker:** in Coolify, add a *Docker Compose* resource for this repo with base directory `/client`. It
   uses `docker-compose.yml`, which builds `Dockerfile` (web) and `worker/Dockerfile`. Set these environment
   variables:
   - `NEXT_PUBLIC_CONVEX_URL`: the self-hosted backend URL (same as `CONVEX_SELF_HOSTED_URL`); needed at build time
   - `WORKER_SECRET`: the value in the root `.env`, which is also set on the self-hosted deployment
3. Attach your domain to the `web` service (port 3000).

The self-hosted backend must have `CONVEX_CLOUD_ORIGIN` / `CONVEX_SITE_ORIGIN` set to its public URLs, since
audio file URLs and auth tokens are built from them. The worker updates yt-dlp on every start (set
`YT_DLP_AUTO_UPDATE=0` to turn that off).

## Layout

- `convex/`: schema, auth (username + password via Convex Auth), `library`, `playlists`, `queue`, `search`,
  and `worker` functions
- `worker/`: the yt-dlp worker
- `components/player/`: `PlayerProvider` (audio element, queue sync, preloading, media keys) and `PlayerBar`
- `components/songs/`: song rows, lists, and actions (toast feedback for every action)
- `components/jam/`: jam room, synced audio, queue, chat, leaderboard, ceremony
- `components/profile/`: avatars and profile dialog; `app/profile` edits your profile
- `components/Landing.tsx`: signed-out home page
- `scripts/convex-prod.mjs`: runs the Convex CLI against the self-hosted backend
- `components/ui/`: 8bit components (`npx shadcn@latest add https://8bit.cnlibs.com/r/<name>.json`)
