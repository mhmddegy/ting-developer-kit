import { ENGINE_PACKAGES } from './generated/openapi-index.mjs';
import {
  STUDIO_SUPPORTED_LOCALES,
  STUDIO_CAPABILITIES_SPEC,
  COMPONENTS_CATALOG,
  AUTHORING_LABELS,
  compileStudioCssOffline,
  validateStudioProjectOffline,
  validateWidgetManifestOffline,
} from './generated/studio-contracts.mjs';
import {
  STUDIO_TEMPLATES,
  SCENE_WIDTH,
  SCENE_HEIGHT,
  MAX_SCENE_NODES,
  MAX_SCENE_PAGES,
  SCENE_FONT_PRESETS,
  createBlankScene,
  inspectLauncherScene,
  inspectStudioDesign,
} from './generated/legacy-scene-v2.mjs';
import { engineSteps, localizeStarter } from './i18n.mjs';
import { encodePathSegment } from './client.mjs';
import { filterOpenApiSpec } from './openapi-filter.mjs';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const SUPPORTED_LOCALES = [...STUDIO_SUPPORTED_LOCALES];
export const SUPPORTED_PLATFORMS = ['windows-x64', 'linux-x64'];
export const SUPPORTED_CHANNELS = ['test', 'stable'];
export const SUPPORTED_ENGINE_INTEGRATIONS = ['unity', 'unreal-engine', 'godot'];
export const COMMUNITY_TEMPLATE_CATEGORIES = ['all', 'rpg', 'mmorpg', 'fps', 'sandbox', 'scifi', 'custom'];

export class ToolValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ToolValidationError';
  }
}

function assertNonEmptyString(val, name) {
  if (typeof val !== 'string' || !val.trim()) {
    throw new ToolValidationError(`Missing or invalid required parameter "${name}".`);
  }
  return val.trim();
}

function assertEnum(val, allowed, name, required = false) {
  if (name === 'platform' && (val === 'macos-arm64' || val === 'macos-x64')) {
    throw new ToolValidationError('macOS support is coming soon. Choose windows-x64 or linux-x64.');
  }
  if (val === undefined || val === null || val === '') {
    if (required) {
      throw new ToolValidationError(`Missing required parameter "${name}".`);
    }
    return undefined;
  }
  if (typeof val !== 'string' || !allowed.includes(val)) {
    throw new ToolValidationError(`Invalid parameter "${name}": expected one of ${allowed.join(', ')}.`);
  }
  return val;
}

const authoring = COMPONENTS_CATALOG.launcherDesign;
const { visualAuthoring } = STUDIO_CAPABILITIES_SPEC;

function simulatedHost(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new ToolValidationError('Expected simulatedHostState.');
  const schema = visualAuthoring.preview.properties;
  for (const [key, v] of Object.entries(value)) {
    const rule = Object.hasOwn(schema, key) && schema[key];
    if (!rule || typeof v !== rule.type || (rule.enum && !rule.enum.includes(v)) ||
        (rule.type === 'number' && (!Number.isFinite(v) || v < rule.minimum || v > rule.maximum))) {
      throw new ToolValidationError('Invalid simulatedHostState value.');
    }
  }
  const busy = ['installing','repairing','updating','running'].includes(value.activity);
  return { ...value, state: busy && value.activity !== 'running' ? 'downloading' : value.activity ?? 'ready', busy:value.busy ?? busy };
}

async function uploadAsset(client, projectId, data, args) {
  const project = encodePathSegment(assertNonEmptyString(projectId, 'projectId'), 'projectId');
  const name = assertNonEmptyString(args.filename, 'filename');
  if (!/^[\p{L}\p{N} _.-]{1,110}\.(?:png|jpg|jpeg|webp|gif|avif|bmp|ico|svg|woff2)$/iu.test(name) || name.includes('..')) {
    throw new ToolValidationError('Provide an image or WOFF2 filename without a path.');
  }
  const kind = assertEnum(args.kind, ['icon','background','logo'], 'kind') ?? 'icon';
  if (data.length > visualAuthoring.uploads.maxBase64Length || data.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) {
    throw new ToolValidationError('Provide standard base64 for an asset within the MCP request limit.');
  }
  const bytes = Buffer.from(data, 'base64');
  if (!bytes.length || bytes.toString('base64') !== data) throw new ToolValidationError('Invalid base64 data.');
  if (args.inspectOnly === true) return { ok:true, uploaded:false, encodingOnly:true, name, bytes:bytes.length };
  if (args.confirm !== true) throw new ToolValidationError('Confirm upload with confirm:true. Paid workspace assets are public.');
  const form = new FormData();
  form.append('kind', kind);
  form.append('file', new Blob([bytes]), name);
  const result = await client.post(`/api/v1/studio/projects/${project}/assets`, form, { auth:'studio' });
  if (!result?.ok || !result.id) return result;
  const asset = {
    id:result.id, name, bytes:result.bytes, mimeType:result.contentType,
    kind:result.contentType === 'font/woff2' ? 'font' : result.contentType === 'image/svg+xml' ? 'svg' : 'image',
    source:{ kind:'cloud', assetId:result.id, url:result.url },
  };
  return { ...result, operation:{ type:'upsertAsset', asset } };
}

function assertConfirmed(args, actionName) {
  if (!args || args.confirm !== true) {
    throw new ToolValidationError(
      `Confirmation required: "${actionName}" is a destructive/live channel mutation and fails closed unless confirm === true.`,
    );
  }
}

const READ_ONLY_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};

const OFFLINE_READ_ONLY_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
};

const MUTATING_DRAFT_ANNOTATIONS = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
  openWorldHint: true,
};

