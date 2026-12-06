"use client";

import { HeartIcon, LibraryIcon, ListOrderedIcon, MessageSquareIcon, PlayIcon, TrophyIcon, UsersIcon } from "lucide-react";
import { useState } from "react";
import { type AuthMode, AuthDialog } from "@/components/AuthDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";

const PREVIEW_QUEUE = [
  { title: "Late Night Drive", by: "maya", likes: 4, hue: "bg-chart-3" },
  { title: "Sunday Static", by: "jonah", likes: 3, hue: "bg-chart-2" },
  { title: "Paper Lanterns", by: "you", likes: 1, hue: "bg-chart-1" },
];

const FEATURES = [
  {
    icon: LibraryIcon,
    title: "A library that's yours",
    body: "Search for the songs you love, keep them, and sort them into playlists. Pick up where you left off on any device.",
  },
  {
    icon: UsersIcon,
    title: "Jam with friends",
    body: "Open a room, share the invite, and listen together. Everyone adds to the same queue.",
  },
  {
    icon: ListOrderedIcon,
    title: "The crowd picks what's next",
    body: "Like the songs you want to hear. The most-loved picks move up the queue.",
  },
];

/** Signed-out home page. */
export function Landing() {
  const [authOpen, setAuthOpen] = useState(false);
  const [mode, setMode] = useState<AuthMode>("signUp");
  const openAuth = (m: AuthMode) => {
    setMode(m);
    setAuthOpen(true);
  };

  return (
    <div className="flex flex-1 flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-5">
        <span className="text-xl text-primary">DamJam</span>
        <div className="flex items-center gap-2">
          <Button variant="ghost" onClick={() => openAuth("signIn")}>
            Sign in
          </Button>
          <Button onClick={() => openAuth("signUp")}>Get started</Button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-6">
        <section className="grid items-center gap-12 py-16 md:grid-cols-[1.1fr_1fr] md:py-24">
          <div>
            <h1 className="text-4xl leading-tight text-balance md:text-5xl">Music is better with friends.</h1>
            <p className="mt-5 max-w-md text-base text-muted-foreground">
              Keep a library of songs you love, then start a jam where everyone adds to the queue, likes the
              best picks, and talks about the songs as they play.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button size="lg" onClick={() => openAuth("signUp")}>
                Start listening
              </Button>
              <Button size="lg" variant="outline" onClick={() => openAuth("signIn")}>
                I have an account
              </Button>
            </div>
          </div>

          {/* A quiet preview of a jam, built from the same components as the app. */}
          <Card aria-hidden className="pointer-events-none select-none">
            <CardHeader>
              <CardTitle>Friday night jam</CardTitle>
              <CardAction>
                <Badge variant="secondary">
                  <span className="size-1.5 bg-primary" /> Live
                </Badge>
              </CardAction>
            </CardHeader>
            <CardContent className="grid gap-4">
              <div className="flex items-center gap-3">
                <div className="flex size-12 items-center justify-center bg-primary text-primary-foreground px-rounded-sm [--pixel-size:3px]">
                  <PlayIcon className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">Golden Hour Loop</p>
                  <div className="mt-2 h-1.5 bg-muted">
                    <div className="h-full w-2/5 bg-primary" />
                  </div>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">Up next</p>
              <ItemGroup className="gap-1">
                {PREVIEW_QUEUE.map((s) => (
                  <Item key={s.title} size="xs" variant="muted">
                    <ItemMedia variant="image">
                      <div className={`size-full ${s.hue}`} />
                    </ItemMedia>
                    <ItemContent>
                      <ItemTitle>{s.title}</ItemTitle>
                      <ItemDescription>added by {s.by}</ItemDescription>
                    </ItemContent>
                    <ItemActions className="text-xs text-muted-foreground">
                      <HeartIcon className="size-3.5 fill-primary text-primary" /> {s.likes}
                    </ItemActions>
                  </Item>
                ))}
              </ItemGroup>
            </CardContent>
          </Card>
        </section>

        <section className="grid gap-10 border-t-2 border-border py-16 md:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, body }) => (
            <div key={title}>
              <Icon className="size-5 text-primary" />
              <h2 className="mt-4 text-lg">{title}</h2>
              <p className="mt-2 text-sm text-muted-foreground">{body}</p>
            </div>
          ))}
        </section>

        <section className="flex flex-col items-start gap-6 border-t-2 border-border py-16 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-6 text-muted-foreground">
            <MessageSquareIcon className="size-5" />
            <TrophyIcon className="size-5" />
            <p className="max-w-md text-sm">
              Chat while you listen, keep an eye on the leaderboard, and hand out awards when the night is over.
            </p>
          </div>
          <Button variant="outline" onClick={() => openAuth("signUp")}>
            Create your account
          </Button>
        </section>
      </main>

      <footer className="mx-auto w-full max-w-5xl px-6 py-8 text-xs text-muted-foreground">
        DamJam · made for listening together
      </footer>

      <AuthDialog open={authOpen} onOpenChange={setAuthOpen} mode={mode} onModeChange={setMode} />
    </div>
  );
}
