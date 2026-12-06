import { Suspense } from "react";
import { SongListSkeleton } from "@/components/songs/SongList";
import { PlaylistView } from "./PlaylistView";

export default function PlaylistPage() {
  return (
    <Suspense fallback={<SongListSkeleton />}>
      <PlaylistView />
    </Suspense>
  );
}
