"use client";

import { useQuery } from "convex/react";
import { TrophyIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { UserAvatar } from "./UserAvatar";

function ProfileBody({ userId }: { userId: Id<"users"> }) {
  const profile = useQuery(api.profiles.get, { userId });
  if (profile === undefined) {
    return (
      <div className="flex items-center gap-4">
        <Skeleton className="size-16" />
        <div className="flex flex-1 flex-col gap-2">
          <Skeleton className="h-5 w-1/2" />
          <Skeleton className="h-4 w-1/3" />
        </div>
      </div>
    );
  }
  if (profile === null) return <p className="text-sm text-muted-foreground">This profile isn&apos;t available.</p>;
  return (
    <div className="grid gap-5">
      <DialogHeader className="flex-row items-center gap-4 text-left">
        <UserAvatar user={profile} size="lg" className="data-[size=lg]:size-16" />
        <div className="min-w-0">
          <DialogTitle className="truncate text-xl">{profile.displayName}</DialogTitle>
          <DialogDescription>@{profile.username}</DialogDescription>
        </div>
      </DialogHeader>
      {profile.bio && <p className="text-sm whitespace-pre-wrap">{profile.bio}</p>}
      <div className="grid grid-cols-3 gap-2 text-center">
        {[
          ["Jams", profile.stats.jams],
          ["Songs", profile.stats.librarySongs],
          ["Trophies", profile.stats.trophies],
        ].map(([label, value]) => (
          <div key={label} className="bg-muted px-rounded-sm [--pixel-size:3px] py-2">
            <p className="text-lg">{value}</p>
            <p className="text-xs text-muted-foreground">{label}</p>
          </div>
        ))}
      </div>
      {profile.trophies.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {profile.trophies.slice(0, 12).map((t, i) => (
            <Badge key={i} variant="secondary" title={t.jamName}>
              <TrophyIcon /> {t.title}
            </Badge>
          ))}
        </div>
      )}
      {profile.isMe && (
        <Button variant="outline" nativeButton={false} render={<Link href="/profile" />}>
          Edit profile
        </Button>
      )}
    </div>
  );
}

/** Wrap anything (an avatar, a name) to open that user's profile. */
export function ProfileDialog({ userId, children }: { userId: Id<"users">; children: ReactNode }) {
  return (
    <Dialog>
      <DialogTrigger
        render={<button type="button" className="cursor-pointer rounded-none text-left outline-none focus-visible:ring-2 focus-visible:ring-ring" />}
      >
        {children}
      </DialogTrigger>
      <DialogContent>
        <ProfileBody userId={userId} />
      </DialogContent>
    </Dialog>
  );
}
