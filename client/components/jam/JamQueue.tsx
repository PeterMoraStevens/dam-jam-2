"use client";

import { useMutation } from "convex/react";
import { ListMusicIcon, XIcon } from "lucide-react";
import { ProfileDialog } from "@/components/profile/ProfileDialog";
import { UserAvatar } from "@/components/profile/UserAvatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { api } from "@/convex/_generated/api";
import { errorMessage, formatDuration } from "@/lib/format";
import { LikeButton } from "./LikeButton";
import type { JamEntry, JamState } from "./types";

function EntryRow({ entry, index, jam }: { entry: JamEntry; index: number; jam: JamState }) {
  const removeEntry = useMutation(api.jams.removeEntry);
  const canRemove = entry.isMine || jam.isHost;
  return (
    <Item size="sm" variant={index === 0 ? "muted" : "default"}>
      <span className="w-5 text-center text-sm text-muted-foreground tabular-nums">{index + 1}</span>
      <ItemMedia variant="image">
        {entry.song.thumbnailUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={entry.song.thumbnailUrl} alt="" loading="lazy" />
        ) : (
          <div className="size-full bg-muted" />
        )}
      </ItemMedia>
      <ItemContent className="min-w-0">
        <ItemTitle className="w-full truncate">{entry.song.title}</ItemTitle>
        <ItemDescription className="flex items-center gap-1.5 truncate">
          <ProfileDialog userId={entry.addedBy!._id}>
            <span className="flex items-center gap-1.5">
              <UserAvatar user={entry.addedBy} size="sm" className="data-[size=sm]:size-4 data-[size=sm]:[--pixel-size:1px]" />
              {entry.addedBy!.displayName}
            </span>
          </ProfileDialog>
          · {formatDuration(entry.song.durationSec)}
        </ItemDescription>
      </ItemContent>
      <ItemActions>
        {(entry.song.status === "downloading" || entry.song.status === "queued") && index < 3 && (
          <Spinner className="size-3 text-muted-foreground" aria-label="Getting ready" />
        )}
        {entry.song.status === "error" && <Badge variant="destructive">Unavailable</Badge>}
        <LikeButton entry={entry} />
        {canRemove && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Remove from queue"
            onClick={() =>
              removeEntry({ entryId: entry.entryId })
                .then(() => toast.add({ type: "success", title: "Removed from the queue", description: entry.song.title }))
                .catch((err) => toast.add({ type: "error", title: "Couldn't remove", description: errorMessage(err) }))
            }
          >
            <XIcon />
          </Button>
        )}
      </ItemActions>
    </Item>
  );
}

export function JamQueue({ jam }: { jam: JamState }) {
  if (jam.queue.length === 0) {
    return (
      <Empty className="py-8">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <ListMusicIcon />
          </EmptyMedia>
          <EmptyTitle>The queue is empty</EmptyTitle>
          <EmptyDescription>Add a few songs. The most-liked ones play first.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }
  return (
    <ItemGroup className="gap-1">
      {jam.queue.map((entry, i) => (
        <EntryRow key={entry.entryId} entry={entry} index={i} jam={jam} />
      ))}
    </ItemGroup>
  );
}
