import { createHash } from 'node:crypto';
import { normalizeLocale, localizeTool, localizeResource, instructions, localizeError } from './i18n.mjs';
import { compactJson, createTingClient, redactSecrets, truncateOutput } from './client.mjs';
import { TING_TOOLS, TING_TOOL_MAP, ToolValidationError } from './tools.mjs';
import { TING_RESOURCES, TING_RESOURCE_MAP } from './resources.mjs';

export const PROTOCOL_VERSION = '2025-03-26';
export const SERVER_INFO = {
  name: '@ting-gg/mcp',
  version: '2.0.0',
};

const INTROSPECT_TTL_MS = 10_000;
const INTROSPECT_MAX_ENTRIES = 500;

const JSONRPC_ERRORS = {
  PARSE_ERROR: -32700,
  INVALID_REQUEST: -32600,
  METHOD_NOT_FOUND: -32601,
  INVALID_PARAMS: -32602,
  INTERNAL_ERROR: -32603,
};

export function jsonRpcResult(id, result) {
  return {
    jsonrpc: '2.0',
    id,
    result,
  };
}

export function jsonRpcError(id, code, message, data) {
  const err = {
    code,
    message: redactSecrets(message),
  };
  if (data !== undefined) {
    err.data = data;
  }
  return {
    jsonrpc: '2.0',
    id: id ?? null,
    error: err,
  };
}

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

/**
 * Create a reusable Ting.gg MCP JSON-RPC 2.0 server instance.
 * Supports injecting `client`, `fetchImpl`, `origin`, `apiToken`, `agentToken`, `sessionCookie`,
 * and `introspectToken` / `introspectSecret` for hosted HTTP scope filtering.
 */
