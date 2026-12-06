"use client";

import { useMutation, useQuery } from "convex/react";
import { ListVideoIcon, PlusIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { PlaylistNameDialog } from "@/components/PlaylistNameDialog";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { api } from "@/convex/_generated/api";
import { errorMessage } from "@/lib/format";

export default function PlaylistsPage() {
  const router = useRouter();
  const playlists = useQuery(api.playlists.list);
  const create = useMutation(api.playlists.create);
  const [open, setOpen] = useState(false);

  const newButton = (
    <Button onClick={() => setOpen(true)}>
      <PlusIcon /> New playlist
    </Button>
  );

  return (
    <>
      <PageHeader title="Playlists" actions={playlists?.length ? newButton : undefined} />
      {playlists === undefined ? (
        <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      ) : playlists.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ListVideoIcon />
            </EmptyMedia>
            <EmptyTitle>No playlists yet</EmptyTitle>
            <EmptyDescription>
              Create one here, or use “Add to playlist” from any song&apos;s menu.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>{newButton}</EmptyContent>
        </Empty>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
          {playlists.map((p) => (
            <Link key={p._id} href={`/playlists/${p._id}`} className="group outline-none">
              <Card className="h-full transition-transform group-hover:-translate-y-0.5 group-focus-visible:-translate-y-0.5">
                <CardHeader>
                  <CardTitle className="truncate">{p.name}</CardTitle>
                  <CardDescription>
                    {p.songCount} song{p.songCount === 1 ? "" : "s"}
                  </CardDescription>
                </CardHeader>
              </Card>
            </Link>
          ))}
        </div>
      )}
      <PlaylistNameDialog
        open={open}
        onOpenChange={setOpen}
        title="New playlist"
        submitLabel="Create"
        onSubmit={async (name) => {
          try {
            const id = await create({ name });
            toast.add({ type: "success", title: `Created ${name.trim()}` });
            router.push(`/playlists/${id}`);
          } catch (err) {
            toast.add({ type: "error", title: "Couldn't create playlist", description: errorMessage(err) });
            throw err;
          }
        }}
      />
    </>
  );
}
