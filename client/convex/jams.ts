/**
 * Jams: shared rooms where members queue songs, like them (likes reorder the
 * queue), chat, and get an awards ceremony at the end.
 *
 * Playback is server-driven: the jam stores which entry is playing and the
 * wall-clock time it started. Every member's browser seeks to the same
 * position. A scheduled function advances to the next song when one ends.
 */
import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { PREFETCH_AHEAD, PRIORITY, type ProfileView, profileView, requestDownload, requireUser, toSongView } from "./lib";

/** Head start so every listener can load the audio before position 0. */
const START_LEAD_MS = 1500;
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/** Most likes first; among equal likes, whoever queued first. */
function rankFor(likeCount: number, addedAt: number) {
  return likeCount * 1e13 - addedAt;
}

async function getMembership(ctx: QueryCtx, jamId: Id<"jams">, userId: Id<"users">) {
  return ctx.db
    .query("jamMembers")
    .withIndex("by_jam_user", (q) => q.eq("jamId", jamId).eq("userId", userId))
    .unique();
}

async function requireMember(ctx: MutationCtx, jamId: Id<"jams">) {
  const userId = await requireUser(ctx);
  const jam = await ctx.db.get("jams", jamId);
  if (!jam || !(await getMembership(ctx, jamId, userId))) throw new ConvexError("You're not in this jam.");
  return { userId, jam };
}

async function requireLive(ctx: MutationCtx, jamId: Id<"jams">) {
  const member = await requireMember(ctx, jamId);
  if (member.jam.status !== "live") throw new ConvexError("This jam has ended.");
  return member;
}

async function requireHost(ctx: MutationCtx, jamId: Id<"jams">) {
  const member = await requireLive(ctx, jamId);
  if (member.jam.hostId !== member.userId) throw new ConvexError("Only the host can do that.");
  return member;
}

async function systemMessage(ctx: MutationCtx, jamId: Id<"jams">, userId: Id<"users">, body: string) {
  await ctx.db.insert("jamMessages", { jamId, userId, body, kind: "system" });
}

/** Download the playing song first, then the next few in line. */
async function prefetchJam(ctx: MutationCtx, jam: Doc<"jams">) {
  if (jam.currentEntryId) {
    const current = await ctx.db.get("jamEntries", jam.currentEntryId);
    if (current) await requestDownload(ctx, current.songId, PRIORITY.playing);
  }
  const upcoming = await ctx.db
    .query("jamEntries")
    .withIndex("by_jam_status_rank", (q) => q.eq("jamId", jam._id).eq("status", "queued"))
    .order("desc")
    .take(PREFETCH_AHEAD);
  for (const e of upcoming) await requestDownload(ctx, e.songId, PRIORITY.upNext);
}

/** Start the clock on the current song once its audio is ready. */
async function startIfReady(ctx: MutationCtx, jamId: Id<"jams">) {
  const jam = await ctx.db.get("jams", jamId);
  if (!jam || jam.status !== "live" || !jam.currentEntryId || jam.startedAt !== undefined) return;
  const entry = await ctx.db.get("jamEntries", jam.currentEntryId);
  const song = entry && (await ctx.db.get("songs", entry.songId));
  if (!entry || !song) return;
  if (song.status === "error") {
    // Can't play it; move on.
    await advance(ctx, jamId);
    return;
  }
  if (song.status !== "ready") return;
  const startedAt = Date.now() + START_LEAD_MS;
  await ctx.db.patch("jams", jamId, { startedAt, pausedAt: undefined });
  await scheduleFinish(ctx, jamId, entry._id, startedAt, song.durationSec);
}

async function scheduleFinish(
  ctx: MutationCtx,
  jamId: Id<"jams">,
  entryId: Id<"jamEntries">,
  startedAt: number,
  durationSec: number | undefined,
) {
  if (!durationSec) return;
  await ctx.scheduler.runAt(startedAt + durationSec * 1000, internal.jams.finishSong, { jamId, entryId });
}

/** Retire the current song and play the highest-ranked queued one. */
async function advance(ctx: MutationCtx, jamId: Id<"jams">) {
  const jam = await ctx.db.get("jams", jamId);
  if (!jam) return;
  if (jam.currentEntryId) {
    await ctx.db.patch("jamEntries", jam.currentEntryId, { status: "played", playedAt: Date.now() });
  }
  const next = await ctx.db
    .query("jamEntries")
    .withIndex("by_jam_status_rank", (q) => q.eq("jamId", jamId).eq("status", "queued"))
    .order("desc")
    .first();
  if (next) await ctx.db.patch("jamEntries", next._id, { status: "playing" });
  await ctx.db.patch("jams", jamId, {
    currentEntryId: next?._id,
    startedAt: undefined,
    pausedAt: undefined,
  });
  const updated = (await ctx.db.get("jams", jamId))!;
  await prefetchJam(ctx, updated);
  if (next) await startIfReady(ctx, jamId);
}

