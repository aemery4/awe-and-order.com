/** Media types returned by the Instagram Graph API hashtag edges. */
export type MediaType = "IMAGE" | "VIDEO" | "CAROUSEL_ALBUM";

/**
 * A single media object returned from a hashtag's `recent_media` or
 * `top_media` edge.
 *
 * Note: for privacy reasons the hashtag edges do NOT expose the owner's
 * username or profile. Fields are only populated if requested via `fields`.
 */
export interface HashtagMedia {
  id: string;
  caption?: string;
  media_type?: MediaType;
  /** Direct URL to the image or video. Expires — do not store long-term. */
  media_url?: string;
  /** Permanent URL to the post on instagram.com. */
  permalink?: string;
  /** ISO 8601 timestamp. */
  timestamp?: string;
  like_count?: number;
  comments_count?: number;
  /** Present for CAROUSEL_ALBUM media. */
  children?: { data: Array<Pick<HashtagMedia, "id" | "media_type" | "media_url">> };
}

/** Cursor-based pagination metadata from the Graph API. */
export interface Paging {
  cursors?: { before?: string; after?: string };
  next?: string;
  previous?: string;
}

/** A paged response envelope from the Graph API. */
export interface Paged<T> {
  data: T[];
  paging?: Paging;
}

/** Which hashtag edge to read. */
export type HashtagEdge = "recent" | "top";

export interface SearchHashtagOptions {
  /** "recent" (chronological, last 24h) or "top" (most popular). Default: "recent". */
  edge?: HashtagEdge;
  /** Media fields to request. Defaults to a sensible set. */
  fields?: string[];
  /** Max items per page (Graph API caps this, typically at 50). */
  limit?: number;
  /** Pagination cursor from a previous response's `paging.cursors.after`. */
  after?: string;
}
