import { OperationBatchBuilder } from './batch-builder.ts';
import {
  encodePathSegment,
  type TingStudioTransport,
} from './client.ts';
import type {
  ApprovalGatedAction,
  LauncherStyle,
  StudioAiSession,
  StudioApprovalRequest,
  StudioComponentDef,
  StudioDiagnostic,
  StudioOperation,
  StudioPreviewGrant,
  StudioProjectV1,
  SupportedLocale,
  SupportedPlatform,
  TingWidgetInlineBundle,
  TingWidgetManifestV1,
} from './schemas.ts';

export interface PaginationParams {
  before?: string;
  limit?: number;
}

export interface ProjectGetParams {
  view?: 'summary' | 'full' | 'page';
  pageId?: string;
}

export interface ProjectGetResult {
  id: string;
  name: string;
  view: 'summary' | 'full' | 'page';
  /** The full document is only included with view=full. */
  project?: StudioProjectV1;
  currentRevision: number;
  currentRevisionId: string | null;
  etag: string;
  /** Backward-compatible aliases for the canonical GET response fields. */
  revisionNumber?: number;
  revisionId?: string | null;
  [key: string]: unknown;
}

export interface ApplyOperationsInput {
  operations: StudioOperation[] | OperationBatchBuilder;
  baseRevision?: number;
  ifMatch?: string | number;
  idempotencyKey?: string;
  sessionId?: string;
  summary?: string;
  dryRun?: boolean;
}