/** Called by the worker when a download finishes, so jams waiting on it start. */
export async function onSongReady(ctx: MutationCtx, songId: Id<"songs">) {
  const playing = await ctx.db
    .query("jamEntries")
    .withIndex("by_song_status", (q) => q.eq("songId", songId).eq("status", "playing"))
    .collect();
  for (const entry of playing) await startIfReady(ctx, entry.jamId);
}

/** Called by the worker when a download fails, so jams don't wait forever. */
export async function onSongFailed(ctx: MutationCtx, songId: Id<"songs">) {
  const playing = await ctx.db
    .query("jamEntries")
    .withIndex("by_song_status", (q) => q.eq("songId", songId).eq("status", "playing"))
    .collect();
  for (const entry of playing) {
    const jam = await ctx.db.get("jams", entry.jamId);
    if (jam?.status === "live" && jam.currentEntryId === entry._id) await advance(ctx, entry.jamId);
  }
}

export const finishSong = internalMutation({
  args: { jamId: v.id("jams"), entryId: v.id("jamEntries") },
  handler: async (ctx, { jamId, entryId }) => {
    const jam = await ctx.db.get("jams", jamId);
    if (!jam || jam.status !== "live" || jam.currentEntryId !== entryId) return;
    if (jam.pausedAt !== undefined || jam.startedAt === undefined) return; // resume reschedules
    const entry = await ctx.db.get("jamEntries", entryId);
    const song = entry && (await ctx.db.get("songs", entry.songId));
    const endsAt = jam.startedAt + (song?.durationSec ?? 0) * 1000;
    if (Date.now() < endsAt - 500) {
      // Paused and resumed since this was scheduled: wait for the new end.
      await ctx.scheduler.runAt(endsAt, internal.jams.finishSong, { jamId, entryId });
      return;
    }
    await advance(ctx, jamId);
  },
});

// ---------- reads ----------

function profileCache(ctx: QueryCtx) {
  const cache = new Map<Id<"users">, Promise<ProfileView | null>>();
  return (id: Id<"users">) => {
    if (!cache.has(id)) cache.set(id, profileView(ctx, id));
    return cache.get(id)!;
  };
}

export const list = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];
    const memberships = await ctx.db
      .query("jamMembers")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .order("desc")
      .take(100);
    const profile = profileCache(ctx);
    const jams = await Promise.all(
      memberships.map(async (m) => {
        const jam = await ctx.db.get("jams", m.jamId);
        if (!jam) return null;
        const members = await ctx.db
          .query("jamMembers")
          .withIndex("by_jam", (q) => q.eq("jamId", jam._id))
          .collect();
        return {
          _id: jam._id,
          name: jam.name,
          status: jam.status,
          host: await profile(jam.hostId),
          memberCount: members.length,
          createdAt: jam._creationTime,
          endedAt: jam.endedAt,
        };
      }),
    );
    return jams.filter((j) => j !== null);
  },
});

/** For the invite page: what jam does this code open? */
export const byCode = query({
  args: { code: v.string() },
  handler: async (ctx, { code }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    const jam = await ctx.db
      .query("jams")
      .withIndex("by_code", (q) => q.eq("code", code.toUpperCase()))
      .unique();
    if (!jam) return null;
    const members = await ctx.db
      .query("jamMembers")
      .withIndex("by_jam", (q) => q.eq("jamId", jam._id))
      .collect();
    return {
      _id: jam._id,
      name: jam.name,
      status: jam.status,
      host: await profileView(ctx, jam.hostId),
      memberCount: members.length,
      isMember: members.some((m) => m.userId === userId),
    };
  },
});

