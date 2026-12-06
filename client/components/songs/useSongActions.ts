"use client";

import { useMutation } from "convex/react";
import { toast } from "@/components/ui/toast";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { errorMessage } from "@/lib/format";
import type { Song } from "@/lib/types";

/** Song mutations wrapped with toast feedback. */
export function useSongActions() {
  const playNext = useMutation(api.queue.playNext);
  const addToQueue = useMutation(api.queue.add);
  const toggleFavorite = useMutation(api.library.toggleFavorite);
  const addToLibrary = useMutation(api.library.add);
  const removeFromLibrary = useMutation(api.library.remove);
  const addToPlaylist = useMutation(api.playlists.addSong);
  const retryDownload = useMutation(api.library.retryDownload);

  async function attempt(fn: () => Promise<void>, failure: string) {
    try {
      await fn();
    } catch (err) {
      toast.add({ type: "error", title: failure, description: errorMessage(err) });
    }
  }

  return {
    playNext: (song: Song) =>
      attempt(async () => {
        await playNext({ songId: song._id });
        toast.add({ type: "success", title: "Playing next", description: song.title });
      }, "Couldn't add to queue"),

    addToQueue: (song: Song) =>
      attempt(async () => {
        await addToQueue({ songId: song._id });
        toast.add({ type: "success", title: "Added to queue", description: song.title });
      }, "Couldn't add to queue"),

    toggleFavorite: (song: Song) =>
      attempt(async () => {
        const { favorite } = await toggleFavorite({ songId: song._id });
        toast.add({
          type: "success",
          title: favorite ? "Added to favorites" : "Removed from favorites",
          description: song.title,
        });
      }, "Couldn't update favorites"),

    addToLibrary: (song: Song) =>
      attempt(async () => {
        const { added } = await addToLibrary({ songId: song._id });
        toast.add({
          type: added ? "success" : "info",
          title: added ? "Added to library" : "Already in your library",
          description: added && song.status !== "ready" ? `${song.title} is downloading` : song.title,
        });
      }, "Couldn't add to library"),

    removeFromLibrary: (song: Song) =>
      attempt(async () => {
        await removeFromLibrary({ songId: song._id });
        toast.add({ type: "success", title: "Removed from library", description: song.title });
      }, "Couldn't remove from library"),

    addToPlaylist: (song: Song, playlistId: Id<"playlists">) =>
      attempt(async () => {
        const { name } = await addToPlaylist({ playlistId, songId: song._id });
        toast.add({ type: "success", title: `Added to ${name}`, description: song.title });
      }, "Couldn't add to playlist"),

    retryDownload: (song: Song) =>
      attempt(async () => {
        await retryDownload({ songId: song._id });
        toast.add({ type: "info", title: "Retrying download", description: song.title });
      }, "Couldn't retry"),
  };
}
