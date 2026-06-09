/** Shape of the error envelope returned by the Graph API. */
export interface GraphApiErrorBody {
  error?: {
    message?: string;
    type?: string;
    code?: number;
    error_subcode?: number;
    fbtrace_id?: string;
  };
}

/**
 * Thrown when the Graph API returns a non-2xx response or an error envelope.
 * Surfaces Meta's own message/code so callers can react to e.g. rate limits
 * (code 4 / subcode 2207051) or expired tokens (code 190).
 */
export class GraphApiError extends Error {
  readonly status: number;
  readonly code?: number;
  readonly subcode?: number;
  readonly type?: string;
  readonly fbtraceId?: string;

  constructor(status: number, body: GraphApiErrorBody, fallbackMessage: string) {
    const err = body.error;
    super(err?.message ?? fallbackMessage);
    this.name = "GraphApiError";
    this.status = status;
    this.code = err?.code;
    this.subcode = err?.error_subcode;
    this.type = err?.type;
    this.fbtraceId = err?.fbtrace_id;
  }

  /** True for an expired/invalid access token (Graph API code 190). */
  get isAuthError(): boolean {
    return this.code === 190 || this.status === 401;
  }

  /** True for application/rate-limit throttling (Graph API codes 4, 17, 32). */
  get isRateLimited(): boolean {
    return this.status === 429 || this.code === 4 || this.code === 17 || this.code === 32;
  }
}
