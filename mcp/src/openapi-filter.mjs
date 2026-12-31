/**
 * Bounded summarization, filtering, and pagination helpers for OpenAPI 3.1.0 documents
 * so `ting://openapi` and `ting_get_openapi_spec` stay comfortably under the 64 KiB MCP cap.
 */

import { MAX_OUTPUT_BYTES } from './client.mjs';

const HTTP_METHODS = new Set(['get', 'post', 'put', 'patch', 'delete', 'head', 'options']);
const DEFAULT_PAGE_LIMIT = 15;
const MAX_PAGE_LIMIT = 25;

function normalizePage(raw) {
  return typeof raw === 'number' && Number.isInteger(raw) && raw >= 1 ? raw : 1;
}

function normalizeLimit(raw) {
  if (typeof raw !== 'number' || !Number.isInteger(raw)) return DEFAULT_PAGE_LIMIT;
  return Math.max(1, Math.min(MAX_PAGE_LIMIT, raw));
}

export function summarizeOpenApiSpec(spec) {
  const safeSpec = spec && typeof spec === 'object' ? spec : {};
  const pathsObj = safeSpec.paths && typeof safeSpec.paths === 'object' ? safeSpec.paths : {};
  const schemasObj =
    safeSpec.components?.schemas && typeof safeSpec.components.schemas === 'object'
      ? safeSpec.components.schemas
      : {};
  const securitySchemes =
    safeSpec.components?.securitySchemes && typeof safeSpec.components.securitySchemes === 'object'
      ? safeSpec.components.securitySchemes
      : {};

  const operations = [];
  for (const [path, pathItem] of Object.entries(pathsObj)) {
    if (!pathItem || typeof pathItem !== 'object') continue;
    for (const [method, op] of Object.entries(pathItem)) {
      if (!HTTP_METHODS.has(method.toLowerCase()) || !op || typeof op !== 'object') continue;
      operations.push({
        method: method.toUpperCase(),
        path,
        ...(typeof op.operationId === 'string' ? { operationId: op.operationId } : {}),
        tag: Array.isArray(op.tags) && typeof op.tags[0] === 'string' ? op.tags[0] : null,
        summary: typeof op.summary === 'string' ? op.summary : '',
      });
    }
  }

  return {
    openapi: safeSpec.openapi ?? '3.1.0',
    info: safeSpec.info ?? null,
    servers: Array.isArray(safeSpec.servers) ? safeSpec.servers : [],
    securitySchemes,
    tags: Array.isArray(safeSpec.tags) ? safeSpec.tags : [],
    schemaNames: Object.keys(schemasObj),
    pathCount: Object.keys(pathsObj).length,
    operationCount: operations.length,
    operations,
    retrievalHint:
      'Call ting_get_openapi_spec with { tag }, { pathPrefix }, { operationId }, { schemaName }, or { view: "paths" | "schemas", page, limit } (limit 1-25) to fetch full definitions under the 64 KiB MCP cap.',
  };
}

export function filterOpenApiSpec(spec, options = {}) {
  if (!spec || typeof spec !== 'object' || Array.isArray(spec)) {
    return spec;
  }

  const view = typeof options.view === 'string' && options.view.trim() ? options.view.trim() : '';
  const tag = typeof options.tag === 'string' && options.tag.trim() ? options.tag.trim() : '';
  const pathPrefix =
    typeof options.pathPrefix === 'string' && options.pathPrefix.trim() ? options.pathPrefix.trim() : '';
  const operationId =
    typeof options.operationId === 'string' && options.operationId.trim() ? options.operationId.trim() : '';
  const schemaName =
    typeof options.schemaName === 'string' && options.schemaName.trim() ? options.schemaName.trim() : '';
  const page = normalizePage(options.page);
  const limit = normalizeLimit(options.limit);

  const schemasObj =
    spec.components?.schemas && typeof spec.components.schemas === 'object' ? spec.components.schemas : {};

  if (schemaName) {
    const schema = Object.prototype.hasOwnProperty.call(schemasObj, schemaName) ? schemasObj[schemaName] : null;
    return {
      openapi: spec.openapi ?? '3.1.0',
      info: spec.info ?? null,
      schemaName,
      found: schema !== null,
      schema,
      ...(schema === null ? { availableSchemas: Object.keys(schemasObj) } : {}),
    };
  }

  if (view === 'schemas') {
    const entries = Object.entries(schemasObj);
    const total = entries.length;
    const start = (page - 1) * limit;
    const slice = entries.slice(start, start + limit);
    return {
      openapi: spec.openapi ?? '3.1.0',
      info: spec.info ?? null,
      view: 'schemas',
      page,
      limit,
      total,
      hasMore: start + limit < total,
      schemas: Object.fromEntries(slice),
    };
  }

  if (operationId || pathPrefix || tag || view === 'paths') {
    const pathsObj = spec.paths && typeof spec.paths === 'object' ? spec.paths : {};
    const tagLower = tag.toLowerCase();
    const matched = [];

    for (const [path, pathItem] of Object.entries(pathsObj)) {
      if (pathPrefix && !path.startsWith(pathPrefix)) continue;
      if (!pathItem || typeof pathItem !== 'object') continue;
      const filteredItem = {};
      for (const [method, op] of Object.entries(pathItem)) {
        if (!HTTP_METHODS.has(method.toLowerCase()) || !op || typeof op !== 'object') continue;
        if (
          tagLower &&
          !(Array.isArray(op.tags) && op.tags.some((t) => typeof t === 'string' && t.toLowerCase() === tagLower))
        ) {
          continue;
        }
        if (operationId && op.operationId !== operationId) continue;
        filteredItem[method] = op;
      }
      if (Object.keys(filteredItem).length > 0) {
        matched.push([path, filteredItem]);
      }
    }

    const total = matched.length;
    const start = (page - 1) * limit;
    const slice = matched.slice(start, start + limit);
    return {
      openapi: spec.openapi ?? '3.1.0',
      info: spec.info ?? null,
      view: 'paths',
      filters: {
        ...(tag ? { tag } : {}),
        ...(pathPrefix ? { pathPrefix } : {}),
        ...(operationId ? { operationId } : {}),
      },
      page,
      limit,
      total,
      hasMore: start + limit < total,
      paths: Object.fromEntries(slice),
    };
  }

  if (view === 'index') {
    return summarizeOpenApiSpec(spec);
  }

  const rawBytes = Buffer.byteLength(JSON.stringify(spec), 'utf8');
  if (rawBytes <= MAX_OUTPUT_BYTES) {
    return spec;
  }
  return summarizeOpenApiSpec(spec);
}
