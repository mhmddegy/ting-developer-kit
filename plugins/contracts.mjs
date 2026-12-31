import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { TING_TOOLS } from '../mcp/src/tools.mjs';
import { guides } from './guides.mjs';

const root = new URL('./', import.meta.url);
const canonical = new URL('../contracts/openapi.v1.json', root);

// Curated 24-operation subset strictly within ChatGPT Actions' <= 30 operation limit.
// Excludes StudioSession-only credential routes and unapproved live-activation routes.
const actionIds = {
  // 8 baseline public launcher & publisher operations
  '/api/v1/games/{game}/launcher': { get: 'getLauncherMeta' },
  '/api/v1/games/{game}/status': { get: 'getGameStatus' },
  '/api/v1/games/{game}/channels/{channel}': { get: 'getChannelManifest' },
  '/api/v1/launcher/latest': { get: 'getLatestLauncherBinary' },
  '/api/v1/publisher/drafts': { post: 'createPublisherDraft' },
  '/api/v1/publisher/drafts/{draft}': { get: 'getPublisherDraft', post: 'updatePublisherDraft' },
  '/api/v1/publisher/promotions': { post: 'createPublisherPromotion' },

  // 16 curated Ting Studio v1 draft, validation, preview, AI session & preflight operations
  '/api/v1/studio/projects': { get: 'listStudioProjects', post: 'createStudioProject' },
  '/api/v1/studio/projects/{project}': { get: 'getStudioProject' },
  '/api/v1/studio/projects/{project}/validate': { post: 'validateStudioProject' },
  '/api/v1/studio/projects/{project}/operations': { post: 'applyStudioOperations' },
  '/api/v1/studio/css/compile': { post: 'compileStudioCss' },
  '/api/v1/studio/templates': { get: 'listStudioTemplates' },
  '/api/v1/studio/templates/{template}/apply': { post: 'applyStudioTemplate' },
  '/api/v1/studio/widgets': { get: 'listStudioWidgets' },
  '/api/v1/studio/widgets/{widget}/validate': { post: 'validateStudioWidget' },
  '/api/v1/studio/components': { get: 'listStudioComponents' },
  '/api/v1/studio/projects/{project}/assets': { get: 'listStudioAssets' },
  '/api/v1/studio/projects/{project}/preview': { post: 'createStudioPreview' },
  '/api/v1/studio/projects/{project}/ai-sessions': { post: 'startStudioAiSession' },
  '/api/v1/studio/projects/{project}/ai-sessions/{session}/approvals': { post: 'requestStudioApproval' },
  '/api/v1/studio/projects/{project}/releases/preflight': { post: 'runStudioReleasePreflight' },
};

export function grokFunctions() {
  return TING_TOOLS.map(({ name, description, inputSchema }) => ({
    type: 'function',
    function: { name, description, parameters: { required: [], ...inputSchema } },
  }));
}

/**
 * Auto-generates Claude plugin permissions directly from mcp/src/tools.mjs metadata
 * so read-only, mutating, approval-gated, and conditional-confirmation sets never drift.
 */
export function claudePermissions() {
  const readOnlyTools = TING_TOOLS.filter((t) => t.annotations.readOnlyHint === true).map((t) => t.name);
  const approvalGatedTools = TING_TOOLS.filter((t) => t.approvalGated === true).map((t) => t.name);
  const destructiveToolsRequiringConfirmation = TING_TOOLS.filter(
    (t) => t.annotations.destructiveHint === true && !t.conditionalConfirmation,
  ).map((t) => t.name);
  const mutatingTools = TING_TOOLS.filter(
    (t) => t.annotations.readOnlyHint !== true && t.approvalGated !== true,
  ).map((t) => t.name);
  const conditionalConfirmation = Object.fromEntries(
    TING_TOOLS.filter((t) => t.conditionalConfirmation && typeof t.conditionalConfirmation === 'object').map(
      (t) => [t.name, t.conditionalConfirmation],
    ),
  );

  return {
    readOnlyTools,
    mutatingTools,
    approvalGatedTools,
    destructiveToolsRequiringConfirmation,
    conditionalConfirmation,
    guidance:
      'Keep credentials out of prompts and shared files. Use least-privilege scoped Ting Studio agent credentials (TING_AGENT_TOKEN) for drafting, CSS, components, widgets, and previews. Validate projects before saving. Never activate live launcher designs, publish public templates/widgets, promote, or roll back without explicit human approval.',
  };
}

export function claudePlugin() {
  return {
    name: 'ting-gg',
    version: '2.0.0',
    description:
      'Ting Studio visual & code launcher builder, canonical project/CSS/widget validator, transactional operations engine, and release channel publisher MCP plugin for Claude and Claude Code.',
    author: {
      name: 'Ting.gg',
      url: 'https://ting.gg',
    },
    homepage: 'https://ting.gg/docs/api',
    repository: 'https://github.com/mhmddegy/ting-developer-kit',
    mcpServers: './.mcp.json',
    remoteHttpUrl: 'https://ting.gg/mcp',
    permissions: claudePermissions(),
  };
}

