"use client";

import { useMutation, useQuery } from "convex/react";
import { ImageUpIcon, TrophyIcon, XIcon } from "lucide-react";
import { type FormEvent, useRef, useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { UserAvatar } from "@/components/profile/UserAvatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { errorMessage } from "@/lib/format";

function ProfileForm({ initial }: { initial: { displayName: string; bio: string } }) {
  const update = useMutation(api.profiles.update);
  const [displayName, setDisplayName] = useState(initial.displayName);
  const [bio, setBio] = useState(initial.bio);
  const [saving, setSaving] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await update({ displayName, bio });
      toast.add({ type: "success", title: "Profile saved" });
    } catch (err) {
      toast.add({ type: "error", title: "Couldn't save profile", description: errorMessage(err) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit}>
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="displayName">Display name</FieldLabel>
          <Input id="displayName" value={displayName} maxLength={40} onChange={(e) => setDisplayName(e.target.value)} />
          <FieldDescription>Shown in jams instead of your username.</FieldDescription>
        </Field>
        <Field>
          <FieldLabel htmlFor="bio">Bio</FieldLabel>
          <Textarea
            id="bio"
            value={bio}
            maxLength={280}
            rows={4}
            placeholder="What are you listening to lately?"
            onChange={(e) => setBio(e.target.value)}
          />
          <FieldDescription>{280 - bio.length} characters left.</FieldDescription>
        </Field>
        <div>
          <Button type="submit" disabled={saving}>
            {saving && <Spinner />} Save profile
          </Button>
        </div>
      </FieldGroup>
    </form>
  );
}

export default function ProfilePage() {
  const me = useQuery(api.users.me);
  const profile = useQuery(api.profiles.get, me ? { userId: me._id } : "skip");
  const generateUploadUrl = useMutation(api.profiles.generateAvatarUploadUrl);
  const setAvatar = useMutation(api.profiles.setAvatar);
  const removeAvatar = useMutation(api.profiles.removeAvatar);
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  async function onFile(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 2 * 1024 * 1024) {
      toast.add({ type: "error", title: "Avatars must be images under 2 MB" });
      return;
    }
    setUploading(true);
    try {
      const url = await generateUploadUrl();
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": file.type }, body: file });
      if (!res.ok) throw new Error("Upload failed");
      const { storageId } = (await res.json()) as { storageId: Id<"_storage"> };
      await setAvatar({ storageId });
      toast.add({ type: "success", title: "Photo updated" });
    } catch (err) {
      toast.add({ type: "error", title: "Couldn't update photo", description: errorMessage(err) });
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  if (!profile) {
    return (
      <>
        <PageHeader title="Profile" />
        <Skeleton className="h-64" />
      </>
    );
  }

  return (
    <>
      <PageHeader title="Profile" description={`@${profile.username}`} />
      <div className="grid gap-6 md:grid-cols-[2fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>About you</CardTitle>
            <CardDescription>This is what people see when they tap your name in a jam.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-6">
            <div className="flex items-center gap-4">
              <UserAvatar user={profile} size="lg" className="data-[size=lg]:size-20 data-[size=lg]:[--pixel-size:4px]" />
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => fileRef.current?.click()} disabled={uploading}>
                  {uploading ? <Spinner /> : <ImageUpIcon />} Change photo
                </Button>
                {profile.avatarUrl && (
                  <Button
                    variant="ghost"
                    onClick={() =>
                      removeAvatar({})
                        .then(() => toast.add({ type: "success", title: "Photo removed" }))
                        .catch((err) => toast.add({ type: "error", title: "Couldn't remove photo", description: errorMessage(err) }))
                    }
                  >
                    <XIcon /> Remove
                  </Button>
                )}
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => onFile(e.target.files?.[0])}
                />
              </div>
            </div>
            <ProfileForm
              key={profile._id}
              initial={{ displayName: profile.displayName === profile.username ? "" : profile.displayName, bio: profile.bio ?? "" }}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Trophies</CardTitle>
            <CardDescription>
              {profile.stats.jams} jam{profile.stats.jams === 1 ? "" : "s"} · {profile.stats.librarySongs} songs in library
            </CardDescription>
          </CardHeader>
          <CardContent>
            {profile.trophies.length === 0 ? (
              <p className="text-sm text-muted-foreground">Win awards at the end of a jam and they&apos;ll show up here.</p>
            ) : (
              <ul className="grid gap-2">
                {profile.trophies.map((t, i) => (
                  <li key={i} className="flex items-center gap-2 text-sm">
                    <TrophyIcon className="size-4 shrink-0 text-primary" />
                    <span className="truncate">{t.title}</span>
                    <Badge variant="outline" className="ml-auto max-w-32 truncate">
                      {t.jamName}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
