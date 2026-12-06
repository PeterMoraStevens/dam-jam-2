"use client";

import { useMutation } from "convex/react";
import { HeadphoneOffIcon, HeadphonesIcon, PauseIcon, PlayIcon, SkipForwardIcon, Volume2Icon } from "lucide-react";
import { ProfileDialog } from "@/components/profile/ProfileDialog";
import { UserAvatar } from "@/components/profile/UserAvatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Slider } from "@/components/ui/slider";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { api } from "@/convex/_generated/api";
import { errorMessage, formatDuration } from "@/lib/format";
import { LikeButton } from "./LikeButton";
import type { JamState } from "./types";
import type { useJamAudio } from "./useJamAudio";

export function NowPlaying({ jam, audio }: { jam: JamState; audio: ReturnType<typeof useJamAudio> }) {
  const setPaused = useMutation(api.jams.setPaused);
  const skip = useMutation(api.jams.skip);
  const current = jam.current;
  const duration = current?.song.durationSec ?? 0;
  const waiting = !!current && jam.startedAt === undefined;
  const paused = jam.pausedAt !== undefined;

  const run = (p: Promise<unknown>, failure: string) =>
    p.catch((err) => toast.add({ type: "error", title: failure, description: errorMessage(err) }));

  if (!current) {
    return (
      <Card>
        <CardContent className="py-10 text-center">
          <p className="text-lg">Nothing playing yet</p>
          <p className="mt-1 text-sm text-muted-foreground">Add a song and the jam starts on its own.</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent className="grid gap-5 sm:grid-cols-[auto_1fr]">
        {current.song.thumbnailUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={current.song.thumbnailUrl}
            alt=""
            className="aspect-video w-full object-cover px-rounded-md [--pixel-size:4px] sm:w-56"
          />
        ) : (
          <div className="aspect-video w-full bg-muted sm:w-56" />
        )}
        <div className="flex min-w-0 flex-col gap-3">
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">
              {waiting ? (
                <span className="inline-flex items-center gap-1.5">
                  <Spinner className="size-3" /> Getting it ready…
                </span>
              ) : paused ? (
                "Paused"
              ) : (
                "Now playing"
              )}
            </p>
            <h2 className="truncate text-xl">{current.song.title}</h2>
            <p className="truncate text-sm text-muted-foreground">{current.song.artist}</p>
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <ProfileDialog userId={current.addedBy!._id}>
              <span className="flex items-center gap-2">
                <UserAvatar user={current.addedBy} size="sm" />
                picked by <span className="text-foreground">{current.addedBy!.displayName}</span>
              </span>
            </ProfileDialog>
            <div className="ml-auto">
              <LikeButton entry={current} />
            </div>
          </div>
          <div className="grid gap-1">
            <Progress value={duration ? Math.min(100, (audio.position / duration) * 100) : 0} />
            <div className="flex justify-between text-xs text-muted-foreground tabular-nums">
              <span>{formatDuration(Math.min(audio.position, duration))}</span>
              <span>{formatDuration(duration)}</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {audio.listening ? (
              <Button variant="secondary" onClick={audio.tuneOut}>
                <HeadphoneOffIcon /> Stop listening
              </Button>
            ) : (
              <Button onClick={audio.tuneIn}>
                <HeadphonesIcon /> Listen along
              </Button>
            )}
            {jam.isHost && (
              <>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label={paused ? "Resume for everyone" : "Pause for everyone"}
                  disabled={waiting}
                  onClick={() => run(setPaused({ jamId: jam._id, paused: !paused }), "Couldn't change playback")}
                >
                  {paused ? <PlayIcon /> : <PauseIcon />}
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Skip song"
                  onClick={() => run(skip({ jamId: jam._id }), "Couldn't skip")}
                >
                  <SkipForwardIcon />
                </Button>
              </>
            )}
            <div className="ml-auto flex w-32 items-center gap-2">
              <Volume2Icon className="size-4 shrink-0 text-muted-foreground" />
              <Slider
                aria-label="Volume"
                min={0}
                max={1}
                step={0.01}
                value={[audio.volume]}
                onValueChange={(v) => audio.setVolume(Array.isArray(v) ? v[0] : v)}
              />
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
