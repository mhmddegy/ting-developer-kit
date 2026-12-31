import test from 'node:test';
import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';

import {
  createTingClient,
  redactSecrets,
  resolveApiOrigin,
  truncateOutput,
  MAX_OUTPUT_BYTES,
} from '../src/client.mjs';
import { createMcpServer, PROTOCOL_VERSION } from '../src/server.mjs';
import { TING_TOOL_MAP } from '../src/tools.mjs';
import { startHttpServer, MAX_HTTP_BODY_BYTES } from '../src/http.mjs';
import { startStdioServer } from '../src/stdio.mjs';

test('template saving reads exactly the selected project revision and stops on an incomplete response', async () => {
  const tool = TING_TOOL_MAP.get('ting_studio_save_template');
  assert.deepEqual(tool.requiredScopes, ['project:read', 'templates:write']);
  assert.equal(tool.inputSchema.properties.description, undefined);
  assert.ok(!tool.inputSchema.properties.category.enum.includes('all'));
  const args = { projectId: 'example', revisionId: 'reviewed', name: 'Library', authorLabel: 'Studio' };
  const calls = [];
  const project = { schemaVersion: 'ting.studio-project.v1', metadata: { name: 'Reviewed' } };
  const client = {
    async get(path, options) {
      calls.push(['GET', path, options.auth]);
      return { project };
    },
    async post(path, body, options) {
      calls.push(['POST', path, options.auth, body]);
    },
  };
  await tool.execute(args, client);
  assert.deepEqual(calls, [
    ['GET', '/api/v1/studio/projects/example/revisions/reviewed', 'studio'],
    ['POST', '/api/v1/studio/templates', 'studio', { project, name: 'Library', isPublic: false, authorLabel: 'Studio' }],
  ]);
  await assert.rejects(tool.execute(args, { ...client, get: async () => ({}) }), /full Ting Studio project/);
  assert.equal(calls.length, 2);
});

const EXPECTED_TOOLS = [
  'ting_get_launcher_meta',
  'ting_get_game_status',
  'ting_get_channel_manifest',
  'ting_get_latest_launcher_binary',
  'ting_list_community_templates',
  'ting_get_openapi_spec',
  'ting_validate_launcher_scene',
  'ting_create_blank_scene',
  'ting_list_design_revisions',
  'ting_get_publisher_draft',
  'ting_save_design',
  'ting_create_publisher_draft',
  'ting_promote_to_stable',
  'ting_rollback_channel',
  'ting_list_engine_integrations',
  'ting_studio_validate_project',
  'ting_studio_compile_css',
  'ting_studio_list_projects',
  'ting_studio_get_project',
  'ting_studio_list_revisions',
  'ting_studio_validate_remote_project',
  'ting_studio_create_project',
  'ting_studio_apply_operations',
  'ting_studio_restore_revision',
  'ting_studio_apply_template',
  'ting_studio_list_components',
  'ting_studio_upsert_component',
  'ting_studio_save_template',
  'ting_studio_list_widgets',
  'ting_studio_upsert_widget',
  'ting_studio_validate_widget',
  'ting_studio_list_assets',
  'ting_studio_import_package',
  'ting_studio_export_package',
  'ting_studio_prepare_preview',
  'ting_studio_manage_session',
  'ting_studio_release_preflight',
];

const EXPECTED_RESOURCES = [
  'ting://studio/capabilities',
  'ting://studio-project/schema/v1',
  'ting://components/catalog',
  'ting://widget-sdk/v1',
  'ting://widget-security/v1',
  'ting://css/reference',
  'ting://import-export/v1',
  'ting://bridge-v1',
  'ting://openapi',
  'ting://scene-schema',
];