/** Everything the jam room renders, except chat. Null if you aren't a member. */
export const get = query({
  args: { jamId: v.id("jams") },
  handler: async (ctx, { jamId }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    const jam = await ctx.db.get("jams", jamId);
    if (!jam || !(await getMembership(ctx, jamId, userId))) return null;
    const profile = profileCache(ctx);

    const myLikes = new Set(
      (
        await ctx.db
          .query("jamLikes")
          .withIndex("by_jam_user", (q) => q.eq("jamId", jamId).eq("userId", userId))
          .collect()
      ).map((l) => l.entryId),
    );

    const entryView = async (e: Doc<"jamEntries">) => {
      const song = await ctx.db.get("songs", e.songId);
      if (!song) return null;
      return {
        entryId: e._id,
        status: e.status,
        likeCount: e.likeCount,
        likedByMe: myLikes.has(e._id),
        isMine: e.addedBy === userId,
        addedBy: await profile(e.addedBy),
        song: await toSongView(ctx, userId, song),
        url: song.status === "ready" && song.storageId ? await ctx.storage.getUrl(song.storageId) : null,
      };
    };
    const present = <T,>(x: T | null): x is T => x !== null;

    const allEntries = await ctx.db
      .query("jamEntries")
      .withIndex("by_jam", (q) => q.eq("jamId", jamId))
      .collect();
    const queued = await ctx.db
      .query("jamEntries")
      .withIndex("by_jam_status_rank", (q) => q.eq("jamId", jamId).eq("status", "queued"))
      .order("desc")
      .take(200);
    const played = allEntries
      .filter((e) => e.status === "played")
      .sort((a, b) => (b.playedAt ?? 0) - (a.playedAt ?? 0))
      .slice(0, 30);
    const currentDoc = jam.currentEntryId ? await ctx.db.get("jamEntries", jam.currentEntryId) : null;

    // Leaderboard: whose single song got the most likes, then total likes.
    const byUser = new Map<Id<"users">, { best: Doc<"jamEntries">; totalLikes: number; songsAdded: number }>();
    for (const e of allEntries) {
      const row = byUser.get(e.addedBy);
      if (!row) byUser.set(e.addedBy, { best: e, totalLikes: e.likeCount, songsAdded: 1 });
      else {
        row.totalLikes += e.likeCount;
        row.songsAdded += 1;
        if (e.likeCount > row.best.likeCount) row.best = e;
      }
    }
    const leaderboard = (
      await Promise.all(
        [...byUser.entries()].map(async ([uid, row]) => {
          const song = await ctx.db.get("songs", row.best.songId);
          return {
            user: await profile(uid),
            bestSong: song ? { title: song.title, artist: song.artist, likeCount: row.best.likeCount } : null,
            totalLikes: row.totalLikes,
            songsAdded: row.songsAdded,
          };
        }),
      )
    )
      .filter((r) => r.user !== null)
      .sort(
        (a, b) =>
          (b.bestSong?.likeCount ?? 0) - (a.bestSong?.likeCount ?? 0) || b.totalLikes - a.totalLikes,
      );

    const members = await ctx.db
      .query("jamMembers")
      .withIndex("by_jam", (q) => q.eq("jamId", jamId))
      .collect();

    const awards = await Promise.all(
      (jam.awards ?? []).map(async (a) => {
        const song = a.songId ? await ctx.db.get("songs", a.songId) : null;
        return { ...a, user: await profile(a.userId), song: song ? { title: song.title, artist: song.artist, thumbnailUrl: song.thumbnailUrl } : null };
      }),
    );

    return {
      _id: jam._id,
      name: jam.name,
      code: jam.code,
      status: jam.status,
      isHost: jam.hostId === userId,
      hostId: jam.hostId,
      startedAt: jam.startedAt,
      pausedAt: jam.pausedAt,
      endedAt: jam.endedAt,
      current: currentDoc ? await entryView(currentDoc) : null,
      queue: (await Promise.all(queued.map(entryView))).filter(present),
      played: (await Promise.all(played.map(entryView))).filter(present),
      members: (await Promise.all(members.map((m) => profile(m.userId)))).filter(present),
      leaderboard,
      awards,
    };
  },
});

export const messages = query({
  args: { jamId: v.id("jams") },
  handler: async (ctx, { jamId }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId || !(await getMembership(ctx, jamId, userId))) return [];
    const profile = profileCache(ctx);
    const recent = await ctx.db
      .query("jamMessages")
      .withIndex("by_jam", (q) => q.eq("jamId", jamId))
      .order("desc")
      .take(150);
    return Promise.all(
      recent.reverse().map(async (m) => ({
        _id: m._id,
        kind: m.kind,
        body: m.body,
        createdAt: m._creationTime,
        user: await profile(m.userId),
        isMine: m.userId === userId,
      })),
    );
  },
});

// ---------- writes ----------

/** Server clock, so listeners can correct for their own clock skew. */
export const now = mutation({
  args: {},
  handler: async () => Date.now(),
});

