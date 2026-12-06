"use client";

import { useMutation } from "convex/react";
import { ListMinusIcon, ListMusicIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { PageHeader } from "@/components/PageHeader";
import { usePlayer } from "@/components/player/PlayerProvider";
import { SongListSkeleton } from "@/components/songs/SongList";
import { SongRow } from "@/components/songs/SongRow";
import { Button } from "@/components/ui/button";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { ItemGroup } from "@/components/ui/item";
import { toast } from "@/components/ui/toast";
import { api } from "@/convex/_generated/api";
import { errorMessage } from "@/lib/format";

export default function QueuePage() {
  const player = usePlayer();
  const removeItem = useMutation(api.queue.remove);
  const clear = useMutation(api.queue.clear);
  const [confirmClear, setConfirmClear] = useState(false);
  const queue = player.queue;

  if (queue === undefined) return <SongListSkeleton />;
  const items = queue?.queue ?? [];
  const currentIndex = items.findIndex((i) => i.itemId === player.current?.itemId);
  const upNext = items.slice(currentIndex + 1);
  const history = currentIndex > 0 ? items.slice(0, currentIndex) : [];

  function row(item: (typeof items)[number]) {
    return (
      <SongRow
        key={item.itemId}
        song={item.song}
        isCurrent={item.itemId === player.current?.itemId}
        onPlay={() => player.skipTo(item.itemId)}
        menuExtras={
          <DropdownMenuItem
            variant="destructive"
            onClick={() =>
              removeItem({ itemId: item.itemId })
                .then(() => toast.add({ type: "success", title: "Removed from queue", description: item.song.title }))
                .catch((err) => toast.add({ type: "error", title: "Couldn't remove", description: errorMessage(err) }))
            }
          >
            <ListMinusIcon /> Remove from queue
          </DropdownMenuItem>
        }
      />
    );
  }

  return (
    <>
      <PageHeader
        title="Queue"
        description="The current song and the next few are downloaded ahead of time."
        actions={
          items.length > 0 && (
            <Button variant="destructive" onClick={() => setConfirmClear(true)}>
              <Trash2Icon /> Clear
            </Button>
          )
        }
      />
      {items.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ListMusicIcon />
            </EmptyMedia>
            <EmptyTitle>Nothing queued</EmptyTitle>
            <EmptyDescription>Play something, or use “Add to queue” from a song&apos;s menu.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="flex flex-col gap-8">
          {currentIndex >= 0 && (
            <section>
              <h2 className="mb-2 text-lg">Now playing</h2>
              <ItemGroup>{row(items[currentIndex])}</ItemGroup>
            </section>
          )}
          <section>
            <h2 className="mb-2 text-lg">Up next</h2>
            {upNext.length ? (
              <ItemGroup className="gap-1">{upNext.map(row)}</ItemGroup>
            ) : (
              <p className="text-sm text-muted-foreground">Nothing after this song.</p>
            )}
          </section>
          {history.length > 0 && (
            <section className="opacity-70">
              <h2 className="mb-2 text-lg">Played</h2>
              <ItemGroup className="gap-1">{history.map(row)}</ItemGroup>
            </section>
          )}
        </div>
      )}
      <ConfirmDialog
        open={confirmClear}
        onOpenChange={setConfirmClear}
        title="Clear the queue?"
        description="This removes every song from the queue and stops playback."
        confirmLabel="Clear queue"
        onConfirm={() =>
          clear({})
            .then(() => toast.add({ type: "success", title: "Queue cleared" }))
            .catch((err) => toast.add({ type: "error", title: "Couldn't clear queue", description: errorMessage(err) }))
        }
      />
    </>
  );
}
