/**
 * Scoped Ting.gg HTTP API client with strict origin validation, secret redaction,
 * request timeouts, Ting Studio agent token support, and bounded response formatting.
 */

import { createHash } from 'node:crypto';

export const DEFAULT_API_ORIGIN = 'https://ting.gg';
export const DEFAULT_TIMEOUT_MS = 15_000;
export const MAX_OUTPUT_BYTES = 64 * 1024; // 64 KiB
export const MAX_UPSTREAM_BYTES = 1024 * 1024; // 1 MiB
export const MAX_BINARY_UPSTREAM_BYTES = 26 * 1024 * 1024; // 26 MiB (.tingstudio/.tingdesign ZIP ceiling)

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

export function resolveApiOrigin(rawOrigin = process.env.TING_API_ORIGIN) {
  const candidate = (rawOrigin ?? DEFAULT_API_ORIGIN).trim() || DEFAULT_API_ORIGIN;
  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new Error('Invalid TING_API_ORIGIN: must be a valid URL.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Invalid TING_API_ORIGIN: credentials in URL are forbidden.');
  }
  const host = parsed.hostname.toLowerCase();
  const isLoopback = LOOPBACK_HOSTS.has(host);
  if (parsed.protocol === 'https:') {
    return parsed.origin;
  }
  if (parsed.protocol === 'http:' && isLoopback) {
    return parsed.origin;
  }
  throw new Error(
    `Insecure TING_API_ORIGIN rejected (${parsed.protocol}//${parsed.host}): HTTPS is required for non-loopback origins.`,
  );
}

/**
 * Strip tokens (ting_pub_, ting_stu_), approval tokens, Bearer headers, session cookies,
 * storage credentials, and PEM private keys from any string before logging or returning.
 */
export function redactSecrets(input, extraSecrets = []) {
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
    /("(?:accessKeyId|secretAccessKey|r2Secret|privateKey|signingKey|sessionCookie|session_cookie|apiToken|api_token|agentToken|agent_token|approvalToken|approval_token|introspectSecret|introspect_secret|token|secret)"\s*:\s*)"[^"]*"/gi,
    '$1"[REDACTED]"',
  );
  text = text.replace(
    /\b((?:TING_)?(?:R2_SECRET_ACCESS_KEY|R2_ACCESS_KEY_ID|SIGNING_PRIVATE_KEY|AWS_SECRET_ACCESS_KEY|WEBHOOK_SECRET|SESSION_COOKIE|API_TOKEN|AGENT_TOKEN|STUDIO_INTROSPECT_SECRET)\s*=\s*)[^\s,;]+/gi,
    '$1[REDACTED]',
  );

  return text;
}

export function truncateOutput(value, maxBytes = MAX_OUTPUT_BYTES) {
  if (typeof value !== 'string' && maxBytes === MAX_OUTPUT_BYTES) return compactJson(value);
  const raw = typeof value === 'string' ? value : JSON.stringify(value);
  const redacted = redactSecrets(raw);
  const buf = Buffer.from(redacted, 'utf8');
  if (buf.byteLength <= maxBytes) {
    return redacted;
  }

  const notice = '\n\n...[truncated: output exceeded ' + Math.floor(maxBytes / 1024) + ' KiB limit]';
  const noticeBytes = Buffer.byteLength(notice, 'utf8');
  const sliceLimit = Math.max(0, maxBytes - noticeBytes);

  let end = sliceLimit;
  while (end > 0 && (buf[end] & 0xc0) === 0x80) {
    end--;
  }
  return buf.subarray(0, end).toString('utf8') + notice;
}

export function encodePathSegment(value, label = 'identifier') {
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
    throw new Error(`Invalid ${label}: contains forbidden characters.`);
  }
  return encodeURIComponent(trimmed);
}

export class TingApiError extends Error {
  constructor(message, { status = 0, code = 'TING_API_ERROR', details = '', data = undefined } = {}) {
    super(message);
    this.name = 'TingApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.data = data;
  }
}

