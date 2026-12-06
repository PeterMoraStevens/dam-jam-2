import { ConvexError } from "convex/values";

export function formatDuration(sec?: number) {
  if (sec === undefined || !Number.isFinite(sec)) return "--:--";
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${r}` : `${m}:${r}`;
}

export function errorMessage(err: unknown) {
  if (err instanceof ConvexError) return String(err.data);
  return "Something went wrong. Please try again.";
}
