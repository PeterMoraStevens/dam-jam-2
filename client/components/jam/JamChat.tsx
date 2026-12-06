"use client";

import { useMutation, useQuery } from "convex/react";
import { SendIcon } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { ProfileDialog } from "@/components/profile/ProfileDialog";
import { UserAvatar } from "@/components/profile/UserAvatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { errorMessage } from "@/lib/format";
import { cn } from "@/lib/utils";

export function JamChat({ jamId, live }: { jamId: Id<"jams">; live: boolean }) {
  const messages = useQuery(api.jams.messages, { jamId });
  const send = useMutation(api.jams.sendMessage);
  const [text, setText] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages?.length]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    setText("");
    try {
      await send({ jamId, body });
    } catch (err) {
      setText(body);
      toast.add({ type: "error", title: "Message not sent", description: errorMessage(err) });
    }
  }

  return (
    <div className={cn("flex flex-col gap-3", live ? "h-[28rem]" : "max-h-[28rem]")}>
      <div className="flex-1 overflow-y-auto pr-1">
        <ul className="grid gap-3">
          {messages?.map((m) =>
            m.kind === "system" ? (
              <li key={m._id} className="text-center text-xs text-muted-foreground">
                {m.user?.displayName} {m.body}
              </li>
            ) : (
              <li key={m._id} className={cn("flex items-start gap-2", m.isMine && "flex-row-reverse")}>
                {m.user && (
                  <ProfileDialog userId={m.user._id}>
                    <UserAvatar user={m.user} size="sm" />
                  </ProfileDialog>
                )}
                <div className={cn("max-w-[80%] min-w-0", m.isMine && "text-right")}>
                  <p className="text-xs text-muted-foreground">{m.user?.displayName}</p>
                  <p
                    className={cn(
                      "inline-block px-rounded-sm px-3 py-1.5 text-left text-sm break-words whitespace-pre-wrap [--pixel-size:3px]",
                      m.isMine ? "bg-primary text-primary-foreground" : "bg-muted",
                    )}
                  >
                    {m.body}
                  </p>
                </div>
              </li>
            ),
          )}
        </ul>
        <div ref={bottomRef} />
      </div>
      {live && (
        <form onSubmit={onSubmit} className="flex gap-2">
          <Input
            className="flex-1"
            placeholder="Say something…"
            value={text}
            maxLength={500}
            onChange={(e) => setText(e.target.value)}
            aria-label="Message"
          />
          <Button type="submit" size="icon" aria-label="Send" disabled={!text.trim()}>
            <SendIcon />
          </Button>
        </form>
      )}
    </div>
  );
}
