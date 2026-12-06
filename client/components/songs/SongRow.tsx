"use client";

import { useMutation, useQuery } from "convex/react";
import {
  EllipsisVerticalIcon,
  HeartIcon,
  ListEndIcon,
  ListPlusIcon,
  ListStartIcon,
  LibraryIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  RotateCwIcon,
  Trash2Icon,
} from "lucide-react";
import { type ReactNode, useState } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { PlaylistNameDialog } from "@/components/PlaylistNameDialog";
import { usePlayer } from "@/components/player/PlayerProvider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@/components/ui/item";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { api } from "@/convex/_generated/api";
import { errorMessage, formatDuration } from "@/lib/format";
import type { Song } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useSongActions } from "./useSongActions";

function StatusBadge({ song }: { song: Song }) {
  switch (song.status) {
    case "queued":
      return <Badge variant="secondary">Queued</Badge>;
    case "downloading":
      return (
        <Badge variant="outline">
          <Spinner className="size-3" /> Downloading
        </Badge>
      );
    case "error":
      return (
        <Tooltip>
          <TooltipTrigger render={<Badge variant="destructive">Failed</Badge>} />
          <TooltipContent className="max-w-xs">{song.error ?? "Download failed"}</TooltipContent>
        </Tooltip>
      );
    default:
      return null;
  }
}

export function SongRow({
  song,
  isCurrent = false,
  onPlay,
  menuExtras,
}: {
  song: Song;
  /** This row is the track loaded in the player. */
  isCurrent?: boolean;
  onPlay: () => void;
  /** Extra items for the "more" menu, such as "Remove from playlist". */
  menuExtras?: ReactNode;
}) {
  const player = usePlayer();
  const actions = useSongActions();
  const playlists = useQuery(api.playlists.list);
  const createPlaylist = useMutation(api.playlists.create);
  const [newPlaylistOpen, setNewPlaylistOpen] = useState(false);
  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false);

  const playing = isCurrent && player.isPlaying;

  return (
    <>
      <Item
        size="sm"
        variant={isCurrent ? "muted" : "default"}
        className="group/song hover:[--px-bg:color-mix(in_oklab,var(--muted)_60%,transparent)]"
        onDoubleClick={onPlay}
      >
        <ItemMedia variant="image" className="relative">
          {song.thumbnailUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={song.thumbnailUrl} alt="" loading="lazy" />
          ) : (
            <div className="size-full bg-muted" />
          )}
        </ItemMedia>
        <ItemContent className="min-w-0">
          <ItemTitle className={cn("w-full truncate", isCurrent && "text-primary")}>{song.title}</ItemTitle>
          <ItemDescription className="truncate">
            {song.artist} · {formatDuration(song.durationSec)}
          </ItemDescription>
        </ItemContent>
        <ItemActions>
          <StatusBadge song={song} />
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={song.isFavorite ? "Remove from favorites" : "Add to favorites"}
            onClick={() => actions.toggleFavorite(song)}
          >
            <HeartIcon className={cn(song.isFavorite && "fill-primary text-primary")} />
          </Button>
          <Button
            variant={isCurrent ? "default" : "ghost"}
            size="icon-sm"
            aria-label={playing ? "Pause" : "Play"}
            onClick={isCurrent ? player.toggle : onPlay}
          >
            {playing ? <PauseIcon /> : <PlayIcon />}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label="More options" />}>
              <EllipsisVerticalIcon />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuGroup>
                <DropdownMenuItem onClick={() => actions.playNext(song)}>
                  <ListStartIcon /> Play next
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => actions.addToQueue(song)}>
                  <ListEndIcon /> Add to queue
                </DropdownMenuItem>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger>
                    <ListPlusIcon /> Add to playlist
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent className="w-52">
                    <DropdownMenuItem onClick={() => setNewPlaylistOpen(true)}>
                      <PlusIcon /> New playlist…
                    </DropdownMenuItem>
                    {playlists && playlists.length > 0 && <DropdownMenuSeparator />}
                    {playlists?.length ? <DropdownMenuLabel>Your playlists</DropdownMenuLabel> : null}
                    {playlists?.map((p) => (
                      <DropdownMenuItem key={p._id} onClick={() => actions.addToPlaylist(song, p._id)}>
                        <span className="truncate">{p.name}</span>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
                {song.inLibrary ? (
                  <DropdownMenuItem variant="destructive" onClick={() => setConfirmRemoveOpen(true)}>
                    <Trash2Icon /> Remove from library
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem onClick={() => actions.addToLibrary(song)}>
                    <LibraryIcon /> Add to library
                  </DropdownMenuItem>
                )}
                {song.status === "error" && (
                  <DropdownMenuItem onClick={() => actions.retryDownload(song)}>
                    <RotateCwIcon /> Retry download
                  </DropdownMenuItem>
                )}
              </DropdownMenuGroup>
              {menuExtras && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuGroup>{menuExtras}</DropdownMenuGroup>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </ItemActions>
      </Item>

      <PlaylistNameDialog
        open={newPlaylistOpen}
        onOpenChange={setNewPlaylistOpen}
        title="New playlist"
        description={`“${song.title}” will be its first song.`}
        submitLabel="Create"
        onSubmit={async (name) => {
          try {
            await createPlaylist({ name, songId: song._id });
            toast.add({ type: "success", title: `Created ${name.trim()}`, description: song.title });
          } catch (err) {
            toast.add({ type: "error", title: "Couldn't create playlist", description: errorMessage(err) });
            throw err;
          }
        }}
      />
      <ConfirmDialog
        open={confirmRemoveOpen}
        onOpenChange={setConfirmRemoveOpen}
        title="Remove from library?"
        description={`“${song.title}” will be removed from your library and favorites. It stays in your playlists.`}
        confirmLabel="Remove"
        onConfirm={() => actions.removeFromLibrary(song)}
      />
    </>
  );
}
