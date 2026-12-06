import { getAuthUserId } from "@convex-dev/auth/server";
import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx } from "./_generated/server";
import { PRIORITY, requestDownload, requireUser, searchTextFor, songViews } from "./lib";

export const list = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];
    const rows = await ctx.db
      .query("librarySongs")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .order("desc")
      .take(1000);
    return songViews(ctx, userId, rows.map((r) => r.songId));
  },
});

export const search = query({
  args: { query: v.string() },
  handler: async (ctx, { query: text }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId || !text.trim()) return [];
    const rows = await ctx.db
      .query("librarySongs")
      .withSearchIndex("search_text", (q) => q.search("searchText", text).eq("userId", userId))
      .take(50);
    return songViews(ctx, userId, rows.map((r) => r.songId));
  },
});

async function addSong(ctx: MutationCtx, userId: Id<"users">, songId: Id<"songs">) {
  const song = await ctx.db.get("songs", songId);
  if (!song) throw new Error("Song not found");
  const existing = await ctx.db
    .query("librarySongs")
    .withIndex("by_user_song", (q) => q.eq("userId", userId).eq("songId", songId))
    .unique();
  if (existing) return false;
  await ctx.db.insert("librarySongs", { userId, songId, searchText: searchTextFor(song) });
  await requestDownload(ctx, songId, PRIORITY.library);
  return true;
}

export const add = mutation({
  args: { songId: v.id("songs") },
  handler: async (ctx, { songId }) => {
    const userId = await requireUser(ctx);
    return { added: await addSong(ctx, userId, songId) };
  },
});

export const remove = mutation({
  args: { songId: v.id("songs") },
  handler: async (ctx, { songId }) => {
    const userId = await requireUser(ctx);
    const row = await ctx.db
      .query("librarySongs")
      .withIndex("by_user_song", (q) => q.eq("userId", userId).eq("songId", songId))
      .unique();
    if (row) await ctx.db.delete("librarySongs", row._id);
    const fav = await ctx.db
      .query("favorites")
      .withIndex("by_user_song", (q) => q.eq("userId", userId).eq("songId", songId))
      .unique();
    if (fav) await ctx.db.delete("favorites", fav._id);
  },
});

export const favorites = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];
    const rows = await ctx.db
      .query("favorites")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .order("desc")
      .take(1000);
    return songViews(ctx, userId, rows.map((r) => r.songId));
  },
});

/** Favoriting a song also adds it to the library (and so downloads it). */
export const toggleFavorite = mutation({
  args: { songId: v.id("songs") },
  handler: async (ctx, { songId }) => {
    const userId = await requireUser(ctx);
    const fav = await ctx.db
      .query("favorites")
      .withIndex("by_user_song", (q) => q.eq("userId", userId).eq("songId", songId))
      .unique();
    if (fav) {
      await ctx.db.delete("favorites", fav._id);
      return { favorite: false };
    }
    await ctx.db.insert("favorites", { userId, songId });
    await addSong(ctx, userId, songId);
    return { favorite: true };
  },
});

/** Put a failed download back in line. */
export const retryDownload = mutation({
  args: { songId: v.id("songs") },
  handler: async (ctx, { songId }) => {
    await requireUser(ctx);
    const song = await ctx.db.get("songs", songId);
    if (song?.status === "error") {
      await ctx.db.patch("songs", songId, { status: "queued", priority: PRIORITY.upNext, error: undefined });
    }
  },
});
