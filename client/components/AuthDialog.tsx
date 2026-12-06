"use client";

import {
  useSignInWithUsernamePassword,
  useSignUpWithUsernamePassword,
} from "@convex-dev/auth/methods/username-password/react";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toast";
import { api } from "@/convex/_generated/api";

function describe(error: { error: string; minimumLength?: number; retryAfterMs?: number }) {
  switch (error.error) {
    case "USER_NOT_FOUND":
      return "No account with that username.";
    case "INVALID_CREDENTIALS":
      return "That password isn't right.";
    case "RATE_LIMITED":
      return `Too many attempts. Try again in ${Math.ceil((error.retryAfterMs ?? 30000) / 1000)}s.`;
    case "USERNAME_TAKEN":
      return "That username is taken.";
    case "USERNAME_HAS_SURROUNDING_WHITESPACE":
      return "Usernames can't start or end with a space.";
    case "USERNAME_HAS_INVALID_CHARACTERS":
      return "That username has characters that aren't allowed.";
    case "PASSWORD_TOO_SHORT":
      return `Passwords need at least ${error.minimumLength ?? 8} characters.`;
    case "PASSWORD_TOO_LONG":
      return "That password is too long.";
    case "PASSWORD_TOO_COMMON":
      return "That password is too common. Pick something harder to guess.";
    case "PASSWORD_HAS_SURROUNDING_WHITESPACE":
      return "Passwords can't start or end with a space.";
    default:
      return "Something went wrong. Please try again.";
  }
}

export function CredentialsForm({ mode }: { mode: "signIn" | "signUp" }) {
  const signIn = useSignInWithUsernamePassword(api.auth);
  const signUp = useSignUpWithUsernamePassword(api.auth);
  const pending = mode === "signIn" ? signIn.pending : signUp.pending;
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const credentials = { username: username.trim(), password };
    const result =
      mode === "signIn" ? await signIn.signIn(credentials) : await signUp.signUp(credentials);
    if (result.status !== "complete") {
      toast.add({
        type: "error",
        title: mode === "signIn" ? "Couldn't sign in" : "Couldn't create account",
        description: describe(result.userError),
      });
    } else if (mode === "signUp") {
      toast.add({ type: "success", title: `Welcome, ${credentials.username}!` });
    }
  }

  return (
    <form onSubmit={onSubmit}>
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor={`${mode}-username`}>Username</FieldLabel>
          <Input
            id={`${mode}-username`}
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
            disabled={pending}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor={`${mode}-password`}>Password</FieldLabel>
          <Input
            id={`${mode}-password`}
            type="password"
            autoComplete={mode === "signIn" ? "current-password" : "new-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            disabled={pending}
          />
          {mode === "signUp" && <FieldDescription>At least 8 characters.</FieldDescription>}
        </Field>
        <Button type="submit" disabled={pending} className="w-full">
          {pending && <Spinner />}
          {mode === "signIn" ? "Sign in" : "Create account"}
        </Button>
      </FieldGroup>
    </form>
  );
}

export type AuthMode = "signIn" | "signUp";

/** Sign in / create account, in a dialog. */
export function AuthDialog({
  open,
  onOpenChange,
  mode,
  onModeChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: AuthMode;
  onModeChange: (mode: AuthMode) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{mode === "signIn" ? "Welcome back" : "Join DamJam"}</DialogTitle>
          <DialogDescription>
            {mode === "signIn" ? "Sign in to get back to your music." : "Pick a username and you're in."}
          </DialogDescription>
        </DialogHeader>
        <Tabs value={mode} onValueChange={(v) => onModeChange(v as AuthMode)}>
          <TabsList className="w-full">
            <TabsTrigger value="signIn">Sign in</TabsTrigger>
            <TabsTrigger value="signUp">Create account</TabsTrigger>
          </TabsList>
          <TabsContent value="signIn" className="pt-4">
            <CredentialsForm mode="signIn" />
          </TabsContent>
          <TabsContent value="signUp" className="pt-4">
            <CredentialsForm mode="signUp" />
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
