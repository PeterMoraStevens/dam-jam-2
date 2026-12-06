import type { FunctionReturnType } from "convex/server";
import type { api } from "@/convex/_generated/api";

export type JamState = NonNullable<FunctionReturnType<typeof api.jams.get>>;
export type JamEntry = JamState["queue"][number];
export type JamMessage = FunctionReturnType<typeof api.jams.messages>[number];
