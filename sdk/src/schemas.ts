/**
 * Canonical Ting Studio schema constants, TypeScript interfaces, and zero-dependency
 * offline validators for Node 22+ and modern browsers.
 */

export const STUDIO_SCHEMA_VERSION = 'ting.studio-project.v1' as const;
export const WIDGET_SCHEMA_VERSION = 'ting.widget.v1' as const;
export const PACKAGE_SCHEMA_VERSION = 'ting.studio-package.v1' as const;

export const SUPPORTED_LOCALES = [
  'en',
  'de',
  'es',
  'it',
  'ar',
  'zh',
  'ja',
  'ko',
  'fr',
  'pl',
] as const;

export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

export const SUPPORTED_PLATFORMS = ['windows-x64', 'linux-x64'] as const;
export type SupportedPlatform = (typeof SUPPORTED_PLATFORMS)[number];

export const STUDIO_SCOPES = [
  'project:read',
  'project:write',
  'design:write',
  'css:write',
  'components:write',
  'widgets:read',
  'widgets:write',
  'widgets:publish',
  'assets:write',
  'templates:write',
  'import:run',
  'export:run',
  'preview:read',
  'releases:prepare',
  'releases:activate',
] as const;

export type StudioScope = (typeof STUDIO_SCOPES)[number];

export const APPROVAL_GATED_ACTIONS = [
  'design.activate',
  'release.publish',
  'release.promote',
  'release.rollback',
  'widget.publish_public',
  'template.publish_public',
  'project.delete',
  'public_page.enable',
] as const;

export type ApprovalGatedAction = (typeof APPROVAL_GATED_ACTIONS)[number];

export const STUDIO_NODE_KINDS = [
  'container',
  'frame',
  'text',
  'image',
  'button',
  'icon',
  'badge',
  'divider',
  'slot',
  'play-button',
  'progress-bar',
  'patch-notes',
  'status-pill',
  'social-bar',
  'link-button',
  'realm-selector',
  'nav-tabs',
  'component-instance',
  'widget-host',
] as const;

export type StudioNodeKind = (typeof STUDIO_NODE_KINDS)[number];

export const CONTAINER_NODE_KINDS = ['container', 'frame', 'slot'] as const;
export type ContainerNodeKind = (typeof CONTAINER_NODE_KINDS)[number];

export const WIDGET_CAPABILITIES = [
  'launcher.state.read',
  'launcher.play',
  'launcher.install',
  'launcher.stop',
  'launcher.openUrl',
  'navigation.page',
  'serverStatus.read',
  'storage.widgetState',
  'events.emit',
  'console.log',
] as const;

export type WidgetCapability = (typeof WIDGET_CAPABILITIES)[number];

export const STUDIO_LIMITS = {
  defaultArtboardWidth: 960,
  defaultArtboardHeight: 540,
  maxNodes: 500,
  maxPages: 32,
  maxNestingDepth: 12,
  maxComponents: 64,
  maxComponentNodes: 40,
  maxComponentRecursionDepth: 4,
  maxWidgets: 24,
  maxWidgetBundleBytes: 131_072,
  maxAssets: 200,
  maxAssetBytes: 4_194_304,
  maxInlineDataUriBytes: 131_072,
  maxGlobalCssBytes: 65_536,
  maxScopedCssBytes: 16_384,
  maxProjectJsonBytes: 4_194_304,
  maxOpsPerBatch: 250,
} as const;

export type BreakpointId = 'compact' | 'default' | 'wide';
export type DimensionValue = number | 'auto' | 'fill' | `${number}%`;

export interface RectBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface StudioDiagnostic {
  code: string;
  severity: 'error' | 'warning' | 'info';
  path?: string;
  field?: string;
  source?: string;
  nodeId?: string;
  opIndex?: number;
  line?: number;
  column?: number;
  message: string;
}

export interface StudioNodeLayout {
  mode?: 'absolute' | 'flex' | 'grid';
  x?: number;
  y?: number;
  w?: DimensionValue;
  h?: DimensionValue;
  minW?: number;
  minH?: number;
  maxW?: number;
  maxH?: number;
  zIndex?: number;
  direction?: 'row' | 'column';
  gap?: number;
  padding?: number | [number, number] | [number, number, number, number];
  align?: 'start' | 'center' | 'end' | 'stretch';
  justify?: 'start' | 'center' | 'end' | 'between' | 'around';
  wrap?: boolean;
  columns?: string;
  rows?: string;
  constraints?: {
    horizontal?: 'left' | 'right' | 'left-right' | 'center' | 'scale';
    vertical?: 'top' | 'bottom' | 'top-bottom' | 'center' | 'scale';
  };
}

