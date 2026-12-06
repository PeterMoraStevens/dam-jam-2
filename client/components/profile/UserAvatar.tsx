import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

export type AvatarUser = { displayName: string; avatarUrl: string | null };

export function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return (parts.length > 1 ? parts[0][0] + parts[1][0] : name.slice(0, 2)).toUpperCase();
}

export function UserAvatar({
  user,
  size = "default",
  className,
}: {
  user: AvatarUser | null | undefined;
  size?: "sm" | "default" | "lg";
  className?: string;
}) {
  return (
    <Avatar size={size} className={className}>
      {user?.avatarUrl && <AvatarImage src={user.avatarUrl} alt="" />}
      <AvatarFallback>{user ? initials(user.displayName) : "··"}</AvatarFallback>
    </Avatar>
  );
}
