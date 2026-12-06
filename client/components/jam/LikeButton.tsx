"use client";

import { useMutation } from "convex/react";
import { HeartIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { api } from "@/convex/_generated/api";
import { errorMessage } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { JamEntry } from "./types";

export function LikeButton({ entry, disabled }: { entry: JamEntry; disabled?: boolean }) {
  const toggleLike = useMutation(api.jams.toggleLike);
  const button = (
    <Button
      variant={entry.likedByMe ? "secondary" : "ghost"}
      size="sm"
      aria-pressed={entry.likedByMe}
      aria-label={entry.likedByMe ? "Unlike" : "Like"}
      disabled={disabled || entry.isMine}
      onClick={() =>
        toggleLike({ entryId: entry.entryId }).catch((err) =>
          toast.add({ type: "error", title: "Couldn't like that", description: errorMessage(err) }),
        )
      }
      className="tabular-nums"
    >
      <HeartIcon className={cn(entry.likedByMe && "fill-primary text-primary")} />
      {entry.likeCount}
    </Button>
  );
  if (!entry.isMine) return button;
  return (
    <Tooltip>
      <TooltipTrigger render={<span />}>{button}</TooltipTrigger>
      <TooltipContent>Your pick: others decide this one</TooltipContent>
    </Tooltip>
  );
}