function collectReferencedSchemas(rootValue, allSchemas, collected = {}) {
  if (!rootValue || typeof rootValue !== 'object') return collected;
  if (Array.isArray(rootValue)) {
    for (const item of rootValue) collectReferencedSchemas(item, allSchemas, collected);
    return collected;
  }
  for (const [k, v] of Object.entries(rootValue)) {
    if (k === '$ref' && typeof v === 'string' && v.startsWith('#/components/schemas/')) {
      const schemaName = v.slice('#/components/schemas/'.length);
      if (allSchemas?.[schemaName] && !collected[schemaName]) {
        collected[schemaName] = structuredClone(allSchemas[schemaName]);
        collectReferencedSchemas(collected[schemaName], allSchemas, collected);
      }
    } else {
      collectReferencedSchemas(v, allSchemas, collected);
    }
  }
  return collected;
}

export async function actions() {
  const api = JSON.parse(readFileSync(canonical, 'utf8'));
  const paths = {};
  for (const [path, methods] of Object.entries(actionIds)) {
    paths[path] = {};
    for (const [method, operationId] of Object.entries(methods)) {
      const sourceOp = api.paths?.[path]?.[method];
      if (!sourceOp) {
        throw new Error(`Canonical OpenAPI spec is missing ${method.toUpperCase()} ${path}`);
      }
      const op = structuredClone(sourceOp);
      op.operationId = operationId;
      if (method !== 'get') op['x-openai-isConsequential'] = true;

      // Strip StudioSession cookie auth from ChatGPT Actions (bearer tokens only)
      if (Array.isArray(op.security)) {
        op.security = op.security.filter((entry) => !Object.prototype.hasOwnProperty.call(entry, 'StudioSession'));
      }

      if (operationId === 'getChannelManifest') {
        op.security = [];
        op.summary = 'Fetch the signed stable channel manifest';
        op.description = 'Public stable channel only.';
        op.parameters.find((p) => p.name === 'channel').schema.enum = ['stable'];
      }
      if (operationId === 'getLatestLauncherBinary') {
        op.parameters = op.parameters.filter((p) => p.name === 'platform');
        op.description = 'Get installer metadata as JSON for the selected desktop platform.';
        op.responses[200].description = 'Installer metadata';
        delete op.responses[200].content['application/octet-stream'];
        delete op.responses[200].content['text/plain'];
      }
      if (operationId === 'createPublisherDraft') {
        const inventory = op.requestBody.content['application/json'].schema.properties.inventory;
        const limits = TING_TOOLS.find((t) => t.name === 'ting_create_publisher_draft').inputSchema.properties
          .inventory.properties;
        inventory.properties.files.maxItems = limits.files.maxItems;
      }
      if (operationId === 'updatePublisherDraft') {
        op.description =
          'Attach, seal, cancel or publish a draft. Publishing makes the release live on the selected channel. Request human approval for the target game, channel and draft first.';
        op.requestBody.content['application/json'].schema.additionalProperties = false;
      }
      if (operationId === 'createPublisherPromotion') {
        op.summary = 'Create a retained object from a measured upload';
        op.description =
          'Copy a verified upload to retained storage. This does not publish a release or change the active channel.';
        op.responses[200].description = 'Promotion job created or reused';
      }
      paths[path][method] = op;
    }
  }

  const referencedSchemas = collectReferencedSchemas(paths, api.components?.schemas ?? {});

  return {
    openapi: api.openapi,
    info: {
      title: 'Ting Studio & Distribution Actions',
      version: api.info.version,
      description:
        'Curated 24-operation subset of Ting.gg /api/v1 covering public launcher reads, scoped Ting Studio drafting/validation/previews/AI approvals, and publisher draft operations. Studio browser sessions and unapproved live activations are excluded.',
    },
    servers: api.servers,
    components: {
      securitySchemes: {
        StudioBearer: { type: 'http', scheme: 'bearer' },
        PublisherBearer: { type: 'http', scheme: 'bearer' },
      },
      ...(Object.keys(referencedSchemas).length > 0 ? { schemas: referencedSchemas } : {}),
    },
    paths,
  };
}

// Reads the exported public OpenAPI contract at contracts/openapi.v1.json (zero private repo dependency).
export const hasCanonical = existsSync(canonical);
export function fingerprint(spec) {
  return createHash('sha256').update(JSON.stringify(spec)).digest('hex');
}

export async function generate() {
  const files = {
    'grok/tools.json': JSON.stringify(grokFunctions(), null, 2),
    'claude/plugin.json': JSON.stringify(claudePlugin(), null, 2),
    ...guides(),
  };
  if (hasCanonical) {
    const spec = await actions();
    files['chatgpt/openapi-actions.json'] = JSON.stringify(spec, null, 2);
    files['actions.sha256'] = fingerprint(spec);
  }
  for (const [file, data] of Object.entries(files)) writeFileSync(new URL(file, root), data.trimEnd() + '\n');
}
