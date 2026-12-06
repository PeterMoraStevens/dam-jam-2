import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireUser, songViews } from "./lib";

const REUSE_MS = 10 * 60 * 1000;

/** Ask the worker to search YouTube (or resolve a pasted URL). Returns the search id to subscribe to. */
export const requestYoutube = mutation({
  args: { query: v.string() },
  handler: async (ctx, args) => {
    const userId = await requireUser(ctx);
    const query = args.query.trim().replace(/\s+/g, " ");
    if (!query) throw new ConvexError("Type something to search for.");
    if (query.length > 200) throw new ConvexError("That search is too long.");
    const recent = await ctx.db
      .query("searches")
      .withIndex("by_user_query", (q) => q.eq("userId", userId).eq("query", query))
      .order("desc")
      .first();
    if (recent && recent.status !== "error" && Date.now() - recent._creationTime < REUSE_MS) {
      return recent._id;
    }
    return ctx.db.insert("searches", { userId, query, status: "pending" });
  },
});

export const results = query({
  args: { searchId: v.id("searches") },
  handler: async (ctx, { searchId }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    const search = await ctx.db.get("searches", searchId);
    if (!search || search.userId !== userId) return null;
    return {
      status: search.status,
      error: search.error,
      songs: search.songIds ? await songViews(ctx, userId, search.songIds) : [],
    };
  },
});
