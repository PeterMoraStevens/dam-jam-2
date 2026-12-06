"use client";

import { useMutation, useQuery } from "convex/react";
import { OctagonXIcon, SearchIcon, ServerOffIcon } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { usePlayer } from "@/components/player/PlayerProvider";
import { SongList, SongListSkeleton } from "@/components/songs/SongList";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { errorMessage } from "@/lib/format";
import { useDebounced } from "@/lib/useDebounced";
import { Input } from "@/components/ui/input";

/** How long a search may sit unclaimed before we suspect the worker isn't running. */
const WORKER_TIMEOUT_MS = 8000;

export default function SearchPage() {
  const player = usePlayer();
  const [text, setText] = useState("");
  const [searchId, setSearchId] = useState<Id<"searches"> | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [slowSearchId, setSlowSearchId] = useState<Id<"searches"> | null>(null);
  const requestYoutube = useMutation(api.search.requestYoutube);

  const debounced = useDebounced(text.trim());
  const libraryHits = useQuery(api.library.search, debounced ? { query: debounced } : "skip");
  const youtube = useQuery(api.search.results, searchId ? { searchId } : "skip");
  const waiting = !!searchId && (!youtube || youtube.status === "pending" || youtube.status === "running");

  const workerSlow = waiting && slowSearchId === searchId;

  useEffect(() => {
    if (!waiting) return;
    const t = setTimeout(() => setSlowSearchId(searchId), WORKER_TIMEOUT_MS);
    return () => clearTimeout(t);
  }, [waiting, searchId]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    setSubmitting(true);
    try {
      setSearchId(await requestYoutube({ query: text }));
    } catch (err) {
      toast.add({ type: "error", title: "Search failed", description: errorMessage(err) });
    } finally {
      setSubmitting(false);
    }
  }

  const libraryIds = libraryHits?.map((s) => s._id) ?? [];

  return (
    <>
      <PageHeader title="Search" description="Search your library as you type. Press Enter to search YouTube, or paste a YouTube link." />
      <form onSubmit={onSubmit} className="mb-8 flex gap-2">
        <Input
          className="flex-1"
          placeholder="Artist, song, or YouTube link…"
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label="Search"
          autoFocus
        />
        <Button type="submit" disabled={submitting || !text.trim()}>
          {submitting ? <Spinner /> : <SearchIcon />} Search YouTube
        </Button>
      </form>

      {debounced && libraryHits && libraryHits.length > 0 && (
        <section className="mb-8">
          <h2 className="mb-2 text-lg">In your library</h2>
          <SongList songs={libraryHits} onPlay={(i) => player.playList(libraryIds, i)} empty={null} />
        </section>
      )}

      {searchId && (
        <section>
          <h2 className="mb-2 text-lg">From YouTube</h2>
          {waiting ? (
            workerSlow ? (
              <Alert>
                <ServerOffIcon />
                <AlertTitle>Still waiting for the download worker</AlertTitle>
                <AlertDescription>
                  Searches and downloads are handled by the yt-dlp worker. If it isn&apos;t running, start it with{" "}
                  <code>npm run worker</code>.
                </AlertDescription>
              </Alert>
            ) : (
              <>
                <p className="mb-2 flex items-center gap-2 text-sm text-muted-foreground">
                  <Spinner className="size-4" /> Searching YouTube…
                </p>
                <SongListSkeleton rows={4} />
              </>
            )
          ) : youtube?.status === "error" ? (
            <Alert variant="destructive">
              <OctagonXIcon />
              <AlertTitle>Search failed</AlertTitle>
              <AlertDescription>{youtube.error}</AlertDescription>
            </Alert>
          ) : (
            <SongList
              songs={youtube?.songs}
              onPlay={(i) => youtube && player.playNow(youtube.songs[i]._id)}
              empty={<p className="py-8 text-center text-sm text-muted-foreground">No results.</p>}
            />
          )}
        </section>
      )}
    </>
  );
}
