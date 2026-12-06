import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { JoinJam } from "./JoinJam";

export default function JoinPage() {
  return (
    <Suspense fallback={<Skeleton className="mx-auto h-64 max-w-md" />}>
      <JoinJam />
    </Suspense>
  );
}