export function formatHttpError(status, bodyText, extraSecrets = []) {
  let serverMessage = '';
  let serverCode = '';
  let parsedBody;
  try {
    const parsed = JSON.parse(bodyText);
    if (parsed && typeof parsed === 'object') {
      parsedBody = parsed;
      if (typeof parsed.error === 'string') {
        serverMessage = parsed.error;
      } else if (typeof parsed.message === 'string') {
        serverMessage = parsed.message;
      }
      if (typeof parsed.code === 'string') {
        serverCode = parsed.code;
      }
    }
  } catch {
    serverMessage = typeof bodyText === 'string' ? bodyText.trim().slice(0, 300) : '';
  }

  const cleanDetail = redactSecrets(serverMessage, extraSecrets);
  const suffix = cleanDetail ? `: ${cleanDetail}` : '';

  switch (status) {
    case 401:
      return new TingApiError(
        `HTTP 401 Unauthorized — Check TING_AGENT_TOKEN, TING_API_TOKEN, or TING_SESSION_COOKIE${suffix}`,
        { status, code: 'UNAUTHORIZED', details: cleanDetail },
      );
    case 402: {
      const upgradeHint =
        serverCode === 'subscription_required'
          ? 'Free Ting Studio covers unlimited drafting, previewing, and exports; subscribe to a paid plan in Ting Studio (Plan & Subscription) to publish builds, activate live launcher designs, or enable public store pages'
          : 'Subscription is paused or inactive. Free Ting Studio drafting remains available; update or subscribe to a paid plan in Ting Studio (Plan & Subscription) to publish live';
      return new TingApiError(`HTTP 402 Payment Required — ${upgradeHint}${suffix}`, {
        status,
        code: serverCode === 'subscription_required' ? 'SUBSCRIPTION_REQUIRED' : 'PAYMENT_REQUIRED',
        details: cleanDetail,
      });
    }
    case 403:
      return new TingApiError(
        `HTTP 403 Forbidden — Insufficient token scope, workspace permissions, or invalid origin${suffix}`,
        { status, code: 'FORBIDDEN', details: cleanDetail },
      );
    case 404:
      return new TingApiError(`HTTP 404 Not Found — Target resource or endpoint was not found${suffix}`, {
        status,
        code: 'NOT_FOUND',
        details: cleanDetail,
      });
    case 409: {
      if (serverCode === 'revision_conflict') {
        return new TingApiError(
          `HTTP 409 Conflict (revision_conflict) — Project changed since baseRevision; fetch the latest revision and re-apply operations${suffix}`,
          { status, code: 'REVISION_CONFLICT', details: cleanDetail, data: parsedBody },
        );
      }
      if (serverCode === 'idempotency_conflict') {
        return new TingApiError(
          `HTTP 409 Conflict (idempotency_conflict) — Idempotency-Key was reused with a different payload${suffix}`,
          { status, code: 'IDEMPOTENCY_CONFLICT', details: cleanDetail, data: parsedBody },
        );
      }
      if (serverCode === 'APPROVAL_PAYLOAD_MISMATCH') {
        return new TingApiError(
          `HTTP 409 Conflict (APPROVAL_PAYLOAD_MISMATCH) — Approved payload hash does not match request; create a new approval request${suffix}`,
          { status, code: 'APPROVAL_PAYLOAD_MISMATCH', details: cleanDetail, data: parsedBody },
        );
      }
      return new TingApiError(`HTTP 409 Conflict — Storage quota exceeded or resource conflict${suffix}`, {
        status,
        code: 'CONFLICT',
        details: cleanDetail,
        data: parsedBody,
      });
    }
    case 422:
      return new TingApiError(
        `HTTP 422 Validation Failed — Atomic operation batch rolled back; inspect structured diagnostics${suffix}`,
        { status, code: 'VALIDATION_FAILED', details: cleanDetail, data: parsedBody },
      );
    case 429:
      return new TingApiError(
        `HTTP 429 Rate Limited — Too many requests; back off and retry later${suffix}`,
        { status, code: 'RATE_LIMITED', details: cleanDetail },
      );
    default:
      return new TingApiError(`HTTP ${status} Request Failed${suffix}`, {
        status,
        code: `HTTP_${status}`,
        details: cleanDetail,
        data: parsedBody,
      });
  }
}

const sensitiveKey =
  /^(?:authorization|cookie|set-cookie|accessKeyId|secretAccessKey|r2Secret|privateKey|signingKey|session[_-]?cookie|api[_-]?token|agent[_-]?token|approval[_-]?token|introspect[_-]?secret|token|secret)$/i;