export const TING_TOOLS = [
  // =========================================================================
  // 1–15: Preserved Legacy Tools (100% Backward Compatible, now 10 locales)
  // =========================================================================
  {
    name: 'ting_get_launcher_meta',
    accessTier: 'public',
    requiredScopes: [],
    readOnly: true,
    approvalGated: false,
    description:
      'Fetch public launcher theme, branding, localized patch notes/notices, and active stable release metadata for a Ting.gg game.',
    annotations: { title: 'Get Launcher Metadata', ...READ_ONLY_ANNOTATIONS },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['gameId'],
      properties: {
        gameId: { type: 'string', format: 'uuid', description: 'Target Game UUID from Ting Studio.' },
        platform: {
          type: 'string',
          enum: SUPPORTED_PLATFORMS,
          description: 'Optional desktop target platform.',
        },
        locale: {
          type: 'string',
          enum: SUPPORTED_LOCALES,
          description: 'Optional localization code (en, de, es, it, ar, zh, ja, ko, fr, pl).',
        },
      },
    },
    async execute(args, client) {
      const game = encodePathSegment(assertNonEmptyString(args?.gameId, 'gameId'), 'gameId');
      const locale = assertEnum(args?.locale, SUPPORTED_LOCALES, 'locale', false);
      return client.get(`/api/v1/games/${game}/launcher`, {
        query: { locale, platform: assertEnum(args?.platform, SUPPORTED_PLATFORMS, 'platform', false) },
      });
    },
  },
  {
    name: 'ting_get_game_status',
    accessTier: 'public',
    requiredScopes: [],
    readOnly: true,
    approvalGated: false,
    description:
      'Fetch live game server status (online state, player count, maxPlayers, pingMs, realm label) from /api/v1/games/{game}/status.',
    annotations: { title: 'Get Game Server Status', ...READ_ONLY_ANNOTATIONS },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['gameId'],
      properties: {
        gameId: { type: 'string', format: 'uuid', description: 'Target Game UUID from Ting Studio.' },
      },
    },
    async execute(args, client) {
      const game = encodePathSegment(assertNonEmptyString(args?.gameId, 'gameId'), 'gameId');
      return client.get(`/api/v1/games/${game}/status`);
    },
  },
  {
    name: 'ting_get_channel_manifest',
    accessTier: 'public',
    requiredScopes: [],
    readOnly: true,
    approvalGated: false,
    description:
      'Fetch the signed RSA-SHA256 release manifest envelope for a game channel (stable is public; test requires TING_SESSION_COOKIE).',
    annotations: { title: 'Get Channel Manifest', ...READ_ONLY_ANNOTATIONS },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['gameId', 'channel'],
      properties: {
        gameId: { type: 'string', format: 'uuid', description: 'Target Game UUID.' },
        channel: { type: 'string', enum: SUPPORTED_CHANNELS, description: 'Release channel.' },
        platform: {
          type: 'string',
          enum: SUPPORTED_PLATFORMS,
          description: 'Optional target OS/arch platform.',
        },
      },
    },
    async execute(args, client) {
      const game = encodePathSegment(assertNonEmptyString(args?.gameId, 'gameId'), 'gameId');
      const channel = assertEnum(args?.channel, SUPPORTED_CHANNELS, 'channel', true);
      const platform = assertEnum(args?.platform, SUPPORTED_PLATFORMS, 'platform', false);
      return client.get(`/api/v1/games/${game}/channels/${channel}`, {
        auth: channel === 'test' ? 'session' : 'none',
        query: platform ? { platform } : undefined,
      });
    },
  },
  {
    name: 'ting_get_latest_launcher_binary',
    accessTier: 'public',
    requiredScopes: [],
    readOnly: true,
    approvalGated: false,
    description:
      'Fetch the latest Ting.gg desktop launcher binary version, SHA-256 hash, byte size, and edge download URL for a target platform.',
    annotations: { title: 'Get Latest Launcher Binary', ...READ_ONLY_ANNOTATIONS },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        platform: {
          type: 'string',
          enum: SUPPORTED_PLATFORMS,
          description: 'Optional target OS/arch platform (windows-x64, linux-x64; defaults to windows-x64).',
        },
      },
    },
    async execute(args, client) {
      const platform = assertEnum(args?.platform, SUPPORTED_PLATFORMS, 'platform', false);
      return client.get('/api/v1/launcher/latest', {
        query: platform ? { platform } : undefined,
      });
    },
  },
  {
    name: 'ting_list_community_templates',
    accessTier: 'public',
    requiredScopes: [],
    readOnly: true,
    approvalGated: false,
    description:
      'List public community launcher templates from Ting Studio, optionally filtered by genre category.',
    annotations: { title: 'List Community Templates', ...READ_ONLY_ANNOTATIONS },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        category: {
          type: 'string',
          enum: COMMUNITY_TEMPLATE_CATEGORIES,
          description: 'Optional template category filter.',
        },
      },
    },
    async execute(args, client) {
      const category = assertEnum(args?.category, COMMUNITY_TEMPLATE_CATEGORIES, 'category', false);
      return client.get('/api/studio/templates/community', {
        query: category ? { category } : undefined,
      });
    },
  },
  {
    name: 'ting_get_openapi_spec',
    accessTier: 'public',
    requiredScopes: [],
    readOnly: true,
    approvalGated: false,
    description:
      'Fetch the live Ting.gg OpenAPI 3.1.0 specification from /api/v1/openapi.json with optional view, tag, pathPrefix, operationId, schemaName, and pagination controls (returns a non-truncated index automatically when the full spec exceeds 64 KiB).',
    annotations: { title: 'Get OpenAPI Specification', ...READ_ONLY_ANNOTATIONS },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        view: {
          type: 'string',
          enum: ['index', 'paths', 'schemas'],
          description: 'Optional view slice ("index", "paths", or "schemas").',
        },
        tag: { type: 'string', maxLength: 80, description: 'Filter paths by OpenAPI tag (case-insensitive).' },
        pathPrefix: {
          type: 'string',
          maxLength: 160,
          description: 'Filter paths starting with this prefix (e.g. "/api/v1/studio/").',
        },
        operationId: { type: 'string', maxLength: 120, description: 'Filter to a single operationId.' },
        schemaName: {
          type: 'string',
          maxLength: 120,
          description: 'Fetch a single component schema by name from components.schemas.',
        },
        page: { type: 'integer', minimum: 1, description: '1-based page number (default 1).' },
        limit: { type: 'integer', minimum: 1, maximum: 25, description: 'Entries per page (1-25, default 15).' },
      },
    },
    async execute(args, client) {
      const view = assertEnum(args?.view, ['index', 'paths', 'schemas'], 'view', false);
      const tag = typeof args?.tag === 'string' && args.tag.trim() ? args.tag.trim() : undefined;
      const pathPrefix =
        typeof args?.pathPrefix === 'string' && args.pathPrefix.trim() ? args.pathPrefix.trim() : undefined;
      const operationId =
        typeof args?.operationId === 'string' && args.operationId.trim() ? args.operationId.trim() : undefined;
      const schemaName =
        typeof args?.schemaName === 'string' && args.schemaName.trim() ? args.schemaName.trim() : undefined;
      if (args?.page !== undefined && (!Number.isInteger(args.page) || args.page < 1)) {
        throw new ToolValidationError('Invalid parameter "page": expected an integer >= 1.');
      }
      if (args?.limit !== undefined && (!Number.isInteger(args.limit) || args.limit < 1 || args.limit > 25)) {
        throw new ToolValidationError('Invalid parameter "limit": expected an integer between 1 and 25.');
      }
      const spec = await client.get('/api/v1/openapi.json');
      return filterOpenApiSpec(spec, {
        view,
        tag,
        pathPrefix,
        operationId,
        schemaName,
        page: args?.page,
        limit: args?.limit,
      });
    },
  },
  {
    name: 'ting_validate_launcher_scene',
    accessTier: 'public',
    requiredScopes: [],
    readOnly: true,
    approvalGated: false,
    description:
      'Strictly validate a legacy `ting.launcher-scene.v2` JSON scene offline (bounds, max 40 nodes, max 12 pages, fontPreset, animations, nav-tabs, launchArgs, statusEndpointUrl, HTTPS URLs).',
    annotations: { title: 'Validate Launcher Scene (Offline)', ...OFFLINE_READ_ONLY_ANNOTATIONS },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['scene'],
      properties: {
        scene: {
          type: 'object',
          required: ['schema', 'width', 'height', 'backgroundColor', 'backgroundUrl', 'backgroundOverlay', 'nodes'],
          properties: {
            schema: { type: 'string', enum: ['ting.launcher-scene.v2'] },
            width: { type: 'integer', enum: [SCENE_WIDTH] },
            height: { type: 'integer', enum: [SCENE_HEIGHT] },
            backgroundColor: { type: 'string' },
            backgroundUrl: { type: 'string' },
            backgroundOverlay: { type: 'number', minimum: 0, maximum: 95 },
            fontPreset: { type: 'string', enum: SCENE_FONT_PRESETS },
            nodes: { type: 'array', maxItems: MAX_SCENE_NODES, items: { type: 'object' } },
            pages: {
              type: 'array',
              maxItems: MAX_SCENE_PAGES,
              items: {
                type: 'object',
                required: ['id', 'label'],
                properties: {
                  id: { type: 'string', minLength: 1, maxLength: 32 },
                  label: { type: 'string', minLength: 1, maxLength: 48 },
                },
              },
            },
          },
          description: 'A `ting.launcher-scene.v2` scene JSON object to validate.',
        },
      },
    },
    async execute(args) {
      if (!args || typeof args !== 'object' || args.scene === undefined) {
        throw new ToolValidationError('Missing required parameter "scene".');
      }
      const report = inspectLauncherScene(args.scene);
      return {
        schema: 'ting.launcher-scene.v2',
        ...report,
      };
    },
  },
  {
    name: 'ting_create_blank_scene',
    accessTier: 'public',
    requiredScopes: [],
    readOnly: true,
    approvalGated: false,
    description:
      'Generate a valid blank `ting.launcher-scene.v2` JSON scene offline with default headline, progress bar, and play button nodes.',
    annotations: { title: 'Create Blank Scene (Offline)', ...OFFLINE_READ_ONLY_ANNOTATIONS },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        brandName: {
          type: 'string',
          maxLength: 80,
          description: 'Optional game/brand headline (defaults to "My Game").',
        },
      },
    },
    async execute(args, _client, locale) {
      if (args?.brandName !== undefined && typeof args.brandName !== 'string') {
        throw new ToolValidationError('Parameter "brandName" must be a string.');
      }
      return localizeStarter(createBlankScene(args?.brandName), locale, args?.brandName);
    },
  },
  {
    name: 'ting_list_design_revisions',
    accessTier: 'studio',
    sessionOnlyOnHttp: true,
    requiredScopes: ['project:read'],
    readOnly: true,
    approvalGated: false,
    description: 'List saved Studio launcher design revisions for a game (requires TING_SESSION_COOKIE).',
    annotations: { title: 'List Design Revisions', ...READ_ONLY_ANNOTATIONS },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['gameId'],
      properties: {
        gameId: { type: 'string', format: 'uuid', description: 'Target Game UUID.' },
      },
    },
    async execute(args, client) {
      const gameId = assertNonEmptyString(args?.gameId, 'gameId');
      return client.get('/api/studio/designs', {
        auth: 'session',
        query: { game: gameId },
      });
    },
  },
  {
    name: 'ting_get_publisher_draft',
    accessTier: 'publisher',
    requiredScopes: ['releases:prepare'],
    readOnly: true,
    approvalGated: false,
    description: 'Inspect a CI/CD release draft status and staged objects (requires TING_API_TOKEN).',
    annotations: { title: 'Get Publisher Draft', ...READ_ONLY_ANNOTATIONS },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['draftId', 'gameId', 'channel'],
      properties: {
        draftId: { type: 'string', format: 'uuid', description: 'Release draft UUID.' },
        gameId: { type: 'string', format: 'uuid', description: 'Target Game UUID.' },
        channel: {
          type: 'string',
          enum: SUPPORTED_CHANNELS,
          description: 'Target channel (test or stable).',
        },
      },
    },
    async execute(args, client) {
      const draft = encodePathSegment(assertNonEmptyString(args?.draftId, 'draftId'), 'draftId');
      const game = assertNonEmptyString(args?.gameId, 'gameId');
      const channel = assertEnum(args?.channel, SUPPORTED_CHANNELS, 'channel', true);
      return client.get(`/api/v1/publisher/drafts/${draft}`, {
        auth: 'bearer',
        query: { game, channel },
      });
    },
  },
  {
    name: 'ting_save_design',
    accessTier: 'studio',
    sessionOnlyOnHttp: true,
    requiredScopes: ['design:write'],
    readOnly: false,
    approvalGated: false,
    conditionalConfirmation: { activate: true },
    description:
      'Validate and save a Ting Studio launcher design draft revision (always free) and optionally activate it live for players (requires a paid production plan, explicit human approval, and confirm: true). Requires TING_SESSION_COOKIE.',
    annotations: {
      title: 'Save Studio Design',
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['gameId', 'template', 'config'],
      properties: {
        gameId: { type: 'string', format: 'uuid', description: 'Target Game UUID.' },
        template: { type: 'string', enum: STUDIO_TEMPLATES, description: 'Studio template ID.' },
        config: { type: 'object', description: 'StudioLauncherDesign JSON configuration.' },
        confirm: {
          type: 'boolean',
          description: 'Required and true only after explicit approval to activate the live design.',
        },
        activate: {
          type: 'boolean',
          description: 'When true, also activate this revision as the live player launcher design.',
        },
      },
    },
    async execute(args, client) {
      const gameId = assertNonEmptyString(args?.gameId, 'gameId');
      const template = assertEnum(args?.template, STUDIO_TEMPLATES, 'template', true);
      if (!args?.config || typeof args.config !== 'object' || Array.isArray(args.config)) {
        throw new ToolValidationError('Missing or invalid required parameter "config" (must be an object).');
      }
      if (args.activate !== undefined && typeof args.activate !== 'boolean') {
        throw new ToolValidationError('Parameter "activate" must be a boolean.');
      }
      if (args.activate === true) assertConfirmed(args, 'ting_save_design');
      const check = inspectStudioDesign(template, args.config);
      if (!check.valid) {
        throw new ToolValidationError(`Invalid studio design configuration: ${check.errors.join(' ')}`);
      }
      const shouldActivate = args.activate === true;
      const saved = await client.post(
        '/api/studio/designs',
        { game: gameId, template, config: args.config, activate: shouldActivate },
        { auth: 'session' },
      );
      if (shouldActivate && saved && typeof saved === 'object' && saved.id && saved.active !== true) {
        const activation = await client.post(
          '/api/studio/designs/activate',
          { game: gameId, revision: saved.id },
          { auth: 'session' },
        );
        return { ...saved, active: true, activation };
      }
      return saved;
    },
  },
  {
    name: 'ting_create_publisher_draft',
    accessTier: 'publisher',
    requiredScopes: ['releases:prepare'],
    readOnly: false,
    approvalGated: false,
    description:
      'Create or idempotently reuse a CI/CD folder release draft for a game and channel (requires TING_API_TOKEN).',
    annotations: {
      title: 'Create Publisher Draft',
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['gameId', 'channel', 'requestId', 'inventory'],
      properties: {
        gameId: { type: 'string', format: 'uuid', description: 'Target Game UUID.' },
        channel: { type: 'string', enum: SUPPORTED_CHANNELS, description: 'Target release channel.' },
        platform: {
          type: 'string',
          enum: SUPPORTED_PLATFORMS,
          description: 'Optional target OS/arch platform (windows-x64, linux-x64; defaults to windows-x64).',
        },
        requestId: { type: 'string', format: 'uuid', description: 'Idempotency UUID for this draft request.' },
        releaseName: {
          type: 'string',
          minLength: 1,
          maxLength: 120,
          description: 'Optional human-readable release name (1–120 characters).',
        },
        releaseNotes: {
          type: 'string',
          maxLength: 2000,
          description: 'Optional release changelog or patch notes (up to 2,000 characters).',
        },
        inventory: {
          type: 'object',
          additionalProperties: false,
          required: ['executable', 'workingDirectory', 'files'],
          description: 'Folder release inventory ({ version?: 1, executable, workingDirectory, files }).',
          properties: {
            version: { type: 'integer', enum: [1], description: 'Inventory schema version (1).' },
            executable: { type: 'string', minLength: 1, maxLength: 240, description: 'Relative executable path.' },
            workingDirectory: {
              type: 'string',
              minLength: 1,
              maxLength: 240,
              description: 'Working directory relative to install root.',
            },
            files: {
              type: 'array',
              minItems: 1,
              maxItems: 10000,
              description: 'Non-empty file inventory entries ({ path, size, sha256 }).',
              items: {
                type: 'object',
                additionalProperties: false,
                required: ['path', 'size', 'sha256'],
                properties: {
                  path: { type: 'string', minLength: 1, maxLength: 240 },
                  size: { type: 'integer', minimum: 0 },
                  sha256: { type: 'string', pattern: '^[0-9a-f]{64}$' },
                },
              },
            },
          },
        },
      },
    },
    async execute(args, client) {
      const gameId = assertNonEmptyString(args?.gameId, 'gameId');
      const channel = assertEnum(args?.channel, SUPPORTED_CHANNELS, 'channel', true);
      const platform = assertEnum(args?.platform, SUPPORTED_PLATFORMS, 'platform', false);
      const requestId = assertNonEmptyString(args?.requestId, 'requestId');

      let releaseName;
      if (args?.releaseName !== undefined) {
        if (typeof args.releaseName !== 'string') {
          throw new ToolValidationError('Invalid parameter "releaseName": expected a string.');
        }
        const cleaned = args.releaseName.replace(/[\u0000-\u001F\u007F]/g, '').trim();
        if (!cleaned || cleaned.length > 120) {
          throw new ToolValidationError('Invalid parameter "releaseName": must be 1–120 characters after trimming.');
        }
        releaseName = cleaned;
      }

      let releaseNotes;
      if (args?.releaseNotes !== undefined) {
        if (typeof args.releaseNotes !== 'string') {
          throw new ToolValidationError('Invalid parameter "releaseNotes": expected a string.');
        }
        const cleaned = args.releaseNotes
          .replace(/\r\n/g, '\n')
          .replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, '')
          .trim();
        if (cleaned.length > 2000) {
          throw new ToolValidationError('Invalid parameter "releaseNotes": must be 2,000 characters or fewer.');
        }
        if (cleaned.length > 0) releaseNotes = cleaned;
      }

      const inv = args?.inventory;
      if (!inv || typeof inv !== 'object' || Array.isArray(inv)) {
        throw new ToolValidationError('Missing or invalid required parameter "inventory" (must be an object).');
      }
      if (inv.version !== undefined && inv.version !== 1) {
        throw new ToolValidationError('Invalid parameter "inventory.version": expected 1.');
      }
      const executable = assertNonEmptyString(inv.executable, 'inventory.executable');
      const workingDirectory = assertNonEmptyString(inv.workingDirectory, 'inventory.workingDirectory');
      if (!Array.isArray(inv.files) || inv.files.length < 1 || inv.files.length > 10000) {
        throw new ToolValidationError('Parameter "inventory.files" must contain 1 to 10000 files.');
      }
      if (executable.length > 240 || workingDirectory.length > 240) {
        throw new ToolValidationError('Invalid inventory path length.');
      }
      const files = inv.files.map((f, idx) => {
        if (!f || typeof f !== 'object' || Array.isArray(f)) {
          throw new ToolValidationError(`inventory.files[${idx}] must be an object.`);
        }
        const filePath = assertNonEmptyString(f.path, `inventory.files[${idx}].path`);
        if (filePath.length > 240) throw new ToolValidationError('Invalid inventory file path length.');
        if (typeof f.size !== 'number' || !Number.isSafeInteger(f.size) || f.size < 0) {
          throw new ToolValidationError(`inventory.files[${idx}].size must be a non-negative integer.`);
        }
        if (typeof f.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(f.sha256)) {
          throw new ToolValidationError(`inventory.files[${idx}].sha256 must be a 64-char lowercase hex SHA-256.`);
        }
        return { path: filePath, size: f.size, sha256: f.sha256 };
      });

      const payload = {
        game: gameId,
        channel,
        ...(platform !== undefined ? { platform } : {}),
        requestId,
        ...(releaseName !== undefined ? { releaseName } : {}),
        ...(releaseNotes !== undefined ? { releaseNotes } : {}),
        inventory: { version: 1, executable, workingDirectory, files },
      };

      return client.post('/api/v1/publisher/drafts', payload, { auth: 'bearer' });
    },
  },
  {
    name: 'ting_promote_to_stable',
    accessTier: 'studio',
    sessionOnlyOnHttp: true,
    requiredScopes: ['releases:activate'],
    readOnly: false,
    approvalGated: true,
    description:
      'Promote a verified test release to the live player stable channel. DESTRUCTIVE LIVE OPERATION: requires confirm === true and TING_SESSION_COOKIE.',
    annotations: {
      title: 'Promote Release to Stable',
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['gameId', 'releaseId', 'confirm'],
      properties: {
        gameId: { type: 'string', format: 'uuid', description: 'Target Game UUID.' },
        releaseId: { type: 'string', format: 'uuid', description: 'Source test Release UUID to promote.' },
        platform: {
          type: 'string',
          enum: SUPPORTED_PLATFORMS,
          description: 'Target platform (defaults to windows-x64).',
        },
        confirm: { type: 'boolean', description: 'Explicit safety confirmation. Must be true to execute.' },
      },
    },
    async execute(args, client) {
      assertConfirmed(args, 'ting_promote_to_stable');
      const gameId = assertNonEmptyString(args?.gameId, 'gameId');
      const releaseId = assertNonEmptyString(args?.releaseId, 'releaseId');
      const platform = assertEnum(args?.platform, SUPPORTED_PLATFORMS, 'platform', false) ?? 'windows-x64';
      return client.post(
        '/api/studio/releases/promote',
        { game: gameId, release: releaseId, platform },
        { auth: 'session' },
      );
    },
  },
  {
    name: 'ting_rollback_channel',
    accessTier: 'studio',
    sessionOnlyOnHttp: true,
    requiredScopes: ['releases:activate'],
    readOnly: false,
    approvalGated: true,
    description:
      'Roll a release channel pointer back to a previously retained release. DESTRUCTIVE LIVE OPERATION: requires confirm === true and TING_SESSION_COOKIE.',
    annotations: {
      title: 'Rollback Release Channel',
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['gameId', 'channel', 'releaseId', 'confirm'],
      properties: {
        gameId: { type: 'string', format: 'uuid', description: 'Target Game UUID.' },
        channel: { type: 'string', enum: SUPPORTED_CHANNELS, description: 'Channel to roll back.' },
        releaseId: { type: 'string', format: 'uuid', description: 'Retained target Release UUID.' },
        platform: {
          type: 'string',
          enum: SUPPORTED_PLATFORMS,
          description: 'Target platform (defaults to windows-x64).',
        },
        confirm: { type: 'boolean', description: 'Explicit safety confirmation. Must be true to execute.' },
      },
    },
    async execute(args, client) {
      assertConfirmed(args, 'ting_rollback_channel');
      const gameId = assertNonEmptyString(args?.gameId, 'gameId');
      const channel = assertEnum(args?.channel, SUPPORTED_CHANNELS, 'channel', true);
      const releaseId = assertNonEmptyString(args?.releaseId, 'releaseId');
      const platform = assertEnum(args?.platform, SUPPORTED_PLATFORMS, 'platform', false) ?? 'windows-x64';
      return client.post(
        '/api/studio/releases/rollback',
        { game: gameId, channel, release: releaseId, platform },
        { auth: 'session' },
      );
    },
  },
  {
    name: 'ting_list_engine_integrations',
    accessTier: 'public',
    requiredScopes: [],
    readOnly: true,
    approvalGated: false,
    description:
      'List Ting.gg game engine publisher plugins (Unity, Unreal Engine, Godot) with ZIP download URLs, setup docs URLs, VCS-safe token storage details, and Publisher v1 workflow instructions.',
    annotations: { title: 'List Game Engine Integrations', ...OFFLINE_READ_ONLY_ANNOTATIONS },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        locale: {
          type: 'string',
          enum: SUPPORTED_LOCALES,
          description: 'Language for setup steps and integration links.',
        },
        engine: {
          type: 'string',
          enum: SUPPORTED_ENGINE_INTEGRATIONS,
          description: 'Optional engine filter (unity, unreal-engine, or godot).',
        },
      },
    },
    async execute(args, client) {
      const locale = assertEnum(args?.locale, SUPPORTED_LOCALES, 'locale', false) ?? 'en';
      const engineFilter = assertEnum(args?.engine, SUPPORTED_ENGINE_INTEGRATIONS, 'engine', false);
      const origin = (client?.origin || 'https://ting.gg').replace(/\/$/, '');

      const allIntegrations = ENGINE_PACKAGES.map(({ instructions, downloadPath, ...pkg }) => ({
        ...pkg,
        workflow: instructions[locale] ?? instructions.en,
        docsUrl: origin + '/' + locale + '/integrations/' + pkg.engine,
        downloadUrl: origin + downloadPath,
      }));

      const integrations = engineFilter
        ? allIntegrations.filter((item) => item.engine === engineFilter)
        : allIntegrations;

      return {
        apiOrigin: origin,
        hubUrl: `${origin}/${locale}/integrations`,
        publisherV1: {
          authHeaderName: 'Authorization',
          authScheme: 'Bearer',
          tokenPrefix: 'ting_pub_',
          httpsRequired: true,
          chunkSizeBytes: 8 * 1024 * 1024,
          tokenIssuanceUrl: `${origin}/studio?tab=developers`,
          steps: engineSteps(locale),
        },
        integrations,
      };
    },
  },

  // =========================================================================
  // 16–37: New Ting Studio Tools (22 — `ting_studio_*`)
  // =========================================================================
  {
    name: 'ting_studio_validate_project',
    accessTier: 'public',
    requiredScopes: [],
    readOnly: true,
    approvalGated: false,
    description:
      'Validate a canonical ting.studio-project.v1 document (or migrate a legacy v2 scene) offline with structured StudioDiagnostic[].',
    annotations: { title: 'Validate Studio Project (Offline)', ...OFFLINE_READ_ONLY_ANNOTATIONS },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['project'],
      properties: {
        project: { type: 'object', description: 'Canonical ting.studio-project.v1 document.' },
        migrateLegacy: { type: 'boolean', description: 'Auto-migrate legacy v2 scenes before validation.' },
      },
    },
    async execute(args) {
      if (!args || typeof args.project !== 'object' || args.project === null || Array.isArray(args.project)) {
        throw new ToolValidationError('Missing or invalid required parameter "project".');
      }
      return validateStudioProjectOffline(args.project, { migrateLegacy: args.migrateLegacy === true });
    },
  },
  {
    name: 'ting_studio_compile_css',
    accessTier: 'public',
    requiredScopes: [],
    readOnly: true,
    approvalGated: false,
    description:
      'Compile and scope Ting Studio CSS offline under .ting-scope-<scopeId>, returning compiled CSS, deterministic hash, and diagnostics.',
    annotations: { title: 'Compile Scoped Studio CSS (Offline)', ...OFFLINE_READ_ONLY_ANNOTATIONS },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['scopeId'],
      properties: {
        scopeId: { type: 'string', pattern: '^[a-z0-9]{8,16}$', description: 'Alphanumeric scope identifier.' },
        globalCss: { type: 'string', description: 'Project-wide CSS source.' },
        componentCss: { type: 'object', description: 'Map of component ID to CSS source.' },
        nodeCss: { type: 'object', description: 'Map of node ID to CSS declarations.' },
        assets: { type: 'object', description: 'Optional project asset manifest.' },
      },
    },
    async execute(args) {
      const scopeId = assertNonEmptyString(args?.scopeId, 'scopeId');
      return compileStudioCssOffline({
        scopeId,
        globalCss: typeof args.globalCss === 'string' ? args.globalCss : '',
        componentCss: args.componentCss && typeof args.componentCss === 'object' ? args.componentCss : {},
        nodeCss: args.nodeCss && typeof args.nodeCss === 'object' ? args.nodeCss : {},
        assets: args.assets && typeof args.assets === 'object' ? args.assets : undefined,
      });
    },
  },
  {
    name: 'ting_studio_list_projects',
    accessTier: 'studio',
    requiredScopes: ['project:read'],
    readOnly: true,
    approvalGated: false,
    description: 'List workspace draft and published Ting Studio projects.',
    annotations: { title: 'List Studio Projects', ...READ_ONLY_ANNOTATIONS },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {},
    },
    async execute(_args, client) {
      return client.get('/api/v1/studio/projects', { auth: 'studio' });
    },
  },
  {
    name: 'ting_studio_get_project',
    accessTier: 'studio',
    requiredScopes: ['project:read'],
    readOnly: true,
    approvalGated: false,
    description: 'Fetch a Ting Studio project (summary, full, or page view) with revision ETag and entitlements.',
    annotations: { title: 'Get Studio Project', ...READ_ONLY_ANNOTATIONS },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['projectId'],
      properties: {
        projectId: { type: 'string', description: 'Target Ting Studio project or game UUID.' },
        view: { type: 'string', enum: ['summary', 'full', 'page'], description: 'Projection view mode.' },
        pageId: { type: 'string', description: 'Target page ID when view is "page".' },
      },
    },
    async execute(args, client) {
      const project = encodePathSegment(assertNonEmptyString(args?.projectId, 'projectId'), 'projectId');
      const view = assertEnum(args?.view, ['summary', 'full', 'page'], 'view', false);
      const pageId = typeof args?.pageId === 'string' && args.pageId.trim() ? args.pageId.trim() : undefined;
      return client.get(`/api/v1/studio/projects/${project}`, {
        auth: 'studio',
        query: { view, pageId },
      });
    },
  },
  {
    name: 'ting_studio_list_revisions',
    accessTier: 'studio',
    requiredScopes: ['project:read'],
    readOnly: true,
    approvalGated: false,
    description: 'List immutable project revisions with author and AI session metadata.',
    annotations: { title: 'List Project Revisions', ...READ_ONLY_ANNOTATIONS },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['projectId'],
      properties: {
        projectId: { type: 'string', description: 'Target Ting Studio project UUID.' },
      },
    },
    async execute(args, client) {
      const project = encodePathSegment(assertNonEmptyString(args?.projectId, 'projectId'), 'projectId');
      return client.get(`/api/v1/studio/projects/${project}/revisions`, { auth: 'studio' });
    },
  },
  {
    name: 'ting_studio_validate_remote_project',
    accessTier: 'studio',
    requiredScopes: ['project:read'],
    readOnly: true,
    approvalGated: false,
    description: 'Run full server-side validation and publish preflight checks on a Studio project.',
    annotations: { title: 'Validate Remote Studio Project', ...READ_ONLY_ANNOTATIONS },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['projectId'],
      properties: {
        projectId: { type: 'string', description: 'Target Ting Studio project UUID.' },
        project: { type: 'object', description: 'Optional candidate project JSON to validate without saving.' },
      },
    },
    async execute(args, client) {
      const project = encodePathSegment(assertNonEmptyString(args?.projectId, 'projectId'), 'projectId');
      return client.post(
        `/api/v1/studio/projects/${project}/validate`,
        args?.project ? { project: args.project } : {},
        { auth: 'studio' },
      );
    },
  },
  {
    name: 'ting_studio_create_project',
    accessTier: 'studio',
    requiredScopes: ['project:write'],
    readOnly: false,
    approvalGated: false,
    description: 'Create a new Free-tier Ting Studio draft project from blank or a template.',
    annotations: { title: 'Create Studio Draft Project', ...MUTATING_DRAFT_ANNOTATIONS },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['name'],
      properties: {
        name: { type: 'string', minLength: 1, maxLength: 80, description: 'Project name.' },
        description: { type: 'string', maxLength: 500, description: 'Optional project description.' },
        templateId: { type: 'string', description: 'Optional starter template ID (blank for buildFromParts, rpg, mmorpg, fps, minecraft, scifi).' },
        locale: { type: 'string', enum: SUPPORTED_LOCALES, description: 'Default locale.' },
      },
    },
    async execute(args, client) {
      const name = assertNonEmptyString(args?.name, 'name');
      const locale = assertEnum(args?.locale, SUPPORTED_LOCALES, 'locale', false);
      return client.post(
        '/api/v1/studio/projects',
        {
          name,
          ...(typeof args?.description === 'string' ? { description: args.description } : {}),
          ...(typeof args?.templateId === 'string' && args.templateId.trim()
            ? { template: args.templateId.trim(), templateId: args.templateId.trim() }
            : {}),
          ...(locale ? { defaultLocale: locale } : {}),
        },
        { auth: 'studio' },
      );
    },
  },
  {
    name: 'ting_studio_apply_operations',
    accessTier: 'studio',
    requiredScopes: ['design:write'],
    readOnly: false,
    approvalGated: false,
    description:
      'Apply Studio operations with revision checks, dryRun and idempotency. Start a blank project with buildFromParts. Read ting://components/catalog for recipes and visual controls.',
    annotations: {
      title: 'Apply Transactional Design Operations',
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['projectId', 'operations'],
      properties: {
        projectId: { type: 'string', description: 'Target Ting Studio project UUID.' },
        baseRevision: {
          type: 'string',
          description: 'Expected revision tag ("rev-<N>") or integer sequence number for optimistic concurrency (If-Match; not a UUID).',
        },
        idempotencyKey: { type: 'string', description: 'Client idempotency key for safe retries.' },
        dryRun: { type: 'boolean', description: 'When true, validate without persisting.' },
        aiSessionId: { type: 'string', description: 'Optional AI session UUID.' },
        operations: {
          type: 'array',
          minItems: 1,
          maxItems: 100,
          items: { type: 'object', properties:{ type:{type:'string'}, nodeId:{type:'string'}, ...authoring.fields } },
          description: 'Use buildFromParts on an empty draft. Read ting://components/catalog for recipes, artwork and examples.',
        },
      },
    },
    async execute(args, client) {
      const project = encodePathSegment(assertNonEmptyString(args?.projectId, 'projectId'), 'projectId');
      if (!Array.isArray(args?.operations) || args.operations.length === 0 || args.operations.length > 100) {
        throw new ToolValidationError('Parameter "operations" must be an array of 1..100 operation objects.');
      }
      const headers = {};
      if (typeof args.baseRevision === 'string' && args.baseRevision.trim()) {
        headers['If-Match'] = args.baseRevision.trim();
      }
      if (typeof args.idempotencyKey === 'string' && args.idempotencyKey.trim()) {
        headers['Idempotency-Key'] = args.idempotencyKey.trim();
      }
      return client.post(
        `/api/v1/studio/projects/${project}/operations`,
        {
          ...(typeof args.baseRevision === 'string' ? { baseRevision: args.baseRevision } : {}),
          ...(args.dryRun === true ? { dryRun: true } : {}),
          ...(typeof args.aiSessionId === 'string' && args.aiSessionId.trim()
            ? { sessionId: args.aiSessionId.trim(), aiSessionId: args.aiSessionId.trim() }
            : {}),
          operations: args.operations,
        },
        { auth: 'studio', headers },
      );
    },
  },
  {
    name: 'ting_studio_restore_revision',
    accessTier: 'studio',
    requiredScopes: ['design:write'],
    readOnly: false,
    approvalGated: false,
    description: 'Non-destructively copy a prior revision onto a new draft revision.',
    annotations: { title: 'Restore Project Revision', ...MUTATING_DRAFT_ANNOTATIONS },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['projectId', 'revisionId'],
      properties: {
        projectId: { type: 'string', description: 'Target Ting Studio project UUID.' },
        revisionId: { type: 'string', description: 'Source revision UUID to restore.' },
      },
    },
    async execute(args, client) {
      const project = encodePathSegment(assertNonEmptyString(args?.projectId, 'projectId'), 'projectId');
      const revision = encodePathSegment(assertNonEmptyString(args?.revisionId, 'revisionId'), 'revisionId');
      return client.post(`/api/v1/studio/projects/${project}/revisions/${revision}/restore`, {}, { auth: 'studio' });
    },
  },
  {
    name: 'ting_studio_apply_template',
    accessTier: 'studio',
    requiredScopes: ['design:write'],
    readOnly: false,
    approvalGated: false,
    description: 'Apply an official, community, or private template onto a project draft.',
    annotations: { title: 'Apply Studio Template', ...MUTATING_DRAFT_ANNOTATIONS },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['projectId', 'templateId'],
      properties: {
        projectId: { type: 'string', description: 'Target Ting Studio project UUID.' },
        templateId: { type: 'string', description: 'Template identifier.' },
        preserveContent: { type: 'boolean', description: 'Preserve existing text, links, and metadata.' },
      },
    },
    async execute(args, client) {
      const template = encodePathSegment(assertNonEmptyString(args?.templateId, 'templateId'), 'templateId');
      const projectId = assertNonEmptyString(args?.projectId, 'projectId');
      return client.post(
        `/api/v1/studio/templates/${template}/apply`,
        { projectId, preserveContent: args?.preserveContent !== false },
        { auth: 'studio' },
      );
    },
  },
  {
    name: 'ting_studio_list_components',
    accessTier: 'studio',
    requiredScopes: ['project:read'],
    readOnly: true,
    approvalGated: false,
    description: 'List built-in and workspace reusable Studio components.',
    annotations: { title: 'List Reusable Components', ...READ_ONLY_ANNOTATIONS },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {},
    },
    async execute(_args, client) {
      return client.get('/api/v1/studio/components', { auth: 'studio' });
    },
  },
  {
    name: 'ting_studio_upsert_component',
    accessTier: 'studio',
    requiredScopes: ['components:write'],
    readOnly: false,
    approvalGated: false,
    description: 'Create or update a reusable component definition in the workspace.',
    annotations: { title: 'Upsert Reusable Component', ...MUTATING_DRAFT_ANNOTATIONS },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['component'],
      properties: {
        componentId: { type: 'string', description: 'Optional existing component ID to update via PATCH.' },
        component: { type: 'object', description: 'Reusable StudioComponentDef JSON object.' },
      },
    },
    async execute(args, client) {
      if (!args?.component || typeof args.component !== 'object' || Array.isArray(args.component)) {
        throw new ToolValidationError('Missing or invalid required parameter "component".');
      }
      // Both collection and item routes accept definition. The item route
      // ignores the legacy component alias, which made updates appear to succeed.
      const body = {
        definition: args.component,
        ...(typeof args.component.name === 'string' ? { name: args.component.name } : {}),
        ...(typeof args.component.category === 'string' ? { category: args.component.category } : {}),
      };
      if (typeof args.componentId === 'string' && args.componentId.trim()) {
        const comp = encodePathSegment(args.componentId.trim(), 'componentId');
        return client.patch(`/api/v1/studio/components/${comp}`, body, { auth: 'studio' });
      }
      return client.post('/api/v1/studio/components', body, { auth: 'studio' });
    },
  },
  {
    name: 'ting_studio_save_template',
    accessTier: 'studio',
    requiredScopes: ['project:read', 'templates:write'],
    readOnly: false,
    approvalGated: false,
    conditionalConfirmation: { visibility: 'public' },
    description: 'Save a project revision as a private workspace template (public sharing is approval-gated).',
    annotations: { title: 'Save Studio Template', ...MUTATING_DRAFT_ANNOTATIONS },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['projectId', 'name'],
      properties: {
        projectId: { type: 'string', description: 'Source Ting Studio project UUID.' },
        revisionId: { type: 'string', description: 'Optional specific revision UUID.' },
        name: { type: 'string', minLength: 1, maxLength: 60, description: 'Template name.' },
        approvalId: { type: 'string', description: 'Approved request for this exact public template.' },
        authorLabel: { type: 'string', maxLength: 60, description: 'Optional display name for the template author.' },
        category: { type: 'string', enum: COMMUNITY_TEMPLATE_CATEGORIES.filter(c => c !== 'all'), description: 'Optional category.' },
        visibility: { type: 'string', enum: ['private', 'public'], description: 'Visibility scope.' },
        confirm: { type: 'boolean', description: 'Required for requesting public template publishing.' },
      },
    },
    async execute(args, client) {
      const projectId = assertNonEmptyString(args?.projectId, 'projectId');
      const name = assertNonEmptyString(args?.name, 'name');
      const visibility = assertEnum(args?.visibility, ['private', 'public'], 'visibility', false) ?? 'private';
      if (visibility === 'public') assertConfirmed(args, 'ting_studio_save_template');
      const source = '/api/v1/studio/projects/' + encodePathSegment(projectId, 'projectId');
      const revision = typeof args.revisionId === 'string' ? args.revisionId.trim() : '';
      const snapshot = revision
        ? await client.get(source + '/revisions/' + encodePathSegment(revision, 'revisionId'), { auth: 'studio' })
        : await client.get(source, { auth: 'studio', query: { view: 'full' } });
      if (snapshot?.project?.schemaVersion !== 'ting.studio-project.v1') {
        throw new ToolValidationError('A full Ting Studio project is required to save a template.');
      }
      return client.post(
        '/api/v1/studio/templates',
        {
          project: snapshot.project,
          name,
          isPublic: visibility === 'public',
          ...(typeof args.authorLabel === 'string' ? { authorLabel: args.authorLabel } : {}),
          ...(visibility === 'public' && args.approvalId ? { approvalId: args.approvalId } : {}),
          ...(typeof args?.category === 'string' ? { category: args.category } : {}),
        },
        { auth: 'studio' },
      );
    },
  },
  {
    name: 'ting_studio_list_widgets',
    accessTier: 'studio',
    requiredScopes: ['widgets:read'],
    readOnly: true,
    approvalGated: false,
    description: 'List workspace private, built-in, and community sandboxed widgets.',
    annotations: { title: 'List Custom Widgets', ...READ_ONLY_ANNOTATIONS },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {},
    },
    async execute(_args, client) {
      return client.get('/api/v1/studio/widgets', { auth: 'studio' });
    },
  },
  {
    name: 'ting_studio_upsert_widget',
    accessTier: 'studio',
    requiredScopes: ['widgets:write'],
    readOnly: false,
    approvalGated: false,
    description: 'Create or update a private sandboxed ting.widget.v1 widget with server security checks.',
    annotations: { title: 'Upsert Sandboxed Widget', ...MUTATING_DRAFT_ANNOTATIONS },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['manifest', 'inlineBundle'],
      properties: {
        widgetId: {
          type: 'string',
          description:
            'Optional existing widget UUID or slug to update. Passing a non-UUID slug that does not exist yet creates/upserts via POST using manifest.slug.',
        },
        manifest: { type: 'object', description: 'ting.widget.v1 manifest object.' },
        inlineBundle: {
          type: 'object',
          additionalProperties: false,
          required: ['js'],
          properties: {
            html: { type: 'string', description: 'Optional widget HTML fragment.' },
            css: { type: 'string', description: 'Optional widget CSS source.' },
            js: { type: 'string', description: 'Widget JS entry source.' },
          },
          description: 'Inline widget bundle ({ html?, css?, js }).',
        },
      },
    },
    async execute(args, client) {
      if (!args?.manifest || typeof args.manifest !== 'object' || Array.isArray(args.manifest)) {
        throw new ToolValidationError('Missing or invalid required parameter "manifest".');
      }
      if (!args?.inlineBundle || typeof args.inlineBundle !== 'object' || typeof args.inlineBundle.js !== 'string') {
        throw new ToolValidationError('Missing or invalid required parameter "inlineBundle".');
      }
      const body = { manifest: args.manifest, inlineBundle: args.inlineBundle };
      if (typeof args.widgetId === 'string' && args.widgetId.trim()) {
        const rawWidgetId = args.widgetId.trim();
        const wid = encodePathSegment(rawWidgetId, 'widgetId');
        try {
          return await client.patch(`/api/v1/studio/widgets/${wid}`, body, { auth: 'studio' });
        } catch (err) {
          if (err && err.status === 404 && !UUID_RE.test(rawWidgetId)) {
            return client.post('/api/v1/studio/widgets', body, { auth: 'studio' });
          }
          throw err;
        }
      }
      return client.post('/api/v1/studio/widgets', body, { auth: 'studio' });
    },
  },
  {
    name: 'ting_studio_validate_widget',
    accessTier: 'studio',
    requiredScopes: ['widgets:read'],
    readOnly: true,
    approvalGated: false,
    description: 'Audit a widget manifest, capability allowlist, and static JS/HTML security rules.',
    annotations: { title: 'Validate Sandboxed Widget', ...READ_ONLY_ANNOTATIONS },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        widgetId: { type: 'string', description: 'Optional remote widget ID to validate on server.' },
        manifest: { type: 'object', description: 'ting.widget.v1 manifest object to audit.' },
        inlineBundle: {
          type: 'object',
          additionalProperties: false,
          properties: {
            html: { type: 'string' },
            css: { type: 'string' },
            js: { type: 'string' },
          },
          description: 'Optional inline bundle to inspect.',
        },
      },
    },
    async execute(args, client) {
      if (typeof args?.widgetId === 'string' && args.widgetId.trim()) {
        const wid = encodePathSegment(args.widgetId.trim(), 'widgetId');
        return client.post(
          `/api/v1/studio/widgets/${wid}/validate`,
          {
            ...(args.manifest ? { manifest: args.manifest } : {}),
            ...(args.inlineBundle ? { inlineBundle: args.inlineBundle } : {}),
          },
          { auth: 'studio' },
        );
      }
      if (!args?.manifest || typeof args.manifest !== 'object') {
        throw new ToolValidationError('Provide either "widgetId" or "manifest" to validate.');
      }
      return validateWidgetManifestOffline(args.manifest, args.inlineBundle);
    },
  },
  {
    name: 'ting_studio_list_assets',
    accessTier: 'studio',
    requiredScopes: ['project:read'],
    readOnly: true,
    approvalGated: false,
    description: 'List project assets and optionally the built-in artwork library for upsertAsset.',
    annotations: { title: 'List Project Assets', ...READ_ONLY_ANNOTATIONS },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['projectId'],
      properties: {
        projectId: { type: 'string', description: 'Target Ting Studio project UUID.' },
        includeLibrary: { type: 'boolean', description: 'Include all built-in upsertAsset manifest entries.' },
      },
    },
    async execute(args, client) {
      const project = encodePathSegment(assertNonEmptyString(args?.projectId, 'projectId'), 'projectId');
      const result = await client.get(`/api/v1/studio/projects/${project}/assets`, { auth: 'studio' });
      return args.includeLibrary === true ? { ...result, library: authoring.artwork } : result;
    },
  },
  {
    name: 'ting_studio_import_package',
    accessTier: 'studio',
    requiredScopes: ['import:run'],
    readOnly: false,
    approvalGated: false,
    conditionalConfirmation: { format: 'asset' },
    description: 'Inspect or import a project package, JSON or CSS. Upload image or WOFF2 assets with assets:write and confirm:true. Paid workspace uploads are public.',
    annotations: { title: 'Import Studio Package', ...MUTATING_DRAFT_ANNOTATIONS },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['projectId', 'packageData'],
      properties: {
        projectId: { type: 'string', description: 'Target Ting Studio project UUID.' },
        format: { type: 'string', enum: ['tingstudio', 'tingdesign', 'json', 'css', 'asset'], description: 'Input format.' },
        filename: {type:'string', description:'Required for asset uploads. Image or WOFF2 filename without directories.'},
        kind: {type:'string', enum:['icon','background','logo']},
        confirm: {type:'boolean', description:'Required for asset uploads. Paid workspace uploads are public. Free draft assets are private.'},
        packageData: { type: 'string', description: 'JSON string, base64 ZIP or base64 asset (up to 4100000 characters). Asset upload requires assets:write. Submit the returned operation to add it to the document.' },
        inspectOnly: { type: 'boolean', description: 'When true, run non-mutating inspect/dry-run.' },
      },
    },
    async execute(args, client) {
      const projectId =
        typeof args?.projectId === 'string' && args.projectId.trim()
          ? args.projectId.trim()
          : undefined;
      const packageData = assertNonEmptyString(args?.packageData, 'packageData');
      const format = assertEnum(args?.format, ['tingstudio', 'tingdesign', 'json', 'css', 'asset'], 'format', false) ?? 'json';
      const inspectOnly = args?.inspectOnly === true;
      if (format === 'asset') return uploadAsset(client, projectId, packageData, args);
      const endpoint = inspectOnly ? '/api/v1/studio/import/inspect' : '/api/v1/studio/import';
      const kind = format === 'tingstudio' || format === 'tingdesign' ? 'package' : format;
      let body;
      if (kind === 'package') {
        body = { kind, packageBase64: packageData, ...(projectId ? { projectId } : {}) };
      } else if (kind === 'css') {
        body = { kind, cssText: packageData, ...(projectId ? { projectId } : {}) };
      } else {
        let payload = packageData;
        try {
          payload = JSON.parse(packageData);
        } catch {
          // Allow server-side validation to emit a structured diagnostic for invalid JSON.
        }
        body = { kind: 'json', payload, ...(projectId ? { projectId } : {}) };
      }
      return client.post(endpoint, body, { auth: 'studio' });
    },
  },
  {
    name: 'ting_studio_export_package',
    accessTier: 'studio',
    requiredScopes: ['export:run'],
    readOnly: true,
    approvalGated: false,
    description:
      'Export a project as .tingdesign JSON or a .tingstudio archive, optionally returning a short-lived signed downloadUrl for large archives (> 64 KiB).',
    annotations: { title: 'Export Studio Package', ...READ_ONLY_ANNOTATIONS },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['projectId'],
      properties: {
        projectId: { type: 'string', description: 'Target Ting Studio project UUID.' },
        packageKind: { type: 'string', enum: ['project', 'design-template'], description: 'Export kind.' },
        format: { type: 'string', enum: ['tingstudio', 'tingdesign', 'json'], description: 'Export format.' },
        delivery: {
          type: 'string',
          enum: ['auto', 'inline', 'url'],
          description:
            'Response delivery mode: "auto" (default), "inline" (base64 when <= 64 KiB), or "url" (compact JSON with short-lived signed GET downloadUrl).',
        },
        revisionId: { type: 'string', description: 'Optional specific revision UUID to export.' },
      },
    },
    async execute(args, client) {
      const project = encodePathSegment(assertNonEmptyString(args?.projectId, 'projectId'), 'projectId');
      const format = assertEnum(args?.format, ['tingstudio', 'tingdesign', 'json'], 'format', false) ?? 'tingdesign';
      const packageKind = assertEnum(args?.packageKind, ['project', 'design-template'], 'packageKind', false) ??
        (format === 'tingdesign' ? 'design-template' : 'project');
      const delivery = assertEnum(args?.delivery, ['auto', 'inline', 'url'], 'delivery', false) ?? 'auto';
      const revisionId =
        typeof args?.revisionId === 'string' && args.revisionId.trim() ? args.revisionId.trim() : undefined;
      const result = await client.post(
        `/api/v1/studio/projects/${project}/export`,
        {
          packageKind,
          format,
          ...(revisionId ? { revisionId } : {}),
          ...(delivery === 'url' ? { delivery: 'url' } : {}),
        },
        {
          auth: 'studio',
          query: {
            format,
            packageKind,
            ...(revisionId ? { revision: revisionId } : {}),
            ...(delivery === 'url' ? { delivery: 'url' } : {}),
          },
        },
      );
      if (
        result &&
        typeof result === 'object' &&
        typeof result.downloadUrl === 'string' &&
        result.downloadUrl.startsWith('/') &&
        !result.downloadUrl.startsWith('//')
      ) {
        return {
          ...result,
          downloadPath: result.downloadUrl,
          downloadUrl: `${client.origin}${result.downloadUrl}`,
          downloadMethod: 'GET',
        };
      }
      return result;
    },
  },
  {
    name: 'ting_studio_prepare_preview',
    accessTier: 'studio',
    requiredScopes: ['preview:read'],
    readOnly: false,
    approvalGated: false,
    description: 'Create a revocable 15–60 minute ephemeral preview URL and collect preflight diagnostics.',
    annotations: { title: 'Prepare Ephemeral Preview', ...MUTATING_DRAFT_ANNOTATIONS },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['projectId'],
      properties: {
        projectId: { type: 'string', description: 'Target Ting Studio project UUID.' },
        revisionId: { type: 'string', description: 'Optional specific revision UUID to preview.' },
        simulatedHostState: visualAuthoring.preview,
        ttlMinutes: { type: 'integer', minimum: 15, maximum: 60, description: 'Grant TTL in minutes (15–60).' },
      },
    },
    async execute(args, client) {
      const project = encodePathSegment(assertNonEmptyString(args?.projectId, 'projectId'), 'projectId');
      const ttlMinutes =
        typeof args?.ttlMinutes === 'number' && Number.isInteger(args.ttlMinutes)
          ? Math.max(15, Math.min(60, args.ttlMinutes))
          : 30;
      return client.post(
        `/api/v1/studio/projects/${project}/preview`,
        {
          ttlMinutes,
          ...(args.simulatedHostState !== undefined ? { simulatedHostState:simulatedHost(args.simulatedHostState) } : {}),
          ...(typeof args?.revisionId === 'string' ? { revisionId: args.revisionId } : {}),
        },
        { auth: 'studio' },
      );
    },
  },
  {
    name: 'ting_studio_manage_session',
    accessTier: 'studio',
    requiredScopes: ['project:read'],
    readOnly: false,
    approvalGated: false,
    description:
      'Start, inspect, or update a project-scoped AI session, or create and poll human approval requests.',
    annotations: { title: 'Manage AI Session & Approvals', ...MUTATING_DRAFT_ANNOTATIONS },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['projectId', 'action'],
      properties: {
        projectId: { type: 'string', description: 'Target Ting Studio project UUID.' },
        action: {
          type: 'string',
          enum: ['start', 'get', 'update', 'list_approvals', 'request_approval', 'check_approval'],
          description: 'Session management action.',
        },
        sessionId: { type: 'string', description: 'AI session UUID (required for get/update/approvals).' },
        approvalId: { type: 'string', description: 'Approval request UUID (required for check_approval).' },
        clientName: { type: 'string', maxLength: 80, description: 'Optional AI client identifier (defaults to "ting-mcp").' },
        goal: { type: 'string', maxLength: 500, description: 'Required goal for starting a session.' },
        status: { type: 'string', enum: ['active', 'awaiting_approval', 'completed', 'cancelled', 'failed', 'aborted'], description: 'Session status update. The legacy aborted value maps to cancelled.' },
        summary: { type: 'string', maxLength: 500, description: 'Human-readable summary.' },
        targetAction: { type: 'string', description: 'Approval-gated action type (e.g. design.activate).' },
        targetId: { type: 'string', maxLength: 128, description: 'Target resource UUID or identifier for the approval request.' },
        payloadSha256: {
          type: 'string',
          pattern: '^[0-9a-f]{64}$',
          description: 'Optional SHA-256 hex digest of the canonical approval payload.',
        },
        payload: { type: 'object', description: 'Canonical payload bound to the approval request.' },
      },
    },
    async execute(args, client) {
      const project = encodePathSegment(assertNonEmptyString(args?.projectId, 'projectId'), 'projectId');
      const action = assertEnum(
        args?.action,
        ['start', 'get', 'update', 'list_approvals', 'request_approval', 'check_approval'],
        'action',
        true,
      );
      if (action === 'start') {
        const clientName =
          typeof args?.clientName === 'string' && args.clientName.trim()
            ? args.clientName.trim().slice(0, 80)
            : 'ting-mcp';
        return client.post(
          `/api/v1/studio/projects/${project}/ai-sessions`,
          {
            clientName,
            goal: assertNonEmptyString(args.goal, 'goal'),
            ...(typeof args?.summary === 'string' ? { summary: args.summary } : {}),
          },
          { auth: 'studio' },
        );
      }
      const session = encodePathSegment(assertNonEmptyString(args?.sessionId, 'sessionId'), 'sessionId');
      if (action === 'get') {
        return client.get(`/api/v1/studio/projects/${project}/ai-sessions/${session}`, { auth: 'studio' });
      }
      if (action === 'update') {
        return client.patch(
          `/api/v1/studio/projects/${project}/ai-sessions/${session}`,
          {
            ...(typeof args?.status === 'string' ? { status: args.status === 'aborted' ? 'cancelled' : args.status } : {}),
            ...(typeof args?.summary === 'string' ? { summary: args.summary } : {}),
          },
          { auth: 'studio' },
        );
      }
      if (action === 'list_approvals') {
        return client.get(`/api/v1/studio/projects/${project}/ai-sessions/${session}/approvals`, { auth: 'studio' });
      }
      if (action === 'request_approval') {
        const targetAction = assertNonEmptyString(args?.targetAction, 'targetAction');
        const targetId = assertNonEmptyString(args?.targetId, 'targetId');
        return client.post(
          `/api/v1/studio/projects/${project}/ai-sessions/${session}/approvals`,
          {
            action: targetAction,
            targetId,
            summary: assertNonEmptyString(args.summary, 'summary'),
            ...(typeof args?.payloadSha256 === 'string' ? { payloadSha256: args.payloadSha256 } : {}),
            ...(args?.payload && typeof args.payload === 'object' ? { payload: args.payload } : {}),
          },
          { auth: 'studio' },
        );
      }
      const approval = encodePathSegment(assertNonEmptyString(args?.approvalId, 'approvalId'), 'approvalId');
      return client.get(
        `/api/v1/studio/projects/${project}/ai-sessions/${session}/approvals/${approval}`,
        { auth: 'studio' },
      );
    },
  },
  {
    name: 'ting_studio_release_preflight',
    accessTier: 'studio',
    requiredScopes: ['releases:prepare'],
    readOnly: true,
    approvalGated: false,
    description:
      'Verify design readiness, assets, Ting.Config.json, Bridge v1 compatibility, and channel builds prior to human approval.',
    annotations: { title: 'Run Release Preflight', ...READ_ONLY_ANNOTATIONS },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['projectId'],
      properties: {
        projectId: { type: 'string', description: 'Target Ting Studio project UUID.' },
      },
    },
    async execute(args, client) {
      const project = encodePathSegment(assertNonEmptyString(args?.projectId, 'projectId'), 'projectId');
      return client.post(
        `/api/v1/studio/projects/${project}/releases/preflight`,
        undefined,
        { auth: 'studio' },
      );
    },
  },
];

for (const tool of TING_TOOLS) {
  if (['ting_studio_apply_operations','ting_studio_prepare_preview','ting_studio_list_assets','ting_studio_import_package'].includes(tool.name)) {
    Object.defineProperty(tool, 'localizedFields', {value:AUTHORING_LABELS});
  }
}

export const TING_TOOL_MAP = new Map(TING_TOOLS.map((t) => [t.name, t]));
