import { resolveApiOrigin } from './client.mjs';
import http from 'node:http';
import { createMcpServer, PROTOCOL_VERSION, SERVER_INFO } from './server.mjs';

export const DEFAULT_HTTP_HOST = '127.0.0.1';
export const DEFAULT_HTTP_PORT = 3333;
export const MAX_HTTP_BODY_BYTES = 4 * 1024 * 1024; // 4 MiB (fits base64 .tingstudio/.tingdesign packages)

const SECURITY_HEADERS = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
};

function extractBearerToken(headerValue) {
  if (typeof headerValue !== 'string') return '';
  const match = headerValue.match(/^\s*Bearer\s+([^\s]+)\s*$/i);
  return match ? match[1] : '';
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    ...SECURITY_HEADERS,
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body, 'utf8'),
  });
  res.end(body);
}

class PayloadTooLargeError extends Error {
  constructor() {
    super(`Request body exceeds ${MAX_HTTP_BODY_BYTES} byte limit.`);
    this.name = 'PayloadTooLargeError';
  }
}

function readBoundedBody(req, maxBytes = MAX_HTTP_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    const contentLength = req.headers['content-length'];
    if (contentLength !== undefined) {
      const declared = Number(contentLength);
      if (!Number.isFinite(declared) || declared < 0) {
        reject(new Error('Invalid Content-Length header.'));
        return;
      }
      if (declared > maxBytes) {
        reject(new PayloadTooLargeError());
        return;
      }
    }

    const chunks = [];
    let total = 0;
    let settled = false;

    req.on('data', (chunk) => {
      if (settled) return;
      total += chunk.byteLength;
      if (total > maxBytes) {
        settled = true;
        req.resume();
        reject(new PayloadTooLargeError());
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks).toString('utf8'));
    });

    req.on('error', (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    });
  });
}

/**
 * Create and start a Streamable HTTP MCP server bound to loopback (127.0.0.1) by default.
 */
export async function startHttpServer(options = {}) {
  const host = options.host ?? DEFAULT_HTTP_HOST;
  const port = options.port ?? DEFAULT_HTTP_PORT;
  const maxBodyBytes = options.maxBodyBytes ?? MAX_HTTP_BODY_BYTES;
  // Shared HTTP never inherits a local client, Studio session or process token.
  const apiOrigin = resolveApiOrigin(options.origin);
  const server = createMcpServer({
    sharedHttp: true,
    origin: apiOrigin,
    // Only the co-located system service opts in. Preserve the public origin
    // for links, browser checks and the client path validation.
    fetchImpl: process.env.TING_MCP_LOCAL_API === '1' && apiOrigin === 'https://ting.gg'
      ? (url, init) => {
          const request = new URL(url);
          if (request.origin !== apiOrigin || !request.pathname.startsWith('/api/')) {
            throw Error('Unexpected public API path');
          }
          const upstream = 'http://127.0.0.1:3000' + request.pathname + request.search;
          return (options.fetchImpl ?? fetch)(upstream, init);
        }
      : options.fetchImpl,
    timeoutMs: options.timeoutMs,
    introspectSecret: options.introspectSecret,
    introspectToken: options.introspectToken,
  });

  const httpServer = http.createServer(async (req, res) => {
    const pathname = req.url?.split('?')[0];

    if (pathname === '/healthz') {
      if (req.method !== 'GET') {
        sendJson(res, 405, { error: 'Method Not Allowed' });
        return;
      }
      sendJson(res, 200, {
        ok: true,
        name: SERVER_INFO.name,
        version: SERVER_INFO.version,
        protocolVersion: PROTOCOL_VERSION,
      });
      return;
    }

    if (pathname === '/mcp') {
      if (req.method !== 'POST') {
        sendJson(res, 405, { error: 'Method Not Allowed. Use POST /mcp.' });
        return;
      }

      if (req.headers.origin !== undefined && req.headers.origin !== apiOrigin) {
        sendJson(res, 403, { error: 'Origin not allowed' });
        return;
      }
      if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
        sendJson(res, 415, { error: 'Expected application/json' });
        return;
      }
      let rawBody;
      try {
        rawBody = await readBoundedBody(req, maxBodyBytes);
      } catch (err) {
        if (err instanceof PayloadTooLargeError) {
          sendJson(res, 413, { error: err.message });
          return;
        }
        sendJson(res, 400, { error: 'Failed to read request body.' });
        return;
      }

      if (!rawBody.trim()) {
        sendJson(res, 400, {
          jsonrpc: '2.0',
          id: null,
          error: { code: -32700, message: 'Parse error: empty request body.' },
        });
        return;
      }

      const bearerToken = extractBearerToken(req.headers.authorization);
      const requestOptions = { apiToken: bearerToken, locale: req.headers['accept-language'] };
      let rpcResponse;
      try {
        rpcResponse = await server.handleRawPayload(rawBody, requestOptions);
      } catch {
        sendJson(res, 500, { error: 'Request processing failed' });
        return;
      }
      if (rpcResponse === null) {
        res.writeHead(202, SECURITY_HEADERS);
        res.end();
        return;
      }

      const status = !Array.isArray(rpcResponse) && rpcResponse.error?.code === -32700 ? 400 : 200;
      sendJson(res, status, rpcResponse);
      return;
    }

    sendJson(res, 404, { error: 'Not Found' });
  });

  await new Promise((resolve, reject) => {
    httpServer.once('error', reject);
    httpServer.listen(port, host, () => {
      httpServer.removeListener('error', reject);
      resolve();
    });
  });

  const address = httpServer.address();
  const actualPort = typeof address === 'object' && address ? address.port : port;

  return {
    server,
    httpServer,
    host,
    port: actualPort,
    origin: `http://${host}:${actualPort}`,
    close() {
      return new Promise((resolve, reject) => {
        httpServer.close((err) => (err ? reject(err) : resolve()));
      });
    },
  };
}
