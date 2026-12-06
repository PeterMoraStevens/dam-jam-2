/**
 * DamJam download worker.
 *
 * Convex functions can't run binaries, so this small Node process does the
 * yt-dlp work. It subscribes to `worker.pending` (no polling): whenever a
 * song is queued for download or a YouTube search is requested, it claims the
 * job, runs yt-dlp, uploads the audio to Convex file storage and reports back.
 *
 * Songs are claimed in priority order (playing now → up next → library), which
 * is what makes queue prefetching work.
 *
 * Run with `npm run worker`. Needs yt-dlp and ffmpeg on PATH.
 */
import { spawn } from "node:child_process";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { ConvexClient } from "convex/browser";
import { anyApi } from "convex/server";
import type { api as Api } from "../convex/_generated/api.js";

// The generated api.js is ESM; this package is CJS, so use anyApi at runtime with the generated types.
const api = anyApi as unknown as typeof Api;
import type { Id } from "../convex/_generated/dataModel.js";

try {
  process.loadEnvFile(path.join(import.meta.dirname, "..", ".env.local"));
} catch {
  // Fine: env may come from the shell instead.
}

const CONVEX_URL = process.env.CONVEX_URL ?? process.env.NEXT_PUBLIC_CONVEX_URL;
const SECRET = process.env.WORKER_SECRET;
const YT_DLP = process.env.YT_DLP_PATH ?? "yt-dlp";
const DOWNLOAD_CONCURRENCY = Number(process.env.DOWNLOAD_CONCURRENCY ?? 2);
const MAX_DURATION_SEC = Number(process.env.MAX_DURATION_SEC ?? 30 * 60);
const SEARCH_RESULTS = Number(process.env.SEARCH_RESULTS ?? 12);
// YouTube needs a JS runtime for extraction; reuse the Node running this worker.
const JS_RUNTIME = process.env.YT_DLP_JS_RUNTIME ?? `node:${process.execPath}`;

if (!CONVEX_URL || !SECRET) {
  console.error("Missing CONVEX_URL/NEXT_PUBLIC_CONVEX_URL or WORKER_SECRET (see README).");
  process.exit(1);
}
const secret: string = SECRET;
const client = new ConvexClient(CONVEX_URL);

const log = (...args: unknown[]) => console.log(new Date().toISOString().slice(11, 19), ...args);

function run(cmd: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve(stdout);
      else {
        const lastError = stderr.split("\n").filter((l) => l.includes("ERROR")).pop();
        reject(new Error(lastError?.replace(/^ERROR:\s*/, "") ?? `${cmd} exited with code ${code}`));
      }
    });
  });
}

// ---------- search ----------

type YtEntry = {
  id?: string;
  title?: string;
  channel?: string;
  uploader?: string;
  duration?: number | null;
  live_status?: string;
  entries?: YtEntry[];
};

function isUrl(q: string) {
  return /^https?:\/\//i.test(q);
}

function isYoutubeUrl(q: string) {
  try {
    const host = new URL(q).hostname.replace(/^(www|m|music)\./, "");
    return host === "youtube.com" || host === "youtu.be";
  } catch {
    return false;
  }
}

async function youtubeSearch(query: string) {
  if (isUrl(query) && !isYoutubeUrl(query)) throw new Error("Only YouTube links are supported.");
  const target = isUrl(query) ? query : `ytsearch${SEARCH_RESULTS}:${query}`;
  const out = await run(YT_DLP, [
    "--js-runtimes",
    JS_RUNTIME,
    "--flat-playlist",
    "--dump-single-json",
    "--no-warnings",
    "--playlist-end",
    "50",
    target,
  ]);
  const data = JSON.parse(out) as YtEntry;
  const entries = data.entries ?? [data];
  return entries
    .filter((e) => e.id && e.title && e.duration && e.live_status !== "is_live")
    .filter((e) => (e.duration ?? 0) <= MAX_DURATION_SEC)
    .map((e) => ({
      youtubeId: e.id!,
      title: e.title!,
      artist: e.channel ?? e.uploader ?? "Unknown artist",
      durationSec: Math.round(e.duration!),
      thumbnailUrl: `https://i.ytimg.com/vi/${e.id}/mqdefault.jpg`,
    }));
}

