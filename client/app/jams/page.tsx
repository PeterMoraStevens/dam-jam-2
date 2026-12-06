"use client";

import { useMutation, useQuery } from "convex/react";
import { RadioIcon, TicketIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { UserAvatar } from "@/components/profile/UserAvatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { api } from "@/convex/_generated/api";
import { errorMessage } from "@/lib/format";

type JamSummary = NonNullable<ReturnType<typeof useQuery<typeof api.jams.list>>>[number];

function JamCard({ jam }: { jam: JamSummary }) {
  return (
    <Link href={`/jams/${jam._id}`} className="group outline-none">
      <Card className="h-full transition-transform group-hover:-translate-y-0.5 group-focus-visible:-translate-y-0.5">
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="truncate">{jam.name}</CardTitle>
            {jam.status === "live" ? (
              <Badge variant="secondary">
                <span className="size-1.5 animate-pulse bg-primary" /> Live
              </Badge>
            ) : (
              <Badge variant="outline">Ended</Badge>
            )}
          </div>
          <CardDescription className="flex items-center gap-2">
            <UserAvatar user={jam.host} size="sm" />
            {jam.host?.displayName} · {jam.memberCount} {jam.memberCount === 1 ? "person" : "people"}
          </CardDescription>
        </CardHeader>
      </Card>
    </Link>
  );
}

function FormDialog({
  open,
  onOpenChange,
  title,
  description,
  label,
  placeholder,
  submitLabel,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description: string;
  label: string;
  placeholder: string;
  submitLabel: string;
  onSubmit: (value: string) => Promise<void>;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <SingleFieldForm {...{ title, description, label, placeholder, submitLabel, onSubmit }} />
      </DialogContent>
    </Dialog>
  );
}

function SingleFieldForm({
  title,
  description,
  label,
  placeholder,
  submitLabel,
  onSubmit,
}: {
  title: string;
  description: string;
  label: string;
  placeholder: string;
  submitLabel: string;
  onSubmit: (value: string) => Promise<void>;
}) {
  const [value, setValue] = useState("");
  const [pending, setPending] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setPending(true);
    try {
      await onSubmit(value);
    } finally {
      setPending(false);
    }
  }
  return (
    <form onSubmit={submit} className="grid gap-6">
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      <Field>
        <FieldLabel htmlFor="jam-field">{label}</FieldLabel>
        <Input id="jam-field" value={value} placeholder={placeholder} onChange={(e) => setValue(e.target.value)} autoFocus required />
      </Field>
      <DialogFooter>
        <Button type="submit" disabled={pending || !value.trim()}>
          {pending && <Spinner />} {submitLabel}
        </Button>
      </DialogFooter>
    </form>
  );
}

export default function JamsPage() {
  const router = useRouter();
  const jams = useQuery(api.jams.list);
  const create = useMutation(api.jams.create);
  const join = useMutation(api.jams.join);
  const [createOpen, setCreateOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);

  const live = jams?.filter((j) => j.status === "live") ?? [];
  const past = jams?.filter((j) => j.status === "ended") ?? [];

  const actions = (
    <>
      <Button variant="outline" onClick={() => setJoinOpen(true)}>
        <TicketIcon /> Join with code
      </Button>
      <Button onClick={() => setCreateOpen(true)}>
        <RadioIcon /> Start a jam
      </Button>
    </>
  );

  return (
    <>
      <PageHeader title="Jams" description="Listen together. Everyone queues, the crowd decides." actions={jams?.length ? actions : undefined} />
      {jams === undefined ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
      ) : jams.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <RadioIcon />
            </EmptyMedia>
            <EmptyTitle>No jams yet</EmptyTitle>
            <EmptyDescription>Start one and send the invite link to your friends, or join with a code.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent className="flex-row justify-center">{actions}</EmptyContent>
        </Empty>
      ) : (
        <div className="grid gap-10">
          {live.length > 0 && (
            <section>
              <h2 className="mb-3 text-lg">Live now</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                {live.map((j) => (
                  <JamCard key={j._id} jam={j} />
                ))}
              </div>
            </section>
          )}
          {past.length > 0 && (
            <section>
              <h2 className="mb-3 text-lg">Past jams</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                {past.map((j) => (
                  <JamCard key={j._id} jam={j} />
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      <FormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="Start a jam"
        description="You'll be the host. Share the invite link once you're in."
        label="Name"
        placeholder="Friday night"
        submitLabel="Start"
        onSubmit={async (name) => {
          try {
            const jamId = await create({ name });
            setCreateOpen(false);
            router.push(`/jams/${jamId}`);
          } catch (err) {
            toast.add({ type: "error", title: "Couldn't start the jam", description: errorMessage(err) });
          }
        }}
      />
      <FormDialog
        open={joinOpen}
        onOpenChange={setJoinOpen}
        title="Join a jam"
        description="Enter the 6-character code from your invite."
        label="Invite code"
        placeholder="K7Q2MX"
        submitLabel="Join"
        onSubmit={async (code) => {
          try {
            const jamId = await join({ code });
            setJoinOpen(false);
            router.push(`/jams/${jamId}`);
          } catch (err) {
            toast.add({ type: "error", title: "Couldn't join", description: errorMessage(err) });
          }
        }}
      />
    </>
  );
}
