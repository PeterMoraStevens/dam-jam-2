import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { JamRoomRoute } from "./JamRoomRoute";

export default function JamPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <JamRoomRoute />
    </Suspense>
  );
}
