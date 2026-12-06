"use client";

import { useAuthActions } from "@convex-dev/auth/react";
import { useQuery } from "convex/react";
import { HeartIcon, LibraryIcon, ListMusicIcon, ListVideoIcon, LogOutIcon, RadioIcon, SearchIcon, UserIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { UserAvatar } from "@/components/profile/UserAvatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toast";
import { api } from "@/convex/_generated/api";

const LINKS = [
  { href: "/", label: "Library", icon: LibraryIcon },
  { href: "/search", label: "Search", icon: SearchIcon },
  { href: "/favorites", label: "Favorites", icon: HeartIcon },
  { href: "/playlists", label: "Playlists", icon: ListVideoIcon },
  { href: "/queue", label: "Queue", icon: ListMusicIcon },
  { href: "/jams", label: "Jams", icon: RadioIcon },
];

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

export default function Navbar() {
  const pathname = usePathname();
  const me = useQuery(api.users.me);
  const { signOut } = useAuthActions();

  return (
    <header className="sticky top-0 z-30 border-b-2 border-border bg-background/95 backdrop-blur">
      <nav className="mx-auto flex max-w-5xl items-center gap-2 px-4 py-3">
        <Link href="/" className="mr-4 text-xl text-primary">
          DamJam
        </Link>
        <div className="flex flex-1 items-center gap-1 overflow-x-auto">
          {LINKS.map(({ href, label, icon: Icon }) => (
            <Button
              key={href}
              size="sm"
              variant={isActive(pathname, href) ? "secondary" : "ghost"}
              nativeButton={false}
              render={<Link href={href} aria-current={isActive(pathname, href) ? "page" : undefined} />}
            >
              <Icon />
              <span className="hidden sm:inline">{label}</span>
            </Button>
          ))}
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={<Button variant="ghost" size="icon" aria-label="Account menu" />}
          >
            <UserAvatar user={me} size="sm" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuGroup>
              <DropdownMenuLabel>Signed in as {me?.username ?? "…"}</DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem render={<Link href="/profile" />}>
              <UserIcon /> Profile
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={async () => {
                await signOut();
                toast.add({ type: "info", title: "Signed out" });
              }}
            >
              <LogOutIcon /> Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </nav>
    </header>
  );
}
