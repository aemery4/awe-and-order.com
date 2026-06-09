import { GraphApiError, type GraphApiErrorBody } from "./errors.js";
import type {
  HashtagMedia,
  Paged,
  SearchHashtagOptions,
} from "./types.js";

export interface InstagramGraphClientOptions {
  /** Long-lived Graph API access token. */
  accessToken: string;
  /** Numeric ID of the IG Business/Creator account performing the query. */
  igUserId: string;
  /** Graph API version, e.g. "v23.0". */
  apiVersion?: string;
  /** API host. Defaults to https://graph.facebook.com */
  baseUrl?: string;
  /** Injectable fetch (for testing). Defaults to global fetch. */
  fetchImpl?: typeof fetch;
}

const DEFAULT_FIELDS = [
  "id",
  "caption",
  "media_type",
  "media_url",
  "permalink",
  "timestamp",
  "like_count",
  "comments_count",
];

/**
 * Thin, typed client over the Instagram Graph API hashtag-search endpoints.
 *
 * Capabilities (the only "search" surface Meta exposes):
 *   - resolve a hashtag name to its ID
 *   - read a hashtag's `recent_media` (last 24h, chronological)
 *   - read a hashtag's `top_media` (most popular)
 *
 * Note: you may query at most ~30 unique hashtags per rolling 7-day window
 * per IG user, per Meta's documented limit.
 */
export class InstagramGraphClient {
  private readonly accessToken: string;
  private readonly igUserId: string;
  private readonly apiVersion: string;
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;

  constructor(options: InstagramGraphClientOptions) {
    if (!options.accessToken) throw new Error("InstagramGraphClient: accessToken is required");
    if (!options.igUserId) throw new Error("InstagramGraphClient: igUserId is required");

    this.accessToken = options.accessToken;
    this.igUserId = options.igUserId;
    this.apiVersion = options.apiVersion ?? "v23.0";
    this.baseUrl = (options.baseUrl ?? "https://graph.facebook.com").replace(/\/+$/, "");
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;

    if (typeof this.fetchImpl !== "function") {
      throw new Error(
        "InstagramGraphClient: global fetch is unavailable. Use Node >=18 or pass fetchImpl.",
      );
    }
  }

  /** Build a fully-qualified, authenticated Graph API URL. */
  private buildUrl(path: string, params: Record<string, string | number | undefined>): string {
    const url = new URL(`${this.baseUrl}/${this.apiVersion}/${path.replace(/^\/+/, "")}`);
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined) url.searchParams.set(key, String(value));
    }
    url.searchParams.set("access_token", this.accessToken);
    return url.toString();
  }

  /** Perform a GET request and parse/raise the Graph API response. */
  private async get<T>(path: string, params: Record<string, string | number | undefined>): Promise<T> {
    const url = this.buildUrl(path, params);
    let response: Response;
    try {
      response = await this.fetchImpl(url, { headers: { accept: "application/json" } });
    } catch (cause) {
      throw new Error(`InstagramGraphClient: network request failed: ${String(cause)}`, { cause });
    }

    const text = await response.text();
    let body: unknown;
    try {
      body = text ? JSON.parse(text) : {};
    } catch {
      throw new GraphApiError(response.status, {}, `Non-JSON response (${response.status}): ${text.slice(0, 200)}`);
    }

    if (!response.ok || (body as GraphApiErrorBody)?.error) {
      throw new GraphApiError(response.status, body as GraphApiErrorBody, `Request failed with status ${response.status}`);
    }
    return body as T;
  }

  /**
   * Resolve a hashtag name (with or without a leading "#") to its Graph API ID.
   * The ID is stable, so callers may cache it to conserve the search quota.
   */
  async getHashtagId(hashtag: string): Promise<string> {
    const q = hashtag.trim().replace(/^#/, "");
    if (!q) throw new Error("getHashtagId: hashtag is empty");

    const result = await this.get<Paged<{ id: string }>>("ig_hashtag_search", {
      user_id: this.igUserId,
      q,
    });

    const id = result.data?.[0]?.id;
    if (!id) throw new Error(`getHashtagId: no hashtag found for "#${q}"`);
    return id;
  }

  /** Fetch a single page of media from a hashtag's recent_media or top_media edge. */
  async getHashtagMedia(hashtagId: string, options: SearchHashtagOptions = {}): Promise<Paged<HashtagMedia>> {
    const edge = options.edge === "top" ? "top_media" : "recent_media";
    return this.get<Paged<HashtagMedia>>(`${hashtagId}/${edge}`, {
      user_id: this.igUserId,
      fields: (options.fields ?? DEFAULT_FIELDS).join(","),
      limit: options.limit,
      after: options.after,
    });
  }

  /**
   * Convenience: resolve a hashtag and fetch one page of its media in one call.
   * Returns the resolved hashtag id alongside the page so callers can cache it.
   */
  async searchHashtag(
    hashtag: string,
    options: SearchHashtagOptions = {},
  ): Promise<{ hashtagId: string; page: Paged<HashtagMedia> }> {
    const hashtagId = await this.getHashtagId(hashtag);
    const page = await this.getHashtagMedia(hashtagId, options);
    return { hashtagId, page };
  }

  /**
   * Async generator that transparently walks pagination, yielding each media
   * item across pages. Stops when `maxItems` is reached or pages run out.
   */
  async *iterateHashtagMedia(
    hashtag: string,
    options: SearchHashtagOptions & { maxItems?: number } = {},
  ): AsyncGenerator<HashtagMedia> {
    const hashtagId = await this.getHashtagId(hashtag);
    const max = options.maxItems ?? Infinity;
    let after = options.after;
    let yielded = 0;

    while (yielded < max) {
      const page = await this.getHashtagMedia(hashtagId, { ...options, after });
      for (const item of page.data ?? []) {
        yield item;
        if (++yielded >= max) return;
      }
      after = page.paging?.cursors?.after;
      if (!after || !page.data?.length) return;
    }
  }
}
