import { compactJson } from './client.mjs';
import { filterOpenApiSpec } from './openapi-filter.mjs';
import { OFFLINE_INDEX } from './generated/openapi-index.mjs';
import { getSceneSchemaResource } from './generated/legacy-scene-v2.mjs';
import {
  BRIDGE_V1_SPEC,
  COMPONENTS_CATALOG,
  CSS_REFERENCE_SPEC,
  IMPORT_EXPORT_V1_SPEC,
  STUDIO_CAPABILITIES_SPEC,
  STUDIO_PROJECT_V1_JSON_SCHEMA,
  WIDGET_SDK_V1_SPEC,
  WIDGET_SECURITY_V1_SPEC,
} from './generated/studio-contracts.mjs';

export { BRIDGE_V1_SPEC };

export const TING_RESOURCES = [
  {
    uri: 'ting://studio/capabilities',
    name: 'Ting Studio Server Capabilities',
    description:
      'Server version, 10 locales, platforms, free vs paid matrix, active caller scopes, approval-gated actions, and limits.',
    mimeType: 'application/json',
    async read(_client, context = {}) {
      return compactJson({
        ...STUDIO_CAPABILITIES_SPEC,
        ...(Array.isArray(context.activeScopes) ? { activeScopes: context.activeScopes } : {}),
        ...(context.authMode ? { authMode: context.authMode } : {}),
      });
    },
  },
  {
    uri: 'ting://studio-project/schema/v1',
    name: 'Ting Studio Project v1 JSON Schema',
    description:
      'Authoritative Draft 2020-12 JSON Schema for ting.studio-project.v1, structured operations, and hard limits.',
    mimeType: 'application/json',
    async read() {
      return compactJson(STUDIO_PROJECT_V1_JSON_SCHEMA);
    },
  },
  {
    uri: 'ting://components/catalog',
    name: 'Ting Studio Components Catalog',
    description:
      'Built-in Ting Studio node kinds and reusable starter components with propsSchema, variants, and slots.',
    mimeType: 'application/json',
    async read() {
      return compactJson(COMPONENTS_CATALOG);
    },
  },
  {
    uri: 'ting://widget-sdk/v1',
    name: 'Ting Studio Widget SDK v1',
    description:
      'ting.widget.v1 manifest schema, lifecycle phases, and ting.widget-rpc.v1 MessageChannel protocol.',
    mimeType: 'application/json',
    async read() {
      return compactJson(WIDGET_SDK_V1_SPEC);
    },
  },
  {
    uri: 'ting://widget-security/v1',
    name: 'Ting Studio Widget Security Policy v1',
    description:
      'Opaque-origin iframe sandbox, srcdoc CSP, capability allowlist, forbidden APIs, and 3-crash circuit breaker.',
    mimeType: 'application/json',
    async read() {
      return compactJson(WIDGET_SECURITY_V1_SPEC);
    },
  },
  {
    uri: 'ting://css/reference',
    name: 'Ting Studio Scoped CSS Reference',
    description:
      'PostCSS AST compiler rules (.ting-scope-<id>, --ting-* vars, @keyframes namespacing, url() allowlist).',
    mimeType: 'application/json',
    async read() {
      return compactJson(CSS_REFERENCE_SPEC);
    },
  },
  {
    uri: 'ting://import-export/v1',
    name: 'Ting Studio Import & Export v1 Spec',
    description:
      '.tingstudio & .tingdesign (ting.studio-package.v1) layout, SHA-256 manifest, ZIP caps, and strict SVG allowlist.',
    mimeType: 'application/json',
    async read() {
      return compactJson(IMPORT_EXPORT_V1_SPEC);
    },
  },
  {
    uri: 'ting://bridge-v1',
    name: 'Ting Launcher Bridge v1 Contract',
    description:
      'Cross-OS native launcher host <-> /launcher-runtime/[game] Ting Launcher Bridge v1 schema across 10 locales.',
    mimeType: 'application/json',
    async read() {
      return compactJson(BRIDGE_V1_SPEC);
    },
  },
  {
    uri: 'ting://openapi',
    name: 'Ting.gg OpenAPI 3.1.0 Specification',
    description: 'Live OpenAPI 3.1.0 specification or deterministic offline operation index fallback.',
    mimeType: 'application/json',
    async read(client) {
      try {
        const live = await client.get('/api/v1/openapi.json');
        return compactJson(filterOpenApiSpec(live), client.redact);
      } catch (err) {
        if (err && err.code === 'NETWORK_ERROR') {
          return compactJson({
            ...OFFLINE_INDEX,
            _note:
              'Offline operation index only. Fetch /api/v1/openapi.json for schemas and authentication requirements.',
          });
        }
        throw err;
      }
    },
  },
  {
    uri: 'ting://scene-schema',
    name: 'Ting.gg Legacy Scene v2 Schema (Deprecated)',
    description:
      'Deprecated alias for legacy ting.launcher-scene.v2 bounds and enums; superseded by ting://studio-project/schema/v1.',
    mimeType: 'application/json',
    deprecated: true,
    supersededBy: 'ting://studio-project/schema/v1',
    async read() {
      return compactJson(getSceneSchemaResource());
    },
  },
];

export const TING_RESOURCE_MAP = new Map(TING_RESOURCES.map((r) => [r.uri, r]));