export interface ApplyOperationsResult {
  revisionId?: string;
  revisionNumber?: number;
  etag?: string;
  dryRun?: boolean;
  diagnostics?: StudioDiagnostic[];
  diff?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface ApprovalCallOptions {
  approvalId?: string;
  sessionId?: string;
  throwOnApprovalRequired?: boolean;
}

export interface UploadAssetInput {
  file: Blob | Uint8Array;
  filename: string;
  mimeType?: string;
  kind?: 'image' | 'icon' | 'svg' | 'font' | 'logo' | 'background';
}

export interface ExportPackageInput {
  format: 'tingstudio' | 'tingdesign' | 'json';
  revisionId?: string;
  delivery?: 'inline' | 'url';
}

export interface ImportPayloadInput {
  kind: 'package' | 'json' | 'css' | 'tokens';
  projectId?: string;
  name?: string;
  packageBase64?: string;
  payload?: unknown;
  cssText?: string;
  cssMode?: 'append' | 'replace';
}

export function createStudioNamespaces(transport: TingStudioTransport) {
  const projects = {
    async list(params?: PaginationParams) {
      const res = await transport.request<Record<string, unknown>>({
        method: 'GET',
        path: '/api/v1/studio/projects',
        query: params ? { before: params.before, limit: params.limit } : undefined,
      });
      return res.data;
    },

    async create(input: {
      name: string;
      template?: LauncherStyle | 'blank' | 'cinematic' | 'community' | 'library';
      defaultLocale?: SupportedLocale;
    }) {
      const res = await transport.request<Record<string, unknown>>({
        method: 'POST',
        path: '/api/v1/studio/projects',
        body: input,
      });
      return res.data;
    },

    async get(projectId: string, params?: ProjectGetParams): Promise<ProjectGetResult> {
      const id = encodePathSegment(projectId, 'projectId');
      const res = await transport.request<ProjectGetResult>({
        method: 'GET',
        path: `/api/v1/studio/projects/${id}`,
        query: params ? { view: params.view, pageId: params.pageId } : undefined,
      });
      const revision = res.data.currentRevision ?? res.data.revisionNumber;
      if (!Number.isSafeInteger(revision) || revision < 0) {
        throw new Error('The project response is missing its current revision.');
      }
      return {
        ...res.data,
        currentRevision: revision,
        currentRevisionId: res.data.currentRevisionId ?? res.data.revisionId ?? null,
        revisionNumber: revision,
        revisionId: res.data.currentRevisionId ?? res.data.revisionId ?? null,
        ...(res.etag && !res.data.etag ? { etag: res.etag } : {}),
      };
    },

    async update(
      projectId: string,
      patch: { name?: string; slug?: string; publicPageEnabled?: boolean } & ApprovalCallOptions,
    ) {
      const id = encodePathSegment(projectId, 'projectId');
      const { throwOnApprovalRequired, ...body } = patch;
      const res = await transport.request<Record<string, unknown>>({
        method: 'PATCH',
        path: `/api/v1/studio/projects/${id}`,
        body,
        throwOnApprovalRequired,
      });
      return res.data;
    },

    async delete(projectId: string, options?: ApprovalCallOptions) {
      const id = encodePathSegment(projectId, 'projectId');
      const res = await transport.request<Record<string, unknown>>({
        method: 'DELETE',
        path: `/api/v1/studio/projects/${id}`,
        query: { approvalId: options?.approvalId, sessionId: options?.sessionId },
        throwOnApprovalRequired: options?.throwOnApprovalRequired,
      });
      return res.data;
    },

    async validate(projectId: string, input?: { project?: StudioProjectV1 }) {
      const id = encodePathSegment(projectId, 'projectId');
      const res = await transport.request<Record<string, unknown>>({
        method: 'POST',
        path: `/api/v1/studio/projects/${id}/validate`,
        body: input ?? {},
      });
      return res.data;
    },
  };

  const revisions = {
    async list(projectId: string, params?: { limit?: number }) {
      const id = encodePathSegment(projectId, 'projectId');
      const res = await transport.request<Record<string, unknown>>({
        method: 'GET',
        path: `/api/v1/studio/projects/${id}/revisions`,
        query: params ? { limit: params.limit } : undefined,
      });
      return res.data;
    },

    async get(projectId: string, revisionId: string) {
      const pid = encodePathSegment(projectId, 'projectId');
      const rid = encodePathSegment(revisionId, 'revisionId');
      const res = await transport.request<Record<string, unknown>>({
        method: 'GET',
        path: `/api/v1/studio/projects/${pid}/revisions/${rid}`,
      });
      return res.data;
    },

    async restore(projectId: string, revisionId: string, options?: { summary?: string }) {
      const pid = encodePathSegment(projectId, 'projectId');
      const rid = encodePathSegment(revisionId, 'revisionId');
      const res = await transport.request<Record<string, unknown>>({
        method: 'POST',
        path: `/api/v1/studio/projects/${pid}/revisions/${rid}/restore`,
        body: options?.summary ? { summary: options.summary } : {},
      });
      return res.data;
    },

    async activate(projectId: string, revisionId: string, options?: ApprovalCallOptions) {
      const pid = encodePathSegment(projectId, 'projectId');
      const rid = encodePathSegment(revisionId, 'revisionId');
      const res = await transport.request<Record<string, unknown>>({
        method: 'POST',
        path: `/api/v1/studio/projects/${pid}/revisions/${rid}/activate`,
        body: {
          ...(options?.approvalId ? { approvalId: options.approvalId } : {}),
          ...(options?.sessionId ? { sessionId: options.sessionId } : {}),
        },
        throwOnApprovalRequired: options?.throwOnApprovalRequired,
      });
      return res.data;
    },
  };

  const operations = {
    async list(projectId: string, params?: { limit?: number; sessionId?: string }) {
      const pid = encodePathSegment(projectId, 'projectId');
      const res = await transport.request<Record<string, unknown>>({
        method: 'GET',
        path: `/api/v1/studio/projects/${pid}/operations`,
        query: params
          ? { sessionId: params.sessionId, limit: params.limit }
          : undefined,
      });
      return res.data;
    },

    async apply(projectId: string, input: ApplyOperationsInput): Promise<ApplyOperationsResult> {
      const pid = encodePathSegment(projectId, 'projectId');
      const ops =
        input.operations instanceof OperationBatchBuilder
          ? input.operations.build()
          : input.operations;
      const res = await transport.request<ApplyOperationsResult>({
        method: 'POST',
        path: `/api/v1/studio/projects/${pid}/operations`,
        ifMatch: input.ifMatch ?? input.baseRevision,
        idempotencyKey: input.idempotencyKey,
        body: {
          ...(input.baseRevision !== undefined ? { baseRevision: input.baseRevision } : {}),
          ...(input.idempotencyKey ? { idempotencyKey: input.idempotencyKey } : {}),
          ...(input.sessionId ? { sessionId: input.sessionId } : {}),
          ...(input.summary ? { summary: input.summary } : {}),
          ...(input.dryRun === true ? { dryRun: true } : {}),
          operations: ops,
        },
      });
      return {
        ...res.data,
        ...(res.etag && !res.data.etag ? { etag: res.etag } : {}),
      };
    },
  };

  const components = {
    async list(params?: { scope?: 'builtin' | 'workspace' | 'all' }) {
      const res = await transport.request<Record<string, unknown>>({
        method: 'GET',
        path: '/api/v1/studio/components',
        query: params?.scope ? { scope: params.scope } : undefined,
      });
      return res.data;
    },

    async create(input: {
      name: string;
      category?: string;
      slug?: string;
      definition: StudioComponentDef | Record<string, unknown>;

    }) {
      const res = await transport.request<Record<string, unknown>>({
        method: 'POST',
        path: '/api/v1/studio/components',
        body: input,
      });
      return res.data;
    },

    async get(componentId: string) {
      const cid = encodePathSegment(componentId, 'componentId');
      const res = await transport.request<Record<string, unknown>>({
        method: 'GET',
        path: `/api/v1/studio/components/${cid}`,
      });
      return res.data;
    },

    async update(
      componentId: string,
      patch: {
        name?: string;
        category?: string;
        definition?: StudioComponentDef | Record<string, unknown>;

      },
    ) {
      const cid = encodePathSegment(componentId, 'componentId');
      const res = await transport.request<Record<string, unknown>>({
        method: 'PATCH',
        path: `/api/v1/studio/components/${cid}`,
        body: patch,
      });
      return res.data;
    },

    async delete(componentId: string, options?: { detachInstances?: boolean }) {
      const cid = encodePathSegment(componentId, 'componentId');
      const res = await transport.request<Record<string, unknown>>({
        method: 'DELETE',
        path: `/api/v1/studio/components/${cid}`,
        query:
          options?.detachInstances !== undefined
            ? { detachInstances: String(options.detachInstances) }
            : undefined,
      });
      return res.data;
    },
  };

  const widgets = {
    async list(params?: { scope?: 'official' | 'community' | 'workspace' | 'all' }) {
      const res = await transport.request<Record<string, unknown>>({
        method: 'GET',
        path: '/api/v1/studio/widgets',
        query: params?.scope ? { scope: params.scope } : undefined,
      });
      return res.data;
    },

    async create(input: { manifest: TingWidgetManifestV1 | Record<string, unknown>; inlineBundle: TingWidgetInlineBundle }) {
      const res = await transport.request<Record<string, unknown>>({
        method: 'POST',
        path: '/api/v1/studio/widgets',
        body: input,
      });
      return res.data;
    },

    async get(widgetId: string) {
      const wid = encodePathSegment(widgetId, 'widgetId');
      const res = await transport.request<Record<string, unknown>>({
        method: 'GET',
        path: `/api/v1/studio/widgets/${wid}`,
      });
      return res.data;
    },

    async update(
      widgetId: string,
      patch: { manifest?: TingWidgetManifestV1 | Record<string, unknown>; inlineBundle?: TingWidgetInlineBundle },
    ) {
      const wid = encodePathSegment(widgetId, 'widgetId');
      const res = await transport.request<Record<string, unknown>>({
        method: 'PATCH',
        path: `/api/v1/studio/widgets/${wid}`,
        body: patch,
      });
      return res.data;
    },

    async delete(widgetId: string) {
      const wid = encodePathSegment(widgetId, 'widgetId');
      const res = await transport.request<Record<string, unknown>>({
        method: 'DELETE',
        path: `/api/v1/studio/widgets/${wid}`,
      });
      return res.data;
    },

    async validate(
      widgetId: string,
      input?: { manifest?: TingWidgetManifestV1 | Record<string, unknown>; inlineBundle?: TingWidgetInlineBundle },
    ) {
      const wid = encodePathSegment(widgetId, 'widgetId');
      const res = await transport.request<Record<string, unknown>>({
        method: 'POST',
        path: `/api/v1/studio/widgets/${wid}/validate`,
        body: input ?? {},
      });
      return res.data;
    },

    async publish(widgetId: string, options?: ApprovalCallOptions) {
      const wid = encodePathSegment(widgetId, 'widgetId');
      const res = await transport.request<Record<string, unknown>>({
        method: 'POST',
        path: `/api/v1/studio/widgets/${wid}/publish`,
        body: {
          ...(options?.approvalId ? { approvalId: options.approvalId } : {}),
          ...(options?.sessionId ? { sessionId: options.sessionId } : {}),
        },
        throwOnApprovalRequired: options?.throwOnApprovalRequired,
      });
      return res.data;
    },
  };

  const assets = {
    async list(projectId: string) {
      const pid = encodePathSegment(projectId, 'projectId');
      const res = await transport.request<Record<string, unknown>>({
        method: 'GET',
        path: `/api/v1/studio/projects/${pid}/assets`,
      });
      return res.data;
    },

    async upload(projectId: string, input: UploadAssetInput) {
      const pid = encodePathSegment(projectId, 'projectId');
      const form = new FormData();
      let blob: Blob;
      if (input.file instanceof Blob) {
        blob = input.file;
      } else {
        const copy = new Uint8Array(input.file.byteLength);
        copy.set(input.file);
        blob = new Blob([copy.buffer], { type: input.mimeType ?? 'application/octet-stream' });
      }
      form.append('file', blob, input.filename);
      if (input.kind) form.append('kind', input.kind);
      const res = await transport.request<Record<string, unknown>>({
        method: 'POST',
        path: `/api/v1/studio/projects/${pid}/assets`,
        formData: form,
      });
      return res.data;
    },

    async delete(projectId: string, assetId: string) {
      const pid = encodePathSegment(projectId, 'projectId');
      const aid = encodePathSegment(assetId, 'assetId');
      const res = await transport.request<Record<string, unknown>>({
        method: 'DELETE',
        path: `/api/v1/studio/projects/${pid}/assets/${aid}`,
      });
      return res.data;
    },
  };

  const css = {
    async compile(input: {
      scopeId?: string;
      globalCss: string;
      componentCss?: Record<string, string>;
      nodeCss?: Record<string, string>;
    }) {
      const res = await transport.request<Record<string, unknown>>({
        method: 'POST',
        path: '/api/v1/studio/css/compile',
        body: input,
      });
      return res.data;
    },

    /** Validate the saved project. Use css.compile to check unsaved CSS. */
    async validate(projectId: string) {
      const pid = encodePathSegment(projectId, 'projectId');
      const res = await transport.request<Record<string, unknown>>({
        method: 'POST',
        path: `/api/v1/studio/projects/${pid}/css/validate`,
      });
      return res.data;
    },
  };

  const templates = {
    async list(params?: { scope?: 'official' | 'community' | 'workspace' | 'all'; category?: string }) {
      const res = await transport.request<Record<string, unknown>>({
        method: 'GET',
        path: '/api/v1/studio/templates',
        query: params ? { scope: params.scope, category: params.category } : undefined,
      });
      return res.data;
    },

    async create(
      input: {
        name: string;
        category?: 'rpg' | 'mmorpg' | 'fps' | 'sandbox' | 'scifi' | 'custom';
        authorLabel?: string;
        project: StudioProjectV1;
        isPublic?: boolean;
      } & ApprovalCallOptions,
    ) {
      const { throwOnApprovalRequired, ...body } = input;
      const res = await transport.request<Record<string, unknown>>({
        method: 'POST',
        path: '/api/v1/studio/templates',
        body,
        throwOnApprovalRequired,
      });
      return res.data;
    },

    async get(templateId: string) {
      const tid = encodePathSegment(templateId, 'templateId');
      const res = await transport.request<Record<string, unknown>>({
        method: 'GET',
        path: `/api/v1/studio/templates/${tid}`,
      });
      return res.data;
    },

    async delete(templateId: string) {
      const tid = encodePathSegment(templateId, 'templateId');
      const res = await transport.request<Record<string, unknown>>({
        method: 'DELETE',
        path: `/api/v1/studio/templates/${tid}`,
      });
      return res.data;
    },

    async apply(
      templateId: string,
      input: { projectId: string; baseRevision?: number; preserveContent?: boolean },
    ) {
      const tid = encodePathSegment(templateId, 'templateId');
      const res = await transport.request<Record<string, unknown>>({
        method: 'POST',
        path: `/api/v1/studio/templates/${tid}/apply`,
        body: input,
      });
      return res.data;
    },
  };

  const packages = {
    async export(projectId: string, input: ExportPackageInput): Promise<ArrayBuffer | Record<string, unknown>> {
      const pid = encodePathSegment(projectId, 'projectId');
      const isZip = input.format === 'tingstudio' || input.format === 'tingdesign';
      const res = await transport.request<ArrayBuffer | Record<string, unknown>>({
        method: 'POST',
        path: `/api/v1/studio/projects/${pid}/export`,
        body: input,
        expectBinary: isZip && input.delivery !== 'url',
      });
      return res.data;
    },

    async inspectImport(input: Omit<ImportPayloadInput, 'projectId' | 'name' | 'cssMode'>) {
      const res = await transport.request<Record<string, unknown>>({
        method: 'POST',
        path: '/api/v1/studio/import/inspect',
        body: input,
      });
      return res.data;
    },

    async import(input: ImportPayloadInput) {
      const res = await transport.request<Record<string, unknown>>({
        method: 'POST',
        path: '/api/v1/studio/import',
        body: input,
      });
      return res.data;
    },
  };

  const previews = {
    async create(
      projectId: string,
      input?: {
        revisionId?: string;
        ttlMinutes?: number;
        locale?: SupportedLocale;
        simulatedState?: 'ready' | 'downloading' | 'maintenance';
        simulatedHostState?: Record<string, unknown>;
      },
    ) {
      const pid = encodePathSegment(projectId, 'projectId');
      const { locale, simulatedState, simulatedHostState, ...grant } = input ?? {};
      const res = await transport.request<StudioPreviewGrant & { previewUrl: string } & Record<string, unknown>>({
        method: 'POST',
        path: `/api/v1/studio/projects/${pid}/preview`,
        body: {
          ...grant,
          simulatedHostState: { ...(simulatedState ? { state: simulatedState } : {}), ...simulatedHostState },
        },
      });
      if (locale && res.data.previewUrl) {
        res.data.previewUrl += (res.data.previewUrl.includes('?') ? '&' : '?') + 'locale=' + encodeURIComponent(locale);
      }
      return res.data;
    },

    async get(projectId: string, previewId: string) {
      const pid = encodePathSegment(projectId, 'projectId');
      const prev = encodePathSegment(previewId, 'previewId');
      const res = await transport.request<StudioPreviewGrant & Record<string, unknown>>({
        method: 'GET',
        path: `/api/v1/studio/projects/${pid}/preview/${prev}`,
      });
      return res.data;
    },

    async revoke(projectId: string, previewId: string) {
      const pid = encodePathSegment(projectId, 'projectId');
      const prev = encodePathSegment(previewId, 'previewId');
      const res = await transport.request<Record<string, unknown>>({
        method: 'DELETE',
        path: `/api/v1/studio/projects/${pid}/preview/${prev}`,
      });
      return res.data;
    },

    async diagnostics(projectId: string, previewId: string) {
      const pid = encodePathSegment(projectId, 'projectId');
      const prev = encodePathSegment(previewId, 'previewId');
      const res = await transport.request<Record<string, unknown>>({
        method: 'GET',
        path: `/api/v1/studio/projects/${pid}/preview/${prev}/diagnostics`,
      });
      return res.data;
    },
  };

  const sessions = {
    async start(
      projectId: string,
      input: { clientName: string; goal: string; modelHint?: string },
    ): Promise<StudioAiSession & Record<string, unknown>> {
      const pid = encodePathSegment(projectId, 'projectId');
      const res = await transport.request<StudioAiSession & Record<string, unknown>>({
        method: 'POST',
        path: `/api/v1/studio/projects/${pid}/ai-sessions`,
        body: input,
      });
      return res.data;
    },

    async get(projectId: string, sessionId: string) {
      const pid = encodePathSegment(projectId, 'projectId');
      const sid = encodePathSegment(sessionId, 'sessionId');
      const res = await transport.request<StudioAiSession & Record<string, unknown>>({
        method: 'GET',
        path: `/api/v1/studio/projects/${pid}/ai-sessions/${sid}`,
      });
      return res.data;
    },

    async update(
      projectId: string,
      sessionId: string,
      patch: { status?: StudioAiSession['status']; summary?: string },
    ) {
      const pid = encodePathSegment(projectId, 'projectId');
      const sid = encodePathSegment(sessionId, 'sessionId');
      const res = await transport.request<Pick<StudioAiSession, 'id' | 'status' | 'summary' | 'updatedAt'> & Record<string, unknown>>({
        method: 'PATCH',
        path: `/api/v1/studio/projects/${pid}/ai-sessions/${sid}`,
        body: patch,
      });
      return res.data;
    },

    async listApprovals(projectId: string, sessionId: string) {
      const pid = encodePathSegment(projectId, 'projectId');
      const sid = encodePathSegment(sessionId, 'sessionId');
      const res = await transport.request<Record<string, unknown>>({
        method: 'GET',
        path: `/api/v1/studio/projects/${pid}/ai-sessions/${sid}/approvals`,
      });
      return res.data;
    },

    async requestApproval(
      projectId: string,
      sessionId: string,
      input: {
        action: ApprovalGatedAction;
        targetId: string;
        summary: string;
        payload?: Record<string, unknown>;
      },
    ) {
      const pid = encodePathSegment(projectId, 'projectId');
      const sid = encodePathSegment(sessionId, 'sessionId');
      const res = await transport.request<{ ok: true; approval: StudioApprovalRequest }>({
        method: 'POST',
        path: `/api/v1/studio/projects/${pid}/ai-sessions/${sid}/approvals`,
        body: input,
      });
      return res.data;
    },

    async getApproval(projectId: string, sessionId: string, approvalId: string) {
      const pid = encodePathSegment(projectId, 'projectId');
      const sid = encodePathSegment(sessionId, 'sessionId');
      const aid = encodePathSegment(approvalId, 'approvalId');
      const res = await transport.request<{ ok: true; approval: StudioApprovalRequest }>({
        method: 'GET',
        path: `/api/v1/studio/projects/${pid}/ai-sessions/${sid}/approvals/${aid}`,
      });
      return res.data;
    },
  };

  const releases = {
    /** Check the current project and its release channels. */
    async preflight(projectId: string) {
      const pid = encodePathSegment(projectId, 'projectId');
      const res = await transport.request<Record<string, unknown>>({
        method: 'POST',
        path: `/api/v1/studio/projects/${pid}/releases/preflight`,
      });
      return res.data;
    },

    async history(projectId: string) {
      const pid = encodePathSegment(projectId, 'projectId');
      const res = await transport.request<Record<string, unknown>>({
        method: 'GET',
        path: `/api/v1/studio/projects/${pid}/releases/history`,
      });
      return res.data;
    },

    async promote(
      projectId: string,
      input: { releaseId: string; platform?: SupportedPlatform } & ApprovalCallOptions,
    ) {
      const pid = encodePathSegment(projectId, 'projectId');
      const { throwOnApprovalRequired, ...body } = input;
      const res = await transport.request<Record<string, unknown>>({
        method: 'POST',
        path: `/api/v1/studio/projects/${pid}/releases/promote`,
        body,
        throwOnApprovalRequired,
      });
      return res.data;
    },

    async rollback(
      projectId: string,
      input: { releaseId: string; channel: 'test' | 'stable'; platform?: SupportedPlatform } & ApprovalCallOptions,
    ) {
      const pid = encodePathSegment(projectId, 'projectId');
      const { throwOnApprovalRequired, ...body } = input;
      const res = await transport.request<Record<string, unknown>>({
        method: 'POST',
        path: `/api/v1/studio/projects/${pid}/releases/rollback`,
        body,
        throwOnApprovalRequired,
      });
      return res.data;
    },
  };

  return {
    projects,
    revisions,
    operations,
    components,
    widgets,
    assets,
    css,
    templates,
    packages,
    previews,
    sessions,
    releases,
  };
}

export type TingStudioNamespaces = ReturnType<typeof createStudioNamespaces>;
