"use client";

import { useMutation, useQuery } from "convex/react";
import { CheckIcon, PlusIcon, SearchIcon } from "lucide-react";
import { type FormEvent, useState } from "react";
import { SongListSkeleton } from "@/components/songs/SongList";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { errorMessage, formatDuration } from "@/lib/format";
import type { Song } from "@/lib/types";
import { useDebounced } from "@/lib/useDebounced";
import type { JamState } from "./types";

function ResultRow({ song, inQueue, onAdd }: { song: Song; inQueue: boolean; onAdd: () => Promise<void> }) {
  const [pending, setPending] = useState(false);
  return (
    <Item size="sm">
      <ItemMedia variant="image">
        {song.thumbnailUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={song.thumbnailUrl} alt="" loading="lazy" />
        ) : (
          <div className="size-full bg-muted" />
        )}
      </ItemMedia>
      <ItemContent className="min-w-0">
        <ItemTitle className="w-full truncate">{song.title}</ItemTitle>
        <ItemDescription className="truncate">
          {song.artist} · {formatDuration(song.durationSec)}
        </ItemDescription>
      </ItemContent>
      <ItemActions>
        {inQueue ? (
          <Button size="sm" variant="secondary" disabled>
            <CheckIcon /> In queue
          </Button>
        ) : (
          <Button
            size="sm"
            disabled={pending}
            onClick={async () => {
              setPending(true);
              await onAdd();
              setPending(false);
            }}
          >
            {pending ? <Spinner /> : <PlusIcon />} Add
          </Button>
        )}
      </ItemActions>
    </Item>
  );
}

export function AddSongsDialog({ jam }: { jam: JamState }) {
  const [text, setText] = useState("");
  const [searchId, setSearchId] = useState<Id<"searches"> | null>(null);
  const debounced = useDebounced(text.trim());
  const library = useQuery(api.library.list);
  const libraryHits = useQuery(api.library.search, debounced ? { query: debounced } : "skip");
  const youtube = useQuery(api.search.results, searchId ? { searchId } : "skip");
  const requestYoutube = useMutation(api.search.requestYoutube);
  const addSong = useMutation(api.jams.addSong);

  const queued = new Set<string>([
    ...jam.queue.map((e) => e.song._id),
    ...(jam.current ? [jam.current.song._id] : []),
  ]);

  async function add(song: Song) {
    try {
      await addSong({ jamId: jam._id, songId: song._id });
      toast.add({ type: "success", title: "Added to the jam", description: song.title });
    } catch (err) {
      toast.add({ type: "error", title: "Couldn't add song", description: errorMessage(err) });
    }
  }

  async function onSearch(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    try {
      setSearchId(await requestYoutube({ query: text }));
    } catch (err) {
      toast.add({ type: "error", title: "Search failed", description: errorMessage(err) });
    }
  }

  const fromLibrary = debounced ? libraryHits : library?.slice(0, 30);
  const searching = !!searchId && (!youtube || youtube.status === "pending" || youtube.status === "running");

  const section = (title: string, songs: Song[] | undefined) =>
    songs && songs.length > 0 ? (
      <section className="grid gap-1">
        <h3 className="text-sm text-muted-foreground">{title}</h3>
        <ItemGroup className="gap-1">
          {songs.map((s) => (
            <ResultRow key={s._id} song={s} inQueue={queued.has(s._id)} onAdd={() => add(s)} />
          ))}
        </ItemGroup>
      </section>
    ) : null;

  return (
    <Dialog>
      <DialogTrigger render={<Button />}>
        <PlusIcon /> Add songs
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Add to the jam</DialogTitle>
          <DialogDescription>Pick from your library or search for something new.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSearch} className="flex gap-2">
          <Input
            className="flex-1"
            placeholder="Search songs or paste a YouTube link…"
            value={text}
            onChange={(e) => setText(e.target.value)}
            aria-label="Search songs"
            autoFocus
          />
          <Button type="submit" variant="outline" disabled={!text.trim()}>
            <SearchIcon /> Search
          </Button>
        </form>
        <ScrollArea className="h-[55vh] pr-3">
          <div className="grid gap-6">
            {searchId &&
              (searching ? (
                <SongListSkeleton rows={3} />
              ) : youtube?.status === "error" ? (
                <p className="text-sm text-destructive">{youtube.error}</p>
              ) : (
                section("Search results", youtube?.songs)
              ))}
            {section(debounced ? "In your library" : "From your library", fromLibrary)}
            {!searchId && fromLibrary?.length === 0 && (
              <p className="py-6 text-center text-sm text-muted-foreground">
                {debounced ? "Nothing in your library matches. Press Search to look further." : "Search for a song to add."}
              </p>
            )}
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