export interface StudioNodeStyle {
  bg?: string;
  textColor?: string;
  borderColor?: string;
  borderWidth?: number;
  accentColor?: string;
  radius?: number;
  fontSize?: number;
  fontWeight?: string | number;
  fontPreset?: string;
  align?: 'left' | 'center' | 'right';
  opacity?: number;
  blur?: number;
  glow?: number;
  shadow?: string;
  animation?: string;
  animationDuration?: number;
  overflow?: 'visible' | 'hidden' | 'auto' | 'scroll';
  className?: string;
  [key: string]: unknown;
}

export interface StudioInteraction {
  trigger: 'click' | 'hover' | 'mount';
  action: 'play' | 'install' | 'stop' | 'openUrl' | 'navigatePage' | 'setLocale' | 'emitEvent';
  targetPageId?: string;
  url?: string;
  launchArgs?: string;
  locale?: SupportedLocale;
  eventName?: string;
}

export interface StudioNode {
  id: string;
  kind: StudioNodeKind;
  name: string;
  parentId: string | null;
  children?: string[];
  groupId?: string;
  pageScope?: 'all' | string;
  layout?: StudioNodeLayout;
  style?: StudioNodeStyle;
  props?: Record<string, unknown>;
  instance?: {
    componentId: string;
    variantId?: string;
    propOverrides?: Record<string, unknown>;
    slotOverrides?: Record<string, string[]>;
  };
  widget?: {
    widgetId: string;
    config?: Record<string, unknown>;
  };
  interactions?: StudioInteraction[];
  visibility?: {
    visible: boolean;
    locked?: boolean;
    hiddenOnBreakpoints?: BreakpointId[];
  };
}

export interface StudioPageNodeOverride {
  layout?: Partial<StudioNodeLayout>;
  style?: Partial<StudioNodeStyle>;
  visible?: boolean;
}

export interface StudioPage {
  id: string;
  label: string;
  slug?: string;
  rootNodeId: string;
  isDefault?: boolean;
  icon?: string;
  responsiveOverrides?: Partial<Record<Exclude<BreakpointId, 'default'>, Record<string, StudioPageNodeOverride>>>;
}

export interface StudioNavItem {
  id: string;
  label: string;
  targetType: 'page' | 'url' | 'action';
  pageId?: string;
  url?: string;
  action?: string;
  icon?: string;
  children?: StudioNavItem[];
}

export interface StudioNavMenu {
  id: string;
  name: string;
  orientation?: 'horizontal' | 'vertical';
  items: StudioNavItem[];
}

export interface StudioComponentDef {
  id: string;
  name: string;
  category?: string;
  description?: string;
  rootNodeId: string;
  nodes: Record<string, StudioNode>;
  propsSchema?: Record<string, unknown>;
  variants?: Record<string, unknown>;
  slots?: string[];
}

export interface StudioAssetItem {
  id: string;
  kind: 'image' | 'icon' | 'svg' | 'font';
  name: string;
  mimeType: string;
  bytes: number;
  sha256?: string;
  width?: number;
  height?: number;
  source:
    | { kind: 'cloud'; assetId: string; url: string }
    | { kind: 'local-idb'; blobKey: string }
    | { kind: 'builtin-preset'; path: string }
    | { kind: 'external-https'; url: string }
    | { kind: 'inline-data'; dataUri: string };
}

export interface StudioWidgetManifestRef {
  id: string;
  slug: string;
  name: string;
  version: string;
  sandboxPolicy: 'allow-scripts';
  capabilities: WidgetCapability[];
  bundleRef?: string;
  inlineBundle?: TingWidgetInlineBundle;
  defaultSize?: { w: number; h: number; minW?: number; minH?: number; maxW?: number; maxH?: number };
  configSchema?: Record<string, WidgetConfigFieldSchema>;
}

