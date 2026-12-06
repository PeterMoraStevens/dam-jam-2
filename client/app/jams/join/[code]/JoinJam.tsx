"use client";

import { useMutation, useQuery } from "convex/react";
import { ArrowLeftIcon, RadioIcon } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { UserAvatar } from "@/components/profile/UserAvatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { api } from "@/convex/_generated/api";
import { errorMessage } from "@/lib/format";

export function JoinJam() {
  const { code } = useParams<{ code: string }>();
  const router = useRouter();
  const jam = useQuery(api.jams.byCode, { code });
  const join = useMutation(api.jams.join);
  const [joining, setJoining] = useState(false);

  if (jam === undefined) return <Skeleton className="mx-auto h-64 max-w-md" />;
  if (jam === null) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>That invite doesn&apos;t work</EmptyTitle>
          <EmptyDescription>Double-check the code, or ask for a new link.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button nativeButton={false} render={<Link href="/jams" />}>
            <ArrowLeftIcon /> Your jams
          </Button>
        </EmptyContent>
      </Empty>
    );
  }

  async function onJoin() {
    setJoining(true);
    try {
      const jamId = await join({ code });
      toast.add({ type: "success", title: `You're in ${jam!.name}` });
      router.push(`/jams/${jamId}`);
    } catch (err) {
      toast.add({ type: "error", title: "Couldn't join", description: errorMessage(err) });
      setJoining(false);
    }
  }

  const ended = jam.status === "ended";
  return (
    <Card className="mx-auto mt-8 w-full max-w-md">
      <CardHeader>
        <RadioIcon className="size-6 text-primary" />
        <CardTitle className="mt-2 text-2xl">{jam.name}</CardTitle>
        <CardDescription>
          {ended ? "This jam has ended." : `You've been invited to listen along. ${jam.memberCount} already in the room.`}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex items-center gap-3 text-sm">
        <UserAvatar user={jam.host} />
        <span>
          Hosted by <span className="text-primary">{jam.host?.displayName}</span>
        </span>
      </CardContent>
      <CardFooter className="gap-2">
        {jam.isMember ? (
          <Button className="w-full" nativeButton={false} render={<Link href={`/jams/${jam._id}`} />}>
            {ended ? "See the results" : "Open the jam"}
          </Button>
        ) : ended ? (
          <Button className="w-full" variant="outline" nativeButton={false} render={<Link href="/jams" />}>
            Back to your jams
          </Button>
        ) : (
          <Button className="w-full" onClick={onJoin} disabled={joining}>
            {joining && <Spinner />} Join the jam
          </Button>
        )}
      </CardFooter>
    </Card>
  );
}
