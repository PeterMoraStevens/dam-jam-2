import type { FunctionReturnType } from "convex/server";
import type { api } from "@/convex/_generated/api";

export type Song = FunctionReturnType<typeof api.library.list>[number];
