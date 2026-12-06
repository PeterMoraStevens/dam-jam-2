"use client";

import { useMutation, useQuery } from "convex/react";
import { ArrowLeftIcon, DoorOpenIcon, FlagIcon, LinkIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { ProfileDialog } from "@/components/profile/ProfileDialog";
import { UserAvatar } from "@/components/profile/UserAvatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toast";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { errorMessage } from "@/lib/format";
import { AddSongsDialog } from "./AddSongsDialog";
import { Ceremony } from "./Ceremony";
import { JamChat } from "./JamChat";
import { JamQueue } from "./JamQueue";
import { Leaderboard } from "./Leaderboard";
import { NowPlaying } from "./NowPlaying";
import type { JamState } from "./types";
import { useJamAudio } from "./useJamAudio";

function People({ jam }: { jam: JamState }) {
  return (
    <ul className="grid gap-2">
      {jam.members.map((m) => (
        <li key={m._id}>
          <ProfileDialog userId={m._id}>
            <span className="flex items-center gap-3">
              <UserAvatar user={m} />
              <span className="min-w-0">
                <span className="block truncate text-sm">{m.displayName}</span>
                <span className="block truncate text-xs text-muted-foreground">@{m.username}</span>
              </span>
              {m._id === jam.hostId && (
                <Badge variant="secondary" className="ml-2">
                  Host
                </Badge>
              )}
            </span>
          </ProfileDialog>
        </li>
      ))}
    </ul>
  );
}

function LiveRoom({ jam }: { jam: JamState }) {
  const router = useRouter();
  const audio = useJamAudio(jam);
  const endJam = useMutation(api.jams.end);
  const leave = useMutation(api.jams.leave);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);

  async function copyInvite() {
    const url = `${window.location.origin}/jams/join/${jam.code}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.add({ type: "success", title: "Invite link copied", description: `Or share the code ${jam.code}` });
    } catch {
      toast.add({ type: "info", title: `Invite code: ${jam.code}`, description: url });
    }
  }

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h1 className="truncate text-2xl">{jam.name}</h1>
            <Badge variant="secondary">
              <span className="size-1.5 animate-pulse bg-primary" /> Live
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            {jam.members.length} in the room · code <span className="text-foreground">{jam.code}</span>
          </p>
        </div>
        <Button variant="outline" onClick={copyInvite}>
          <LinkIcon /> Invite
        </Button>
        {jam.isHost ? (
          <Button variant="destructive" onClick={() => setConfirmEnd(true)}>
            <FlagIcon /> End jam
          </Button>
        ) : (
          <Button variant="ghost" onClick={() => setConfirmLeave(true)}>
            <DoorOpenIcon /> Leave
          </Button>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <div className="grid content-start gap-6">
          <NowPlaying jam={jam} audio={audio} />
          <Card>
            <CardHeader>
              <CardTitle>Up next</CardTitle>
              <CardDescription>Most-liked songs play first.</CardDescription>
              <CardAction>
                <AddSongsDialog jam={jam} />
              </CardAction>
            </CardHeader>
            <CardContent>
              <JamQueue jam={jam} />
            </CardContent>
          </Card>
        </div>

        <Card className="content-start">
          <CardContent>
            <Tabs defaultValue="chat">
              <TabsList className="w-full">
                <TabsTrigger value="chat">Chat</TabsTrigger>
                <TabsTrigger value="leaderboard">Leaderboard</TabsTrigger>
                <TabsTrigger value="people">People</TabsTrigger>
              </TabsList>
              <TabsContent value="chat" className="pt-4">
                <JamChat jamId={jam._id} live />
              </TabsContent>
              <TabsContent value="leaderboard" className="pt-4">
                <Leaderboard jam={jam} />
              </TabsContent>
              <TabsContent value="people" className="pt-4">
                <People jam={jam} />
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog
        open={confirmEnd}
        onOpenChange={setConfirmEnd}
        title="End the jam for everyone?"
        description="Playback stops, the queue closes, and everyone moves on to the awards ceremony."
        confirmLabel="End jam"
        onConfirm={() =>
          endJam({ jamId: jam._id }).catch((err) =>
            toast.add({ type: "error", title: "Couldn't end the jam", description: errorMessage(err) }),
          )
        }
      />
      <ConfirmDialog
        open={confirmLeave}
        onOpenChange={setConfirmLeave}
        title="Leave this jam?"
        description="You can come back later with the invite link while it's still live."
        confirmLabel="Leave"
        onConfirm={() =>
          leave({ jamId: jam._id })
            .then(() => {
              toast.add({ type: "info", title: `You left ${jam.name}` });
              router.push("/jams");
            })
            .catch((err) => toast.add({ type: "error", title: "Couldn't leave", description: errorMessage(err) }))
        }
      />
    </div>
  );
}

export function JamRoom({ jamId }: { jamId: Id<"jams"> }) {
  const jam = useQuery(api.jams.get, { jamId });

  if (jam === undefined) {
    return (
      <div className="grid gap-6 lg:grid-cols-[1.7fr_1fr]">
        <Skeleton className="h-64" />
        <Skeleton className="h-96" />
      </div>
    );
  }
  if (jam === null) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>Jam not found</EmptyTitle>
          <EmptyDescription>It may have ended, or you need an invite link to get in.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button nativeButton={false} render={<Link href="/jams" />}>
            <ArrowLeftIcon /> Your jams
          </Button>
        </EmptyContent>
      </Empty>
    );
  }
  if (jam.status === "ended") {
    return (
      <div className="grid gap-6">
        <Ceremony jam={jam} />
        <Card className="mx-auto w-full max-w-2xl">
          <CardHeader>
            <CardTitle>Chat log</CardTitle>
          </CardHeader>
          <CardContent>
            <JamChat jamId={jam._id} live={false} />
          </CardContent>
        </Card>
      </div>
    );
  }
  return <LiveRoom jam={jam} />;
}
