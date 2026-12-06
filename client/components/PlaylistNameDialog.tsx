"use client";

import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  submitLabel: string;
  initialName?: string;
  /** Should throw to keep the dialog open (e.g. after showing an error toast). */
  onSubmit: (name: string) => Promise<void>;
};

/** Name prompt used to create or rename a playlist. */
export function PlaylistNameDialog(props: Props) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent>
        {/* The form only mounts while open, so its state starts fresh each time. */}
        <NameForm {...props} />
      </DialogContent>
    </Dialog>
  );
}

function NameForm({ onOpenChange, title, description, submitLabel, initialName = "", onSubmit }: Props) {
  const [name, setName] = useState(initialName);
  const [pending, setPending] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setPending(true);
    try {
      await onSubmit(name);
      onOpenChange(false);
    } catch {
      // The caller already showed a toast; keep the dialog open to fix the name.
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-6">
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        {description && <DialogDescription>{description}</DialogDescription>}
      </DialogHeader>
      <Field>
        <FieldLabel htmlFor="playlist-name">Name</FieldLabel>
        <Input
          id="playlist-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={80}
          autoFocus
          required
        />
      </Field>
      <DialogFooter>
        <Button type="submit" disabled={pending || !name.trim()}>
          {pending && <Spinner />}
          {submitLabel}
        </Button>
      </DialogFooter>
    </form>
  );
}