export function compactJson(value, redact = redactSecrets) {
  const text = JSON.stringify(value, (key, field) => {
    if (sensitiveKey.test(key)) return '[REDACTED]';
    return typeof field === 'string' ? redact(field) : field;
  });
  const bytes = Buffer.byteLength(text);
  if (bytes <= MAX_OUTPUT_BYTES) return text;
  if (
    value &&
    typeof value === 'object' &&
    value.ok === true &&
    typeof value.base64 === 'string' &&
    typeof value.sha256 === 'string'
  ) {
    const downloadUrl = typeof value.downloadUrl === 'string' ? redact(value.downloadUrl) : null;
    const downloadPath = typeof value.downloadPath === 'string' ? redact(value.downloadPath) : null;
    const hasDownload = Boolean(downloadUrl || downloadPath);
    const expiresAt = typeof value.expiresAt === 'string' ? value.expiresAt : null;
    return JSON.stringify({
      ok: true,
      contentType: value.contentType,
      bytes: value.bytes,
      sha256: value.sha256,
      filename: value.filename ?? null,
      missingAssetsHeader: value.missingAssetsHeader ?? null,
      ...(downloadUrl ? { downloadUrl } : {}),
      ...(downloadPath ? { downloadPath } : {}),
      ...(hasDownload ? { downloadMethod: 'GET' } : {}),
      ...(expiresAt ? { expiresAt } : {}),
      actionHint: hasDownload
        ? 'Binary archive exceeded the 64 KiB MCP inline limit. Fetch downloadUrl directly with HTTP GET before expiresAt (no bearer token required).'
        : 'Binary archive exceeded the 64 KiB MCP inline limit. Re-run ting_studio_export_package with delivery: "url" to obtain a short-lived signed downloadUrl.',
      truncated: true,
      base64Omitted: true,
      limitBytes: MAX_OUTPUT_BYTES,
    });
  }
  return JSON.stringify({
    truncated: true,
    bytes,
    limitBytes: MAX_OUTPUT_BYTES,
    ...(Array.isArray(value) ? { totalItems: value.length } : {}),
    ...(value?.openapi && value?.paths
      ? {
          openapi: value.openapi,
          source: '/api/v1/openapi.json',
          pathCount: Object.keys(value.paths).length,
        }
      : {}),
  });
}

async function readBoundedBytes(response, limit = MAX_BINARY_UPSTREAM_BYTES) {
  const tooLarge = () =>
    new TingApiError('Response too large for MCP.', {
      status: response.status,
      code: 'RESPONSE_TOO_LARGE',
    });
  if (Number(response.headers?.get('content-length')) > limit) {
    await response.body?.cancel();
    throw tooLarge();
  }
  if (!response.body) {
    const ab = typeof response.arrayBuffer === 'function' ? await response.arrayBuffer() : new ArrayBuffer(0);
    if (ab.byteLength > limit) throw tooLarge();
    return Buffer.from(ab);
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buf.byteLength;
    if (size > limit) throw tooLarge();
    chunks.push(buf);
  }
  return Buffer.concat(chunks, size);
}

function normalizeDownloadTarget(rawUrl, origin) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return { downloadPath: null, downloadUrl: null };
  }
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith('//')) {
    return { downloadPath: null, downloadUrl: null };
  }
  try {
    const parsed = new URL(trimmed, origin);
    if (parsed.origin !== origin || !parsed.pathname.startsWith('/api/')) {
      return { downloadPath: null, downloadUrl: null };
    }
    const downloadPath = parsed.pathname + parsed.search;
    return { downloadPath, downloadUrl: origin + downloadPath };
  } catch {
    return { downloadPath: null, downloadUrl: null };
  }
}

function parseContentDispositionFilename(headerValue) {
  if (typeof headerValue !== 'string' || !headerValue) return null;
  const quoted = /filename="([^"]+)"/i.exec(headerValue);
  if (quoted) return quoted[1];
  const bare = /filename=([^;\s]+)/i.exec(headerValue);
  return bare ? bare[1] : null;
}

