import { HeartIcon } from "lucide-react";
import { ProfileDialog } from "@/components/profile/ProfileDialog";
import { UserAvatar } from "@/components/profile/UserAvatar";
import { cn } from "@/lib/utils";
import type { JamState } from "./types";

const PLACE_STYLES = ["text-primary", "text-chart-3", "text-chart-2"];

export function Leaderboard({ jam }: { jam: JamState }) {
  if (jam.leaderboard.length === 0) {
    return <p className="py-6 text-center text-sm text-muted-foreground">No picks yet. Add a song to get on the board.</p>;
  }
  return (
    <ol className="grid gap-2">
      {jam.leaderboard.map((row, i) => (
        <li key={row.user!._id} className="flex items-center gap-3">
          <span className={cn("w-6 text-center text-lg tabular-nums", PLACE_STYLES[i] ?? "text-muted-foreground")}>{i + 1}</span>
          <ProfileDialog userId={row.user!._id}>
            <UserAvatar user={row.user} />
          </ProfileDialog>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm">{row.user!.displayName}</p>
            <p className="truncate text-xs text-muted-foreground">
              Best: {row.bestSong?.title ?? "–"}
            </p>
          </div>
          <div className="text-right">
            <p className="flex items-center justify-end gap-1 text-sm tabular-nums">
              <HeartIcon className="size-3.5 fill-primary text-primary" /> {row.bestSong?.likeCount ?? 0}
            </p>
            <p className="text-xs text-muted-foreground tabular-nums">
              {row.totalLikes} total · {row.songsAdded} picks
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