export const create = mutation({
  args: { name: v.string() },
  handler: async (ctx, args) => {
    const userId = await requireUser(ctx);
    const name = args.name.trim();
    if (!name) throw new ConvexError("Give your jam a name.");
    if (name.length > 60) throw new ConvexError("Jam names can be at most 60 characters.");
    let code = "";
    do {
      code = Array.from({ length: 6 }, () => CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]).join("");
    } while (await ctx.db.query("jams").withIndex("by_code", (q) => q.eq("code", code)).unique());
    const jamId = await ctx.db.insert("jams", { name, hostId: userId, code, status: "live" });
    await ctx.db.insert("jamMembers", { jamId, userId });
    await systemMessage(ctx, jamId, userId, "started the jam");
    return jamId;
  },
});

export const join = mutation({
  args: { code: v.string() },
  handler: async (ctx, { code }) => {
    const userId = await requireUser(ctx);
    const jam = await ctx.db
      .query("jams")
      .withIndex("by_code", (q) => q.eq("code", code.trim().toUpperCase()))
      .unique();
    if (!jam) throw new ConvexError("No jam with that code.");
    if (await getMembership(ctx, jam._id, userId)) return jam._id;
    if (jam.status !== "live") throw new ConvexError("That jam has already ended.");
    await ctx.db.insert("jamMembers", { jamId: jam._id, userId });
    await systemMessage(ctx, jam._id, userId, "joined");
    return jam._id;
  },
});

export const leave = mutation({
  args: { jamId: v.id("jams") },
  handler: async (ctx, { jamId }) => {
    const { userId, jam } = await requireMember(ctx, jamId);
    if (jam.hostId === userId) throw new ConvexError("Hosts can't leave. End the jam instead.");
    const membership = await getMembership(ctx, jamId, userId);
    if (membership) await ctx.db.delete("jamMembers", membership._id);
    if (jam.status === "live") await systemMessage(ctx, jamId, userId, "left");
  },
});

export const addSong = mutation({
  args: { jamId: v.id("jams"), songId: v.id("songs") },
  handler: async (ctx, { jamId, songId }) => {
    const { userId, jam } = await requireLive(ctx, jamId);
    const song = await ctx.db.get("songs", songId);
    if (!song) throw new ConvexError("Song not found.");
    const existing = await ctx.db
      .query("jamEntries")
      .withIndex("by_jam_song", (q) => q.eq("jamId", jamId).eq("songId", songId))
      .collect();
    if (existing.some((e) => e.status === "queued" || e.status === "playing")) {
      throw new ConvexError("That song is already in the queue.");
    }
    await ctx.db.insert("jamEntries", {
      jamId,
      songId,
      addedBy: userId,
      likeCount: 0,
      rank: rankFor(0, Date.now()),
      status: "queued",
    });
    if (!jam.currentEntryId) await advance(ctx, jamId);
    else await prefetchJam(ctx, jam);
    return { title: song.title };
  },
});

export const removeEntry = mutation({
  args: { entryId: v.id("jamEntries") },
  handler: async (ctx, { entryId }) => {
    const entry = await ctx.db.get("jamEntries", entryId);
    if (!entry) return;
    const { userId, jam } = await requireLive(ctx, entry.jamId);
    if (entry.addedBy !== userId && jam.hostId !== userId) {
      throw new ConvexError("Only the host or whoever added it can remove a song.");
    }
    if (entry.status !== "queued") throw new ConvexError("Only queued songs can be removed.");
    const likes = await ctx.db
      .query("jamLikes")
      .withIndex("by_entry", (q) => q.eq("entryId", entryId))
      .collect();
    for (const like of likes) await ctx.db.delete("jamLikes", like._id);
    await ctx.db.delete("jamEntries", entryId);
  },
});

export const toggleLike = mutation({
  args: { entryId: v.id("jamEntries") },
  handler: async (ctx, { entryId }) => {
    const entry = await ctx.db.get("jamEntries", entryId);
    if (!entry) throw new ConvexError("Song not found.");
    const { userId } = await requireLive(ctx, entry.jamId);
    if (entry.addedBy === userId) throw new ConvexError("You can't like your own pick.");
    const existing = await ctx.db
      .query("jamLikes")
      .withIndex("by_entry_user", (q) => q.eq("entryId", entryId).eq("userId", userId))
      .unique();
    const likeCount = entry.likeCount + (existing ? -1 : 1);
    if (existing) await ctx.db.delete("jamLikes", existing._id);
    else await ctx.db.insert("jamLikes", { jamId: entry.jamId, entryId, userId });
    await ctx.db.patch("jamEntries", entryId, { likeCount, rank: rankFor(likeCount, entry._creationTime) });
    const jam = await ctx.db.get("jams", entry.jamId);
    if (jam) await prefetchJam(ctx, jam); // the top of the queue may have changed
    return { liked: !existing };
  },
});

