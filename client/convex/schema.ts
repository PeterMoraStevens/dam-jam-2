import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

/**
 * Download lifecycle of a song's audio:
 * - metadata:    known from a search result, audio not fetched yet
 * - queued:      waiting for the worker (ordered by `priority`, lowest first)
 * - downloading: claimed by the worker
 * - ready:       audio is in Convex file storage (`storageId`)
 * - error:       the worker failed (`error` holds the reason)
 */
export const songStatus = v.union(
  v.literal("metadata"),
  v.literal("queued"),
  v.literal("downloading"),
  v.literal("ready"),
  v.literal("error"),
);

export default defineSchema({
  users: defineTable({
    createdAt: v.number(),
    /** Profile, all optional; the username lives in the auth component. */
    displayName: v.optional(v.string()),
    bio: v.optional(v.string()),
    avatarId: v.optional(v.id("_storage")),
  }),

  /** Shared catalog: one row per YouTube video, so audio is downloaded once for everyone. */
  songs: defineTable({
    youtubeId: v.string(),
    title: v.string(),
    artist: v.string(),
    durationSec: v.optional(v.number()),
    thumbnailUrl: v.optional(v.string()),
    status: songStatus,
    /** 0 = playing now, 1 = up next in someone's queue, 2 = added to a library. */
    priority: v.number(),
    storageId: v.optional(v.id("_storage")),
    sizeBytes: v.optional(v.number()),
    error: v.optional(v.string()),
    claimedAt: v.optional(v.number()),
  })
    .index("by_youtubeId", ["youtubeId"])
    .index("by_status_priority", ["status", "priority"]),

  /** A user's library. `searchText` is denormalized so the library can be full-text searched per user. */
  librarySongs: defineTable({
    userId: v.id("users"),
    songId: v.id("songs"),
    searchText: v.string(),
  })
    .index("by_user", ["userId"])
    .index("by_user_song", ["userId", "songId"])
    .searchIndex("search_text", { searchField: "searchText", filterFields: ["userId"] }),

  favorites: defineTable({
    userId: v.id("users"),
    songId: v.id("songs"),
  })
    .index("by_user", ["userId"])
    .index("by_user_song", ["userId", "songId"]),

  playlists: defineTable({
    userId: v.id("users"),
    name: v.string(),
  }).index("by_user", ["userId"]),

  playlistSongs: defineTable({
    playlistId: v.id("playlists"),
    songId: v.id("songs"),
    position: v.number(),
  })
    .index("by_playlist_position", ["playlistId", "position"])
    .index("by_song", ["songId"]),

  /** Play queue, ordered by fractional `position`. */
  queueItems: defineTable({
    userId: v.id("users"),
    songId: v.id("songs"),
    position: v.number(),
  }).index("by_user_position", ["userId", "position"]),

  /** Which queue item is current; synced across a user's devices. */
  playerState: defineTable({
    userId: v.id("users"),
    currentItemId: v.optional(v.id("queueItems")),
  }).index("by_user", ["userId"]),

  /** A jam: a shared room where members queue songs, like them, and chat. */
  jams: defineTable({
    name: v.string(),
    hostId: v.id("users"),
    /** Invite code, e.g. "K7Q2MX". */
    code: v.string(),
    status: v.union(v.literal("live"), v.literal("ended")),
    currentEntryId: v.optional(v.id("jamEntries")),
    /** Wall-clock ms at which the current song was at position 0 (unset while it downloads). */
    startedAt: v.optional(v.number()),
    /** Set while the host has paused playback. */
    pausedAt: v.optional(v.number()),
    endedAt: v.optional(v.number()),
    /** Computed when the jam ends; shown in the ceremony. */
    awards: v.optional(
      v.array(
        v.object({
          kind: v.string(),
          title: v.string(),
          description: v.string(),
          userId: v.id("users"),
          songId: v.optional(v.id("songs")),
          value: v.number(),
        }),
      ),
    ),
  }).index("by_code", ["code"]),

  jamMembers: defineTable({
    jamId: v.id("jams"),
    userId: v.id("users"),
  })
    .index("by_jam", ["jamId"])
    .index("by_user", ["userId"])
    .index("by_jam_user", ["jamId", "userId"]),

  /** A song someone queued in a jam. Queued entries play in `rank` order (most liked first, then oldest). */
  jamEntries: defineTable({
    jamId: v.id("jams"),
    songId: v.id("songs"),
    addedBy: v.id("users"),
    likeCount: v.number(),
    rank: v.number(),
    status: v.union(v.literal("queued"), v.literal("playing"), v.literal("played")),
    playedAt: v.optional(v.number()),
  })
    .index("by_jam_status_rank", ["jamId", "status", "rank"])
    .index("by_jam_song", ["jamId", "songId"])
    .index("by_jam", ["jamId"])
    .index("by_song_status", ["songId", "status"]),

  jamLikes: defineTable({
    jamId: v.id("jams"),
    entryId: v.id("jamEntries"),
    userId: v.id("users"),
  })
    .index("by_entry_user", ["entryId", "userId"])
    .index("by_entry", ["entryId"])
    .index("by_jam_user", ["jamId", "userId"]),

  jamMessages: defineTable({
    jamId: v.id("jams"),
    userId: v.id("users"),
    body: v.string(),
    kind: v.union(v.literal("chat"), v.literal("system")),
  }).index("by_jam", ["jamId"]),

  /** YouTube searches, answered by the worker running `yt-dlp ytsearch`. */
  searches: defineTable({
    userId: v.id("users"),
    query: v.string(),
    status: v.union(v.literal("pending"), v.literal("running"), v.literal("done"), v.literal("error")),
    songIds: v.optional(v.array(v.id("songs"))),
    error: v.optional(v.string()),
  })
    .index("by_status", ["status"])
    .index("by_user_query", ["userId", "query"]),
});