let searching = false;
async function drainSearches() {
  if (searching) return;
  searching = true;
  try {
    for (;;) {
      const job = await client.mutation(api.worker.claimSearch, { secret });
      if (!job) break;
      log(`search  "${job.query}"`);
      try {
        const results = await youtubeSearch(job.query);
        await client.mutation(api.worker.completeSearch, { secret, searchId: job.searchId, results });
        log(`search  "${job.query}" → ${results.length} results`);
      } catch (err) {
        log(`search  "${job.query}" failed:`, (err as Error).message);
        await client.mutation(api.worker.failSearch, {
          secret,
          searchId: job.searchId,
          error: (err as Error).message,
        });
      }
    }
  } finally {
    searching = false;
  }
}

// ---------- downloads ----------

async function download(songId: Id<"songs">, youtubeId: string, title: string) {
  const dir = await mkdtemp(path.join(tmpdir(), "damjam-"));
  try {
    const out = await run(YT_DLP, [
      "--js-runtimes",
      JS_RUNTIME,
      "--no-playlist",
      "--no-warnings",
      "--format",
      "bestaudio[ext=m4a]/bestaudio/best",
      "--extract-audio",
      "--audio-format",
      "m4a",
      "--match-filter",
      `duration <= ${MAX_DURATION_SEC} & !is_live`,
      "--output",
      path.join(dir, "audio.%(ext)s"),
      "--print",
      "after_move:%(duration)s",
      "--",
      `https://www.youtube.com/watch?v=${youtubeId}`,
    ]);
    const file = (await readdir(dir)).find((f) => f.endsWith(".m4a"));
    if (!file) throw new Error(`Skipped: longer than ${Math.round(MAX_DURATION_SEC / 60)} minutes or a live stream.`);
    const bytes = await readFile(path.join(dir, file));
    const uploadUrl = await client.mutation(api.worker.generateUploadUrl, { secret });
    const res = await fetch(uploadUrl, {
      method: "POST",
      headers: { "Content-Type": "audio/mp4" },
      body: bytes,
    });
    if (!res.ok) throw new Error(`Upload failed: ${res.status} ${await res.text()}`);
    const { storageId } = (await res.json()) as { storageId: Id<"_storage"> };
    const duration = Number.parseFloat(out.trim().split("\n").pop() ?? "");
    await client.mutation(api.worker.completeDownload, {
      secret,
      songId,
      storageId,
      sizeBytes: bytes.length,
      durationSec: Number.isFinite(duration) ? Math.round(duration) : undefined,
    });
    log(`ready   ${title} (${(bytes.length / 1e6).toFixed(1)} MB)`);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

let activeDownloads = 0;
async function downloadLoop() {
  activeDownloads++;
  try {
    for (;;) {
      const job = await client.mutation(api.worker.claimDownload, { secret });
      if (!job) break;
      log(`fetch   ${job.title}`);
      try {
        await download(job.songId, job.youtubeId, job.title);
      } catch (err) {
        log(`failed  ${job.title}:`, (err as Error).message);
        await client.mutation(api.worker.failDownload, {
          secret,
          songId: job.songId,
          error: (err as Error).message,
        });
      }
    }
  } finally {
    activeDownloads--;
  }
}

function drainDownloads() {
  while (activeDownloads < DOWNLOAD_CONCURRENCY) void downloadLoop();
}

// ---------- main ----------

async function main() {
  await run(YT_DLP, ["--version"]).catch(() => {
    console.error(`Could not run "${YT_DLP}". Install yt-dlp (and ffmpeg) or set YT_DLP_PATH.`);
    process.exit(1);
  });
  // Single worker assumed: anything left "downloading" was ours and died with us.
  await client.mutation(api.worker.resetStale, { secret, all: true });
  const version = (await run(YT_DLP, ["--version"])).trim();
  log(`worker connected to ${CONVEX_URL} (yt-dlp ${version}, concurrency ${DOWNLOAD_CONCURRENCY})`);

  client.onUpdate(
    api.worker.pending,
    { secret },
    (pending) => {
      if (pending.search) void drainSearches();
      if (pending.download) drainDownloads();
    },
    (err) => {
      console.error("Subscription error:", err.message);
      process.exit(1);
    },
  );
}

process.on("SIGINT", async () => {
  await client.close();
  process.exit(0);
});

void main();
