"use client";

import { ArrowLeftIcon, ChevronRightIcon, TrophyIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { UserAvatar } from "@/components/profile/UserAvatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { Leaderboard } from "./Leaderboard";
import type { JamState } from "./types";

const UNITS: Record<string, [string, string]> = {
  "crowd-favorite": ["like", "likes"],
  "most-loved": ["like", "likes"],
  selector: ["song", "songs"],
  "biggest-fan": ["like given", "likes given"],
  chatterbox: ["message", "messages"],
};

function Sparkles() {
  // Little pixel sparks around the trophy.
  const spots = ["-top-3 left-2", "top-1 -right-4", "-bottom-2 -left-4", "bottom-3 -right-2", "-top-5 right-6"];
  return (
    <>
      {spots.map((pos, i) => (
        <span
          key={pos}
          className={cn("absolute size-1.5 animate-pulse bg-primary", pos)}
          style={{ animationDelay: `${i * 180}ms` }}
        />
      ))}
    </>
  );
}

/** End-of-jam awards, revealed one at a time, finishing with the most-liked song. */
export function Ceremony({ jam }: { jam: JamState }) {
  const order = [...jam.awards].reverse(); // save the Crowd Favorite for last
  const [step, setStep] = useState(-1); // -1 = intro, order.length = finale
  const award = step >= 0 && step < order.length ? order[step] : null;
  const finished = step >= order.length;

  return (
    <div className="mx-auto grid w-full max-w-2xl gap-6 py-6">
      <div className="text-center">
        <p className="text-sm text-muted-foreground">{jam.name}</p>
        <h1 className="mt-1 text-3xl">{finished ? "That's a wrap" : "The awards"}</h1>
      </div>

      {step === -1 && (
        <Card className="animate-in fade-in zoom-in-95 duration-500">
          <CardContent className="grid justify-items-center gap-4 py-10 text-center">
            <div className="relative">
              <TrophyIcon className="size-12 text-primary" />
              <Sparkles />
            </div>
            <p className="max-w-sm text-sm text-muted-foreground">
              {order.length
                ? `The jam is over. ${order.length} award${order.length === 1 ? "" : "s"} to hand out.`
                : "The jam is over. Nobody picked or liked anything, so no awards this time."}
            </p>
            <Button size="lg" onClick={() => setStep(order.length ? 0 : order.length)}>
              {order.length ? "Start the ceremony" : "See results"}
            </Button>
          </CardContent>
        </Card>
      )}

      {award && (
        <Card key={step} className="animate-in fade-in zoom-in-95 slide-in-from-bottom-4 duration-500">
          <CardHeader className="text-center">
            <p className="text-xs text-muted-foreground">
              Award {step + 1} of {order.length}
            </p>
            <CardTitle className="text-2xl">{award.title}</CardTitle>
            <CardDescription>{award.description}</CardDescription>
          </CardHeader>
          <CardContent className="grid justify-items-center gap-4 pb-8 text-center">
            <div className="relative animate-in fade-in zoom-in-50 delay-300 duration-700 fill-mode-backwards">
              <UserAvatar user={award.user} size="lg" className="data-[size=lg]:size-24 data-[size=lg]:[--pixel-size:5px]" />
              <Sparkles />
            </div>
            <div className="animate-in fade-in delay-500 duration-700 fill-mode-backwards">
              <p className="text-xl">{award.user?.displayName}</p>
              <p className="text-sm text-muted-foreground">
                {award.value} {UNITS[award.kind]?.[award.value === 1 ? 0 : 1] ?? ""}
              </p>
            </div>
            {award.song && (
              <div className="flex max-w-full items-center gap-3 bg-muted px-rounded-sm p-2 pr-4 text-left [--pixel-size:3px] animate-in fade-in delay-700 duration-700 fill-mode-backwards">
                {award.song.thumbnailUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={award.song.thumbnailUrl} alt="" className="h-10 w-16 object-cover" />
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm">{award.song.title}</p>
                  <p className="truncate text-xs text-muted-foreground">{award.song.artist}</p>
                </div>
              </div>
            )}
            <Button onClick={() => setStep(step + 1)}>
              {step + 1 < order.length ? "Next award" : "Final standings"} <ChevronRightIcon />
            </Button>
          </CardContent>
        </Card>
      )}

      {finished && (
        <Card className="animate-in fade-in zoom-in-95 duration-500">
          <CardHeader>
            <CardTitle>Final standings</CardTitle>
            <CardDescription>Ranked by each person&apos;s most-liked pick.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-6">
            <Leaderboard jam={jam} />
            <div className="flex flex-wrap justify-between gap-2">
              <Button variant="ghost" onClick={() => setStep(-1)}>
                Watch again
              </Button>
              <Button variant="outline" nativeButton={false} render={<Link href="/jams" />}>
                <ArrowLeftIcon /> Back to jams
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
