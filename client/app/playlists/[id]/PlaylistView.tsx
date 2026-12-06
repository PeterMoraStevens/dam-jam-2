"use client";

import { useMutation, useQuery } from "convex/react";
import { ArrowLeftIcon, ListMinusIcon, MusicIcon, PencilIcon, PlayIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { PageHeader } from "@/components/PageHeader";
import { PlaylistNameDialog } from "@/components/PlaylistNameDialog";
import { usePlayer } from "@/components/player/PlayerProvider";
import { SongList, SongListSkeleton } from "@/components/songs/SongList";
import { Button } from "@/components/ui/button";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { toast } from "@/components/ui/toast";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { errorMessage } from "@/lib/format";

export function PlaylistView() {
  const { id } = useParams<{ id: string }>();
  const playlistId = id as Id<"playlists">;
  const router = useRouter();
  const player = usePlayer();
  const playlist = useQuery(api.playlists.get, { playlistId });
  const rename = useMutation(api.playlists.rename);
  const remove = useMutation(api.playlists.remove);
  const removeEntry = useMutation(api.playlists.removeEntry);
  const [renameOpen, setRenameOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  if (playlist === undefined) return <SongListSkeleton />;
  if (playlist === null) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>Playlist not found</EmptyTitle>
          <EmptyDescription>It may have been deleted.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button nativeButton={false} render={<Link href="/playlists" />}>
            <ArrowLeftIcon /> All playlists
          </Button>
        </EmptyContent>
      </Empty>
    );
  }

  const songs = playlist.entries.map((e) => e.song);
  const ids = songs.map((s) => s._id);

  return (
    <>
      <Button variant="ghost" size="sm" className="mb-2" nativeButton={false} render={<Link href="/playlists" />}>
        <ArrowLeftIcon /> Playlists
      </Button>
      <PageHeader
        title={playlist.name}
        description={`${songs.length} song${songs.length === 1 ? "" : "s"}`}
        actions={
          <>
            <Button variant="ghost" size="icon" aria-label="Rename playlist" onClick={() => setRenameOpen(true)}>
              <PencilIcon />
            </Button>
            <Button variant="destructive" size="icon" aria-label="Delete playlist" onClick={() => setDeleteOpen(true)}>
              <Trash2Icon />
            </Button>
            <Button onClick={() => player.playList(ids, 0)} disabled={!ids.length}>
              <PlayIcon /> Play
            </Button>
          </>
        }
      />
      <SongList
        songs={songs}
        getKey={(_, i) => playlist.entries[i].entryId}
        onPlay={(i) => player.playList(ids, i)}
        menuExtras={(song, i) => (
          <DropdownMenuItem
            variant="destructive"
            onClick={async () => {
              try {
                await removeEntry({ entryId: playlist.entries[i].entryId });
                toast.add({ type: "success", title: `Removed from ${playlist.name}`, description: song.title });
              } catch (err) {
                toast.add({ type: "error", title: "Couldn't remove song", description: errorMessage(err) });
              }
            }}
          >
            <ListMinusIcon /> Remove from playlist
          </DropdownMenuItem>
        )}
        empty={
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <MusicIcon />
              </EmptyMedia>
              <EmptyTitle>This playlist is empty</EmptyTitle>
              <EmptyDescription>Add songs with “Add to playlist” in any song&apos;s menu.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        }
      />
      <PlaylistNameDialog
        open={renameOpen}
        onOpenChange={setRenameOpen}
        title="Rename playlist"
        submitLabel="Save"
        initialName={playlist.name}
        onSubmit={async (name) => {
          try {
            await rename({ playlistId, name });
            toast.add({ type: "success", title: "Playlist renamed" });
          } catch (err) {
            toast.add({ type: "error", title: "Couldn't rename playlist", description: errorMessage(err) });
            throw err;
          }
        }}
      />
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Delete “${playlist.name}”?`}
        description="The playlist will be deleted. The songs stay in your library."
        confirmLabel="Delete"
        onConfirm={async () => {
          try {
            router.push("/playlists");
            await remove({ playlistId });
            toast.add({ type: "success", title: `Deleted ${playlist.name}` });
          } catch (err) {
            toast.add({ type: "error", title: "Couldn't delete playlist", description: errorMessage(err) });
          }
        }}
      />
    </>
  );
}
