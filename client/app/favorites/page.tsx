"use client";

import { useQuery } from "convex/react";
import { HeartIcon, PlayIcon } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { usePlayer } from "@/components/player/PlayerProvider";
import { SongList } from "@/components/songs/SongList";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { api } from "@/convex/_generated/api";

export default function FavoritesPage() {
  const player = usePlayer();
  const songs = useQuery(api.library.favorites);
  const ids = songs?.map((s) => s._id) ?? [];
  return (
    <>
      <PageHeader
        title="Favorites"
        description={songs ? `${songs.length} song${songs.length === 1 ? "" : "s"}` : " "}
        actions={
          <Button onClick={() => player.playList(ids, 0)} disabled={!ids.length}>
            <PlayIcon /> Play all
          </Button>
        }
      />
      <SongList
        songs={songs}
        onPlay={(i) => player.playList(ids, i)}
        empty={
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <HeartIcon />
              </EmptyMedia>
              <EmptyTitle>No favorites yet</EmptyTitle>
              <EmptyDescription>Tap the heart on any song to keep it here.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        }
      />
    </>
  );
}
