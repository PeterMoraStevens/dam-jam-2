import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { profileView, requireUser } from "./lib";

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

/** A profile with stats and the trophies won in jams. */
export const get = query({
  args: { userId: v.id("users") },
  handler: async (ctx, { userId }) => {
    const viewer = await getAuthUserId(ctx);
    if (!viewer) return null;
    const profile = await profileView(ctx, userId);
    if (!profile) return null;
    const memberships = await ctx.db
      .query("jamMembers")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect();
    const trophies = [];
    for (const m of memberships) {
      const jam = await ctx.db.get("jams", m.jamId);
      for (const award of jam?.awards ?? []) {
        if (award.userId === userId) {
          trophies.push({ jamId: m.jamId, jamName: jam!.name, title: award.title, kind: award.kind });
        }
      }
    }
    const library = await ctx.db
      .query("librarySongs")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .take(1000);
    return {
      ...profile,
      isMe: viewer === userId,
      stats: { jams: memberships.length, librarySongs: library.length, trophies: trophies.length },
      trophies,
    };
  },
});

export const update = mutation({
  args: { displayName: v.string(), bio: v.string() },
  handler: async (ctx, args) => {
    const userId = await requireUser(ctx);
    const displayName = args.displayName.trim();
    const bio = args.bio.trim();
    if (displayName.length > 40) throw new ConvexError("Display names can be at most 40 characters.");
    if (bio.length > 280) throw new ConvexError("Bios can be at most 280 characters.");
    await ctx.db.patch("users", userId, {
      displayName: displayName || undefined,
      bio: bio || undefined,
    });
  },
});

export const generateAvatarUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    await requireUser(ctx);
    return ctx.storage.generateUploadUrl();
  },
});

export const setAvatar = mutation({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }) => {
    const userId = await requireUser(ctx);
    const file = await ctx.db.system.get("_storage", storageId);
    if (!file || !file.contentType?.startsWith("image/") || file.size > MAX_AVATAR_BYTES) {
      await ctx.storage.delete(storageId);
      throw new ConvexError("Avatars must be images under 2 MB.");
    }
    const user = await ctx.db.get("users", userId);
    if (user?.avatarId) await ctx.storage.delete(user.avatarId);
    await ctx.db.patch("users", userId, { avatarId: storageId });
  },
});

export const removeAvatar = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await requireUser(ctx);
    const user = await ctx.db.get("users", userId);
    if (user?.avatarId) {
      await ctx.storage.delete(user.avatarId);
      await ctx.db.patch("users", userId, { avatarId: undefined });
    }
  },
});