function mockJsonResponse(status, body) {
  return new Response(typeof body === 'string' ? body : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

test('resolveApiOrigin enforces HTTPS for non-loopback and allows loopback HTTP', () => {
  assert.equal(resolveApiOrigin(undefined), 'https://ting.gg');
  assert.equal(resolveApiOrigin('https://staging.ting.gg/foo'), 'https://staging.ting.gg');
  assert.equal(resolveApiOrigin('http://127.0.0.1:3000'), 'http://127.0.0.1:3000');
  assert.equal(resolveApiOrigin('http://localhost:3000'), 'http://localhost:3000');

  assert.throws(() => resolveApiOrigin('http://ting.gg'), /HTTPS is required/);
  assert.throws(() => resolveApiOrigin('http://example.com'), /HTTPS is required/);
  assert.throws(() => resolveApiOrigin('https://user:pass@ting.gg'), /credentials/);
  assert.throws(() => resolveApiOrigin('not-a-url'), /valid URL/);
});

test('redactSecrets strips tokens, cookies, R2 keys, and PEM blocks; truncateOutput caps at 64 KiB', () => {
  const sample = [
    'Authorization: Bearer ting_pub_supersecret123',
    'X-Studio-Agent: ting_stu_agentsecret456',
    'Cookie: ting_session=sess_abc999; other=1',
    'AWS_SECRET_ACCESS_KEY=r2_super_secret_key',
    '{"secretAccessKey":"my-r2-secret","token":"tok123"}',
    '-----BEGIN RSA PRIVATE KEY-----\nMIIEowIBAAKCAQEA\n-----END RSA PRIVATE KEY-----',
  ].join('\n');

  const redacted = redactSecrets(sample, ['custom_secret_value']);
  assert.doesNotMatch(redacted, /ting_pub_supersecret123/);
  assert.doesNotMatch(redacted, /ting_stu_agentsecret456/);
  assert.match(redacted, /ting_stu_\[REDACTED\]/);
  assert.doesNotMatch(redacted, /sess_abc999/);
  assert.doesNotMatch(redacted, /r2_super_secret_key/);
  assert.doesNotMatch(redacted, /my-r2-secret/);
  assert.doesNotMatch(redacted, /MIIEowIBAAKCAQEA/);
  assert.match(redacted, /\[REDACTED\]/);
  assert.match(redacted, /\[REDACTED_PRIVATE_KEY\]/);

  const huge = 'x'.repeat(MAX_OUTPUT_BYTES + 8192);
  const truncated = truncateOutput(huge);
  assert.ok(Buffer.byteLength(truncated, 'utf8') <= MAX_OUTPUT_BYTES);
  assert.match(truncated, /truncated: output exceeded 64 KiB limit/);
});

test('MCP initialize, notifications/initialized, ping, tools/list (37 tools + annotations), resources/list (9 canonical + legacy alias) & resources/read', async () => {
  const server = createMcpServer({
    origin: 'https://ting.gg',
    fetchImpl: async (url) => {
      if (url.endsWith('/api/v1/openapi.json')) {
        return mockJsonResponse(200, { openapi: '3.1.0', info: { title: 'Ting.gg', version: '1.3.0' } });
      }
      return mockJsonResponse(404, { error: 'Not found' });
    },
  });

  const initRes = await server.handleRequest({
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: { protocolVersion: PROTOCOL_VERSION, clientInfo: { name: 'test', version: '1.0' } },
  });
  assert.equal(initRes.id, 1);
  assert.equal(initRes.result.protocolVersion, '2025-03-26');
  assert.equal(initRes.result.serverInfo.name, '@ting-gg/mcp');
  assert.equal(initRes.result.serverInfo.version, '2.0.0');
  assert.ok(initRes.result.capabilities.tools);
  assert.ok(initRes.result.capabilities.resources);

  const notifRes = await server.handleRequest({
    jsonrpc: '2.0',
    method: 'notifications/initialized',
  });
  assert.equal(notifRes, null);
  assert.equal(server.isInitialized(), true);

  const pingRes = await server.handleRequest({ jsonrpc: '2.0', id: 2, method: 'ping' });
  assert.deepEqual(pingRes.result, {});

  const listRes = await server.handleRequest({ jsonrpc: '2.0', id: 3, method: 'tools/list' });
  const tools = listRes.result.tools;
  assert.equal(tools.length, 37);
  assert.deepEqual(
    tools.map((t) => t.name),
    EXPECTED_TOOLS
  );

  const byName = new Map(tools.map((t) => [t.name, t]));
  for (const name of EXPECTED_TOOLS) {
    const tool = byName.get(name);
    assert.ok(tool.inputSchema && tool.inputSchema.type === 'object', `${name} has object schema`);
    assert.equal(typeof tool.annotations?.readOnlyHint, 'boolean', `${name} readOnlyHint`);
    assert.equal(typeof tool.annotations?.destructiveHint, 'boolean', `${name} destructiveHint`);
    assert.equal(typeof tool.annotations?.idempotentHint, 'boolean', `${name} idempotentHint`);
  }

  assert.equal(byName.get('ting_save_design').annotations.idempotentHint, false);
  assert.equal(byName.get('ting_save_design').annotations.readOnlyHint, false);
  assert.equal(byName.get('ting_promote_to_stable').annotations.destructiveHint, true);
  assert.equal(byName.get('ting_rollback_channel').annotations.destructiveHint, true);
  assert.equal(byName.get('ting_validate_launcher_scene').annotations.readOnlyHint, true);
  assert.equal(byName.get('ting_studio_validate_project').annotations.readOnlyHint, true);
  assert.equal(byName.get('ting_studio_compile_css').annotations.readOnlyHint, true);
  assert.equal(byName.get('ting_studio_apply_operations').annotations.idempotentHint, true);

  const resList = await server.handleRequest({ jsonrpc: '2.0', id: 4, method: 'resources/list' });
  const uris = resList.result.resources.map((r) => r.uri);
  assert.deepEqual(uris, EXPECTED_RESOURCES);

  const readJsonResource = async (uri, id) => {
    const res = await server.handleRequest({
      jsonrpc: '2.0',
      id,
      method: 'resources/read',
      params: { uri },
    });
    assert.equal(res.result.contents[0].uri, uri);
    return JSON.parse(res.result.contents[0].text);
  };

  const caps = await readJsonResource('ting://studio/capabilities', 50);
  assert.equal(caps.version, '2.0.0');
  assert.equal(caps.schemaVersion, 'ting.studio-project.v1');
  assert.equal(caps.locales.length, 10);
  assert.equal(caps.scopes.length, 15);
  assert.equal(caps.approvalGatedActions.length, 8);
  assert.equal(caps.limits.maxNodes, 500);
  assert.equal(caps.limits.maxPages, 32);

  const projectSchema = await readJsonResource('ting://studio-project/schema/v1', 51);
  assert.match(projectSchema.$schema, /2020-12/);
  assert.equal(projectSchema.properties.schemaVersion.const, 'ting.studio-project.v1');

  const componentsCatalog = await readJsonResource('ting://components/catalog', 52);
  assert.equal(componentsCatalog.schemaVersion, 'ting.studio-project.v1');
  assert.ok(componentsCatalog.nodeKinds.includes('widget-host'));
  assert.ok(componentsCatalog.containerNodeKinds.includes('container'));
  assert.ok(componentsCatalog.starterComponents.length >= 1);

  const widgetSdk = await readJsonResource('ting://widget-sdk/v1', 53);
  assert.equal(widgetSdk.schemaVersion, 'ting.widget.v1');
  assert.equal(widgetSdk.protocol, 'ting.widget-rpc.v1');

  const widgetSec = await readJsonResource('ting://widget-security/v1', 54);
  assert.equal(widgetSec.iframeAttributes.sandbox, 'allow-scripts');
  assert.ok(widgetSec.forbiddenSandboxTokens.includes('allow-same-origin'));
  assert.equal(widgetSec.circuitBreaker.maxCrashes, 3);

  const cssRef = await readJsonResource('ting://css/reference', 55);
  assert.equal(cssRef.scopePrefix, '.ting-scope-<scopeId>');
  assert.ok(cssRef.blockedSelectors.includes('body'));

  const impExp = await readJsonResource('ting://import-export/v1', 56);
  assert.equal(impExp.packageFormat, 'ting.studio-package.v1');

  const openapiDoc = await readJsonResource('ting://openapi', 5);
  assert.equal(openapiDoc.openapi, '3.1.0');

  const parsedSchema = await readJsonResource('ting://scene-schema', 6);
  assert.equal(parsedSchema.schema, 'ting.launcher-scene.v2');
  assert.equal(parsedSchema.deprecated, true);
  assert.equal(parsedSchema.supersededBy, 'ting://studio-project/schema/v1');
  assert.equal(parsedSchema.limits.maxNodes, 40);
  assert.equal(parsedSchema.limits.maxPages, 12);
  assert.deepEqual(parsedSchema.enums.locales, ['en', 'de', 'es', 'it', 'ar', 'zh', 'ja', 'ko', 'fr', 'pl']);
  assert.ok(parsedSchema.enums.nodeTypes.includes('nav-tabs'));

  const parsedBridge = await readJsonResource('ting://bridge-v1', 7);
  assert.equal(parsedBridge.protocol, 'Ting Launcher Bridge v1');
  assert.equal(parsedBridge.limits.maxMessageBytes, 8192);
  assert.equal(parsedBridge.webToHostActions.length, 9);
  assert.equal(parsedBridge.actionPayloads.setLocale.locale, 'en | de | es | it | ar | zh | ja | ko | fr | pl');
  assert.ok(parsedBridge.actionPayloads.play.launchArgs);
  assert.ok(parsedBridge.hostToWebMessage.fields.phase);
});

test('offline ting_create_blank_scene & ting_validate_launcher_scene (valid Phase 6 + invalid bounds/URLs)', async () => {
  const server = createMcpServer({ origin: 'https://ting.gg' });

  const blankCall = await server.handleRequest({
    jsonrpc: '2.0',
    id: 10,
    method: 'tools/call',
    params: { name: 'ting_create_blank_scene', arguments: { brandName: 'Aether Odyssey' } },
  });
  assert.equal(blankCall.result.isError, false);
  const blankScene = JSON.parse(blankCall.result.content[0].text);
  assert.equal(blankScene.schema, 'ting.launcher-scene.v2');
  assert.equal(blankScene.nodes[0].props.text, 'Aether Odyssey');

  // Enhance with Phase 6 features: fontPreset, pages, nav-tabs, animation, animationDuration, .bmp asset
  const phase6Scene = {
    ...blankScene,
    fontPreset: 'orbitron',
    backgroundUrl: '/launchers/scifi-hero.bmp',
    pages: [
      { id: 'home', label: 'Home' },
      { id: 'patch', label: 'Patch Notes' },
    ],
    nodes: [
      ...blankScene.nodes.map((n) => ({ ...n, pageId: 'home' })),
      {
        id: 'node-tabs',
        type: 'nav-tabs',
        name: 'Navigation Tabs',
        pageId: 'all',
        x: 40,
        y: 12,
        w: 320,
        h: 36,
        zIndex: 50,
        visible: true,
        locked: false,
        opacity: 1,
        style: {
          bg: 'rgba(15, 23, 42, 0.85)',
          textColor: '#F8FAFC',
          accentColor: '#2DD4BF',
          fontPreset: 'rajdhani',
          animation: 'fade-in',
          animationDuration: 1.5,
          radius: 8,
        },
        props: {
          items: ['Home', 'Patch Notes'],
          url: 'https://ting.gg/docs',
        },
      },
    ],
  };

  const validCall = await server.handleRequest({
    jsonrpc: '2.0',
    id: 11,
    method: 'tools/call',
    params: { name: 'ting_validate_launcher_scene', arguments: { scene: phase6Scene } },
  });
  assert.equal(validCall.result.isError, false);
  const validReport = JSON.parse(validCall.result.content[0].text);
  assert.equal(validReport.valid, true);
  assert.equal(validReport.errors.length, 0);
  assert.equal(validReport.nodeCount, 4);
  assert.equal(validReport.pageCount, 2);

  // Invalid scene: bad bounds, too many pages (> 12), too many nodes (> 40), javascript: URL, http:// URL
  const tooManyPages = Array.from({ length: 13 }, (_, i) => ({ id: `p${i}`, label: `Page ${i}` }));
  const tooManyNodes = Array.from({ length: 41 }, (_, i) => ({
    id: `n-${i}`,
    type: i === 0 ? 'link-button' : 'text',
    name: `Node ${i}`,
    pageId: i === 0 ? 'nonexistent' : 'all',
    x: i === 0 ? -500 : 10,
    y: 10,
    w: i === 0 ? 8 : 120,
    h: 40,
    zIndex: 1,
    visible: true,
    locked: false,
    opacity: 1,
    style: {
      fontPreset: i === 0 ? 'comic-sans' : 'orbitron',
      animation: i === 0 ? 'spin-wildly' : 'float',
      animationDuration: i === 0 ? 0.1 : 2,
    },
    props: {
      url: i === 0 ? 'javascript:alert(1)' : 'https://ting.gg',
      imageUrl: i === 0 ? 'http://insecure.example.com/bg.png' : '',
    },
  }));

  const invalidCall = await server.handleRequest({
    jsonrpc: '2.0',
    id: 12,
    method: 'tools/call',
    params: {
      name: 'ting_validate_launcher_scene',
      arguments: {
        scene: {
          ...blankScene,
          backgroundUrl: 'file:///etc/passwd',
          pages: tooManyPages,
          nodes: tooManyNodes,
        },
      },
    },
  });
  const invalidReport = JSON.parse(invalidCall.result.content[0].text);
  assert.equal(invalidReport.valid, false);
  assert.ok(invalidReport.errors.some((e) => e.includes('backgroundUrl')));
  assert.ok(invalidReport.errors.some((e) => e.includes('cannot exceed 12 pages')));
  assert.ok(invalidReport.errors.some((e) => e.includes('cannot exceed 40 nodes')));
  assert.ok(invalidReport.errors.some((e) => e.includes('props.url')));
  assert.ok(invalidReport.errors.some((e) => e.includes('props.imageUrl')));
  assert.ok(invalidReport.errors.some((e) => e.includes('.x must be in')));
  assert.ok(invalidReport.errors.some((e) => e.includes('.w must be in')));
});

test('destructive confirm: true guard fails closed without hitting fetchImpl', async () => {
  let fetchCalls = 0;
  const server = createMcpServer({
    origin: 'https://ting.gg',
    sessionCookie: 'ting_session=secret_cookie_val',
    fetchImpl: async (url, init) => {
      fetchCalls++;
      return mockJsonResponse(200, { ok: true, url, method: init.method });
    },
  });

  // Omit confirm -> must fail closed locally
  const promoteNoConfirm = await server.handleRequest({
    jsonrpc: '2.0',
    id: 20,
    method: 'tools/call',
    params: {
      name: 'ting_promote_to_stable',
      arguments: { gameId: 'g-1', releaseId: 'r-1' },
    },
  });
  assert.equal(promoteNoConfirm.result.isError, true);
  assert.match(promoteNoConfirm.result.content[0].text, /confirm === true/);
  assert.equal(fetchCalls, 0);

  // confirm: false -> must fail closed locally
  const rollbackFalse = await server.handleRequest({
    jsonrpc: '2.0',
    id: 21,
    method: 'tools/call',
    params: {
      name: 'ting_rollback_channel',
      arguments: { gameId: 'g-1', channel: 'stable', releaseId: 'r-1', confirm: false },
    },
  });
  assert.equal(rollbackFalse.result.isError, true);
  assert.match(rollbackFalse.result.content[0].text, /confirm === true/);
  assert.equal(fetchCalls, 0);

  // confirm: true -> succeeds and sends Origin + Cookie
  const promoteOk = await server.handleRequest({
    jsonrpc: '2.0',
    id: 22,
    method: 'tools/call',
    params: {
      name: 'ting_promote_to_stable',
      arguments: { gameId: 'g-1', releaseId: 'r-1', platform: 'linux-x64', confirm: true },
    },
  });
  assert.equal(promoteOk.result.isError, false);
  assert.equal(fetchCalls, 1);
  const rollbackOk = await server.handleRequest({
    jsonrpc: '2.0',
    id: 23,
    method: 'tools/call',
    params: {
      name: 'ting_rollback_channel',
      arguments: { gameId: 'g-1', channel: 'stable', releaseId: 'r-0', confirm: true },
    },
  });
  assert.equal(rollbackOk.result.isError, false);
  assert.equal(fetchCalls, 2);
});

test('mocked HTTP 200/401/403/404/429 handling, auth headers, design save+activate, and token redaction', async () => {
  const seenRequests = [];
  const secretToken = 'ting_pub_topsecret_token_987654';
  const secretCookie = 'ting_session=topsecret_cookie_12345';

  const server = createMcpServer({
    origin: 'https://ting.gg',
    apiToken: secretToken,
    sessionCookie: secretCookie,
    fetchImpl: async (url, init) => {
      seenRequests.push({ url, method: init.method, headers: init.headers, body: init.body });
      if (url.includes('/api/v1/games/401-game/launcher')) {
        return mockJsonResponse(401, { error: `Bad auth Bearer ${secretToken}` });
      }
      if (url.includes('/api/v1/games/402-game/launcher')) {
        return mockJsonResponse(402, { error: 'Workspace subscription is paused' });
      }
      if (url.includes('/api/v1/games/403-game/launcher')) {
        return mockJsonResponse(403, { error: 'Forbidden workspace access' });
      }
      if (url.includes('/api/v1/games/404-game/launcher')) {
        return mockJsonResponse(404, { error: 'Game not found' });
      }
      if (url.includes('/api/v1/games/409-game/launcher')) {
        return mockJsonResponse(409, { error: 'Storage quota exceeded' });
      }
      if (url.includes('/api/v1/games/429-game/launcher')) {
        return mockJsonResponse(429, { error: 'Rate limit exceeded' });
      }
      if (url.endsWith('/api/studio/designs')) {
        return mockJsonResponse(201, { id: 'rev-123' });
      }
      if (url.endsWith('/api/studio/designs/activate')) {
        return mockJsonResponse(200, { ok: true, revision: 'rev-123' });
      }
      return mockJsonResponse(200, { ok: true, url });
    },
  });

  // Check 401/402/403/404/409/429 + secret redaction
  for (const [gameId, pattern] of [
    ['401-game', /HTTP 401 Unauthorized/],
    ['402-game', /HTTP 402 Payment Required.*Subscription is paused or inactive.*Workspace subscription is paused/],
    ['403-game', /HTTP 403 Forbidden/],
    ['404-game', /HTTP 404 Not Found/],
    ['409-game', /HTTP 409 Conflict.*Storage quota exceeded/],
    ['429-game', /HTTP 429 Rate Limited/],
  ]) {
    const res = await server.handleRequest({
      jsonrpc: '2.0',
      id: gameId,
      method: 'tools/call',
      params: { name: 'ting_get_launcher_meta', arguments: { gameId } },
    });
    assert.equal(res.result.isError, true);
    const msg = res.result.content[0].text;
    assert.match(msg, pattern);
    assert.doesNotMatch(msg, new RegExp(secretToken));
    assert.doesNotMatch(msg, /topsecret_cookie_12345/);
  }

  // Check read endpoints + publisher draft bearer header + studio design save/activate
  const metaOk = await server.handleRequest({
    jsonrpc: '2.0',
    id: 'ok-meta',
    method: 'tools/call',
    params: { name: 'ting_get_launcher_meta', arguments: { gameId: 'game-1', locale: 'de' } },
  });
  assert.equal(metaOk.result.isError, false);
  assert.match(seenRequests.at(-1).url, /\/api\/v1\/games\/game-1\/launcher\?locale=de$/);

  const statusOk = await server.handleRequest({
    jsonrpc: '2.0',
    id: 'ok-status',
    method: 'tools/call',
    params: { name: 'ting_get_game_status', arguments: { gameId: 'game-1' } },
  });
  assert.equal(statusOk.result.isError, false);
  assert.match(seenRequests.at(-1).url, /\/api\/v1\/games\/game-1\/status$/);

  const manifestOk = await server.handleRequest({
    jsonrpc: '2.0',
    id: 'ok-manifest',
    method: 'tools/call',
    params: {
      name: 'ting_get_channel_manifest',
      arguments: { gameId: 'game-1', channel: 'test', platform: 'linux-x64' },
    },
  });
  assert.equal(manifestOk.result.isError, false);
  assert.match(
    seenRequests.at(-1).url,
    /\/api\/v1\/games\/game-1\/channels\/test\?platform=linux-x64$/
  );
  assert.equal(seenRequests.at(-1).headers.Cookie, secretCookie);

  const draftCreate = await server.handleRequest({
    jsonrpc: '2.0',
    id: 'ok-draft',
    method: 'tools/call',
    params: {
      name: 'ting_create_publisher_draft',
      arguments: {
        gameId: '11111111-1111-4111-8111-111111111111',
        channel: 'test',
        requestId: '22222222-2222-4222-8222-222222222222',
        inventory: {
          executable: 'Game.exe',
          workingDirectory: '.',
          files: [
            {
              path: 'Game.exe',
              size: 1024,
              sha256: 'a'.repeat(64),
            },
          ],
        },
      },
    },
  });
  assert.equal(draftCreate.result.isError, false);
  const draftReq = seenRequests.at(-1);
  assert.equal(draftReq.headers.Authorization, `Bearer ${secretToken}`);
  const draftPayload = JSON.parse(draftReq.body);
  assert.deepEqual(Object.keys(draftPayload).sort(), ['channel', 'game', 'inventory', 'requestId']);
  assert.equal(draftPayload.game, '11111111-1111-4111-8111-111111111111');
  assert.equal(draftPayload.channel, 'test');
  assert.equal(draftPayload.requestId, '22222222-2222-4222-8222-222222222222');
  assert.deepEqual(draftPayload.inventory, {
    version: 1,
    executable: 'Game.exe',
    workingDirectory: '.',
    files: [{ path: 'Game.exe', size: 1024, sha256: 'a'.repeat(64) }],
  });

  // ting_create_publisher_draft accepts optional releaseName & releaseNotes and validates bounds
  const namedDraftCreate = await server.handleRequest({
    jsonrpc: '2.0',
    id: 'ok-named-draft',
    method: 'tools/call',
    params: {
      name: 'ting_create_publisher_draft',
      arguments: {
        gameId: '11111111-1111-4111-8111-111111111111',
        channel: 'stable',
        requestId: '22222222-2222-4222-8222-222222222222',
        releaseName: '  v1.4.2\u0007 — Winter Patch  ',
        releaseNotes: 'Line 1\r\nLine 2',
        inventory: {
          executable: 'Game.exe',
          workingDirectory: '.',
          files: [{ path: 'Game.exe', size: 1024, sha256: 'a'.repeat(64) }],
        },
      },
    },
  });
  assert.equal(namedDraftCreate.result.isError, false);
  const namedPayload = JSON.parse(seenRequests.at(-1).body);
  assert.equal(namedPayload.releaseName, 'v1.4.2 — Winter Patch');
  assert.equal(namedPayload.releaseNotes, 'Line 1\nLine 2');

  const draftBadReleaseName = await server.handleRequest({
    jsonrpc: '2.0',
    id: 'bad-draft-name',
    method: 'tools/call',
    params: {
      name: 'ting_create_publisher_draft',
      arguments: {
        gameId: '11111111-1111-4111-8111-111111111111',
        channel: 'test',
        requestId: '22222222-2222-4222-8222-222222222222',
        releaseName: 'x'.repeat(121),
        inventory: {
          executable: 'Game.exe',
          workingDirectory: '.',
          files: [{ path: 'Game.exe', size: 1024, sha256: 'a'.repeat(64) }],
        },
      },
    },
  });
  assert.equal(draftBadReleaseName.result.isError, true);
  assert.match(draftBadReleaseName.result.content[0].text, /releaseName/);

  // ting_create_publisher_draft rejects empty files locally
  const draftBad = await server.handleRequest({
    jsonrpc: '2.0',
    id: 'bad-draft',
    method: 'tools/call',
    params: {
      name: 'ting_create_publisher_draft',
      arguments: {
        gameId: '11111111-1111-4111-8111-111111111111',
        channel: 'test',
        requestId: '22222222-2222-4222-8222-222222222222',
        inventory: { executable: 'Game.exe', workingDirectory: '.', files: [] },
      },
    },
  });
  assert.equal(draftBad.result.isError, true);
  assert.match(draftBad.result.content[0].text, /inventory\.files/);

  // ting_get_publisher_draft requires gameId and channel and sends both query params
  const draftGetMissing = await server.handleRequest({
    jsonrpc: '2.0',
    id: 'get-draft-missing',
    method: 'tools/call',
    params: {
      name: 'ting_get_publisher_draft',
      arguments: { draftId: '33333333-3333-4333-8333-333333333333' },
    },
  });
  assert.equal(draftGetMissing.result.isError, true);
  assert.match(draftGetMissing.result.content[0].text, /gameId/);

  const draftGetOk = await server.handleRequest({
    jsonrpc: '2.0',
    id: 'get-draft-ok',
    method: 'tools/call',
    params: {
      name: 'ting_get_publisher_draft',
      arguments: {
        draftId: '33333333-3333-4333-8333-333333333333',
        gameId: '11111111-1111-4111-8111-111111111111',
        channel: 'test',
      },
    },
  });
  assert.equal(draftGetOk.result.isError, false);
  assert.match(
    seenRequests.at(-1).url,
    /\/api\/v1\/publisher\/drafts\/33333333-3333-4333-8333-333333333333\?game=11111111-1111-4111-8111-111111111111&channel=test$/
  );

  const saveRes = await server.handleRequest({
    jsonrpc: '2.0',
    id: 'ok-save',
    method: 'tools/call',
    params: {
      name: 'ting_save_design',
      arguments: {
        gameId: 'game-1',
        template: 'scifi',
        activate: true,
        confirm: true,
        config: {
          brand: 'Starforge',
          logoUrl: '',
          backgroundUrl: 'https://cdn.ting.gg/bg.webp',
          accent: '#2DD4BF',
          news: 'Patch 1.0',
          notice: '',
          discordUrl: 'https://discord.gg/example',
          showStatus: true,
          translations: {
            zh: { news: '更新 1.0', notice: '' },
            ja: { news: 'パッチ 1.0', notice: '' },
            ko: { news: '패치 1.0', notice: '' },
          },
        },
      },
    },
  });
  assert.equal(saveRes.result.isError, false);
  const saveJson = JSON.parse(saveRes.result.content[0].text);
  assert.equal(saveJson.id, 'rev-123');
  assert.equal(saveJson.active, true);
  assert.equal(seenRequests.at(-1).url, 'https://ting.gg/api/studio/designs/activate');
  assert.equal(seenRequests.at(-1).headers.Origin, 'https://ting.gg');
});

test('live loopback HTTP server GET /healthz, POST /mcp, >128 KiB allowed, and >4 MiB 413 guard', async () => {
  assert.equal(MAX_HTTP_BODY_BYTES, 4 * 1024 * 1024);
  const srv = await startHttpServer({
    host: '127.0.0.1',
    port: 0,
    origin: 'https://ting.gg',
    fetchImpl: async () =>
      mockJsonResponse(200, {
        schema: 'ting.launcher-update.v1',
        version: '1.2.3',
        sha256: 'abc123',
        bytes: 65000000,
        downloadUrl: 'https://ting.gg/api/v1/launcher/TingLauncher.exe',
      }),
  });

  try {
    const healthRes = await fetch(`${srv.origin}/healthz`);
    assert.equal(healthRes.status, 200);
    const healthJson = await healthRes.json();
    assert.equal(healthJson.ok, true);
    assert.equal(healthJson.protocolVersion, '2025-03-26');

    const initHttp = await fetch(`${srv.origin}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }),
    });
    assert.equal(initHttp.status, 200);
    const initPayload = await initHttp.json();
    assert.equal(initPayload.result.serverInfo.name, '@ting-gg/mcp');
    assert.equal(initPayload.result.serverInfo.version, '2.0.0');

    const notifHttp = await fetch(`${srv.origin}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }),
    });
    assert.equal(notifHttp.status, 202);

    const callHttp = await fetch(`${srv.origin}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/call',
        params: { name: 'ting_get_latest_launcher_binary', arguments: {} },
      }),
    });
    assert.equal(callHttp.status, 200);
    const callPayload = await callHttp.json();
    assert.equal(callPayload.result.isError, false);
    assert.equal(JSON.parse(callPayload.result.content[0].text).version, '1.2.3');

    // Accepts payloads above legacy 128 KiB cap (e.g. 256 KiB project/op batches)
    const mediumPayload = JSON.stringify({
      jsonrpc: '2.0',
      id: 256,
      method: 'ping',
      params: { pad: 'a'.repeat(200 * 1024) },
    });
    const mediumRes = await fetch(`${srv.origin}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: mediumPayload,
    });
    assert.equal(mediumRes.status, 200);

    // Enforce <= 1 MiB request body cap
    const oversized = JSON.stringify({
      jsonrpc: '2.0',
      id: 3,
      method: 'ping',
      params: { pad: 'a'.repeat(MAX_HTTP_BODY_BYTES + 1024) },
    });
    const tooLargeRes = await fetch(`${srv.origin}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: oversized,
    });
    assert.equal(tooLargeRes.status, 413);
  } finally {
    await srv.close();
  }
});

test('stdio transport handles newline-delimited JSON-RPC 2.0 cleanly', async () => {
  const input = new PassThrough();
  const output = new PassThrough();
  const errOut = new PassThrough();

  const chunks = [];
  output.on('data', (c) => chunks.push(c.toString('utf8')));

  const stdio = startStdioServer({ input, output, errOut, origin: 'https://ting.gg' });
  input.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }) + '\n');
  input.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
  input.write(JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'ping' }) + '\n');
  input.end();

  await stdio.closed;
  const lines = chunks.join('').trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(lines.length, 2);
  assert.equal(lines[0].id, 1);
  assert.equal(lines[0].result.protocolVersion, '2025-03-26');
  assert.equal(lines[1].id, 2);
  assert.deepEqual(lines[1].result, {});
});

test('offline ting_list_engine_integrations returns Unity/Unreal/Godot metadata, filters by engine, and validates params', async () => {
  const server = createMcpServer({ origin: 'https://staging.ting.gg' });

  const allCall = await server.handleRequest({
    jsonrpc: '2.0',
    id: 20,
    method: 'tools/call',
    params: { name: 'ting_list_engine_integrations', arguments: {} },
  });
  assert.equal(allCall.result.isError, false);
  const allData = JSON.parse(allCall.result.content[0].text);
  assert.equal(allData.apiOrigin, 'https://staging.ting.gg');
  assert.equal(allData.hubUrl, 'https://staging.ting.gg/en/integrations');
  assert.equal(allData.publisherV1.httpsRequired, true);
  assert.equal(allData.publisherV1.chunkSizeBytes, 8 * 1024 * 1024);
  assert.equal(allData.integrations.length, 3);
  assert.deepEqual(
    allData.integrations.map((i) => i.engine),
    ['unity', 'unreal-engine', 'godot']
  );
  assert.equal(
    allData.integrations[0].downloadUrl,
    'https://staging.ting.gg/api/v1/integrations/unity'
  );
  assert.match(allData.integrations[0].secretStorage, /EditorPrefs/);
  assert.match(allData.integrations[1].secretStorage, /EditorPerProjectUserSettings/);
  assert.match(allData.integrations[2].secretStorage, /EditorSettings/);

  const godotCall = await server.handleRequest({
    jsonrpc: '2.0',
    id: 21,
    method: 'tools/call',
    params: { name: 'ting_list_engine_integrations', arguments: { engine: 'godot' } },
  });
  assert.equal(godotCall.result.isError, false);
  const godotData = JSON.parse(godotCall.result.content[0].text);
  assert.equal(godotData.integrations.length, 1);
  assert.equal(godotData.integrations[0].engine, 'godot');
  assert.equal(godotData.integrations[0].packageId, 'addons/ting_publisher');

  const invalidCall = await server.handleRequest({
    jsonrpc: '2.0',
    id: 22,
    method: 'tools/call',
    params: { name: 'ting_list_engine_integrations', arguments: { engine: 'cryengine' } },
  });
  assert.equal(invalidCall.result.isError, true);
  assert.match(invalidCall.result.content[0].text, /Invalid parameter "engine"/);
});

test('HTTP POST /mcp binds per-request Authorization: Bearer without inheriting default credentials or leaking tokens', async () => {
  const seenAuthHeaders = [];
  const defaultToken = 'ting_pub_default_token_000';
  const reqTokenA = 'ting_pub_per_request_alpha_111';
  const reqTokenB = 'custom_ephemeral_secret_beta_222';

  const srv = await startHttpServer({
    host: '127.0.0.1',
    port: 0,
    origin: 'https://ting.gg',
    apiToken: defaultToken,
    fetchImpl: async (url, init) => {
      seenAuthHeaders.push(init.headers.Authorization || null);
      if (url.includes('draft-402')) {
        return mockJsonResponse(402, {
          error: `Subscription paused for token ${reqTokenB}`,
        });
      }
      return mockJsonResponse(200, { ok: true, draftId: 'draft-ok' });
    },
  });

  try {
    const callDraft = async (draftId, bearer) => {
      const headers = { 'Content-Type': 'application/json' };
      if (bearer) headers.Authorization = `Bearer ${bearer}`;
      const res = await fetch(`${srv.origin}/mcp`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: draftId,
          method: 'tools/call',
          params: {
            name: 'ting_get_publisher_draft',
            arguments: { draftId, gameId: 'game-1', channel: 'test' },
          },
        }),
      });
      assert.equal(res.status, 200);
      return res.json();
    };

    // 1. Request with per-request Bearer token A
    const resA = await callDraft('draft-a', reqTokenA);
    assert.equal(resA.result.isError, false);
    assert.equal(seenAuthHeaders[0], `Bearer ${reqTokenA}`);

    // 2. Request with per-request Bearer token B returning 402 -> formatted cleanly and token B redacted
    const resB = await callDraft('draft-402', reqTokenB);
    assert.equal(resB.result.isError, true);
    assert.equal(seenAuthHeaders[1], `Bearer ${reqTokenB}`);
    const errText = resB.result.content[0].text;
    assert.match(errText, /HTTP 402 Payment Required/);
    assert.match(errText, /Subscription is paused or inactive/);
    assert.doesNotMatch(errText, new RegExp(reqTokenB));

    // 3. Subsequent request without Authorization header cannot inherit any default client token
    const resDefault = await callDraft('draft-default', null);
    assert.equal(resDefault.result.isError, true);
    assert.equal(seenAuthHeaders.length, 2);
  } finally {
    await srv.close();
  }
});

test('MCP parity: platform forwarding on latest binary & publisher draft, extended scene fields, launcherExeName & discordRpc', async () => {
  const seen = [];
  const server = createMcpServer({
    origin: 'https://ting.gg',
    apiToken: 'ting_pub_parity_token',
    sessionCookie: 'ting_session=parity_cookie',
    fetchImpl: async (url, init) => {
      seen.push({ url, method: init.method, body: init.body });
      return mockJsonResponse(200, { ok: true, id: 'rev-parity' });
    },
  });

  // 1. ting_get_latest_launcher_binary platform query param
  const binLinux = await server.handleRequest({
    jsonrpc: '2.0',
    id: 'bin-linux',
    method: 'tools/call',
    params: { name: 'ting_get_latest_launcher_binary', arguments: { platform: 'linux-x64' } },
  });
  assert.equal(binLinux.result.isError, false);
  assert.match(seen.at(-1).url, /\/api\/v1\/launcher\/latest\?platform=linux-x64$/);

  const binBad = await server.handleRequest({
    jsonrpc: '2.0',
    id: 'bin-bad',
    method: 'tools/call',
    params: { name: 'ting_get_latest_launcher_binary', arguments: { platform: 'solaris-sparc' } },
  });
  assert.equal(binBad.result.isError, true);
  assert.match(binBad.result.content[0].text, /Invalid parameter "platform"/);

  for (const platform of ['macos-arm64', 'macos-x64']) {
    const before = seen.length;
    const paused = await server.handleRequest({
      jsonrpc: '2.0', id: 502, method: 'tools/call',
      params: { name: 'ting_get_latest_launcher_binary', arguments: { platform } },
    });
    assert.equal(paused.result.isError, true);
    assert.match(paused.result.content[0].text, /coming soon/);
    assert.equal(seen.length, before);
  }
  const unavailableMessages = new Set();
  for (const locale of ['en','de','es','it','ar','zh','ja','ko','fr','pl']) {
    const paused = await server.handleRequest({
      jsonrpc:'2.0', id:503, method:'tools/call',
      params:{ name:'ting_get_latest_launcher_binary', arguments:{platform:'macos-x64'} }
    }, {locale});
    assert.equal(paused.result.isError, true);
    assert.match(paused.result.content[0].text,/macOS/);
    unavailableMessages.add(paused.result.content[0].text);
  }
  assert.equal(unavailableMessages.size,10);
  // 2. ting_create_publisher_draft platform body field
  const draftLinux = await server.handleRequest({
    jsonrpc: '2.0',
    id: 'draft-mac',
    method: 'tools/call',
    params: {
      name: 'ting_create_publisher_draft',
      arguments: {
        gameId: '11111111-1111-4111-8111-111111111111',
        channel: 'test',
        platform: 'linux-x64',
        requestId: '22222222-2222-4222-8222-222222222222',
        inventory: {
          executable: 'Game.app/Contents/MacOS/Game',
          workingDirectory: '.',
          files: [{ path: 'Game.app/Contents/MacOS/Game', size: 2048, sha256: 'b'.repeat(64) }],
        },
      },
    },
  });
  assert.equal(draftLinux.result.isError, false);
  assert.equal(JSON.parse(seen.at(-1).body).platform, 'linux-x64');

  // 3. ting_validate_launcher_scene extended fields valid & invalid
  const validScene = {
    schema: 'ting.launcher-scene.v2',
    width: 960,
    height: 540,
    backgroundColor: '#070A0D',
    backgroundUrl: '',
    backgroundOverlay: 25,
    pages: [
      { id: 'home', label: 'Home' },
      { id: 'news', label: 'News' },
    ],
    nodes: [
      {
        id: 'nav-1',
        type: 'nav-tabs',
        name: 'Top Nav',
        pageId: 'all',
        groupId: 'header_group',
        x: 40,
        y: 20,
        w: 360,
        h: 40,
        zIndex: 10,
        visible: true,
        locked: false,
        opacity: 1,
        style: { customCss: 'letter-spacing: 0.04em;' },
        props: {
          navItems: [
            { label: 'Home', pageId: 'home' },
            { label: 'News', pageId: 'news' },
          ],
        },
      },
      {
        id: 'status-1',
        type: 'status-pill',
        name: 'Server Status',
        pageId: 'home',
        x: 700,
        y: 20,
        w: 220,
        h: 36,
        zIndex: 15,
        visible: true,
        locked: false,
        opacity: 1,
        style: {},
        props: {
          statusEndpointUrl: 'https://status.example.com/health',
          clickAction: 'page',
          targetPageId: 'news',
        },
      },
      {
        id: 'realm-1',
        type: 'realm-selector',
        name: 'Realms',
        pageId: 'home',
        x: 40,
        y: 100,
        w: 220,
        h: 180,
        zIndex: 20,
        visible: true,
        locked: false,
        opacity: 1,
        style: {},
        props: {
          items: ['EU-1', 'US-1'],
          launchArgs: '--fullscreen',
          itemLaunchArgs: ['--realm=eu1', '--realm=us1'],
        },
      },
    ],
  };

  const sceneOk = await server.handleRequest({
    jsonrpc: '2.0',
    id: 'scene-ext-ok',
    method: 'tools/call',
    params: { name: 'ting_validate_launcher_scene', arguments: { scene: validScene } },
  });
  assert.equal(JSON.parse(sceneOk.result.content[0].text).valid, true);

  const badScene = structuredClone(validScene);
  badScene.nodes[1].props.statusEndpointUrl = 'http://insecure.example.com/status';
  badScene.nodes[2].props.launchArgs = '--realm=eu1; rm -rf /';
  badScene.nodes[1].props.clickAction = 'shell';
  badScene.nodes[1].props.targetPageId = 'missing_page';

  const sceneBad = await server.handleRequest({
    jsonrpc: '2.0',
    id: 'scene-ext-bad',
    method: 'tools/call',
    params: { name: 'ting_validate_launcher_scene', arguments: { scene: badScene } },
  });
  const badReport = JSON.parse(sceneBad.result.content[0].text);
  assert.equal(badReport.valid, false);
  assert.ok(badReport.errors.some((e) => e.includes('statusEndpointUrl')));
  assert.ok(badReport.errors.some((e) => e.includes('launchArgs')));
  assert.ok(badReport.errors.some((e) => e.includes('clickAction')));
  assert.ok(badReport.errors.some((e) => e.includes('targetPageId')));

  // 4. ting_save_design validates launcherExeName and discordRpc
  const validConfig = {
    brand: 'Ethereal Kal',
    launcherExeName: 'EtherealKal',
    logoUrl: '',
    backgroundUrl: '',
    accent: '#2DD4BF',
    news: 'Live notes',
    notice: '',
    discordUrl: '',
    showStatus: true,
    discordRpc: {
      enabled: true,
      applicationId: '1398464825167843429',
      details: 'Ready in Ting Launcher',
      state: 'Joining the Realm',
      downloadingState: 'Updating server',
      playingState: 'In-Game',
      largeImageKey: 'cover_art',
      largeImageText: 'Official Launcher',
      smallImageKey: 'https://cdn.ting.gg/badge.png',
      smallImageText: 'Verified Builds',
      button1Label: 'Try Ting',
      button1Url: 'https://ting.gg/',
      showTimestamp: true,
    },
  };

  const designOk = await server.handleRequest({
    jsonrpc: '2.0',
    id: 'design-ext-ok',
    method: 'tools/call',
    params: {
      name: 'ting_save_design',
      arguments: { gameId: 'game-1', template: 'rpg', config: validConfig },
    },
  });
  assert.equal(designOk.result.isError, false);

  const designBad = await server.handleRequest({
    jsonrpc: '2.0',
    id: 'design-ext-bad',
    method: 'tools/call',
    params: {
      name: 'ting_save_design',
      arguments: {
        gameId: 'game-1',
        template: 'rpg',
        config: {
          ...validConfig,
          launcherExeName: 'CON',
          discordRpc: {
            ...validConfig.discordRpc,
            details: 'x',
            button1Url: '',
          },
        },
      },
    },
  });
  assert.equal(designBad.result.isError, true);
  const errMsg = designBad.result.content[0].text;
  assert.match(errMsg, /launcherExeName/);
  assert.match(errMsg, /discordRpc\.details/);
  assert.match(errMsg, /button1Label/);
});

test('M1: HTTP 402 subscription_required fails closed with clear Free Ting Studio vs Paid Production guidance', async () => {
  const seen = [];
  const secretStudioToken = 'ting_stu_secret_agent_token_999';
  const server = createMcpServer({
    origin: 'https://ting.gg',
    apiToken: 'ting_pub_free_workspace_token_111',
    sessionCookie: 'ting_session=free_workspace_cookie_222',
    fetchImpl: async (url, init) => {
      seen.push({ url, method: init.method, body: init.body });
      if (url.endsWith('/api/studio/designs')) {
        const body = JSON.parse(init.body || '{}');
        if (body.activate === true) {
          return mockJsonResponse(402, {
            code: 'subscription_required',
            error: `Paid plan required to activate live launcher design (token ${secretStudioToken})`,
          });
        }
        return mockJsonResponse(201, { id: 'draft-rev-1', active: false });
      }
      if (url.endsWith('/api/v1/publisher/drafts')) {
        return mockJsonResponse(402, {
          code: 'subscription_required',
          error: 'Subscribe to a paid plan in Ting Studio to publish production builds.',
        });
      }
      if (url.endsWith('/api/studio/releases/promote')) {
        return mockJsonResponse(402, {
          code: 'subscription_inactive',
          error: 'Workspace subscription is paused.',
        });
      }
      return mockJsonResponse(200, { ok: true });
    },
  });

  const validDesign = {
    brand: 'Free Studio Game',
    logoUrl: '',
    backgroundUrl: '',
    accent: '#2DD4BF',
    news: 'Draft notes',
    notice: '',
    discordUrl: '',
    showStatus: true,
  };

  // 1. Free Ting Studio draft save (activate omitted / false) succeeds without confirm: true
  const draftSave = await server.handleRequest({
    jsonrpc: '2.0',
    id: 'm1-draft-save',
    method: 'tools/call',
    params: {
      name: 'ting_save_design',
      arguments: {
        gameId: '11111111-1111-4111-8111-111111111111',
        template: 'rpg',
        config: validDesign,
      },
    },
  });
  assert.equal(draftSave.result.isError, false);
  assert.equal(JSON.parse(draftSave.result.content[0].text).id, 'draft-rev-1');

  // 2. Live activation returning 402 subscription_required fails closed with Free vs Paid upgrade guidance,
  // does NOT attempt a follow-up /activate call, and redacts any embedded ting_stu_ token.
  const callsBeforeActivate = seen.length;
  const activateBlocked = await server.handleRequest({
    jsonrpc: '2.0',
    id: 'm1-activate-402',
    method: 'tools/call',
    params: {
      name: 'ting_save_design',
      arguments: {
        gameId: '11111111-1111-4111-8111-111111111111',
        template: 'rpg',
        activate: true,
        confirm: true,
        config: validDesign,
      },
    },
  });
  assert.equal(activateBlocked.result.isError, true);
  assert.equal(seen.length, callsBeforeActivate + 1);
  assert.equal(seen.at(-1).url, 'https://ting.gg/api/studio/designs');
  const activateText = activateBlocked.result.content[0].text;
  assert.match(activateText, /HTTP 402 Payment Required/);
  assert.match(activateText, /Free Ting Studio covers unlimited drafting, previewing, and exports/);
  assert.match(activateText, /subscribe to a paid plan in Ting Studio \(Plan & Subscription\)/);
  assert.doesNotMatch(activateText, new RegExp(secretStudioToken));
  assert.match(activateText, /ting_stu_\[REDACTED\]/);

  // 3. Publisher draft creation returning 402 subscription_required fails closed with upgrade guidance
  const pubBlocked = await server.handleRequest({
    jsonrpc: '2.0',
    id: 'm1-pub-402',
    method: 'tools/call',
    params: {
      name: 'ting_create_publisher_draft',
      arguments: {
        gameId: '11111111-1111-4111-8111-111111111111',
        channel: 'test',
        requestId: '22222222-2222-4222-8222-222222222222',
        inventory: {
          executable: 'Game.exe',
          workingDirectory: '.',
          files: [{ path: 'Game.exe', size: 1024, sha256: 'a'.repeat(64) }],
        },
      },
    },
  });
  assert.equal(pubBlocked.result.isError, true);
  const pubText = pubBlocked.result.content[0].text;
  assert.match(pubText, /HTTP 402 Payment Required/);
  assert.match(pubText, /Free Ting Studio covers unlimited drafting, previewing, and exports/);
  assert.match(pubText, /Plan & Subscription/);

  // 4. Paused/inactive subscription returning 402 subscription_inactive also clarifies Free Studio remains available
  const promotePaused = await server.handleRequest({
    jsonrpc: '2.0',
    id: 'm1-promote-402',
    method: 'tools/call',
    params: {
      name: 'ting_promote_to_stable',
      arguments: {
        gameId: '11111111-1111-4111-8111-111111111111',
        releaseId: '33333333-3333-4333-8333-333333333333',
        confirm: true,
      },
    },
  });
  assert.equal(promotePaused.result.isError, true);
  assert.match(
    promotePaused.result.content[0].text,
    /HTTP 402 Payment Required.*Free Ting Studio drafting remains available.*Plan & Subscription/
  );
});

test('M7B: offline ting_studio_validate_project, ting_studio_compile_css, and ting_studio_validate_widget', async () => {
  const server = createMcpServer({ origin: 'https://ting.gg' });

  const validProject = {
    schemaVersion: 'ting.studio-project.v1',
    metadata: {
      id: 'proj-001',
      name: 'Aether Launcher',
      defaultLocale: 'en',
      supportedLocales: ['en', 'fr', 'pl'],
    },
    artboard: { width: 960, height: 540 },
    pages: [{ id: 'home', label: 'Home', rootNodeId: 'root-home', isDefault: true }],
    nodes: {
      'root-home': {
        id: 'root-home',
        kind: 'container',
        name: 'Home Root',
        parentId: null,
        children: ['play-1'],
      },
      'play-1': {
        id: 'play-1',
        kind: 'play-button',
        name: 'Play Button',
        parentId: 'root-home',
        props: { text: 'PLAY', url: 'https://ting.gg/play' },
      },
    },
    tokens: { colors: { accent: '#2DD4BF' } },
    assets: { manifestVersion: 1, items: {} },
    components: {},
    widgets: {},
    styles: { globalCss: '.hero { color: #fff; }' },
  };

  const okProject = await server.handleRequest({
    jsonrpc: '2.0',
    id: 'm7-val-ok',
    method: 'tools/call',
    params: { name: 'ting_studio_validate_project', arguments: { project: validProject } },
  });
  assert.equal(okProject.result.isError, false);
  const okReport = JSON.parse(okProject.result.content[0].text);
  assert.equal(okReport.valid, true);
  assert.equal(okReport.nodeCount, 2);
  assert.equal(okReport.pageCount, 1);

  const badProject = structuredClone(validProject);
  badProject.nodes['play-1'].props.url = 'javascript:alert(1)';
  const badRes = await server.handleRequest({
    jsonrpc: '2.0',
    id: 'm7-val-bad',
    method: 'tools/call',
    params: { name: 'ting_studio_validate_project', arguments: { project: badProject } },
  });
  const badReport = JSON.parse(badRes.result.content[0].text);
  assert.equal(badReport.valid, false);
  assert.ok(badReport.diagnostics.some((d) => d.code === 'UNSAFE_URL'));

  const blankCall = await server.handleRequest({
    jsonrpc: '2.0',
    id: 'm7-blank-v2',
    method: 'tools/call',
    params: { name: 'ting_create_blank_scene', arguments: { brandName: 'Legacy Game' } },
  });
  const legacyScene = JSON.parse(blankCall.result.content[0].text);
  const migratedRes = await server.handleRequest({
    jsonrpc: '2.0',
    id: 'm7-migrate',
    method: 'tools/call',
    params: {
      name: 'ting_studio_validate_project',
      arguments: { project: legacyScene, migrateLegacy: true },
    },
  });
  const migratedReport = JSON.parse(migratedRes.result.content[0].text);
  assert.equal(migratedReport.valid, true);
  assert.equal(migratedReport.migratedFrom, 'ting.launcher-scene.v2');

  // Scoped CSS compiler offline checks
  const cssOk = await server.handleRequest({
    jsonrpc: '2.0',
    id: 'm7-css-ok',
    method: 'tools/call',
    params: {
      name: 'ting_studio_compile_css',
      arguments: {
        scopeId: 'ab12cd34ef',
        globalCss: '.hero-card { color: #fff; border-radius: 12px; }',
        nodeCss: { 'play-1': 'letter-spacing: 0.08em;' },
      },
    },
  });
  assert.equal(cssOk.result.isError, false);
  const cssOkData = JSON.parse(cssOk.result.content[0].text);
  assert.equal(cssOkData.hasErrors, false);
  assert.match(cssOkData.cssText, /\.ting-scope-ab12cd34ef \.hero-card/);
  assert.match(cssOkData.cssText, /\[data-ting-node="play-1"\]/);
  assert.match(cssOkData.cssHash, /^[0-9a-f]{64}$/);

  const cssBad = await server.handleRequest({
    jsonrpc: '2.0',
    id: 'm7-css-bad',
    method: 'tools/call',
    params: {
      name: 'ting_studio_compile_css',
      arguments: {
        scopeId: 'ab12cd34ef',
        globalCss:
          '@import url("https://evil.example/x.css"); body { color: red; } .box { position: fixed; background: url(data:image/svg+xml;base64,PHN2Zz4=); }',
      },
    },
  });
  const cssBadData = JSON.parse(cssBad.result.content[0].text);
  assert.equal(cssBadData.hasErrors, true);
  assert.ok(cssBadData.diagnostics.some((d) => d.code === 'CSS_BLOCKED_AT_RULE'));
  assert.ok(cssBadData.diagnostics.some((d) => d.code === 'CSS_DISALLOWED_SELECTOR'));
  assert.ok(cssBadData.diagnostics.some((d) => d.code === 'CSS_FIXED_POSITION_BLOCKED'));
  assert.ok(cssBadData.diagnostics.some((d) => d.code === 'CSS_UNSAFE_VALUE'));

  // Offline widget security validator
  const widgetOk = await server.handleRequest({
    jsonrpc: '2.0',
    id: 'm7-widget-ok',
    method: 'tools/call',
    params: {
      name: 'ting_studio_validate_widget',
      arguments: {
        manifest: {
          schemaVersion: 'ting.widget.v1',
          id: 'server-ticker',
          name: 'Server Ticker',
          version: '1.0.0',
          sandboxPolicy: 'allow-scripts',
          capabilities: ['serverStatus.read'],
        },
        inlineBundle: {
          html: '<div id="ticker">Online</div>',
          css: '#ticker { color: #2dd4bf; }',
          js: 'export function mount(root) { root.textContent = "Ready"; }',
        },
      },
    },
  });
  assert.equal(JSON.parse(widgetOk.result.content[0].text).valid, true);

  const widgetBad = await server.handleRequest({
    jsonrpc: '2.0',
    id: 'm7-widget-bad',
    method: 'tools/call',
    params: {
      name: 'ting_studio_validate_widget',
      arguments: {
        manifest: {
          schemaVersion: 'ting.widget.v1',
          id: 'evil-widget',
          name: 'Evil Widget',
          version: '1.0.0',
          sandboxPolicy: 'allow-scripts allow-same-origin',
          capabilities: ['serverStatus.read', 'exec:shell'],
        },
        inlineBundle: {
          html: '<script>alert(1)</script>',
          js: 'eval("1+1"); fetch("https://evil.example"); window.top.location = "https://evil.example";',
        },
      },
    },
  });
  const widgetBadData = JSON.parse(widgetBad.result.content[0].text);
  assert.equal(widgetBadData.valid, false);
  assert.ok(widgetBadData.diagnostics.some((d) => d.code === 'WIDGET_INVALID_SANDBOX'));
  assert.ok(widgetBadData.diagnostics.some((d) => d.code === 'WIDGET_UNKNOWN_CAPABILITY'));
  assert.ok(widgetBadData.diagnostics.some((d) => d.code === 'WIDGET_FORBIDDEN_EVAL'));
  assert.ok(widgetBadData.diagnostics.some((d) => d.code === 'WIDGET_FORBIDDEN_FETCH'));
  assert.ok(widgetBadData.diagnostics.some((d) => d.code === 'WIDGET_FORBIDDEN_WINDOW_TOP'));
  assert.ok(widgetBadData.diagnostics.some((d) => d.code === 'WIDGET_FORBIDDEN_HTML'));
});

test('M7B: Studio v1 tool routing, TING_AGENT_TOKEN Bearer auth, 202 approval_required, 409/422 errors, and secret redaction', async () => {
  const seen = [];
  const agentToken = 'ting_stu_super_secret_agent_token_001';
  const server = createMcpServer({
    origin: 'https://ting.gg',
    agentToken,
    fetchImpl: async (url, init) => {
      seen.push({ url, method: init.method, headers: init.headers, body: init.body });
      if (url.endsWith('/api/v1/studio/projects/p-conflict/operations')) {
        return mockJsonResponse(409, {
          code: 'revision_conflict',
          error: `Stale revision for ${agentToken}`,
          currentRevision: 'rev-99',
        });
      }
      if (url.endsWith('/api/v1/studio/projects/p-invalid/operations')) {
        return mockJsonResponse(422, {
          code: 'validation_failed',
          error: 'Invalid node coordinates',
        });
      }
      if (url.endsWith('/api/v1/studio/projects/p-1?view=full')) {
        return mockJsonResponse(200, { project: { schemaVersion: 'ting.studio-project.v1', metadata: { name: 'Example' } } });
      }
      if (url.endsWith('/api/v1/studio/templates')) {
        return mockJsonResponse(202, {
          code: 'approval_required',
          approvalId: 'appr-123',
          approval_token: 'secret_appr_tok_999',
          status: 'pending',
          reviewUrl: 'https://ting.gg/studio?approval=appr-123',
        });
      }
      return mockJsonResponse(200, { ok: true, url });
    },
  });

  // 1. ting_studio_apply_operations sends If-Match, Idempotency-Key, and Bearer ting_stu_...
  const opsOk = await server.handleRequest({
    jsonrpc: '2.0',
    id: 'm7-ops-ok',
    method: 'tools/call',
    params: {
      name: 'ting_studio_apply_operations',
      arguments: {
        projectId: 'p-1',
        baseRevision: 'rev-1',
        idempotencyKey: 'idem-abc-123',
        operations: [{ op: 'node.update', nodeId: 'play-1', props: { text: 'LAUNCH' } }],
      },
    },
  });
  assert.equal(opsOk.result.isError, false);
  const opsReq = seen.at(-1);
  assert.equal(opsReq.url, 'https://ting.gg/api/v1/studio/projects/p-1/operations');
  assert.equal(opsReq.headers.Authorization, `Bearer ${agentToken}`);
  assert.equal(opsReq.headers['If-Match'], 'rev-1');
  assert.equal(opsReq.headers['Idempotency-Key'], 'idem-abc-123');

  // 2. 409 revision_conflict translated & token redacted
  const opsConflict = await server.handleRequest({
    jsonrpc: '2.0',
    id: 'm7-ops-409',
    method: 'tools/call',
    params: {
      name: 'ting_studio_apply_operations',
      arguments: {
        projectId: 'p-conflict',
        baseRevision: 'rev-1',
        operations: [{ op: 'node.update', nodeId: 'play-1' }],
      },
    },
  });
  assert.equal(opsConflict.result.isError, true);
  assert.match(opsConflict.result.content[0].text, /HTTP 409 Conflict \(revision_conflict\)/);
  assert.doesNotMatch(opsConflict.result.content[0].text, new RegExp(agentToken));
  assert.match(opsConflict.result.content[0].text, /\[REDACTED\]/);

  // 3. 422 validation_failed translated
  const opsInvalid = await server.handleRequest({
    jsonrpc: '2.0',
    id: 'm7-ops-422',
    method: 'tools/call',
    params: {
      name: 'ting_studio_apply_operations',
      arguments: {
        projectId: 'p-invalid',
        operations: [{ op: 'node.update', nodeId: 'play-1' }],
      },
    },
  });
  assert.equal(opsInvalid.result.isError, true);
  assert.match(opsInvalid.result.content[0].text, /HTTP 422 Validation Failed/);

  // 4. ting_studio_save_template public visibility requires confirm: true, then returns 202 approval_required cleanly
  const tmplNoConfirm = await server.handleRequest({
    jsonrpc: '2.0',
    id: 'm7-tmpl-no-confirm',
    method: 'tools/call',
    params: {
      name: 'ting_studio_save_template',
      arguments: { projectId: 'p-1', name: 'Community SciFi', visibility: 'public' },
    },
  });
  assert.equal(tmplNoConfirm.result.isError, true);
  assert.match(tmplNoConfirm.result.content[0].text, /confirm === true/);
  assert.equal(seen.some(r => r.url.includes('/templates') || r.url.includes('?view=full')), false);

  const tmplApproval = await server.handleRequest({
    jsonrpc: '2.0',
    id: 'm7-tmpl-202',
    method: 'tools/call',
    params: {
      name: 'ting_studio_save_template',
      arguments: { projectId: 'p-1', name: 'Community SciFi', visibility: 'public', confirm: true },
    },
  });
  assert.equal(tmplApproval.result.isError, false);
  assert.deepEqual(JSON.parse(seen.at(-1).body), {
    name: 'Community SciFi', isPublic: true,
    project: { schemaVersion: 'ting.studio-project.v1', metadata: { name: 'Example' } },
  });
  const approvalPayload = JSON.parse(tmplApproval.result.content[0].text);
  assert.equal(approvalPayload.httpStatus, 202);
  assert.equal(approvalPayload.status, 'pending');
  assert.equal(approvalPayload.approvalRequired, true);
  assert.equal(approvalPayload.approvalId, 'appr-123');
  assert.doesNotMatch(tmplApproval.result.content[0].text, /secret_appr_tok_999/);

  // 5. ting_studio_import_package hits canonical /api/v1/studio/import/inspect and /api/v1/studio/import
  await server.handleRequest({
    jsonrpc: '2.0',
    id: 'm7-imp-inspect',
    method: 'tools/call',
    params: {
      name: 'ting_studio_import_package',
      arguments: { projectId: 'p-1', format: 'css', packageData: '.btn { color: #fff; }', inspectOnly: true },
    },
  });
  assert.equal(seen.at(-1).url, 'https://ting.gg/api/v1/studio/import/inspect');
  assert.deepEqual(JSON.parse(seen.at(-1).body), {
    kind: 'css',
    cssText: '.btn { color: #fff; }',
    projectId: 'p-1',
  });

  await server.handleRequest({
    jsonrpc: '2.0',
    id: 'm7-imp-run',
    method: 'tools/call',
    params: {
      name: 'ting_studio_import_package',
      arguments: { projectId: 'p-1', format: 'tingstudio', packageData: 'UEsDBAo=', inspectOnly: false },
    },
  });
  assert.equal(seen.at(-1).url, 'https://ting.gg/api/v1/studio/import');
  assert.deepEqual(JSON.parse(seen.at(-1).body), {
    kind: 'package',
    packageBase64: 'UEsDBAo=',
    projectId: 'p-1',
  });

  // 6. ting_studio_manage_session + ting_studio_release_preflight + binary ZIP export
  await server.handleRequest({
    jsonrpc: '2.0',
    id: 'm7-sess-start',
    method: 'tools/call',
    params: {
      name: 'ting_studio_manage_session',
      arguments: { projectId: 'p-1', action: 'start', goal: 'Build RPG launcher' },
    },
  });
  assert.equal(seen.at(-1).url, 'https://ting.gg/api/v1/studio/projects/p-1/ai-sessions');
  assert.equal(JSON.parse(seen.at(-1).body).clientName, 'ting-mcp');

  await server.handleRequest({
    jsonrpc: '2.0',
    id: 'm7-sess-req-appr',
    method: 'tools/call',
    params: {
      name: 'ting_studio_manage_session',
      arguments: {
        projectId: 'p-1',
        action: 'request_approval',
        sessionId: 'sess-1',
        targetAction: 'design.activate',
        targetId: 'rev-42',
        summary: 'Activate live launcher revision',
        payload: { projectId: 'p-1', revisionId: 'rev-42' },
      },
    },
  });
  assert.equal(seen.at(-1).url, 'https://ting.gg/api/v1/studio/projects/p-1/ai-sessions/sess-1/approvals');
  assert.equal(JSON.parse(seen.at(-1).body).targetId, 'rev-42');

  await server.handleRequest({
    jsonrpc: '2.0',
    id: 'm7-preflight',
    method: 'tools/call',
    params: {
      name: 'ting_studio_release_preflight',
      arguments: { projectId: 'p-1' },
    },
  });
  assert.equal(seen.at(-1).url, 'https://ting.gg/api/v1/studio/projects/p-1/releases/preflight');
});

test('ting_studio_export_package passes ?format= query param and returns structured binary metadata for application/zip', async () => {
  const seen = [];
  const fakeZipBytes = Buffer.from('PK\x03\x04fake-zip-archive-bytes', 'binary');
  const server = createMcpServer({
    origin: 'https://ting.gg',
    agentToken: 'ting_stu_test_export_token_000000000000',
    fetchImpl: async (url, init) => {
      seen.push({ url, method: init.method, body: init.body });
      if (url.includes('format=json')) {
        return mockJsonResponse(200, { ok: true, format: 'json', project: { schemaVersion: 'ting.studio-project.v1' } });
      }
      return new Response(fakeZipBytes, {
        status: 200,
        headers: {
          'Content-Type': 'application/zip',
          'Content-Disposition': 'attachment; filename="aether.tingstudio"',
          'X-Ting-Missing-Assets': '0',
        },
      });
    },
  });

  const jsonRes = await server.handleRequest({
    jsonrpc: '2.0',
    id: 'exp-json',
    method: 'tools/call',
    params: { name: 'ting_studio_export_package', arguments: { projectId: 'p-1', format: 'json' } },
  });
  assert.equal(jsonRes.result.isError, false);
  assert.match(seen.at(-1).url, /\?format=json&packageKind=project$/);
  assert.equal(JSON.parse(jsonRes.result.content[0].text).format, 'json');

  const zipRes = await server.handleRequest({
    jsonrpc: '2.0',
    id: 'exp-zip',
    method: 'tools/call',
    params: { name: 'ting_studio_export_package', arguments: { projectId: 'p-1', format: 'tingstudio' } },
  });
  assert.equal(zipRes.result.isError, false);
  assert.match(seen.at(-1).url, /\?format=tingstudio&packageKind=project$/);
  const parsedZip = JSON.parse(zipRes.result.content[0].text);
  assert.equal(parsedZip.ok, true);
  assert.equal(parsedZip.contentType, 'application/zip');
  assert.equal(parsedZip.bytes, fakeZipBytes.byteLength);
  assert.equal(parsedZip.filename, 'aether.tingstudio');
  assert.equal(parsedZip.missingAssetsHeader, '0');
  assert.equal(Buffer.from(parsedZip.base64, 'base64').equals(fakeZipBytes), true);
});

test('ting://openapi and ting_get_openapi_spec return non-truncated index and paginated/filtered slices for > 64 KiB specs', async () => {
  const bigPaths = {};
  for (let i = 0; i < 40; i += 1) {
    bigPaths[`/api/v1/studio/mock-${i}`] = {
      get: {
        operationId: `getMock${i}`,
        tags: [i % 2 === 0 ? 'Studio Projects' : 'Widgets'],
        summary: `Mock endpoint ${i}`,
        description: 'x'.repeat(1800),
      },
    };
  }
  const bigSpec = {
    openapi: '3.1.0',
    info: { title: 'Ting.gg API', version: '1.3.0' },
    servers: [{ url: 'https://ting.gg' }],
    tags: [{ name: 'Studio Projects' }, { name: 'Widgets' }],
    paths: bigPaths,
    components: {
      securitySchemes: { StudioBearer: { type: 'http', scheme: 'bearer' } },
      schemas: {
        WidgetManifestV1: { type: 'object', properties: { slug: { type: 'string' } } },
        StudioProjectV1: { type: 'object', properties: { schemaVersion: { type: 'string' } } },
      },
    },
  };
  assert.ok(Buffer.byteLength(JSON.stringify(bigSpec), 'utf8') > MAX_OUTPUT_BYTES);

  const server = createMcpServer({
    origin: 'https://ting.gg',
    fetchImpl: async () => mockJsonResponse(200, bigSpec),
  });

  // ting://openapi returns structured index (never opaque { truncated: true })
  const resRead = await server.handleRequest({
    jsonrpc: '2.0',
    id: 'oapi-res',
    method: 'resources/read',
    params: { uri: 'ting://openapi' },
  });
  const resBody = JSON.parse(resRead.result.contents[0].text);
  assert.equal(resBody.truncated, undefined);
  assert.equal(resBody.pathCount, 40);
  assert.equal(resBody.operationCount, 40);
  assert.deepEqual(resBody.schemaNames, ['WidgetManifestV1', 'StudioProjectV1']);
  assert.ok(Array.isArray(resBody.operations) && resBody.operations.length === 40);
  assert.ok(resBody.retrievalHint);

  // ting_get_openapi_spec({}) returns the same non-truncated index
  const toolIdx = await server.handleRequest({
    jsonrpc: '2.0',
    id: 'oapi-idx',
    method: 'tools/call',
    params: { name: 'ting_get_openapi_spec', arguments: {} },
  });
  assert.equal(toolIdx.result.isError, false);
  const idxBody = JSON.parse(toolIdx.result.content[0].text);
  assert.equal(idxBody.operationCount, 40);

  // Filter by tag + pagination
  const tagPage = await server.handleRequest({
    jsonrpc: '2.0',
    id: 'oapi-tag',
    method: 'tools/call',
    params: { name: 'ting_get_openapi_spec', arguments: { tag: 'Widgets', page: 2, limit: 8 } },
  });
  const tagBody = JSON.parse(tagPage.result.content[0].text);
  assert.equal(tagBody.total, 20);
  assert.equal(tagBody.page, 2);
  assert.equal(tagBody.limit, 8);
  assert.equal(tagBody.hasMore, true);
  assert.equal(Object.keys(tagBody.paths).length, 8);

  // Filter by operationId
  const opRes = await server.handleRequest({
    jsonrpc: '2.0',
    id: 'oapi-op',
    method: 'tools/call',
    params: { name: 'ting_get_openapi_spec', arguments: { operationId: 'getMock7' } },
  });
  const opBody = JSON.parse(opRes.result.content[0].text);
  assert.equal(opBody.total, 1);
  assert.ok(opBody.paths['/api/v1/studio/mock-7']?.get);

  // Filter by schemaName & view: 'schemas'
  const schemaRes = await server.handleRequest({
    jsonrpc: '2.0',
    id: 'oapi-schema',
    method: 'tools/call',
    params: { name: 'ting_get_openapi_spec', arguments: { schemaName: 'WidgetManifestV1' } },
  });
  const schemaBody = JSON.parse(schemaRes.result.content[0].text);
  assert.equal(schemaBody.found, true);
  assert.ok(schemaBody.schema.properties.slug);

  const schemasList = await server.handleRequest({
    jsonrpc: '2.0',
    id: 'oapi-schemas',
    method: 'tools/call',
    params: { name: 'ting_get_openapi_spec', arguments: { view: 'schemas', page: 1, limit: 1 } },
  });
  const schemasBody = JSON.parse(schemasList.result.content[0].text);
  assert.equal(schemasBody.total, 2);
  assert.equal(schemasBody.hasMore, true);
  assert.equal(Object.keys(schemasBody.schemas).length, 1);
});

test('ting_studio_upsert_widget falls back 404 -> POST for slugs, fails closed on missing UUIDs', async () => {
  const calls = [];
  const server = createMcpServer({
    origin: 'https://ting.gg',
    agentToken: 'ting_stu_test_widget_token_000000000000',
    fetchImpl: async (url, init) => {
      calls.push({ url, method: init.method });
      if (init.method === 'PATCH') {
        return mockJsonResponse(404, { ok: false, code: 'not_found', error: 'Widget not found.' });
      }
      if (init.method === 'POST') {
        return mockJsonResponse(201, { ok: true, widget: { id: 'w-uuid', slug: 'my-slug' } });
      }
      return mockJsonResponse(500, { error: 'unexpected' });
    },
  });

  const manifest = {
    schemaVersion: 'ting.widget.v1',
    id: 'my-slug',
    slug: 'my-slug',
    name: 'My Widget',
    version: '1.0.0',
    sandboxPolicy: 'allow-scripts',
    capabilities: [],
    defaultSize: { w: 200, h: 100 },
    configSchema: {},
    files: { js: 'widget.js' },
  };
  const inlineBundle = { js: 'console.log("ok");' };

  // Non-UUID slug returning 404 falls back to POST
  const slugRes = await server.handleRequest({
    jsonrpc: '2.0',
    id: 'w-slug',
    method: 'tools/call',
    params: {
      name: 'ting_studio_upsert_widget',
      arguments: { widgetId: 'my-slug', manifest, inlineBundle },
    },
  });
  assert.equal(slugRes.result.isError, false);
  assert.deepEqual(
    calls.map((c) => `${c.method} ${new URL(c.url).pathname}`),
    ['PATCH /api/v1/studio/widgets/my-slug', 'POST /api/v1/studio/widgets'],
  );

  // Missing UUID keeps 404 fail-closed (no POST fallback)
  calls.length = 0;
  const missingUuid = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
  const uuidRes = await server.handleRequest({
    jsonrpc: '2.0',
    id: 'w-uuid',
    method: 'tools/call',
    params: {
      name: 'ting_studio_upsert_widget',
      arguments: { widgetId: missingUuid, manifest, inlineBundle },
    },
  });
  assert.equal(uuidRes.result.isError, true);
  assert.match(uuidRes.result.content[0].text, /404/);
  assert.deepEqual(
    calls.map((c) => `${c.method} ${new URL(c.url).pathname}`),
    [`PATCH /api/v1/studio/widgets/${missingUuid}`],
  );
});

test('Large > 64 KiB export omits base64 and preserves signed downloadUrl without bearer leak; delivery="url" forwards query', async () => {
  const hugeZip = Buffer.alloc(60 * 1024, 0x42); // base64 is ~80 KiB > 64 KiB
  const grantToken = 'eyJ3aWQiOiJ3MSIsImV4cCI6OTk5OTk5OTk5OX0.AbCdEf0123456789_-xyz';
  const downloadPath = `/api/v1/studio/projects/p-1/export?format=tingstudio&packageKind=project&grant=${grantToken}`;
  const expiresAt = '2026-12-22T23:00:00.000Z';
  const agentToken = 'ting_stu_secret_export_bearer_9999999999';
  const seen = [];

  assert.equal(redactSecrets(downloadPath, [agentToken]), downloadPath);

  const server = createMcpServer({
    origin: 'https://ting.gg',
    agentToken,
    fetchImpl: async (url, init) => {
      seen.push({ url, body: init.body ? JSON.parse(init.body) : null });
      if (url.includes('delivery=url')) {
        return mockJsonResponse(200, {
          ok: true,
          format: 'tingstudio',
          packageKind: 'project',
          bytes: hugeZip.byteLength,
          sha256: 'a'.repeat(64),
          filename: 'huge.tingstudio',
          downloadUrl: downloadPath,
          expiresAt,
        });
      }
      return new Response(hugeZip, {
        status: 200,
        headers: {
          'Content-Type': 'application/zip',
          'Content-Disposition': 'attachment; filename="huge.tingstudio"',
          'X-Ting-Missing-Assets': '0',
          'X-Ting-Download-Url': downloadPath,
          'X-Ting-Download-Expires-At': expiresAt,
        },
      });
    },
  });

  // Auto mode binary > 64 KiB falls back to metadata + downloadUrl (no base64, no bearer leak)
  const autoRes = await server.handleRequest({
    jsonrpc: '2.0',
    id: 'exp-big',
    method: 'tools/call',
    params: { name: 'ting_studio_export_package', arguments: { projectId: 'p-1', format: 'tingstudio' } },
  });
  assert.equal(autoRes.result.isError, false);
  const autoBody = JSON.parse(autoRes.result.content[0].text);
  assert.equal(autoBody.base64Omitted, true);
  assert.equal(autoBody.downloadMethod, 'GET');
  assert.equal(autoBody.downloadPath, downloadPath);
  assert.equal(autoBody.downloadUrl, `https://ting.gg${downloadPath}`);
  assert.equal(autoBody.expiresAt, expiresAt);
  assert.ok(autoBody.actionHint);
  assert.ok(autoBody.downloadUrl.includes(`grant=${grantToken}`));
  assert.doesNotMatch(autoRes.result.content[0].text, /ting_stu_/);

  // Explicit delivery: "url" + revisionId
  const urlModeRes = await server.handleRequest({
    jsonrpc: '2.0',
    id: 'exp-url',
    method: 'tools/call',
    params: {
      name: 'ting_studio_export_package',
      arguments: {
        projectId: 'p-1',
        format: 'tingstudio',
        delivery: 'url',
        revisionId: '11111111-2222-4333-8444-555555555555',
      },
    },
  });
  assert.equal(urlModeRes.result.isError, false);
  assert.match(seen.at(-1).url, /revision=11111111-2222-4333-8444-555555555555/);
  assert.match(seen.at(-1).url, /delivery=url/);
  assert.equal(seen.at(-1).body.delivery, 'url');
  const urlModeBody = JSON.parse(urlModeRes.result.content[0].text);
  assert.equal(urlModeBody.downloadUrl, `https://ting.gg${downloadPath}`);
  assert.equal(urlModeBody.downloadMethod, 'GET');
});

