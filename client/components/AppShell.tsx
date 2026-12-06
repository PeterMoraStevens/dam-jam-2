"use client";

import { Authenticated, AuthLoading, Unauthenticated } from "convex/react";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Landing } from "@/components/Landing";
import Navbar from "@/components/Navbar";
import { PlayerBar } from "@/components/player/PlayerBar";
import { PlayerProvider } from "@/components/player/PlayerProvider";
import { Spinner } from "@/components/ui/spinner";

/** Jam rooms have their own synced player, so the personal one is hidden there. */
function isJamRoom(pathname: string) {
  return /^\/jams\/(?!join\/)[^/]+$/.test(pathname);
}

/** Signed-in chrome. Only renders client-side (after auth), so reading the pathname here is fine. */
function SignedInLayout({ children }: { children: ReactNode }) {
  const inRoom = isJamRoom(usePathname());
  return (
    <PlayerProvider>
      <Navbar />
      <main
        className={
          inRoom
            ? "mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-10"
            : "mx-auto w-full max-w-5xl flex-1 px-4 pt-6 pb-40"
        }
      >
        {children}
      </main>
      {!inRoom && <PlayerBar />}
    </PlayerProvider>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <>
      <AuthLoading>
        <div className="flex flex-1 items-center justify-center">
          <Spinner className="size-8" />
        </div>
      </AuthLoading>
      <Unauthenticated>
        <Landing />
      </Unauthenticated>
      <Authenticated>
        <SignedInLayout>{children}</SignedInLayout>
      </Authenticated>
    </>
  );
}