export function createMcpServer(options = {}) {
  const shared = options.sharedHttp === true;
  const client = shared
    ? createTingClient({ ...options, apiToken: '', agentToken: '', sessionCookie: '' })
    : (options.client ?? createTingClient(options));
  let initialized = false;
  const defaultLocale = normalizeLocale(options.locale ?? process.env.TING_MCP_LOCALE);
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const introspectSecret = (
    options.introspectSecret ||
    process.env.TING_MCP_INTROSPECT_SECRET ||
    process.env.TING_STUDIO_INTROSPECT_SECRET ||
    ''
  ).trim();
  const introspectCache = new Map();

  function evictIntrospection(token) {
    if (!token) return;
    introspectCache.delete(hashToken(token));
  }

  async function introspectStudioToken(token) {
    if (!token || !token.startsWith('ting_stu_')) return null;
    const key = hashToken(token);
    const now = Date.now();
    const cached = introspectCache.get(key);
    if (cached && cached.expiresAt > now) {
      return cached.record;
    }
    introspectCache.delete(key);

    let record = { active: false, scopes: [] };
    try {
      if (typeof options.introspectToken === 'function') {
        const custom = await options.introspectToken(token);
        if (custom && typeof custom === 'object') {
          record = {
            active: Boolean(custom.active),
            scopes: Array.isArray(custom.scopes) ? custom.scopes.filter((s) => typeof s === 'string') : [],
            workspaceId: custom.workspaceId,
            projectIds: custom.projectIds,
          };
        }
      } else if (typeof fetchImpl === 'function') {
        const url = new URL('/api/v1/studio/credentials/introspect', client.origin).toString();
        const headers = {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          ...(introspectSecret ? { 'X-Ting-Introspect-Secret': introspectSecret } : {}),
        };
        const resp = await fetchImpl(url, {
          method: 'POST',
          headers,
          body: JSON.stringify({ token }),
          signal: AbortSignal.timeout(5_000),
          redirect: 'error',
        });
        if (resp.ok) {
          const parsed = await resp.json();
          if (parsed && typeof parsed === 'object') {
            record = {
              active: Boolean(parsed.active),
              scopes: Array.isArray(parsed.scopes) ? parsed.scopes.filter((s) => typeof s === 'string') : [],
              workspaceId: parsed.workspaceId,
              projectIds: parsed.projectIds,
            };
          }
        }
      }
    } catch {
      record = { active: false, scopes: [] };
    }

    if (record.active) {
      if (introspectCache.size >= INTROSPECT_MAX_ENTRIES) {
        const oldestKey = introspectCache.keys().next().value;
        if (oldestKey !== undefined) introspectCache.delete(oldestKey);
      }
      introspectCache.set(key, { record, expiresAt: now + INTROSPECT_TTL_MS });
    }
    return record;
  }

  async function resolveAuthContext(rawToken) {
    if (!shared) {
      return {
        authMode: client.hasAgentToken
          ? 'studio-agent'
          : client.hasSessionCookie
            ? 'studio-session'
            : client.hasApiToken
              ? 'publisher'
              : 'local',
        activeScopes: null,
        isPublisherBearer: client.hasApiToken,
        isStudioBearer: client.hasAgentToken,
      };
    }

    const token = typeof rawToken === 'string' ? rawToken.trim() : '';
    if (!token) {
      return {
        authMode: 'anonymous',
        activeScopes: [],
        isPublisherBearer: false,
        isStudioBearer: false,
      };
    }

    if (token.startsWith('ting_stu_')) {
      const info = await introspectStudioToken(token);
      if (info?.active) {
        return {
          authMode: 'studio-agent',
          activeScopes: info.scopes,
          isPublisherBearer: false,
          isStudioBearer: true,
        };
      }
      return {
        authMode: 'invalid-studio-token',
        activeScopes: [],
        isPublisherBearer: false,
        isStudioBearer: false,
      };
    }

    return {
      authMode: 'publisher',
      activeScopes: ['releases:prepare'],
      isPublisherBearer: true,
      isStudioBearer: false,
    };
  }

  function isToolVisible(tool, authCtx) {
    if (!shared) return true;
    if (tool.accessTier === 'public') return true;
    if (authCtx.isPublisherBearer) {
      return tool.accessTier === 'publisher';
    }
    if (authCtx.isStudioBearer) {
      if (tool.sessionOnlyOnHttp) return false;
      const required = Array.isArray(tool.requiredScopes) ? tool.requiredScopes : [];
      if (required.length === 0) return false;
      const granted = new Set(authCtx.activeScopes ?? []);
      if (tool.name === 'ting_studio_import_package' && granted.has('assets:write')) return true;
      return required.every((s) => granted.has(s));
    }
    return false;
  }

  async function handleRequest(message, requestOptions = {}) {
    const locale = normalizeLocale(requestOptions.locale ?? defaultLocale);
    const rawToken = typeof requestOptions.apiToken === 'string' ? requestOptions.apiToken.trim() : '';
    const reqClient = shared ? client.withApiToken(rawToken) : client;
    const safeError = (msg) => truncateOutput(localizeError(reqClient.redact(msg), locale), 4096);
    const fail = (id, code, msg) => jsonRpcError(id, code, safeError(msg));

    if (!message || typeof message !== 'object' || Array.isArray(message)) {
      return fail(null, JSONRPC_ERRORS.INVALID_REQUEST, 'Invalid JSON-RPC request object.');
    }

    const hasId = Object.prototype.hasOwnProperty.call(message, 'id') && message.id !== undefined;
    const id = hasId ? message.id : null;
    if (id !== null && typeof id !== 'number' && typeof id !== 'string') {
      return fail(null, JSONRPC_ERRORS.INVALID_REQUEST, 'Invalid JSON-RPC id.');
    }

    if (message.jsonrpc !== '2.0' || typeof message.method !== 'string' || !message.method) {
      return hasId ? fail(id, JSONRPC_ERRORS.INVALID_REQUEST, 'Invalid JSON-RPC 2.0 envelope.') : null;
    }

    const { method, params } = message;

    if (method === 'notifications/initialized' || method === 'initialized') {
      if (!shared) initialized = true;
      return hasId ? jsonRpcResult(id, {}) : null;
    }
    if (!hasId) {
      return null;
    }

    try {
      switch (method) {
        case 'initialize': {
          return jsonRpcResult(id, {
            protocolVersion: PROTOCOL_VERSION,
            capabilities: {
              tools: { listChanged: false },
              resources: { subscribe: false, listChanged: false },
            },
            serverInfo: SERVER_INFO,
            instructions: instructions(locale, shared),
          });
        }

        case 'ping': {
          return jsonRpcResult(id, {});
        }

        case 'tools/list': {
          const authCtx = await resolveAuthContext(rawToken);
          return jsonRpcResult(id, {
            tools: TING_TOOLS.filter((t) => isToolVisible(t, authCtx)).map((tool) => {
              const { name, description, annotations, inputSchema } = localizeTool(tool, locale, shared);
              if (shared && name === 'ting_studio_import_package') {
                const fields = inputSchema.properties;
                if (!authCtx.activeScopes.includes('assets:write')) {
                  fields.format.enum = fields.format.enum.filter(format => format !== 'asset');
                  for (const key of ['filename','kind','confirm']) delete fields[key];
                } else if (!authCtx.activeScopes.includes('import:run')) {
                  fields.format.enum = ['asset'];
                  inputSchema.required = [...inputSchema.required,'format','filename'];
                }
              }
              if (shared && name === 'ting_get_channel_manifest') {
                const schema = structuredClone(inputSchema);
                schema.properties.channel.enum = ['stable'];
                return { name, description, annotations, inputSchema: schema };
              }
              return { name, description, annotations, inputSchema };
            }),
          });
        }

        case 'tools/call': {
          if (!params || typeof params !== 'object' || Array.isArray(params)) {
            return fail(id, JSONRPC_ERRORS.INVALID_PARAMS, 'params must be an object.');
          }
          const toolName = params.name;
          if (typeof toolName !== 'string' || !toolName) {
            return fail(id, JSONRPC_ERRORS.INVALID_PARAMS, 'params.name is required.');
          }
          const tool = TING_TOOL_MAP.get(toolName);
          const authCtx = await resolveAuthContext(rawToken);

          if (shared && tool?.accessTier === 'publisher' && !authCtx.isPublisherBearer && !authCtx.isStudioBearer) {
            return jsonRpcResult(id, {
              content: [
                {
                  type: 'text',
                  text: safeError('Missing TING_API_TOKEN: send a scoped publisher bearer token.'),
                },
              ],
              isError: true,
            });
          }

          if (!tool || !isToolVisible(tool, authCtx)) {
            return fail(id, JSONRPC_ERRORS.INVALID_PARAMS, `Unknown tool: ${toolName}`);
          }

          const args = params.arguments ?? {};
          if (typeof args !== 'object' || Array.isArray(args)) {
            return fail(id, JSONRPC_ERRORS.INVALID_PARAMS, 'params.arguments must be an object.');
          }

          try {
            if (Object.keys(args).some((key) => !Object.hasOwn(tool.inputSchema.properties, key))) {
              throw new ToolValidationError('Unexpected tool parameter.');
            }
            if (shared && toolName === 'ting_studio_import_package') {
              const scope = args.format === 'asset' ? 'assets:write' : 'import:run';
              if (!authCtx.activeScopes.includes(scope)) throw new ToolValidationError('Required scope: ' + scope);
            }
            if (shared && toolName === 'ting_get_channel_manifest' && args.channel !== 'stable') {
              throw new ToolValidationError('A Studio session is required for the test channel.');
            }
            const input =
              toolName === 'ting_list_engine_integrations' || toolName === 'ting_get_launcher_meta'
                ? { locale, ...args }
                : args;
            const output = await tool.execute(input, reqClient, locale);
            if (toolName === 'ting_validate_launcher_scene' && Array.isArray(output?.errors)) {
              output.errors = output.errors.map(safeError);
            }
            const text = compactJson(output ?? { ok: true }, reqClient.redact);
            return jsonRpcResult(id, {
              content: [{ type: 'text', text }],
              isError: false,
            });
          } catch (err) {
            if (shared && rawToken.startsWith('ting_stu_') && (err?.status === 401 || err?.status === 403)) {
              evictIntrospection(rawToken);
            }
            const rawMsg = err instanceof Error ? err.message : String(err);
            return jsonRpcResult(id, {
              content: [{ type: 'text', text: safeError(rawMsg) }],
              isError: true,
            });
          }
        }

        case 'resources/list': {
          return jsonRpcResult(id, {
            resources: TING_RESOURCES.map((r) => localizeResource(r, locale)).map(
              ({ uri, name, description, mimeType }) => ({
                uri,
                name,
                description,
                mimeType,
              }),
            ),
          });
        }

        case 'resources/read': {
          if (!params || typeof params !== 'object' || Array.isArray(params)) {
            return fail(id, JSONRPC_ERRORS.INVALID_PARAMS, 'params must be an object.');
          }
          const uri = params.uri;
          if (typeof uri !== 'string' || !uri) {
            return fail(id, JSONRPC_ERRORS.INVALID_PARAMS, 'params.uri is required.');
          }
          const resource = TING_RESOURCE_MAP.get(uri);
          if (!resource) {
            return fail(id, JSONRPC_ERRORS.INVALID_PARAMS, `Unknown resource URI: ${uri}`);
          }
          const authCtx = uri === 'ting://studio/capabilities' ? await resolveAuthContext(rawToken) : {};
          const text = await resource.read(reqClient, authCtx);
          return jsonRpcResult(id, {
            contents: [
              {
                uri: resource.uri,
                mimeType: resource.mimeType,
                text,
              },
            ],
          });
        }

        default: {
          if (!hasId) return null;
          return fail(id, JSONRPC_ERRORS.METHOD_NOT_FOUND, `Method not found: ${method}`);
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return hasId ? fail(id, JSONRPC_ERRORS.INTERNAL_ERROR, reqClient.redact(msg)) : null;
    }
  }

  async function handleRawPayload(rawText, requestOptions = {}) {
    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return jsonRpcError(null, JSONRPC_ERRORS.PARSE_ERROR, 'Parse error: invalid JSON.');
    }

    if (Array.isArray(parsed)) {
      if (parsed.length > 16)
        return jsonRpcError(null, JSONRPC_ERRORS.INVALID_REQUEST, 'Maximum 16 requests per batch.');
      if (parsed.length === 0) {
        return jsonRpcError(null, JSONRPC_ERRORS.INVALID_REQUEST, 'Empty JSON-RPC batch.');
      }
      const responses = [];
      for (const item of parsed) {
        const res = await handleRequest(item, requestOptions);
        if (res !== null) responses.push(res);
      }
      return responses.length > 0 ? responses : null;
    }

    return handleRequest(parsed, requestOptions);
  }

  return {
    client,
    isInitialized: () => initialized,
    evictIntrospection,
    handleRequest,
    handleRawPayload,
  };
}