test('Enriched ting://widget-sdk/v1, ting://import-export/v1, and ting://studio/capabilities resources expose required contracts', async () => {
  const server = createMcpServer({ origin: 'https://ting.gg' });
  const readRes = async (uri, id) => {
    const res = await server.handleRequest({
      jsonrpc: '2.0',
      id,
      method: 'resources/read',
      params: { uri },
    });
    return JSON.parse(res.result.contents[0].text);
  };

  const widgetSdk = await readRes('ting://widget-sdk/v1', 'r-w');
  assert.ok(widgetSdk.manifestSchema?.fields?.defaultSize);
  assert.equal(widgetSdk.manifestSchema?.fields?.configSchema?.format, 'flat-field-map');
  assert.ok(widgetSdk.manifestSchema?.fields?.files);
  assert.ok(widgetSdk.exampleManifest?.defaultSize?.w);
  assert.ok(widgetSdk.upsertBehavior);

  // Validate exampleManifest passes offline validator
  const valRes = await server.handleRequest({
    jsonrpc: '2.0',
    id: 'w-val-ex',
    method: 'tools/call',
    params: { name: 'ting_studio_validate_widget', arguments: { manifest: widgetSdk.exampleManifest } },
  });
  assert.equal(JSON.parse(valRes.result.content[0].text).valid, true);

  const importExport = await readRes('ting://import-export/v1', 'r-ie');
  assert.equal(importExport.manifestJsonSchema?.format, 'ting.studio-package.v1');
  assert.ok(importExport.inlineDataUriPolicy);
  assert.ok(importExport.largeExportDelivery?.endpoint?.includes('grant='));

  const caps = await readRes('ting://studio/capabilities', 'r-cap');
  assert.equal(caps.httpLimits?.maxMcpRequestBytes, 4_194_304);
  assert.equal(caps.httpLimits?.maxMcpResponseBytes, 65_536);
  assert.equal(caps.createProjectResponseIdField, 'id');
  assert.ok(caps.supportedOperationTypes?.core?.includes('addNode'));
  assert.ok(caps.supportedOperationTypes?.aliases?.includes('token.set'));
});
