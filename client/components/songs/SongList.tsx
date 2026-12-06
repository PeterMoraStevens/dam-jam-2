"use client";

import type { ReactNode } from "react";
import { usePlayer } from "@/components/player/PlayerProvider";
import { ItemGroup } from "@/components/ui/item";
import { Skeleton } from "@/components/ui/skeleton";
import type { Song } from "@/lib/types";
import { SongRow } from "./SongRow";

export function SongListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-2">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 px-3 py-2.5">
          <Skeleton className="size-10" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-3 w-1/4" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function SongList({
  songs,
  onPlay,
  menuExtras,
  empty,
  getKey = (song) => song._id,
}: {
  songs: Song[] | undefined;
  onPlay: (index: number) => void;
  menuExtras?: (song: Song, index: number) => ReactNode;
  empty: ReactNode;
  getKey?: (song: Song, index: number) => string;
}) {
  const player = usePlayer();
  if (songs === undefined) return <SongListSkeleton />;
  if (songs.length === 0) return <>{empty}</>;
  const currentSongId = player.current?.song._id;
  return (
    <ItemGroup className="gap-1">
      {songs.map((song, i) => (
        <SongRow
          key={getKey(song, i)}
          song={song}
          isCurrent={song._id === currentSongId}
          onPlay={() => onPlay(i)}
          menuExtras={menuExtras?.(song, i)}
        />
      ))}
    </ItemGroup>
  );
}
