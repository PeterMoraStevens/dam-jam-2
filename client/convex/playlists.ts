import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { mutation, query, type QueryCtx } from "./_generated/server";
import { requireUser, songViews } from "./lib";

async function ownPlaylist(ctx: QueryCtx, userId: Id<"users">, playlistId: Id<"playlists">) {
  const playlist = await ctx.db.get("playlists", playlistId);
  if (!playlist || playlist.userId !== userId) throw new ConvexError("Playlist not found.");
  return playlist;
}

function cleanName(name: string) {
  const trimmed = name.trim();
  if (!trimmed) throw new ConvexError("Give the playlist a name.");
  if (trimmed.length > 80) throw new ConvexError("Playlist names can be at most 80 characters.");
  return trimmed;
}

export const list = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];
    const playlists = await ctx.db
      .query("playlists")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect();
    return Promise.all(
      playlists.map(async (p) => {
        const songs = await ctx.db
          .query("playlistSongs")
          .withIndex("by_playlist_position", (q) => q.eq("playlistId", p._id))
          .collect();
        return { _id: p._id, name: p.name, songCount: songs.length };
      }),
    );
  },
});

export const get = query({
  args: { playlistId: v.id("playlists") },
  handler: async (ctx, { playlistId }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    const playlist = await ctx.db.get("playlists", playlistId);
    if (!playlist || playlist.userId !== userId) return null;
    const entries = await ctx.db
      .query("playlistSongs")
      .withIndex("by_playlist_position", (q) => q.eq("playlistId", playlistId))
      .collect();
    const songs = await songViews(ctx, userId, entries.map((e) => e.songId));
    const byId = new Map(songs.map((s) => [s._id, s]));
    return {
      _id: playlist._id,
      name: playlist.name,
      entries: entries
        .filter((e) => byId.has(e.songId))
        .map((e) => ({ entryId: e._id, song: byId.get(e.songId)! })),
    };
  },
});

export const create = mutation({
  args: { name: v.string(), songId: v.optional(v.id("songs")) },
  handler: async (ctx, { name, songId }) => {
    const userId = await requireUser(ctx);
    const playlistId = await ctx.db.insert("playlists", { userId, name: cleanName(name) });
    if (songId) await ctx.db.insert("playlistSongs", { playlistId, songId, position: 0 });
    return playlistId;
  },
});

export const rename = mutation({
  args: { playlistId: v.id("playlists"), name: v.string() },
  handler: async (ctx, { playlistId, name }) => {
    const userId = await requireUser(ctx);
    await ownPlaylist(ctx, userId, playlistId);
    await ctx.db.patch("playlists", playlistId, { name: cleanName(name) });
  },
});

export const remove = mutation({
  args: { playlistId: v.id("playlists") },
  handler: async (ctx, { playlistId }) => {
    const userId = await requireUser(ctx);
    await ownPlaylist(ctx, userId, playlistId);
    const entries = await ctx.db
      .query("playlistSongs")
      .withIndex("by_playlist_position", (q) => q.eq("playlistId", playlistId))
      .collect();
    for (const e of entries) await ctx.db.delete("playlistSongs", e._id);
    await ctx.db.delete("playlists", playlistId);
  },
});

export const addSong = mutation({
  args: { playlistId: v.id("playlists"), songId: v.id("songs") },
  handler: async (ctx, { playlistId, songId }) => {
    const userId = await requireUser(ctx);
    const playlist = await ownPlaylist(ctx, userId, playlistId);
    const last = await ctx.db
      .query("playlistSongs")
      .withIndex("by_playlist_position", (q) => q.eq("playlistId", playlistId))
      .order("desc")
      .first();
    await ctx.db.insert("playlistSongs", { playlistId, songId, position: (last?.position ?? -1) + 1 });
    return { name: playlist.name };
  },
});

export const removeEntry = mutation({
  args: { entryId: v.id("playlistSongs") },
  handler: async (ctx, { entryId }) => {
    const userId = await requireUser(ctx);
    const entry = await ctx.db.get("playlistSongs", entryId);
    if (!entry) return;
    await ownPlaylist(ctx, userId, entry.playlistId);
    await ctx.db.delete("playlistSongs", entryId);
  },
});
