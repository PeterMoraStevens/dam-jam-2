import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError } from "convex/values";
import { components } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";

export const PRIORITY = { playing: 0, upNext: 1, library: 2 } as const;
/** How many queue items after the current one are downloaded ahead of time. */
export const PREFETCH_AHEAD = 3;

export async function requireUser(ctx: QueryCtx | MutationCtx): Promise<Id<"users">> {
  const userId = await getAuthUserId(ctx);
  if (userId === null) throw new ConvexError("You need to be signed in.");
  return userId;
}

export type SongView = {
  _id: Id<"songs">;
  youtubeId: string;
  title: string;
  artist: string;
  durationSec?: number;
  thumbnailUrl?: string;
  status: Doc<"songs">["status"];
  error?: string;
  isFavorite: boolean;
  inLibrary: boolean;
};

/** Song fields the client needs, plus this user's favorite/library flags. */
export async function toSongView(
  ctx: QueryCtx,
  userId: Id<"users"> | null,
  song: Doc<"songs">,
): Promise<SongView> {
  const [fav, lib] = userId
    ? await Promise.all([
        ctx.db
          .query("favorites")
          .withIndex("by_user_song", (q) => q.eq("userId", userId).eq("songId", song._id))
          .unique(),
        ctx.db
          .query("librarySongs")
          .withIndex("by_user_song", (q) => q.eq("userId", userId).eq("songId", song._id))
          .unique(),
      ])
    : [null, null];
  return {
    _id: song._id,
    youtubeId: song.youtubeId,
    title: song.title,
    artist: song.artist,
    durationSec: song.durationSec,
    thumbnailUrl: song.thumbnailUrl,
    status: song.status,
    error: song.error,
    isFavorite: fav !== null,
    inLibrary: lib !== null,
  };
}

export async function songViews(ctx: QueryCtx, userId: Id<"users">, songIds: Id<"songs">[]) {
  const songs = await Promise.all(songIds.map((id) => ctx.db.get("songs", id)));
  return Promise.all(
    songs.filter((s): s is Doc<"songs"> => s !== null).map((s) => toSongView(ctx, userId, s)),
  );
}

/**
 * Ask the worker for a song's audio. Songs already queued keep their place
 * unless the new priority is more urgent.
 */
export async function requestDownload(ctx: MutationCtx, songId: Id<"songs">, priority: number) {
  const song = await ctx.db.get("songs", songId);
  if (!song) return;
  if (song.status === "metadata") {
    await ctx.db.patch("songs", songId, { status: "queued", priority });
  } else if (song.status === "queued" && priority < song.priority) {
    await ctx.db.patch("songs", songId, { priority });
  }
}

/**
 * Make sure the current queue item and the next few are downloaded (or being
 * downloaded) so playback never waits on yt-dlp.
 */
export async function prefetchQueue(ctx: MutationCtx, userId: Id<"users">) {
  const state = await ctx.db
    .query("playerState")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .unique();
  const current = state?.currentItemId ? await ctx.db.get("queueItems", state.currentItemId) : null;
  if (current) await requestDownload(ctx, current.songId, PRIORITY.playing);
  const upcoming = await ctx.db
    .query("queueItems")
    .withIndex("by_user_position", (q) =>
      current ? q.eq("userId", userId).gt("position", current.position) : q.eq("userId", userId),
    )
    .take(PREFETCH_AHEAD);
  for (const item of upcoming) await requestDownload(ctx, item.songId, PRIORITY.upNext);
}

export function searchTextFor(song: Pick<Doc<"songs">, "title" | "artist">) {
  return `${song.title} ${song.artist}`;
}

export type ProfileView = {
  _id: Id<"users">;
  username: string;
  displayName: string;
  bio?: string;
  avatarUrl: string | null;
};

/** Public profile fields of a user (username comes from the auth component). */
export async function profileView(ctx: QueryCtx, userId: Id<"users">): Promise<ProfileView | null> {
  const user = await ctx.db.get("users", userId);
  if (!user) return null;
  const username =
    (await ctx.runQuery(components.authUsername.public.getUsername, { userId })) ?? "listener";
  return {
    _id: userId,
    username,
    displayName: user.displayName || username,
    bio: user.bio,
    avatarUrl: user.avatarId ? await ctx.storage.getUrl(user.avatarId) : null,
  };
}
