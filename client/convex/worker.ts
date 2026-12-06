/**
 * Functions for the yt-dlp worker (see /worker). Convex can't run yt-dlp, so a
 * separate Node process subscribes to `pending`, claims jobs, and reports back.
 * Every function checks the shared WORKER_SECRET.
 */
import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { onSongFailed, onSongReady } from "./jams";

const STALE_MS = 15 * 60 * 1000;

function checkSecret(secret: string) {
  const expected = process.env.WORKER_SECRET;
  if (!expected) throw new ConvexError("WORKER_SECRET is not set on the Convex deployment.");
  if (secret !== expected) throw new ConvexError("Invalid worker secret.");
}

/** Changes whenever there is new work, so the worker can subscribe instead of polling. */
export const pending = query({
  args: { secret: v.string() },
  handler: async (ctx, { secret }) => {
    checkSecret(secret);
    const download = await ctx.db
      .query("songs")
      .withIndex("by_status_priority", (q) => q.eq("status", "queued"))
      .first();
    const search = await ctx.db
      .query("searches")
      .withIndex("by_status", (q) => q.eq("status", "pending"))
      .first();
    return { download: download?._id ?? null, search: search?._id ?? null };
  },
});

/** On worker start, put jobs a crashed worker left behind back in line. */
export const resetStale = mutation({
  args: { secret: v.string(), all: v.optional(v.boolean()) },
  handler: async (ctx, { secret, all }) => {
    checkSecret(secret);
    const cutoff = Date.now() - STALE_MS;
    const stuck = await ctx.db
      .query("songs")
      .withIndex("by_status_priority", (q) => q.eq("status", "downloading"))
      .collect();
    for (const song of stuck) {
      if (all || (song.claimedAt ?? 0) < cutoff) await ctx.db.patch("songs", song._id, { status: "queued" });
    }
    const running = await ctx.db
      .query("searches")
      .withIndex("by_status", (q) => q.eq("status", "running"))
      .collect();
    for (const s of running) await ctx.db.patch("searches", s._id, { status: "pending" });
  },
});

export const claimDownload = mutation({
  args: { secret: v.string() },
  handler: async (ctx, { secret }) => {
    checkSecret(secret);
    const song = await ctx.db
      .query("songs")
      .withIndex("by_status_priority", (q) => q.eq("status", "queued"))
      .first();
    if (!song) return null;
    await ctx.db.patch("songs", song._id, { status: "downloading", claimedAt: Date.now() });
    return { songId: song._id, youtubeId: song.youtubeId, title: song.title };
  },
});

export const generateUploadUrl = mutation({
  args: { secret: v.string() },
  handler: async (ctx, { secret }) => {
    checkSecret(secret);
    return ctx.storage.generateUploadUrl();
  },
});

export const completeDownload = mutation({
  args: {
    secret: v.string(),
    songId: v.id("songs"),
    storageId: v.id("_storage"),
    sizeBytes: v.number(),
    durationSec: v.optional(v.number()),
  },
  handler: async (ctx, { secret, songId, storageId, sizeBytes, durationSec }) => {
    checkSecret(secret);
    const song = await ctx.db.get("songs", songId);
    if (!song) {
      await ctx.storage.delete(storageId);
      return;
    }
    if (song.storageId && song.storageId !== storageId) await ctx.storage.delete(song.storageId);
    await ctx.db.patch("songs", songId, {
      status: "ready",
      storageId,
      sizeBytes,
      durationSec: durationSec ?? song.durationSec,
      error: undefined,
      claimedAt: undefined,
    });
    await onSongReady(ctx, songId);
  },
});

export const failDownload = mutation({
  args: { secret: v.string(), songId: v.id("songs"), error: v.string() },
  handler: async (ctx, { secret, songId, error }) => {
    checkSecret(secret);
    await ctx.db.patch("songs", songId, { status: "error", error: error.slice(0, 500), claimedAt: undefined });
    await onSongFailed(ctx, songId);
  },
});

export const claimSearch = mutation({
  args: { secret: v.string() },
  handler: async (ctx, { secret }) => {
    checkSecret(secret);
    const search = await ctx.db
      .query("searches")
      .withIndex("by_status", (q) => q.eq("status", "pending"))
      .first();
    if (!search) return null;
    await ctx.db.patch("searches", search._id, { status: "running" });
    return { searchId: search._id, query: search.query };
  },
});

const vResult = v.object({
  youtubeId: v.string(),
  title: v.string(),
  artist: v.string(),
  durationSec: v.optional(v.number()),
  thumbnailUrl: v.optional(v.string()),
});

export const completeSearch = mutation({
  args: { secret: v.string(), searchId: v.id("searches"), results: v.array(vResult) },
  handler: async (ctx, { secret, searchId, results }) => {
    checkSecret(secret);
    const songIds = [];
    for (const r of results) {
      const existing = await ctx.db
        .query("songs")
        .withIndex("by_youtubeId", (q) => q.eq("youtubeId", r.youtubeId))
        .unique();
      if (existing) {
        songIds.push(existing._id);
      } else {
        songIds.push(await ctx.db.insert("songs", { ...r, status: "metadata", priority: 0 }));
      }
    }
    await ctx.db.patch("searches", searchId, { status: "done", songIds });
  },
});

export const failSearch = mutation({
  args: { secret: v.string(), searchId: v.id("searches"), error: v.string() },
  handler: async (ctx, { secret, searchId, error }) => {
    checkSecret(secret);
    await ctx.db.patch("searches", searchId, { status: "error", error: error.slice(0, 500) });
  },
});