export const sendMessage = mutation({
  args: { jamId: v.id("jams"), body: v.string() },
  handler: async (ctx, { jamId, body }) => {
    const { userId } = await requireLive(ctx, jamId);
    const text = body.trim();
    if (!text) return;
    if (text.length > 500) throw new ConvexError("Messages can be at most 500 characters.");
    await ctx.db.insert("jamMessages", { jamId, userId, body: text, kind: "chat" });
  },
});

export const setPaused = mutation({
  args: { jamId: v.id("jams"), paused: v.boolean() },
  handler: async (ctx, { jamId, paused }) => {
    const { jam } = await requireHost(ctx, jamId);
    if (jam.startedAt === undefined || !jam.currentEntryId) return;
    const now = Date.now();
    if (paused && jam.pausedAt === undefined) {
      await ctx.db.patch("jams", jamId, { pausedAt: now });
    } else if (!paused && jam.pausedAt !== undefined) {
      const startedAt = jam.startedAt + (now - jam.pausedAt);
      await ctx.db.patch("jams", jamId, { startedAt, pausedAt: undefined });
      const entry = await ctx.db.get("jamEntries", jam.currentEntryId);
      const song = entry && (await ctx.db.get("songs", entry.songId));
      await scheduleFinish(ctx, jamId, jam.currentEntryId, startedAt, song?.durationSec);
    }
  },
});

export const skip = mutation({
  args: { jamId: v.id("jams") },
  handler: async (ctx, { jamId }) => {
    await requireHost(ctx, jamId);
    await advance(ctx, jamId);
  },
});

/** End the jam and hand out awards. */
export const end = mutation({
  args: { jamId: v.id("jams") },
  handler: async (ctx, { jamId }) => {
    const { userId, jam } = await requireHost(ctx, jamId);
    const entries = await ctx.db
      .query("jamEntries")
      .withIndex("by_jam", (q) => q.eq("jamId", jamId))
      .collect();
    const messages = await ctx.db
      .query("jamMessages")
      .withIndex("by_jam", (q) => q.eq("jamId", jamId))
      .collect();
    const likes = await ctx.db
      .query("jamLikes")
      .withIndex("by_jam_user", (q) => q.eq("jamId", jamId))
      .collect();

    type Award = NonNullable<Doc<"jams">["awards"]>[number];
    const awards: Award[] = [];
    const top = <K,>(counts: Map<K, number>) =>
      [...counts.entries()].reduce<[K, number] | null>((best, cur) => (!best || cur[1] > best[1] ? cur : best), null);
    const tally = <T,>(items: T[], key: (t: T) => Id<"users">, weight: (t: T) => number = () => 1) => {
      const m = new Map<Id<"users">, number>();
      for (const it of items) m.set(key(it), (m.get(key(it)) ?? 0) + weight(it));
      return m;
    };

    const bestEntry = entries.reduce<Doc<"jamEntries"> | null>(
      (best, e) => (e.likeCount > (best?.likeCount ?? 0) ? e : best),
      null,
    );
    if (bestEntry) {
      awards.push({
        kind: "crowd-favorite",
        title: "Crowd Favorite",
        description: "The most-liked song of the jam",
        userId: bestEntry.addedBy,
        songId: bestEntry.songId,
        value: bestEntry.likeCount,
      });
    }
    const loved = top(tally(entries, (e) => e.addedBy, (e) => e.likeCount));
    if (loved && loved[1] > 0) {
      awards.push({ kind: "most-loved", title: "Most Loved", description: "Most likes across all their picks", userId: loved[0], value: loved[1] });
    }
    const selector = top(tally(entries, (e) => e.addedBy));
    if (selector) {
      awards.push({ kind: "selector", title: "Head Selector", description: "Queued the most songs", userId: selector[0], value: selector[1] });
    }
    const fan = top(tally(likes, (l) => l.userId));
    if (fan) {
      awards.push({ kind: "biggest-fan", title: "Biggest Fan", description: "Handed out the most likes", userId: fan[0], value: fan[1] });
    }
    const chatter = top(tally(messages.filter((m) => m.kind === "chat"), (m) => m.userId));
    if (chatter) {
      awards.push({ kind: "chatterbox", title: "Chatterbox", description: "Sent the most messages", userId: chatter[0], value: chatter[1] });
    }

    if (jam.currentEntryId) {
      await ctx.db.patch("jamEntries", jam.currentEntryId, { status: "played", playedAt: Date.now() });
    }
    await ctx.db.patch("jams", jamId, {
      status: "ended",
      endedAt: Date.now(),
      currentEntryId: undefined,
      startedAt: undefined,
      pausedAt: undefined,
      awards,
    });
    await systemMessage(ctx, jamId, userId, "ended the jam");
  },
});
