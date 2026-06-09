#!/usr/bin/env node
import { createClientFromEnv } from "./config.js";
import { GraphApiError } from "./errors.js";
import type { HashtagEdge, HashtagMedia } from "./types.js";

interface CliArgs {
  hashtag?: string;
  edge: HashtagEdge;
  limit: number;
  json: boolean;
  help: boolean;
}

function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = { edge: "recent", limit: 10, json: false, help: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    switch (arg) {
      case "-h":
      case "--help":
        args.help = true;
        break;
      case "--json":
        args.json = true;
        break;
      case "--top":
        args.edge = "top";
        break;
      case "--recent":
        args.edge = "recent";
        break;
      case "--edge":
        args.edge = argv[++i] === "top" ? "top" : "recent";
        break;
      case "--limit":
        args.limit = Math.max(1, Number(argv[++i]) || 10);
        break;
      default:
        if (arg && !arg.startsWith("-") && args.hashtag === undefined) {
          args.hashtag = arg;
        }
    }
  }
  return args;
}

const HELP = `
Instagram hashtag search (Meta Graph API)

Usage:
  npm run search -- <hashtag> [options]

Arguments:
  <hashtag>          Hashtag to search, with or without "#" (e.g. sunset or "#sunset")

Options:
  --top              Use the top_media edge (most popular). Default: recent_media.
  --recent           Use the recent_media edge (last 24h, chronological). [default]
  --edge <recent|top>
  --limit <n>        Number of results to fetch (default: 10).
  --json             Print raw JSON instead of a formatted summary.
  -h, --help         Show this help.

Requires IG_ACCESS_TOKEN and IG_USER_ID in your environment (.env). See README.md.
`.trim();

function formatMedia(item: HashtagMedia, index: number): string {
  const lines: string[] = [];
  const caption = item.caption?.replace(/\s+/g, " ").trim() ?? "(no caption)";
  const truncated = caption.length > 120 ? `${caption.slice(0, 117)}...` : caption;
  lines.push(`${index + 1}. [${item.media_type ?? "?"}] ${truncated}`);
  const meta: string[] = [];
  if (item.like_count !== undefined) meta.push(`♥ ${item.like_count}`);
  if (item.comments_count !== undefined) meta.push(`💬 ${item.comments_count}`);
  if (item.timestamp) meta.push(new Date(item.timestamp).toISOString());
  if (meta.length) lines.push(`   ${meta.join("  ·  ")}`);
  if (item.permalink) lines.push(`   ${item.permalink}`);
  return lines.join("\n");
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));

  if (args.help) {
    console.log(HELP);
    return;
  }
  if (!args.hashtag) {
    console.error("Error: no hashtag provided.\n");
    console.error(HELP);
    process.exitCode = 2;
    return;
  }

  const client = createClientFromEnv();
  const results: HashtagMedia[] = [];
  for await (const item of client.iterateHashtagMedia(args.hashtag, {
    edge: args.edge,
    maxItems: args.limit,
  })) {
    results.push(item);
  }

  if (args.json) {
    console.log(JSON.stringify(results, null, 2));
    return;
  }

  console.log(`\n#${args.hashtag.replace(/^#/, "")} — ${args.edge} (${results.length} result${results.length === 1 ? "" : "s"})\n`);
  if (results.length === 0) {
    console.log("No media returned. The hashtag may have no recent public posts, or be unavailable.");
    return;
  }
  console.log(results.map(formatMedia).join("\n\n"));
}

main().catch((err: unknown) => {
  if (err instanceof GraphApiError) {
    console.error(`\nGraph API error (${err.status}, code ${err.code ?? "?"}): ${err.message}`);
    if (err.isAuthError) console.error("→ Your access token is invalid or expired. Generate a new long-lived token (see README).");
    if (err.isRateLimited) console.error("→ You are being rate-limited (note the ~30 unique hashtags / 7 days cap).");
    if (err.fbtraceId) console.error(`  fbtrace_id: ${err.fbtraceId}`);
  } else {
    console.error(`\n${err instanceof Error ? err.message : String(err)}`);
  }
  process.exitCode = 1;
});