export interface StudioProjectMetadata {
  id: string;
  name: string;
  description?: string;
  gameId?: string;
  defaultLocale: SupportedLocale;
  supportedLocales?: SupportedLocale[];
  launcherExeName?: string;
  createdAt?: string;
  updatedAt?: string;
  discordRpc?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface StudioProjectV1 {
  schemaVersion: typeof STUDIO_SCHEMA_VERSION;
  metadata: StudioProjectMetadata;
  artboard?: { width: number; height: number };
  tokens: Record<string, unknown>;
  assets: {
    manifestVersion: 1;
    items: Record<string, StudioAssetItem>;
  };
  styles: {
    scopeId?: string;
    globalCss?: string;
    componentCss?: Record<string, string>;
    nodeCss?: Record<string, string>;
    compiledCss?: string;
    compiledHash?: string;
  };
  components: Record<string, StudioComponentDef>;
  widgets: Record<string, StudioWidgetManifestRef>;
  pages: StudioPage[];
  nodes: Record<string, StudioNode>;
  navigation?: {
    menus: Record<string, StudioNavMenu>;
  };
  templateLink?: {
    templateId?: string;
    activeLens?: 'template' | 'freeform' | 'code';
    detached?: boolean;
    [key: string]: unknown;
  };
}

export interface WidgetConfigFieldSchema {
  type: 'string' | 'number' | 'boolean' | 'color' | 'enum';
  label: string;
  default?: unknown;
  options?: string[];
  min?: number;
  max?: number;
}

export interface TingWidgetInlineBundle {
  html?: string;
  css?: string;
  js: string;
}

export interface TingWidgetManifestV1 {
  schemaVersion: typeof WIDGET_SCHEMA_VERSION;
  id: string;
  slug: string;
  name: string;
  version: string;
  description?: string;
  author?: string;
  sandboxPolicy: 'allow-scripts';
  capabilities: WidgetCapability[];
  defaultSize: {
    w: number;
    h: number;
    minW?: number;
    minH?: number;
    maxW?: number;
    maxH?: number;
  };
  configSchema: Record<string, WidgetConfigFieldSchema>;
  events?: Array<{ name: string; description?: string }>;
  files: {
    js: string;
    css?: string;
    html?: string;
  };
}

export const PART_GROUPS = [
  'layout', 'background', 'identity', 'navigation', 'play', 'progress',
  'news', 'patches', 'profiles', 'community', 'settings',
] as const;
export const LAUNCHER_STYLES = ['rpg', 'mmorpg', 'fps', 'minecraft', 'scifi'] as const;
export type PartGroup = (typeof PART_GROUPS)[number];
export type LauncherStyle = (typeof LAUNCHER_STYLES)[number];
export type PartsRecipe = Partial<Record<PartGroup, LauncherStyle>>;

export type StudioOperation =
  | { type: 'buildFromParts'; parts: PartsRecipe }
  | { type: 'addNode'; node: StudioNode; parentId?: string | null; index?: number }
  | {
      type: 'updateNode';
      nodeId: string;
      patch: Partial<
        Pick<
          StudioNode,
          | 'name'
          | 'groupId'
          | 'pageScope'
          | 'layout'
          | 'style'
          | 'props'
          | 'instance'
          | 'widget'
          | 'interactions'
          | 'visibility'
        >
      >;
    }
  | { type: 'moveNode'; nodeId: string; x?: number; y?: number; dx?: number; dy?: number; zIndex?: number }
  | { type: 'resizeNode'; nodeId: string; w?: DimensionValue; h?: DimensionValue; x?: number; y?: number }
  | {
      type: 'reparentNode';
      nodeId: string;
      newParentId: string;
      index?: number;
      oldParentRect?: RectBox;
      newParentRect?: RectBox;
      layoutOverride?: StudioNodeLayout;
      preservePageScope?: boolean;
    }
  | { type: 'reorderChildren'; parentId: string; childIds: string[] }
  | { type: 'deleteNode'; nodeId: string }
  | { type: 'duplicateNodes'; nodeIds: string[]; offsetX?: number; offsetY?: number; idPrefix?: string }
  | { type: 'setNodeStyle'; nodeId: string; style: Partial<StudioNodeStyle>; replace?: boolean }
  | {
      type: 'setNodeProps';
      nodeId: string;
      props: Record<string, unknown>;
      replace?: boolean;
      unsetKeys?: string[];
    }
  | { type: 'setNodeLayout'; nodeId: string; layout: Partial<StudioNodeLayout>; replace?: boolean }
  | { type: 'setNodeInteractions'; nodeId: string; interactions: StudioInteraction[] }
  | { type: 'setNodeVisibility'; nodeId: string; visibility: Partial<NonNullable<StudioNode['visibility']>> }
  | { type: 'setToken'; path: string; value: unknown }
  | { type: 'upsertAsset'; asset: StudioAssetItem }
  | { type: 'deleteAsset'; assetId: string; cascade?: boolean }
  | { type: 'setGlobalCss'; css: string }
  | { type: 'setComponentCss'; componentId: string; css: string }
  | { type: 'setNodeCss'; nodeId: string; css: string }
  | { type: 'upsertComponent'; component: StudioComponentDef }
  | { type: 'deleteComponent'; componentId: string }
  | {
      type: 'instantiateComponent';
      componentId: string;
      parentId: string;
      nodeId?: string;
      name?: string;
      variantId?: string;
      propOverrides?: Record<string, unknown>;
      slotOverrides?: Record<string, string[]>;
      layout?: Partial<StudioNodeLayout>;
      style?: Partial<StudioNodeStyle>;
      index?: number;
    }
  | { type: 'detachInstance'; nodeId: string; idPrefix?: string }
  | { type: 'upsertWidget'; widget: StudioWidgetManifestRef }
  | { type: 'deleteWidget'; widgetId: string }
  | { type: 'upsertPage'; page: StudioPage; rootNode?: StudioNode }
  | { type: 'deletePage'; pageId: string }
  | {
      type: 'setResponsiveOverride';
      pageId: string;
      breakpoint: Exclude<BreakpointId, 'default'>;
      nodeId: string;
      override: StudioPageNodeOverride | null;
    }
  | { type: 'upsertNavMenu'; menu: StudioNavMenu }
  | { type: 'deleteNavMenu'; menuId: string }
  | { type: 'updateMetadata'; patch: Partial<Omit<StudioProjectMetadata, 'id' | 'createdAt' | 'updatedAt'>> }
  | { type: 'applyTemplatePreset'; patch?: Record<string, unknown>; options?: Record<string, unknown>; resetLayout?: boolean }
  | { type: 'setActiveLens'; lens: 'template' | 'freeform' | 'code'; resetDetached?: boolean };

export interface StudioApprovalRequest {
  id: string;
  action: ApprovalGatedAction;
  targetId: string;
  summary: string;
  status: 'pending' | 'approved' | 'rejected' | 'expired' | 'consumed';
  payloadSha256: string;
  reviewUrl?: string;
  expiresAt?: string;
  decidedAt?: string | null;
}

export interface StudioPreviewGrant {
  id: string;
  projectId: string;
  revisionId?: string | null;
  /** Only returned when a grant is created. */
  previewUrl?: string;
  simulatedHostState?: Record<string, unknown>;
  active?: boolean;
  expiresAt: string;
  revokedAt?: string | null;
}

export interface StudioAiSession {
  id: string;
  projectId: string;
  clientName: string;
  goal: string;
  status: 'active' | 'awaiting_approval' | 'completed' | 'cancelled' | 'failed';
  summary?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface StudioValidationResult {
  valid: boolean;
  schemaVersion: typeof STUDIO_SCHEMA_VERSION;
  nodeCount: number;
  pageCount: number;
  diagnostics: StudioDiagnostic[];
}

export interface WidgetValidationResult {
  valid: boolean;
  bundleBytes: number;
  diagnostics: StudioDiagnostic[];
}

const textEncoder = new TextEncoder();
const TARGET_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;
const SLUG_RE = /^[a-z0-9-]{2,48}$/;
const SEMVER_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const CONTROL_CHAR_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
const UNSAFE_LAUNCH_ARGS_RE = /[|&;><`$\r\n\u0000-\u001f\u007f]/;
const RESERVED_EXE_RE = /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i;

const LOCALE_SET = new Set<string>(SUPPORTED_LOCALES);
const SCOPE_SET = new Set<string>(STUDIO_SCOPES);
const NODE_KIND_SET = new Set<string>(STUDIO_NODE_KINDS);
const CONTAINER_KIND_SET = new Set<string>(CONTAINER_NODE_KINDS);
const WIDGET_CAP_SET = new Set<string>(WIDGET_CAPABILITIES);

const FORBIDDEN_WIDGET_JS: ReadonlyArray<readonly [string, RegExp]> = [
  ['WIDGET_FORBIDDEN_EVAL', /\beval\s*\(/],
  ['WIDGET_FORBIDDEN_FUNCTION', /\bnew\s+Function\s*\(/],
  ['WIDGET_FORBIDDEN_FUNCTION_CALL', /(?:^|[^.\w$])Function\s*\(/],
  ['WIDGET_FORBIDDEN_WINDOW_TOP', /\bwindow\s*\.\s*top\b/],
  ['WIDGET_FORBIDDEN_WINDOW_PARENT', /\bwindow\s*\.\s*parent\b/],
  ['WIDGET_FORBIDDEN_NATIVE_BRIDGE', /\b(?:chrome\s*\.\s*webview|webkit\s*\.\s*messageHandlers)\b/],
  ['WIDGET_FORBIDDEN_COOKIE', /\bdocument\s*\.\s*cookie\b/],
  ['WIDGET_FORBIDDEN_DOCUMENT_WRITE', /\bdocument\s*\.\s*write(?:ln)?\s*\(/],
  ['WIDGET_FORBIDDEN_IMPORTSCRIPTS', /\bimportScripts\s*\(/],
  ['WIDGET_FORBIDDEN_FETCH', /(?:^|[^.\w$])fetch\s*\(/],
  ['WIDGET_FORBIDDEN_XHR', /\bXMLHttpRequest\b/],
  ['WIDGET_FORBIDDEN_WEBSOCKET', /\bnew\s+WebSocket\s*\(/],
];

export function utf8ByteLength(input: string): number {
  return textEncoder.encode(input).byteLength;
}

export function isValidStudioScope(value: string): value is StudioScope {
  return SCOPE_SET.has(value);
}

export function isSupportedLocale(value: string): value is SupportedLocale {
  return LOCALE_SET.has(value);
}

export function isSafeHttpsUrl(value: unknown, maxLen = 2048): value is string {
  if (typeof value !== 'string' || value.length === 0 || value.length > maxLen || CONTROL_CHAR_RE.test(value)) {
    return false;
  }
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' && parsed.hostname.length > 0 && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

export function isSafeLaunchArgs(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 256 && !UNSAFE_LAUNCH_ARGS_RE.test(value);
}

/**
 * Lightweight zero-dependency offline validator for canonical `ting.studio-project.v1` documents.
 */
export function validateStudioProjectOffline(input: unknown): StudioValidationResult {
  const diagnostics: StudioDiagnostic[] = [];
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return {
      valid: false,
      schemaVersion: STUDIO_SCHEMA_VERSION,
      nodeCount: 0,
      pageCount: 0,
      diagnostics: [{ code: 'INVALID_DOCUMENT', severity: 'error', path: '$', message: 'Project must be an object.' }],
    };
  }

  const doc = input as Record<string, unknown>;
  if (doc.schemaVersion !== STUDIO_SCHEMA_VERSION) {
    diagnostics.push({
      code: 'INVALID_SCHEMA_VERSION',
      severity: 'error',
      path: '$.schemaVersion',
      message: `schemaVersion must be "${STUDIO_SCHEMA_VERSION}".`,
    });
  }

  const serializedBytes = utf8ByteLength(JSON.stringify(doc));
  if (serializedBytes > STUDIO_LIMITS.maxProjectJsonBytes) {
    diagnostics.push({
      code: 'PROJECT_TOO_LARGE',
      severity: 'error',
      path: '$',
      message: `Serialized project (${serializedBytes} bytes) exceeds 4 MiB limit.`,
    });
  }

  const meta = doc.metadata as Record<string, unknown> | undefined;
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) {
    diagnostics.push({ code: 'MISSING_METADATA', severity: 'error', path: '$.metadata', message: 'metadata is required.' });
  } else {
    if (typeof meta.id !== 'string' || !TARGET_ID_RE.test(meta.id)) {
      diagnostics.push({ code: 'INVALID_ID', severity: 'error', path: '$.metadata.id', message: 'Invalid metadata.id.' });
    }
    if (typeof meta.name !== 'string' || meta.name.trim().length < 1 || meta.name.length > 80) {
      diagnostics.push({ code: 'INVALID_NAME', severity: 'error', path: '$.metadata.name', message: 'metadata.name must be 1..80 chars.' });
    }
    if (typeof meta.defaultLocale !== 'string' || !LOCALE_SET.has(meta.defaultLocale)) {
      diagnostics.push({ code: 'INVALID_LOCALE', severity: 'error', path: '$.metadata.defaultLocale', message: 'defaultLocale must be one of the 10 supported locales.' });
    }
    if (typeof meta.launcherExeName === 'string' && meta.launcherExeName.trim().length > 0) {
      const stem = meta.launcherExeName.trim().replace(/\.(exe|appimage|dmg)$/i, '');
      if (RESERVED_EXE_RE.test(stem) || /[\\/]/.test(stem) || stem.includes('..')) {
        diagnostics.push({ code: 'INVALID_EXE_NAME', severity: 'error', path: '$.metadata.launcherExeName', message: 'Forbidden launcherExeName.' });
      }
    }
  }

  const pageIds = new Set<string>();
  const pages = Array.isArray(doc.pages) ? doc.pages : null;
  if (!pages || pages.length < 1 || pages.length > STUDIO_LIMITS.maxPages) {
    diagnostics.push({ code: 'INVALID_PAGES', severity: 'error', path: '$.pages', message: `pages must contain 1..${STUDIO_LIMITS.maxPages} entries.` });
  } else {
    for (let i = 0; i < pages.length; i += 1) {
      const pg = pages[i] as Record<string, unknown> | undefined;
      if (!pg || typeof pg !== 'object' || typeof pg.id !== 'string' || !TARGET_ID_RE.test(pg.id) || pageIds.has(pg.id)) {
        diagnostics.push({ code: 'INVALID_PAGE', severity: 'error', path: `$.pages[${i}]`, message: 'Page requires a unique valid id.' });
      } else {
        pageIds.add(pg.id);
      }
    }
  }

  const nodes = doc.nodes && typeof doc.nodes === 'object' && !Array.isArray(doc.nodes)
    ? (doc.nodes as Record<string, Record<string, unknown>>)
    : null;
  if (!nodes) {
    diagnostics.push({ code: 'MISSING_NODES', severity: 'error', path: '$.nodes', message: 'nodes map is required.' });
  } else {
    const entries = Object.entries(nodes);
    if (entries.length > STUDIO_LIMITS.maxNodes) {
      diagnostics.push({ code: 'MAX_NODES_EXCEEDED', severity: 'error', path: '$.nodes', message: `nodes exceeds max ${STUDIO_LIMITS.maxNodes}.` });
    }
    for (const [id, node] of entries) {
      if (!node || typeof node !== 'object') continue;
      if (typeof node.kind !== 'string' || !NODE_KIND_SET.has(node.kind)) {
        diagnostics.push({ code: 'INVALID_NODE_KIND', severity: 'error', path: `$.nodes.${id}.kind`, nodeId: id, message: `Unknown node kind "${String(node.kind)}".` });
      }
      if (Array.isArray(node.children) && node.children.length > 0 && !CONTAINER_KIND_SET.has(String(node.kind))) {
        diagnostics.push({ code: 'NON_CONTAINER_PARENT', severity: 'error', path: `$.nodes.${id}.children`, nodeId: id, message: 'Non-container node cannot have children.' });
      }
      const props = node.props as Record<string, unknown> | undefined;
      if (props && typeof props === 'object') {
        if (typeof props.url === 'string' && props.url !== '' && !isSafeHttpsUrl(props.url)) {
          diagnostics.push({ code: 'UNSAFE_URL', severity: 'error', path: `$.nodes.${id}.props.url`, nodeId: id, message: 'URL must be clean https://.' });
        }
        if (typeof props.launchArgs === 'string' && !isSafeLaunchArgs(props.launchArgs)) {
          diagnostics.push({ code: 'UNSAFE_LAUNCH_ARGS', severity: 'error', path: `$.nodes.${id}.props.launchArgs`, nodeId: id, message: 'Unsafe launchArgs.' });
        }
      }
      const seen = new Set<string>([id]);
      let cur = typeof node.parentId === 'string' ? node.parentId : null;
      let depth = 0;
      while (cur !== null) {
        if (seen.has(cur)) {
          diagnostics.push({ code: 'NODE_TREE_CYCLE', severity: 'error', path: `$.nodes.${id}.parentId`, nodeId: id, message: 'Circular parent reference.' });
          break;
        }
        seen.add(cur);
        depth += 1;
        if (depth > STUDIO_LIMITS.maxNestingDepth) {
          diagnostics.push({ code: 'MAX_NESTING_DEPTH_EXCEEDED', severity: 'error', path: `$.nodes.${id}`, nodeId: id, message: `Max nesting depth ${STUDIO_LIMITS.maxNestingDepth} exceeded.` });
          break;
        }
        const parent = nodes[cur];
        cur = parent && typeof parent.parentId === 'string' ? parent.parentId : null;
      }
    }
  }

  return {
    valid: diagnostics.every((d) => d.severity !== 'error'),
    schemaVersion: STUDIO_SCHEMA_VERSION,
    nodeCount: nodes ? Object.keys(nodes).length : 0,
    pageCount: pageIds.size,
    diagnostics,
  };
}

/**
 * Lightweight zero-dependency offline validator for `ting.widget.v1` manifests & inline bundles.
 */
export function validateWidgetManifestOffline(
  manifest: unknown,
  inlineBundle?: TingWidgetInlineBundle,
): WidgetValidationResult {
  const diagnostics: StudioDiagnostic[] = [];
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    return {
      valid: false,
      bundleBytes: 0,
      diagnostics: [{ code: 'WIDGET_INVALID_MANIFEST', severity: 'error', field: '$', message: 'Manifest must be an object.' }],
    };
  }
  const m = manifest as Record<string, unknown>;
  if (m.schemaVersion !== WIDGET_SCHEMA_VERSION) {
    diagnostics.push({ code: 'WIDGET_INVALID_SCHEMA_VERSION', severity: 'error', field: 'schemaVersion', message: `schemaVersion must be "${WIDGET_SCHEMA_VERSION}".` });
  }
  if (typeof m.id !== 'string' || !TARGET_ID_RE.test(m.id)) {
    diagnostics.push({ code: 'WIDGET_INVALID_ID', severity: 'error', field: 'id', message: 'Invalid widget id.' });
  }
  if (typeof m.slug !== 'string' || !SLUG_RE.test(m.slug)) {
    diagnostics.push({ code: 'WIDGET_INVALID_SLUG', severity: 'error', field: 'slug', message: 'Invalid widget slug.' });
  }
  if (typeof m.version !== 'string' || !SEMVER_RE.test(m.version)) {
    diagnostics.push({ code: 'WIDGET_INVALID_VERSION', severity: 'error', field: 'version', message: 'Widget version must be semver.' });
  }
  if (m.sandboxPolicy !== 'allow-scripts') {
    diagnostics.push({ code: 'WIDGET_INVALID_SANDBOX', severity: 'error', field: 'sandboxPolicy', message: 'sandboxPolicy must be strictly "allow-scripts".' });
  }
  if (!Array.isArray(m.capabilities) || !m.capabilities.every((c) => typeof c === 'string' && WIDGET_CAP_SET.has(c))) {
    diagnostics.push({ code: 'WIDGET_UNKNOWN_CAPABILITY', severity: 'error', field: 'capabilities', message: 'Unknown widget capability declared.' });
  }

  let bundleBytes = 0;
  if (inlineBundle && typeof inlineBundle === 'object') {
    const js = typeof inlineBundle.js === 'string' ? inlineBundle.js : '';
    const html = typeof inlineBundle.html === 'string' ? inlineBundle.html : '';
    const css = typeof inlineBundle.css === 'string' ? inlineBundle.css : '';
    bundleBytes = utf8ByteLength(js) + utf8ByteLength(html) + utf8ByteLength(css);
    if (bundleBytes > STUDIO_LIMITS.maxWidgetBundleBytes) {
      diagnostics.push({ code: 'WIDGET_BUNDLE_TOO_LARGE', severity: 'error', field: 'inlineBundle', message: 'Widget bundle exceeds 128 KiB.' });
    }
    for (const [code, re] of FORBIDDEN_WIDGET_JS) {
      if (re.test(js)) {
        diagnostics.push({ code, severity: 'error', field: 'inlineBundle.js', message: `Forbidden widget API matched (${code}).` });
      }
    }
    if (/<script\b|<iframe\b|<(?:object|embed|base)\b|\bon[a-z]+\s*=/i.test(html)) {
      diagnostics.push({ code: 'WIDGET_FORBIDDEN_HTML', severity: 'error', field: 'inlineBundle.html', message: 'Forbidden HTML tag or inline event handler.' });
    }
  }

  return {
    valid: diagnostics.every((d) => d.severity !== 'error'),
    bundleBytes,
    diagnostics,
  };
}
