import type { StudioDiagnostic } from './schemas.ts';

export const DEFAULT_API_ORIGIN = 'https://ting.gg';
export const DEFAULT_TIMEOUT_MS = 15_000;
export const DEFAULT_MAX_RETRIES = 2;
export const DEFAULT_RETRY_BASE_DELAY_MS = 200;

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

/**
 * Redacts Ting Studio agent tokens (`ting_stu_...`), publisher tokens (`ting_pub_...`),
 * Bearer headers, session cookies, approval tokens, and PEM keys before surfacing errors.
 */
export function redactSecrets(input: unknown, extraSecrets: readonly string[] = []): string {
  if (input === null || input === undefined) return '';
  let text = typeof input === 'string' ? input : String(input);

  for (const secret of extraSecrets) {
    if (typeof secret === 'string' && secret.length >= 4) {
      text = text.split(secret).join('[REDACTED]');
    }
  }

  text = text.replace(
    /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g,
    '[REDACTED_PRIVATE_KEY]',
  );
  text = text.replace(/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [REDACTED]');
  text = text.replace(/\b(ting_(?:pub|stu)_)[A-Za-z0-9._~+/=-]+/gi, '$1[REDACTED]');
  text = text.replace(/\b(approval[_-]?token\s*[:=]\s*)[A-Za-z0-9._~+/=-]+/gi, '$1[REDACTED]');
  text = text.replace(/\bting_session=[^;\s,"']+/gi, 'ting_session=[REDACTED]');
  text = text.replace(/\b(cookie|set-cookie|authorization|x-ting-introspect-secret)\s*:\s*[^\r\n]+/gi, '$1: [REDACTED]');
  text = text.replace(
    /("(?:accessKeyId|secretAccessKey|privateKey|signingKey|sessionCookie|session_cookie|apiToken|api_token|agentToken|agent_token|approvalToken|approval_token|introspectSecret|token|secret)"\s*:\s*)"[^"]*"/gi,
    '$1"[REDACTED]"',
  );
  return text;
}

/**
 * Enforces HTTPS for all non-loopback API origins and rejects embedded URL credentials.
 */
export function resolveApiOrigin(rawOrigin?: string): string {
  const candidate = (rawOrigin ?? DEFAULT_API_ORIGIN).trim() || DEFAULT_API_ORIGIN;
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new Error('Invalid Ting Studio API origin: must be a valid URL.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Invalid Ting Studio API origin: embedded credentials are forbidden.');
  }
  const host = parsed.hostname.toLowerCase();
  if (parsed.protocol === 'https:') {
    return parsed.origin;
  }
  if (parsed.protocol === 'http:' && LOOPBACK_HOSTS.has(host)) {
    return parsed.origin;
  }
  throw new Error(
    `Insecure Ting Studio API origin rejected (${parsed.protocol}//${parsed.host}): HTTPS is required for non-loopback origins.`,
  );
}

export function encodePathSegment(value: string, label = 'identifier'): string {
  if (typeof value !== 'string') {
    throw new Error(`Invalid ${label}: expected string.`);
  }
  const trimmed = value.trim();
  if (
    !trimmed ||
    trimmed.length > 128 ||
    trimmed === '.' ||
    trimmed === '..' ||
    /[\\/?#\u0000-\u001f\u007f]/.test(trimmed)
  ) {
    throw new Error(`Invalid ${label}: contains forbidden path characters.`);
  }
  return encodeURIComponent(trimmed);
}

export interface TingStudioErrorDetails {
  status: number;
  code: string;
  diagnostics?: StudioDiagnostic[];
  currentRevision?: number | string;
  approvalId?: string;
  reviewUrl?: string;
  retryAfterSec?: number;
  requestId?: string;
  body?: unknown;
  extraSecrets?: readonly string[];
}

export class TingStudioError extends Error {
  readonly status: number;
  readonly code: string;
  readonly diagnostics: StudioDiagnostic[];
  readonly currentRevision?: number | string;
  readonly approvalId?: string;
  readonly reviewUrl?: string;
  readonly retryAfterSec?: number;
  readonly requestId?: string;
  readonly body?: unknown;

  constructor(message: string, details: TingStudioErrorDetails) {
    const clean = redactSecrets(message, details.extraSecrets);
    super(clean);
    this.name = 'TingStudioError';
    this.status = details.status;
    this.code = details.code;
    this.diagnostics = Array.isArray(details.diagnostics) ? details.diagnostics : [];
    this.currentRevision = details.currentRevision;
    this.approvalId = details.approvalId;
    this.reviewUrl = details.reviewUrl;
    this.retryAfterSec = details.retryAfterSec;
    this.requestId = details.requestId;
    this.body = details.body;
    if (this.stack) {
      this.stack = redactSecrets(this.stack, details.extraSecrets);
    }
  }
}

export function isApprovalRequiredError(error: unknown): error is TingStudioError {
  return error instanceof TingStudioError && error.status === 202 && error.code === 'approval_required';
}

export interface TingStudioClientOptions {
  origin?: string;
  token?: string;
  fetch?: typeof globalThis.fetch;
  timeoutMs?: number;
  maxRetries?: number;
  retryBaseDelayMs?: number;
  userAgent?: string;
  throwOnApprovalRequired?: boolean;
}

export interface TransportRequestOptions {
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  path: string;
  query?: Record<string, string | number | boolean | undefined | null>;
  body?: unknown;
  formData?: FormData;
  headers?: Record<string, string | undefined>;
  ifMatch?: string | number;
  idempotencyKey?: string;
  expectBinary?: boolean;
  throwOnApprovalRequired?: boolean;
}

export interface TransportResponse<T = unknown> {
  status: number;
  etag?: string;
  data: T;
}

function parseRetryAfterSeconds(headerVal: string | null): number | undefined {
  if (!headerVal) return undefined;
  const numeric = Number(headerVal.trim());
  if (Number.isFinite(numeric) && numeric >= 0) {
    return Math.min(60, Math.ceil(numeric));
  }
  const dateMs = Date.parse(headerVal);
  if (Number.isFinite(dateMs)) {
    const deltaSec = Math.ceil((dateMs - Date.now()) / 1000);
    return deltaSec > 0 ? Math.min(60, deltaSec) : 1;
  }
  return undefined;
}

function normalizeIfMatch(value: string | number | undefined): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value === 'number' && Number.isInteger(value) && value >= 0) {
    return `"rev-${value}"`;
  }
  const trimmed = String(value).trim();
  if (!trimmed) return undefined;
  return trimmed;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface TingStudioTransport {
  readonly origin: string;
  request<T = unknown>(options: TransportRequestOptions): Promise<TransportResponse<T>>;
}

export function createTingStudioTransport(options: TingStudioClientOptions = {}): TingStudioTransport {
  const origin = resolveApiOrigin(options.origin);
  const token = typeof options.token === 'string' ? options.token.trim() : '';
  const fetchImpl = options.fetch ?? globalThis.fetch;
  if (typeof fetchImpl !== 'function') {
    throw new Error('No fetch implementation available. Pass options.fetch or run on Node 22+ / modern browser.');
  }
  const timeoutMs =
    typeof options.timeoutMs === 'number' && options.timeoutMs > 0 ? options.timeoutMs : DEFAULT_TIMEOUT_MS;
  const maxRetries =
    typeof options.maxRetries === 'number' && options.maxRetries >= 0
      ? Math.min(5, Math.floor(options.maxRetries))
      : DEFAULT_MAX_RETRIES;
  const retryBaseDelayMs =
    typeof options.retryBaseDelayMs === 'number' && options.retryBaseDelayMs >= 0
      ? options.retryBaseDelayMs
      : DEFAULT_RETRY_BASE_DELAY_MS;
  const defaultThrowOnApproval = options.throwOnApprovalRequired !== false;
  const extraSecrets = token ? [token] : [];

  async function request<T = unknown>(req: TransportRequestOptions): Promise<TransportResponse<T>> {
    const url = new URL(req.path, origin);
    if (url.origin !== origin) {
      throw new TingStudioError('Unexpected API origin mismatch.', {
        status: 0,
        code: 'ORIGIN_MISMATCH',
        extraSecrets,
      });
    }
    if (req.query) {
      for (const [key, val] of Object.entries(req.query)) {
        if (val !== undefined && val !== null && val !== '') {
          url.searchParams.set(key, String(val));
        }
      }
    }

    const headers: Record<string, string> = {
      Accept: req.expectBinary ? 'application/zip, application/octet-stream, application/json' : 'application/json',
      ...(options.userAgent ? { 'User-Agent': options.userAgent } : {}),
    };
    if (token) {
      headers.Authorization = token.startsWith('Bearer ') ? token : `Bearer ${token}`;
    }
    const ifMatchHeader = normalizeIfMatch(req.ifMatch);
    if (ifMatchHeader) {
      headers['If-Match'] = ifMatchHeader;
    }
    const idempotencyKey = typeof req.idempotencyKey === 'string' ? req.idempotencyKey.trim() : '';
    if (idempotencyKey) {
      headers['Idempotency-Key'] = idempotencyKey;
    }
    if (req.headers) {
      for (const [k, v] of Object.entries(req.headers)) {
        if (typeof v === 'string' && v.trim()) {
          headers[k] = v.trim();
        }
      }
    }

    let requestBody: BodyInit | undefined;
    if (req.formData) {
      requestBody = req.formData;
    } else if (req.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      requestBody = JSON.stringify(req.body);
    }

    const canRetry = req.method === 'GET' || Boolean(idempotencyKey);
    const totalAttempts = canRetry ? maxRetries + 1 : 1;

    for (let attempt = 0; attempt < totalAttempts; attempt += 1) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      let response: Response;
      try {
        response = await fetchImpl(url.toString(), {
          method: req.method,
          headers,
          body: requestBody,
          redirect: 'error',
          signal: controller.signal,
        });
      } catch (err) {
        clearTimeout(timer);
        const msg = err instanceof Error ? err.message : String(err);
        if (attempt + 1 < totalAttempts) {
          await sleep(retryBaseDelayMs * Math.pow(2, attempt));
          continue;
        }
        throw new TingStudioError(`Network request failed: ${msg}`, {
          status: 0,
          code: 'NETWORK_ERROR',
          extraSecrets,
        });
      }
      clearTimeout(timer);

      const etag = response.headers.get('etag') ?? undefined;
      const retryAfterSec = parseRetryAfterSeconds(response.headers.get('retry-after'));
      const requestId = response.headers.get('x-request-id') ?? undefined;

      // Retry transient 429 / 502 / 503 on safe/idempotent requests
      if (
        (response.status === 429 || response.status === 502 || response.status === 503) &&
        attempt + 1 < totalAttempts
      ) {
        const delayMs =
          retryAfterSec !== undefined
            ? Math.min(5_000, retryAfterSec * 1000)
            : retryBaseDelayMs * Math.pow(2, attempt);
        await sleep(delayMs);
        continue;
      }

      if (response.status === 204) {
        return { status: 204, etag, data: null as T };
      }

      const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
      if (response.ok && req.expectBinary && !contentType.includes('application/json')) {
        const bytes = await response.arrayBuffer();
        return { status: response.status, etag, data: bytes as T };
      }

      const rawText = await response.text();
      let parsed: Record<string, unknown> | undefined;
      try {
        const json = rawText ? JSON.parse(rawText) : undefined;
        if (json && typeof json === 'object' && !Array.isArray(json)) {
          parsed = json as Record<string, unknown>;
        } else if (response.ok) {
          return { status: response.status, etag, data: json as T };
        }
      } catch {
        if (response.ok) {
          return { status: response.status, etag, data: rawText as T };
        }
      }

      // The Studio API wraps a pending request in approval. Older servers
      // returned its reference directly on the response object.
      const nested = parsed?.approval;
      const approval = nested && typeof nested === 'object' ? nested as Record<string, unknown> : undefined;
      const approvalId = typeof approval?.id === 'string' ? approval.id :
        typeof parsed?.approvalId === 'string' ? parsed.approvalId : undefined;
      const reviewUrl = typeof approval?.reviewUrl === 'string' ? approval.reviewUrl :
        typeof parsed?.reviewUrl === 'string' ? parsed.reviewUrl :
        typeof parsed?.approvalUrl === 'string' ? parsed.approvalUrl : undefined;

      // Handle 202 approval_required
      const throwOnApproval = req.throwOnApprovalRequired ?? defaultThrowOnApproval;
      if (response.status === 202) {
        const isApproval = parsed?.code === 'approval_required' || parsed?.approvalRequired === true;
        if (isApproval && throwOnApproval) {
          const msg =
            typeof parsed?.error === 'string'
              ? parsed.error
              : typeof parsed?.message === 'string'
                ? parsed.message
                : 'Human approval is required in Ting Studio before executing this action.';
          throw new TingStudioError(msg, {
            status: 202,
            code: 'approval_required',
            approvalId,
            reviewUrl,
            requestId,
            body: parsed,
            extraSecrets,
          });
        }
        return {
          status: 202,
          etag,
          data: {
            ...(parsed ?? {}),
            ...(approvalId ? { approvalId } : {}),
            ...(reviewUrl ? { reviewUrl } : {}),
            httpStatus: 202,
            approvalRequired: isApproval,
          } as T,
        };
      }

      if (!response.ok) {
        const code =
          typeof parsed?.code === 'string' && parsed.code
            ? parsed.code
            : response.status === 401
              ? 'unauthorized'
              : response.status === 402
                ? 'subscription_required'
                : response.status === 403
                  ? 'forbidden'
                  : response.status === 404
                    ? 'not_found'
                    : response.status === 409
                      ? 'conflict'
                      : response.status === 422
                        ? 'validation_failed'
                        : response.status === 429
                          ? 'rate_limited'
                          : `http_${response.status}`;
        const errMsg =
          typeof parsed?.error === 'string'
            ? parsed.error
            : typeof parsed?.message === 'string'
              ? parsed.message
              : rawText.trim().slice(0, 300) || `HTTP ${response.status} request failed`;
        const diagnostics = Array.isArray(parsed?.diagnostics)
          ? (parsed.diagnostics as StudioDiagnostic[])
          : [];
        const currentRevision =
          typeof parsed?.currentRevision === 'number' || typeof parsed?.currentRevision === 'string'
            ? parsed.currentRevision
            : undefined;
        throw new TingStudioError(errMsg, {
          status: response.status,
          code,
          diagnostics,
          currentRevision,
          approvalId,
          reviewUrl,
          retryAfterSec:
            retryAfterSec ??
            (typeof parsed?.retryAfterSec === 'number' ? parsed.retryAfterSec : undefined),
          requestId,
          body: parsed,
          extraSecrets,
        });
      }

      return { status: response.status, etag, data: (parsed ?? rawText) as T };
    }

    throw new TingStudioError('Request exhausted retry budget.', {
      status: 0,
      code: 'RETRY_EXHAUSTED',
      extraSecrets,
    });
  }

  return { origin, request };
}
