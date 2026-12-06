#!/usr/bin/env node
/**
 * Run any Convex CLI command against the self-hosted production backend.
 *
 *   npm run convex:prod -- deploy
 *   npm run convex:prod -- env set WORKER_SECRET <value>
 *   npm run convex:prod -- logs
 *
 * Reads CONVEX_SELF_HOSTED_URL and CONVEX_SELF_HOSTED_ADMIN_KEY from ../.env
 * (override the path with CONVEX_PROD_ENV_FILE). Local dev keeps using
 * .env.local, so `npm run convex` is unaffected.
 */
import { spawn } from "node:child_process";
import path from "node:path";

const envFile = process.env.CONVEX_PROD_ENV_FILE ?? path.join(import.meta.dirname, "..", "..", ".env");
process.loadEnvFile(envFile);
for (const name of ["CONVEX_SELF_HOSTED_URL", "CONVEX_SELF_HOSTED_ADMIN_KEY"]) {
  if (!process.env[name]) {
    console.error(`${name} is missing from ${envFile}`);
    process.exit(1);
  }
}
// .env.local points the CLI at the local dev deployment; blank it so the self-hosted vars win.
process.env.CONVEX_DEPLOYMENT = "";

const child = spawn("npx", ["convex", ...process.argv.slice(2)], { stdio: "inherit", env: process.env });
child.on("exit", (code) => process.exit(code ?? 1));
