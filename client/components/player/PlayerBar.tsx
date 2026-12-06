"use client";

import { useMutation } from "convex/react";
import {
  HeartIcon,
  ListMusicIcon,
  PauseIcon,
  PlayIcon,
  SkipBackIcon,
  SkipForwardIcon,
  Volume2Icon,
  VolumeXIcon,
} from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { api } from "@/convex/_generated/api";
import { errorMessage, formatDuration } from "@/lib/format";
import { cn } from "@/lib/utils";
import { usePlayer } from "./PlayerProvider";

function IconButton({
  label,
  className,
  ...props
}: React.ComponentProps<typeof Button> & { label: string }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={<Button variant="ghost" size="icon" aria-label={label} className={className} {...props} />}
      />
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

export function PlayerBar() {
  const player = usePlayer();
  const toggleFavorite = useMutation(api.library.toggleFavorite);
  const song = player.current?.song;
  const duration = player.duration || song?.durationSec || 0;

  async function onFavorite() {
    if (!song) return;
    try {
      const { favorite } = await toggleFavorite({ songId: song._id });
      toast.add({ type: "success", title: favorite ? "Added to favorites" : "Removed from favorites", description: song.title });
    } catch (err) {
      toast.add({ type: "error", title: "Couldn't update favorites", description: errorMessage(err) });
    }
  }

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-border bg-card/95 backdrop-blur">
      <div className="mx-auto grid max-w-5xl grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 px-4 py-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1fr)]">
        {/* Now playing */}
        <div className="col-start-1 row-start-1 flex min-w-0 items-center gap-3">
          {song?.thumbnailUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={song.thumbnailUrl} alt="" className="size-12 shrink-0 object-cover px-rounded-sm [--pixel-size:3px]" />
          ) : (
            <div className="size-12 shrink-0 bg-muted px-rounded-sm [--pixel-size:3px]" />
          )}
          <div className="min-w-0">
            <p className="truncate text-sm">{song?.title ?? "Nothing playing"}</p>
            <p className="truncate text-xs text-muted-foreground">
              {player.isWaitingForDownload ? (
                <span className="inline-flex items-center gap-1.5">
                  <Spinner className="size-3" /> Downloading…
                </span>
              ) : song?.status === "error" ? (
                <span className="text-destructive">Download failed</span>
              ) : (
                (song?.artist ?? "Pick a song to start listening")
              )}
            </p>
          </div>
          {song && (
            <IconButton label={song.isFavorite ? "Remove from favorites" : "Add to favorites"} onClick={onFavorite}>
              <HeartIcon className={cn(song.isFavorite && "fill-primary text-primary")} />
            </IconButton>
          )}
        </div>

        {/* Transport + progress */}
        <div className="col-span-2 col-start-1 row-start-2 flex flex-col items-center gap-1 md:col-span-1 md:col-start-2 md:row-start-1">
          <div className="flex items-center gap-2">
            <IconButton label="Previous" onClick={player.previous} disabled={!player.current}>
              <SkipBackIcon />
            </IconButton>
            <Button
              size="icon-lg"
              aria-label={player.isPlaying ? "Pause" : "Play"}
              onClick={player.toggle}
              disabled={!player.current}
            >
              {player.isWaitingForDownload ? <Spinner /> : player.isPlaying ? <PauseIcon /> : <PlayIcon />}
            </Button>
            <IconButton label="Next" onClick={player.next} disabled={!player.queue?.next}>
              <SkipForwardIcon />
            </IconButton>
          </div>
          <div className="flex w-full items-center gap-3 text-xs text-muted-foreground tabular-nums">
            <span className="w-10 text-right">{formatDuration(player.currentTime)}</span>
            <Slider
              aria-label="Seek"
              min={0}
              max={Math.max(duration, 1)}
              step={1}
              value={[Math.min(player.currentTime, duration)]}
              onValueChange={(v) => player.seek(Array.isArray(v) ? v[0] : v)}
              disabled={!player.current?.url}
            />
            <span className="w-10">{formatDuration(duration)}</span>
          </div>
        </div>

        {/* Volume + queue */}
        <div className="col-start-2 row-start-1 flex items-center justify-end gap-2 md:col-start-3">
          <IconButton
            label={player.volume === 0 ? "Unmute" : "Mute"}
            onClick={() => player.setVolume(player.volume === 0 ? 0.8 : 0)}
            className="hidden md:inline-flex"
          >
            {player.volume === 0 ? <VolumeXIcon /> : <Volume2Icon />}
          </IconButton>
          <Slider
            aria-label="Volume"
            className="hidden w-28 md:flex"
            min={0}
            max={1}
            step={0.01}
            value={[player.volume]}
            onValueChange={(v) => player.setVolume(Array.isArray(v) ? v[0] : v)}
          />
          <Tooltip>
            <TooltipTrigger
              render={
                <Button variant="ghost" size="icon" aria-label="Queue" nativeButton={false} render={<Link href="/queue" />}>
                  <ListMusicIcon />
                </Button>
              }
            />
            <TooltipContent>Queue</TooltipContent>
          </Tooltip>
        </div>
      </div>
    </div>
  );
}
