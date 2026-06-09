import "dotenv/config";
import { InstagramGraphClient } from "./client.js";

export interface ResolvedConfig {
  accessToken: string;
  igUserId: string;
  apiVersion: string;
  baseUrl: string;
}

/** Read and validate configuration from environment variables. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): ResolvedConfig {
  const accessToken = env.IG_ACCESS_TOKEN?.trim();
  const igUserId = env.IG_USER_ID?.trim();

  const missing: string[] = [];
  if (!accessToken) missing.push("IG_ACCESS_TOKEN");
  if (!igUserId) missing.push("IG_USER_ID");
  if (missing.length) {
    throw new Error(
      `Missing required environment variable(s): ${missing.join(", ")}. ` +
        `Copy .env.example to .env and fill them in (see README.md).`,
    );
  }

  return {
    accessToken: accessToken!,
    igUserId: igUserId!,
    apiVersion: env.GRAPH_API_VERSION?.trim() || "v23.0",
    baseUrl: env.GRAPH_API_BASE?.trim() || "https://graph.facebook.com",
  };
}

/** Construct a client from environment configuration. */
export function createClientFromEnv(env: NodeJS.ProcessEnv = process.env): InstagramGraphClient {
  const config = loadConfig(env);
  return new InstagramGraphClient(config);
}
