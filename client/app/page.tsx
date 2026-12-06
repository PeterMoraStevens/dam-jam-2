"use client";

import { useQuery } from "convex/react";
import { LibraryIcon, PlayIcon, SearchIcon, ShuffleIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { usePlayer } from "@/components/player/PlayerProvider";
import { SongList } from "@/components/songs/SongList";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { api } from "@/convex/_generated/api";
import { useDebounced } from "@/lib/useDebounced";

export default function LibraryPage() {
  const player = usePlayer();
  const [filter, setFilter] = useState("");
  const debounced = useDebounced(filter.trim());
  const all = useQuery(api.library.list);
  const filtered = useQuery(api.library.search, debounced ? { query: debounced } : "skip");
  const songs = debounced ? filtered : all;
  const ids = songs?.map((s) => s._id) ?? [];

  function shuffle() {
    const shuffled = [...ids].sort(() => Math.random() - 0.5);
    player.playList(shuffled, 0);
  }

  return (
    <>
      <PageHeader
        title="Library"
        description={all ? `${all.length} song${all.length === 1 ? "" : "s"}` : " "}
        actions={
          <>
            <Button variant="outline" onClick={shuffle} disabled={!ids.length}>
              <ShuffleIcon /> Shuffle
            </Button>
            <Button onClick={() => player.playList(ids, 0)} disabled={!ids.length}>
              <PlayIcon /> Play all
            </Button>
          </>
        }
      />
      {all && all.length > 0 && (
        <Input
          className="mb-4"
          placeholder="Filter your library…"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          aria-label="Filter your library"
        />
      )}
      <SongList
        songs={songs}
        onPlay={(i) => player.playList(ids, i)}
        empty={
          debounced ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No songs in your library match “{debounced}”.</p>
          ) : (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <LibraryIcon />
                </EmptyMedia>
                <EmptyTitle>Your library is empty</EmptyTitle>
                <EmptyDescription>Search YouTube for songs you like and add them here. They download in the background.</EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button nativeButton={false} render={<Link href="/search" />}>
                  <SearchIcon /> Find songs
                </Button>
              </EmptyContent>
            </Empty>
          )
        }
      />
    </>
  );
}
