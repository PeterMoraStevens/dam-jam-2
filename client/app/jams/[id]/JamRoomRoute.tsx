"use client";

import { useParams } from "next/navigation";
import { JamRoom } from "@/components/jam/JamRoom";
import type { Id } from "@/convex/_generated/dataModel";

export function JamRoomRoute() {
  const { id } = useParams<{ id: string }>();
  return <JamRoom key={id} jamId={id as Id<"jams">} />;
}