async function readBoundedText(response) {
  const limit = response.ok ? MAX_UPSTREAM_BYTES : 32 * 1024;
  const tooLarge = () =>
    new TingApiError('Response too large for MCP.', {
      status: response.status,
      code: 'RESPONSE_TOO_LARGE',
    });
  if (Number(response.headers.get('content-length')) > limit) {
    await response.body?.cancel();
    throw tooLarge();
  }
  if (!response.body) return '';
  const decoder = new TextDecoder();
  let size = 0;
  let text = '';
  for await (const chunk of response.body) {
    size += chunk.byteLength;
    if (size > limit) throw tooLarge();
    text += decoder.decode(chunk, { stream: true });
  }
  return text + decoder.decode();
}

export function createTingClient(options = {}) {
  const origin = resolveApiOrigin(options.origin ?? process.env.TING_API_ORIGIN);
  const apiToken = (options.apiToken ?? process.env.TING_API_TOKEN ?? '').trim();
  const agentToken = (options.agentToken ?? process.env.TING_AGENT_TOKEN ?? '').trim();
  const rawCookie = (options.sessionCookie ?? process.env.TING_SESSION_COOKIE ?? '').trim();
  const timeoutMs =
    typeof options.timeoutMs === 'number' && options.timeoutMs > 0 ? options.timeoutMs : DEFAULT_TIMEOUT_MS;
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;

  if (typeof fetchImpl !== 'function') {
    throw new Error('No fetch implementation available (Node 22+ or custom fetchImpl required).');
  }

  const sessionCookieHeader = rawCookie
    ? rawCookie.includes('=')
      ? rawCookie
      : `ting_session=${rawCookie}`
    : '';

  const secretValues = [apiToken, agentToken, rawCookie, sessionCookieHeader].filter(Boolean);

  function redact(value) {
    return redactSecrets(value, secretValues);
  }

  async function request(method, path, { auth = 'none', query, body, headers: extraHeaders } = {}) {
    if (!path.startsWith('/')) {
      throw new Error('Internal error: API path must start with "/".');
    }

    const headers = {
      Accept: 'application/json',
      'User-Agent': '@ting-gg/mcp/2.0.0',
      ...(extraHeaders && typeof extraHeaders === 'object' ? extraHeaders : {}),
    };

    if (auth === 'bearer') {
      const token = apiToken || agentToken;
      if (!token) {
        throw new TingApiError(
          'Missing TING_API_TOKEN: a scoped publisher token (ting_pub_...) is required for this tool.',
          { status: 401, code: 'MISSING_API_TOKEN' },
        );
      }
      headers.Authorization = token.startsWith('Bearer ') ? token : `Bearer ${token}`;
    } else if (auth === 'studio') {
      if (agentToken) {
        headers.Authorization = agentToken.startsWith('Bearer ') ? agentToken : `Bearer ${agentToken}`;
      } else if (sessionCookieHeader) {
        headers.Cookie = sessionCookieHeader;
        if (method !== 'GET' && method !== 'HEAD') headers.Origin = origin;
      } else {
        throw new TingApiError(
          'Missing TING_AGENT_TOKEN: a scoped Ting Studio agent token (ting_stu_...) or TING_SESSION_COOKIE is required.',
          { status: 401, code: 'MISSING_AGENT_TOKEN' },
        );
      }
    } else if (auth === 'session') {
      if (!sessionCookieHeader) {
        throw new TingApiError(
          'Missing TING_SESSION_COOKIE: a Studio session cookie is required for this tool.',
          { status: 401, code: 'MISSING_SESSION_COOKIE' },
        );
      }
      headers.Cookie = sessionCookieHeader;
      if (method !== 'GET' && method !== 'HEAD') headers.Origin = origin;
    } else if (auth === 'optional-bearer' && (apiToken || agentToken)) {
      const tok = agentToken || apiToken;
      headers.Authorization = tok.startsWith('Bearer ') ? tok : `Bearer ${tok}`;
    } else if (auth === 'optional-session' && sessionCookieHeader) {
      headers.Cookie = sessionCookieHeader;
      if (method !== 'GET' && method !== 'HEAD') headers.Origin = origin;
    }

    const url = new URL(path, origin);
    if (url.origin !== origin) throw new Error('Unexpected API origin.');
    if (query && typeof query === 'object') {
      for (const [k, v] of Object.entries(query)) {
        if (v !== undefined && v !== null && v !== '') {
          url.searchParams.set(k, String(v));
        }
      }
    }

    let payload;
    if (typeof FormData !== 'undefined' && body instanceof FormData) {
      // Fetch supplies the multipart boundary. Never put binary data in a JSON envelope.
      payload = body;
    } else if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      payload = JSON.stringify(body);
    }

    let response;
    try {
      response = await fetchImpl(url.toString(), {
        method,
        headers,
        body: payload,
        signal: AbortSignal.timeout(timeoutMs),
        redirect: 'error',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new TingApiError(`Network request failed: ${redact(msg)}`, {
        status: 0,
        code: 'NETWORK_ERROR',
      });
    }

    const rawContentType = (response.headers?.get('content-type') ?? '').toLowerCase();
    const isBinaryPayload =
      response.ok &&
      (rawContentType.includes('application/zip') ||
        rawContentType.includes('application/octet-stream') ||
        rawContentType.includes('application/x-tingstudio'));

    if (isBinaryPayload) {
      const buf = await readBoundedBytes(response, MAX_BINARY_UPSTREAM_BYTES);
      const contentType = rawContentType.split(';')[0].trim() || 'application/octet-stream';
      const sha256 = createHash('sha256').update(buf).digest('hex');
      const filename = parseContentDispositionFilename(response.headers?.get('content-disposition'));
      const missingAssetsHeader = response.headers?.get('x-ting-missing-assets') ?? null;
      const { downloadPath, downloadUrl } = normalizeDownloadTarget(
        response.headers?.get('x-ting-download-url'),
        origin,
      );
      const expiresAt = response.headers?.get('x-ting-download-expires-at') ?? null;
      return {
        ok: true,
        contentType,
        bytes: buf.byteLength,
        sha256,
        base64: buf.toString('base64'),
        filename,
        missingAssetsHeader,
        downloadPath,
        downloadUrl,
        expiresAt,
      };
    }

    const text = await readBoundedText(response);
    if (
      response.headers?.get('cf-mitigated') === 'challenge' ||
      /^\s*(?:<!doctype html|<html\b)/i.test(text)
    ) {
      throw new TingApiError('HTTP 503 — API temporarily unavailable. Retry later.', {
        status: 503,
        code: 'UPSTREAM_UNAVAILABLE',
      });
    }
    if (!response.ok) {
      throw formatHttpError(response.status, text, secretValues);
    }

    const etag = response.headers?.get('etag') ?? undefined;

    if (!text) return etag ? { ok: true, etag } : null;
    try {
      const parsed = JSON.parse(text);
      if (response.status === 202 && parsed && typeof parsed === 'object') {
        return {
          ...parsed,
          httpStatus: 202,
          approvalRequired: parsed.code === 'approval_required',
          ...(parsed.code === 'approval_required'
            ? {
                actionHint:
                  'Human approval required in Ting Studio. Share reviewUrl/approvalUrl with the workspace owner/admin and poll with ting_studio_manage_session (action: "check_approval").',
              }
            : {}),
        };
      }
      if (etag && parsed && typeof parsed === 'object' && !Array.isArray(parsed) && !parsed.etag) {
        return { ...parsed, etag };
      }
      return parsed;
    } catch {
      return { raw: redact(text) };
    }
  }

  return {
    origin,
    hasApiToken: Boolean(apiToken),
    hasAgentToken: Boolean(agentToken),
    hasSessionCookie: Boolean(sessionCookieHeader),
    redact,
    request,
    withApiToken(nextToken) {
      const trimmed = typeof nextToken === 'string' ? nextToken.trim() : '';
      const isAgent = trimmed.startsWith('ting_stu_');
      return createTingClient({
        origin,
        apiToken: isAgent ? '' : trimmed,
        agentToken: isAgent ? trimmed : '',
        sessionCookie: '',
        timeoutMs,
        fetchImpl,
      });
    },
    get(path, opts = {}) {
      return request('GET', path, opts);
    },
    post(path, body, opts = {}) {
      return request('POST', path, { ...opts, body });
    },
    patch(path, body, opts = {}) {
      return request('PATCH', path, { ...opts, body });
    },
    delete(path, opts = {}) {
      return request('DELETE', path, opts);
    },
  };
}
