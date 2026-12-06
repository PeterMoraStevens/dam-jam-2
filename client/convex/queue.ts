import { getAuthUserId } from "@convex-dev/auth/server";
import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { prefetchQueue, requireUser, toSongView } from "./lib";

async function getState(ctx: QueryCtx, userId: Id<"users">) {
  return ctx.db
    .query("playerState")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .unique();
}

async function setCurrent(ctx: MutationCtx, userId: Id<"users">, itemId: Id<"queueItems"> | undefined) {
  const state = await getState(ctx, userId);
  if (state) await ctx.db.patch("playerState", state._id, { currentItemId: itemId });
  else await ctx.db.insert("playerState", { userId, currentItemId: itemId });
}

async function currentItem(ctx: QueryCtx, userId: Id<"users">) {
  const state = await getState(ctx, userId);
  return state?.currentItemId ? await ctx.db.get("queueItems", state.currentItemId) : null;
}

async function neighbor(ctx: QueryCtx, userId: Id<"users">, item: Doc<"queueItems">, dir: "next" | "prev") {
  return ctx.db
    .query("queueItems")
    .withIndex("by_user_position", (q) =>
      dir === "next"
        ? q.eq("userId", userId).gt("position", item.position)
        : q.eq("userId", userId).lt("position", item.position),
    )
    .order(dir === "next" ? "asc" : "desc")
    .first();
}

async function lastPosition(ctx: QueryCtx, userId: Id<"users">) {
  const last = await ctx.db
    .query("queueItems")
    .withIndex("by_user_position", (q) => q.eq("userId", userId))
    .order("desc")
    .first();
  return last?.position ?? 0;
}

/** Position directly after the current item (between it and the next one). */
async function positionAfterCurrent(ctx: QueryCtx, userId: Id<"users">) {
  const current = await currentItem(ctx, userId);
  if (!current) return (await lastPosition(ctx, userId)) + 1;
  const next = await neighbor(ctx, userId, current, "next");
  return next ? (current.position + next.position) / 2 : current.position + 1;
}

async function songWithUrl(ctx: QueryCtx, userId: Id<"users">, songId: Id<"songs">) {
  const song = await ctx.db.get("songs", songId);
  if (!song) return null;
  const url = song.status === "ready" && song.storageId ? await ctx.storage.getUrl(song.storageId) : null;
  return { song: await toSongView(ctx, userId, song), url };
}

/** Everything the player needs: current track (+ audio URL), the next track for preloading, and the queue. */
export const state = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    const current = await currentItem(ctx, userId);
    const items = await ctx.db
      .query("queueItems")
      .withIndex("by_user_position", (q) => q.eq("userId", userId))
      .take(500);
    const queue = (
      await Promise.all(
        items.map(async (item) => {
          const song = await ctx.db.get("songs", item.songId);
          return song ? { itemId: item._id, song: await toSongView(ctx, userId, song) } : null;
        }),
      )
    ).filter((x) => x !== null);

    const nextItem = current ? await neighbor(ctx, userId, current, "next") : null;
    const prevItem = current ? await neighbor(ctx, userId, current, "prev") : null;
    return {
      current: current ? { itemId: current._id, ...(await songWithUrl(ctx, userId, current.songId))! } : null,
      next: nextItem ? { itemId: nextItem._id, ...(await songWithUrl(ctx, userId, nextItem.songId))! } : null,
      hasPrevious: prevItem !== null,
      queue,
    };
  },
});

async function clearQueue(ctx: MutationCtx, userId: Id<"users">) {
  const items = await ctx.db
    .query("queueItems")
    .withIndex("by_user_position", (q) => q.eq("userId", userId))
    .collect();
  for (const item of items) await ctx.db.delete("queueItems", item._id);
  await setCurrent(ctx, userId, undefined);
}

/** Replace the queue with a list (an album, a playlist, the library) and start at `startIndex`. */
export const playList = mutation({
  args: { songIds: v.array(v.id("songs")), startIndex: v.number() },
  handler: async (ctx, { songIds, startIndex }) => {
    const userId = await requireUser(ctx);
    await clearQueue(ctx, userId);
    let startItem: Id<"queueItems"> | undefined;
    for (const [i, songId] of songIds.slice(0, 500).entries()) {
      const id = await ctx.db.insert("queueItems", { userId, songId, position: i });
      if (i === startIndex) startItem = id;
    }
    await setCurrent(ctx, userId, startItem);
    await prefetchQueue(ctx, userId);
  },
});

/** Play a single song right now, keeping the rest of the queue after it. */
export const playNow = mutation({
  args: { songId: v.id("songs") },
  handler: async (ctx, { songId }) => {
    const userId = await requireUser(ctx);
    const position = await positionAfterCurrent(ctx, userId);
    const id = await ctx.db.insert("queueItems", { userId, songId, position });
    await setCurrent(ctx, userId, id);
    await prefetchQueue(ctx, userId);
  },
});

export const playNext = mutation({
  args: { songId: v.id("songs") },
  handler: async (ctx, { songId }) => {
    const userId = await requireUser(ctx);
    const position = await positionAfterCurrent(ctx, userId);
    const id = await ctx.db.insert("queueItems", { userId, songId, position });
    if (!(await currentItem(ctx, userId))) await setCurrent(ctx, userId, id);
    await prefetchQueue(ctx, userId);
  },
});

export const add = mutation({
  args: { songId: v.id("songs") },
  handler: async (ctx, { songId }) => {
    const userId = await requireUser(ctx);
    const position = (await lastPosition(ctx, userId)) + 1;
    const id = await ctx.db.insert("queueItems", { userId, songId, position });
    if (!(await currentItem(ctx, userId))) await setCurrent(ctx, userId, id);
    await prefetchQueue(ctx, userId);
  },
});

export const remove = mutation({
  args: { itemId: v.id("queueItems") },
  handler: async (ctx, { itemId }) => {
    const userId = await requireUser(ctx);
    const item = await ctx.db.get("queueItems", itemId);
    if (!item || item.userId !== userId) return;
    const current = await currentItem(ctx, userId);
    if (current?._id === itemId) {
      const next = await neighbor(ctx, userId, item, "next");
      await setCurrent(ctx, userId, next?._id);
    }
    await ctx.db.delete("queueItems", itemId);
    await prefetchQueue(ctx, userId);
  },
});

export const clear = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await requireUser(ctx);
    await clearQueue(ctx, userId);
  },
});

export const skipTo = mutation({
  args: { itemId: v.id("queueItems") },
  handler: async (ctx, { itemId }) => {
    const userId = await requireUser(ctx);
    const item = await ctx.db.get("queueItems", itemId);
    if (!item || item.userId !== userId) return;
    await setCurrent(ctx, userId, itemId);
    await prefetchQueue(ctx, userId);
  },
});

/**
 * Move to the next/previous item. `fromItemId` makes this idempotent: if two
 * tabs both finish the same track, only the first call advances.
 */
export const step = mutation({
  args: { fromItemId: v.id("queueItems"), direction: v.union(v.literal("next"), v.literal("prev")) },
  handler: async (ctx, { fromItemId, direction }) => {
    const userId = await requireUser(ctx);
    const current = await currentItem(ctx, userId);
    if (!current || current._id !== fromItemId) return { moved: false };
    const target = await neighbor(ctx, userId, current, direction);
    if (!target) return { moved: false };
    await setCurrent(ctx, userId, target._id);
    await prefetchQueue(ctx, userId);
    return { moved: true };
  },
});
