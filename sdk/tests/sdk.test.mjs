import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { MessageChannel } from 'node:worker_threads';

import {
  createTingStudioClient,
  OperationBatchBuilder,
  TingStudioError,
  isApprovalRequiredError,
  redactSecrets,
  resolveApiOrigin,
  STUDIO_SCOPES,
  SUPPORTED_LOCALES,
} from '../src/index.ts';
import {
  defineTingWidget,
  createWidgetRpcClient,
  WIDGET_RPC_PROTOCOL,
} from '../src/widget-sdk.ts';
import {
  validateStudioProjectOffline,
  validateWidgetManifestOffline,
  STUDIO_LIMITS,
} from '../src/schemas.ts';
import {
  createLauncherBridgeClient,
  validateBridgeAction,
  parseHostStateMessage,
  BRIDGE_SUPPORTED_LOCALES,
  LAUNCHER_BRIDGE_PROTOCOL,
} from '../src/bridge.ts';

function startMockStudioServer(handler) {
  return new Promise((resolve) => {
    const server = http.createServer(async (req, res) => {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const rawBody = Buffer.concat(chunks);
      const url = new URL(req.url || '/', 'http://127.0.0.1');
      await handler({ req, res, url, rawBody });
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        origin: `http://127.0.0.1:${addr.port}`,
        close: () => new Promise((done) => server.close(done)),
      });
    });
  });
}

test('parts, project views and approval responses match the Studio wire format', async () => {
  const parts = { layout: 'mmorpg', play: 'fps', patches: 'scifi' };
  const builder = new OperationBatchBuilder().buildFromParts(parts);
  const snapshot = structuredClone(parts);
  parts.play = 'rpg';
  assert.deepEqual(builder.build(), [{ type: 'buildFromParts', parts: snapshot }]);
  for (const bad of [{}, { layout: 'fantasy' }, { unsupported: 'rpg' }]) {
    assert.throws(() => builder.buildFromParts(bad), /valid launcher parts/);
  }

  const approval = { id: 'review', reviewUrl: '/studio?tab=developers&approval=review', status: 'pending' };
  const studio = createTingStudioClient({
    fetch: async (url, init) => {
      const path = new URL(url).pathname;
      if (path.endsWith('/activate')) {
        return Response.json({ ok: false, code: 'approval_required', approval }, { status: 202 });
      }
      if (path.endsWith('/preview')) {
        assert.deepEqual(JSON.parse(init.body), { ttlMinutes: 30, simulatedHostState: { activity: 'repairing' } });
        return Response.json({ id: 'example', previewUrl: '/launcher-runtime/example?preview=fixture' });
      }
      if (path.endsWith('/approvals/review')) return Response.json({ ok: true, approval });
      assert.equal(new URL(url).searchParams.get('view'), 'summary');
      return Response.json({
        ok: true, id: 'example', name: 'Aether', view: 'summary',
        currentRevision: 4, currentRevisionId: 'r4', nodeCount: 12,
      }, { headers: { ETag: '"rev-4"' } });
    },
  });
  const view = await studio.projects.get('example', { view: 'summary' });
  assert.equal(view.currentRevision, 4);
  assert.equal(view.currentRevisionId, 'r4');
  assert.equal(view.revisionNumber, 4);
  assert.equal(view.etag, '"rev-4"');
  assert.equal(view.project, undefined);
  const preview = await studio.previews.create('example', {
    ttlMinutes: 30, simulatedHostState: { activity: 'repairing' }, locale: 'pl',
  });
  assert.equal(preview.previewUrl, '/launcher-runtime/example?preview=fixture&locale=pl');
  assert.deepEqual((await studio.sessions.getApproval('example', 'session', 'review')).approval, approval);
  await assert.rejects(studio.revisions.activate('example', 'r4'), err =>
    isApprovalRequiredError(err) && err.approvalId === approval.id && err.reviewUrl === approval.reviewUrl);
  const pending = await studio.revisions.activate('example', 'r4', { throwOnApprovalRequired: false });
  assert.equal(pending.approvalId, approval.id);
  assert.equal(pending.reviewUrl, approval.reviewUrl);
});

test('resolveApiOrigin enforces HTTPS and redactSecrets scrubs ting_stu_, ting_pub_, and approval tokens', () => {
  assert.equal(resolveApiOrigin(undefined), 'https://ting.gg');
  assert.equal(resolveApiOrigin('https://staging.ting.gg/path'), 'https://staging.ting.gg');
  assert.equal(resolveApiOrigin('http://127.0.0.1:3000'), 'http://127.0.0.1:3000');
  assert.equal(resolveApiOrigin('http://localhost:8787'), 'http://localhost:8787');
  assert.throws(() => resolveApiOrigin('http://ting.gg'), /HTTPS is required/);
  assert.throws(() => resolveApiOrigin('https://user:pass@ting.gg'), /credentials/);
  assert.throws(() => resolveApiOrigin('not-a-url'), /valid URL/);

  const raw = [
    'Authorization: Bearer ting_stu_live_secret_token_999',
    'Publisher: ting_pub_live_secret_888',
    'approval_token=appr_secret_777',
    '{"approvalToken":"appr_secret_666","secret":"s123"}',
    'Cookie: ting_session=sess_abc123',
  ].join('\n');
  const clean = redactSecrets(raw, ['extra_secret_val']);
  assert.doesNotMatch(clean, /live_secret_token_999/);
  assert.doesNotMatch(clean, /live_secret_888/);
  assert.doesNotMatch(clean, /appr_secret_777/);
  assert.doesNotMatch(clean, /appr_secret_666/);
  assert.doesNotMatch(clean, /sess_abc123/);
  assert.match(clean, /ting_pub_\[REDACTED\]/);
  assert.match(clean, /\[REDACTED\]/);
});

test('OperationBatchBuilder builds all fluent Studio operations immutably and enforces 250-op cap', () => {
  const builder = new OperationBatchBuilder()
    .addNode({ id: 'n1', kind: 'text', name: 'Hero', parentId: 'root' }, { parentId: 'root', index: 0 })
    .updateNode('n1', { name: 'Hero Title' })
    .moveNode('n1', { x: 40, y: 24, zIndex: 10 })
    .resizeNode('n1', { w: 320, h: 48 })
    .reparentNode('n1', 'header', { index: 1 })
    .deleteNode('obsolete-1')
    .setNodeStyle('n1', { textColor: '#FFFFFF', fontSize: 32 })
    .setNodeProps('n1', { text: 'Aether Odyssey' })
    .setNodeLayout('n1', { mode: 'flex', direction: 'row', gap: 12 })
    .setToken('colors', 'accent', '#2DD4BF')
    .setToken('radii.button', 12)
    .setGlobalCss('.cta { border-radius: 12px; }')
    .setComponentCss('comp-card', '.card { padding: 16px; }')
    .setNodeCss('n1', 'letter-spacing: 0.04em;')
    .upsertComponent({ id: 'comp-card', name: 'Card', rootNodeId: 'c-root', nodes: {} })
    .instantiateComponent('comp-card', 'root', { nodeId: 'inst-1', variantId: 'compact' })
    .upsertWidget({
      id: 'w-ticker',
      slug: 'server-ticker',
      name: 'Ticker',
      version: '1.0.0',
      sandboxPolicy: 'allow-scripts',
      capabilities: ['serverStatus.read'],
    })
    .upsertPage({ id: 'patch-notes', label: 'Patch Notes', rootNodeId: 'root-patch' })
    .upsertNavMenu({ id: 'main-nav', name: 'Main Nav', items: [] })
    .updateMetadata({ name: 'Aether Odyssey Launcher', defaultLocale: 'fr' });

  const ops = builder.build();
  assert.equal(ops.length, 20);
  assert.deepEqual(ops[9], { type: 'setToken', path: 'colors.accent', value: '#2DD4BF' });
  assert.deepEqual(ops[10], { type: 'setToken', path: 'radii.button', value: 12 });
  assert.equal(ops[0].type, 'addNode');
  assert.equal(ops[19].type, 'updateMetadata');

  // Mutating returned array does not mutate builder state
  ops.pop();
  assert.equal(builder.length, 20);

  const huge = new OperationBatchBuilder();
  for (let i = 0; i < STUDIO_LIMITS.maxOpsPerBatch; i += 1) {
    huge.setGlobalCss(`.a${i} { color: #fff; }`);
  }
  assert.throws(() => huge.setGlobalCss('.overflow { color: #000; }'), /cannot exceed 250/);
});

test('createTingStudioClient live loopback HTTP integration across all 12 namespaces, headers, retries, and typed errors', async () => {
  const token = 'ting_stu_integration_secret_abc12345';
  const requests = [];
  let flakyGetCount = 0;
  let rateLimitedIdemCount = 0;
  let nonIdempotentPostCount = 0;

  const srv = await startMockStudioServer(({ req, res, url, rawBody }) => {
    const bodyText = rawBody.toString('utf8');
    requests.push({
      method: req.method,
      path: url.pathname + url.search,
      headers: req.headers,
      bodyText,
    });

    // Flaky GET -> 503 once then 200
    if (req.method === 'GET' && url.pathname === '/api/v1/studio/projects') {
      flakyGetCount += 1;
      if (flakyGetCount === 1) {
        res.writeHead(503, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ code: 'service_unavailable', error: 'Transient blip' }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ projects: [{ id: 'proj-1', name: 'Aether' }] }));
      return;
    }

    // Project GET with ETag
    if (req.method === 'GET' && url.pathname === '/api/v1/studio/projects/proj-1') {
      res.writeHead(200, { 'Content-Type': 'application/json', ETag: '"rev-3"' });
      res.end(JSON.stringify({ project: { schemaVersion: 'ting.studio-project.v1' }, revisionNumber: 3 }));
      return;
    }

    // Operations apply: conflict, validation error, idempotent 429 retry, and success
    if (req.method === 'POST' && url.pathname === '/api/v1/studio/projects/proj-conflict/operations') {
      res.writeHead(409, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          code: 'revision_conflict',
          error: `Stale baseRevision for token ${token}`,
          currentRevision: 7,
        }),
      );
      return;
    }
    if (req.method === 'POST' && url.pathname === '/api/v1/studio/projects/proj-invalid/operations') {
      res.writeHead(422, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          code: 'validation_failed',
          error: 'Atomic batch rolled back',
          diagnostics: [{ code: 'UNSAFE_URL', severity: 'error', path: '$.nodes.n1.props.url', message: 'HTTPS only' }],
        }),
      );
      return;
    }
    if (req.method === 'POST' && url.pathname === '/api/v1/studio/projects/proj-1/operations') {
      if (req.headers['idempotency-key'] === 'idem-retry-429') {
        rateLimitedIdemCount += 1;
        if (rateLimitedIdemCount === 1) {
          res.writeHead(429, { 'Content-Type': 'application/json', 'Retry-After': '0' });
          res.end(JSON.stringify({ code: 'rate_limited', error: 'Slow down' }));
          return;
        }
      }
      res.writeHead(201, { 'Content-Type': 'application/json', ETag: '"rev-4"' });
      res.end(JSON.stringify({ revisionId: 'rev-uuid-4', revisionNumber: 4, diagnostics: [] }));
      return;
    }

    // Non-idempotent POST 503 must NOT retry
    if (req.method === 'POST' && url.pathname === '/api/v1/studio/projects') {
      nonIdempotentPostCount += 1;
      res.writeHead(503, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ code: 'service_unavailable', error: 'Do not double create' }));
      return;
    }

    // 202 approval_required on live activation
    if (req.method === 'POST' && url.pathname === '/api/v1/studio/projects/proj-1/revisions/rev-4/activate') {
      res.writeHead(202, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          code: 'approval_required',
          approvalId: 'appr-901',
          reviewUrl: 'https://ting.gg/studio?approval=appr-901',
          error: 'Human owner approval required before live activation',
        }),
      );
      return;
    }

    // 402 subscription_required on release promote
    if (req.method === 'POST' && url.pathname === '/api/v1/studio/projects/proj-free/releases/promote') {
      res.writeHead(402, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          code: 'subscription_required',
          error: 'Paid Ting Studio plan required to promote live releases',
        }),
      );
      return;
    }

    // Binary ZIP export
    if (req.method === 'POST' && url.pathname === '/api/v1/studio/projects/proj-1/export') {
      const fakeZip = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x01, 0x02]);
      res.writeHead(200, { 'Content-Type': 'application/zip' });
      res.end(fakeZip);
      return;
    }

    // Default 200 JSON echo
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, method: req.method, path: url.pathname }));
  });

  try {
    const studio = createTingStudioClient({
      origin: srv.origin,
      token,
      retryBaseDelayMs: 5,
      maxRetries: 2,
    });

    // 1. Safe GET retry recovers from transient 503
    const listed = await studio.projects.list({ limit: 10 });
    assert.equal(listed.projects[0].id, 'proj-1');
    assert.equal(flakyGetCount, 2);
    assert.equal(requests[0].headers.authorization, `Bearer ${token}`);

    // 2. Non-idempotent POST does NOT retry on 503
    await assert.rejects(
      studio.projects.create({ name: 'No Duplicate' }),
      (err) => err instanceof TingStudioError && err.status === 503,
    );
    assert.equal(nonIdempotentPostCount, 1);

    // 3. GET project captures ETag, then operations.apply forwards If-Match & Idempotency-Key and retries 429
    const proj = await studio.projects.get('proj-1', { view: 'summary' });
    assert.equal(proj.etag, '"rev-3"');
    assert.equal(proj.revisionNumber, 3);

    const batch = new OperationBatchBuilder().setToken('colors', 'accent', '#2DD4BF');
    const applied = await studio.operations.apply('proj-1', {
      baseRevision: 3,
      ifMatch: proj.etag,
      idempotencyKey: 'idem-retry-429',
      summary: 'Update accent color',
      operations: batch,
    });
    assert.equal(applied.revisionNumber, 4);
    assert.equal(applied.etag, '"rev-4"');
    assert.equal(rateLimitedIdemCount, 2);
    const opReq = requests.find((r) => r.path === '/api/v1/studio/projects/proj-1/operations');
    assert.equal(opReq.headers['if-match'], '"rev-3"');
    assert.equal(opReq.headers['idempotency-key'], 'idem-retry-429');

    // 4. 409 revision_conflict exposes currentRevision and redacts secret token
    await assert.rejects(
      studio.operations.apply('proj-conflict', {
        baseRevision: 1,
        operations: [{ type: 'setGlobalCss', css: '.a { color: #fff; }' }],
      }),
      (err) => {
        assert.ok(err instanceof TingStudioError);
        assert.equal(err.status, 409);
        assert.equal(err.code, 'revision_conflict');
        assert.equal(err.currentRevision, 7);
        assert.doesNotMatch(err.message, new RegExp(token));
        assert.match(err.message, /\[REDACTED\]/);
        return true;
      },
    );

    // 5. 422 validation_failed exposes structured diagnostics
    await assert.rejects(
      studio.operations.apply('proj-invalid', {
        operations: [{ type: 'setGlobalCss', css: 'body { color: red; }' }],
      }),
      (err) => {
        assert.ok(err instanceof TingStudioError);
        assert.equal(err.status, 422);
        assert.equal(err.code, 'validation_failed');
        assert.equal(err.diagnostics[0].code, 'UNSAFE_URL');
        return true;
      },
    );

    // 6. 202 approval_required throws typed TingStudioError by default AND supports throwOnApprovalRequired: false
    await assert.rejects(studio.revisions.activate('proj-1', 'rev-4'), (err) => {
      assert.equal(isApprovalRequiredError(err), true);
      assert.equal(err.approvalId, 'appr-901');
      assert.equal(err.reviewUrl, 'https://ting.gg/studio?approval=appr-901');
      return true;
    });
    const softApproval = await studio.revisions.activate('proj-1', 'rev-4', {
      throwOnApprovalRequired: false,
    });
    assert.equal(softApproval.httpStatus, 202);
    assert.equal(softApproval.approvalRequired, true);
    assert.equal(softApproval.approvalId, 'appr-901');

    // 7. 402 subscription_required
    await assert.rejects(
      studio.releases.promote('proj-free', { releaseId: 'rel-1' }),
      (err) => err instanceof TingStudioError && err.status === 402 && err.code === 'subscription_required',
    );

    // 8. Remaining namespaces: components, widgets, assets (multipart), css, templates, packages (binary ZIP), previews, sessions, releases
    assert.equal((await studio.components.list({ scope: 'all' })).path, '/api/v1/studio/components');
    assert.equal((await studio.widgets.list({ scope: 'workspace' })).path, '/api/v1/studio/widgets');
    assert.equal(
      (await studio.assets.upload('proj-1', {
        file: new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
        filename: 'logo.png',
        mimeType: 'image/png',
        kind: 'logo',
      })).path,
      '/api/v1/studio/projects/proj-1/assets',
    );
    assert.equal(
      (await studio.css.compile({ scopeId: 'ab12cd34ef', globalCss: '.a { color: #fff; }' })).path,
      '/api/v1/studio/css/compile',
    );
    assert.equal((await studio.css.validate('proj-1')).path, '/api/v1/studio/projects/proj-1/css/validate');
    assert.equal((await studio.templates.list({ scope: 'official' })).path, '/api/v1/studio/templates');
    const zipBytes = await studio.packages.export('proj-1', { format: 'tingstudio' });
    assert.ok(zipBytes instanceof ArrayBuffer);
    assert.deepEqual(Array.from(new Uint8Array(zipBytes).slice(0, 4)), [0x50, 0x4b, 0x03, 0x04]);
    assert.equal(
      (await studio.packages.inspectImport({ kind: 'css', cssText: '.x { color: #fff; }' })).path,
      '/api/v1/studio/import/inspect',
    );
    assert.equal((await studio.previews.create('proj-1', { locale: 'fr', ttlMinutes: 30 })).path, '/api/v1/studio/projects/proj-1/preview');
    assert.equal(
      (await studio.sessions.start('proj-1', { clientName: 'sdk-test', goal: 'Design RPG launcher' })).path,
      '/api/v1/studio/projects/proj-1/ai-sessions',
    );
    assert.equal(
      (await studio.releases.preflight('proj-1')).path,
      '/api/v1/studio/projects/proj-1/releases/preflight',
    );
  } finally {
    await srv.close();
  }
});

test('@ting-gg/studio-sdk/widget-sdk defineTingWidget + MessageChannel ting.widget-rpc.v1 round-trip', async () => {
  const { port1: hostPort, port2: widgetPort } = new MessageChannel();
  const hostReceived = [];
  const lifecycleEvents = [];

  hostPort.on('message', (msg) => {
    hostReceived.push(msg);
    if (msg.type === 'rpc:request' && msg.capability === 'serverStatus.read') {
      hostPort.postMessage({
        type: 'rpc:response',
        reqId: msg.reqId,
        ok: true,
        result: { online: true, players: 412 },
      });
    }
  });

  const widget = defineTingWidget({
    id: 'server-ticker',
    version: '1.0.0',
    capabilities: ['serverStatus.read', 'events.emit'],
    preferredSize: { w: 280, h: 96 },
    onInit(ctx) {
      lifecycleEvents.push(`init:${ctx.init.locale}`);
    },
    onMount() {
      lifecycleEvents.push('mount');
    },
    onUpdate(update) {
      lifecycleEvents.push(`update:${update.locale ?? 'same'}`);
    },
    onUnmount() {
      lifecycleEvents.push('unmount');
    },
  });

  assert.equal(widget.protocol, WIDGET_RPC_PROTOCOL);
  const handle = widget.connectPort(widgetPort, { timeoutMs: 2000 });

  // Send host lifecycle messages
  hostPort.postMessage({
    type: 'init',
    payload: {
      protocol: WIDGET_RPC_PROTOCOL,
      widgetId: 'server-ticker',
      instanceId: 'inst-1',
      locale: 'pl',
      capabilities: ['serverStatus.read', 'events.emit'],
      config: { refreshMs: 5000 },
    },
  });
  hostPort.postMessage({ type: 'mount' });
  hostPort.postMessage({ type: 'update', payload: { locale: 'fr' } });

  const status = await handle.rpc.getServerStatus();
  assert.deepEqual(status, { online: true, players: 412 });

  // Undeclared capability fails closed locally before leaving widget
  await assert.rejects(handle.rpc.play(), /not declared in widget manifest/);

  // Event emission succeeds
  handle.rpc.emitEvent('ticker.clicked', { realm: 'EU-1' });

  // Unmount triggers callback and cleans up port
  hostPort.postMessage({ type: 'unmount' });
  await new Promise((r) => setTimeout(r, 25));

  assert.ok(hostReceived.some((m) => m.type === 'ready' && m.apiVersion === 1));
  assert.ok(hostReceived.some((m) => m.type === 'widget:event' && m.name === 'ticker.clicked'));
  assert.deepEqual(lifecycleEvents, ['init:pl', 'mount', 'update:fr', 'unmount']);
  hostPort.close();
});

test('@ting-gg/studio-sdk/schemas offline validators & 15 scopes / 10 locales constants', () => {
  assert.equal(STUDIO_SCOPES.length, 15);
  assert.equal(SUPPORTED_LOCALES.length, 10);
  assert.deepEqual(SUPPORTED_LOCALES, ['en', 'de', 'es', 'it', 'ar', 'zh', 'ja', 'ko', 'fr', 'pl']);

  const ok = validateStudioProjectOffline({
    schemaVersion: 'ting.studio-project.v1',
    metadata: { id: 'p1', name: 'Launcher', defaultLocale: 'fr' },
    pages: [{ id: 'home', label: 'Home', rootNodeId: 'root' }],
    nodes: {
      root: { id: 'root', kind: 'container', name: 'Root', parentId: null, children: ['btn'] },
      btn: { id: 'btn', kind: 'play-button', name: 'Play', parentId: 'root', props: { url: 'https://ting.gg' } },
    },
  });
  assert.equal(ok.valid, true);
  assert.equal(ok.nodeCount, 2);

  const bad = validateStudioProjectOffline({
    schemaVersion: 'ting.studio-project.v1',
    metadata: { id: 'p1', name: 'Launcher', defaultLocale: 'en', launcherExeName: 'CON' },
    pages: [{ id: 'home', label: 'Home', rootNodeId: 'root' }],
    nodes: {
      btn: { id: 'btn', kind: 'play-button', name: 'Play', parentId: null, props: { url: 'javascript:alert(1)' } },
    },
  });
  assert.equal(bad.valid, false);
  assert.ok(bad.diagnostics.some((d) => d.code === 'INVALID_EXE_NAME'));
  assert.ok(bad.diagnostics.some((d) => d.code === 'UNSAFE_URL'));

  const badWidget = validateWidgetManifestOffline(
    {
      schemaVersion: 'ting.widget.v1',
      id: 'w1',
      slug: 'bad-widget',
      version: '1.0.0',
      sandboxPolicy: 'allow-scripts allow-same-origin',
      capabilities: ['exec:shell'],
    },
    { html: '<script>evil()</script>', js: 'eval("1"); fetch("https://x.invalid");' },
  );
  assert.equal(badWidget.valid, false);
  assert.ok(badWidget.diagnostics.some((d) => d.code === 'WIDGET_INVALID_SANDBOX'));
  assert.ok(badWidget.diagnostics.some((d) => d.code === 'WIDGET_UNKNOWN_CAPABILITY'));
  assert.ok(badWidget.diagnostics.some((d) => d.code === 'WIDGET_FORBIDDEN_EVAL'));
  assert.ok(badWidget.diagnostics.some((d) => d.code === 'WIDGET_FORBIDDEN_FETCH'));
  assert.ok(badWidget.diagnostics.some((d) => d.code === 'WIDGET_FORBIDDEN_HTML'));
});

test('@ting-gg/studio-sdk/bridge supports all 10 locales, validates actions, and parses hostState', () => {
  assert.equal(LAUNCHER_BRIDGE_PROTOCOL, 'Ting Launcher Bridge v1');
  assert.equal(BRIDGE_SUPPORTED_LOCALES.length, 10);

  for (const locale of ['en', 'de', 'es', 'it', 'ar', 'zh', 'ja', 'ko', 'fr', 'pl']) {
    assert.equal(validateBridgeAction({ type: 'setLocale', locale }).valid, true);
  }
  assert.equal(validateBridgeAction({ type: 'setLocale', locale: 'sv' }).valid, false);
  assert.equal(validateBridgeAction({ type: 'openUrl', url: 'https://ting.gg/docs' }).valid, true);
  assert.equal(validateBridgeAction({ type: 'openUrl', url: 'javascript:alert(1)' }).valid, false);
  assert.equal(validateBridgeAction({ type: 'play', launchArgs: '--realm=eu1' }).valid, true);
  assert.equal(validateBridgeAction({ type: 'play', launchArgs: '--realm=eu1; rm -rf /' }).valid, false);

  const sent = [];
  const bridge = createLauncherBridgeClient({ postMessage: (payload) => sent.push(JSON.parse(payload)) });
  bridge.setLocale('fr');
  bridge.play('--windowed');
  bridge.openUrl('https://ting.gg/');
  assert.deepEqual(sent, [
    { type: 'setLocale', locale: 'fr' },
    { type: 'play', launchArgs: '--windowed' },
    { type: 'openUrl', url: 'https://ting.gg/' },
  ]);
  assert.throws(() => bridge.openUrl('http://insecure.example/'), /https:\/\//);

  const parsed = parseHostStateMessage(
    JSON.stringify({
      type: 'hostState',
      busy: false,
      canStop: false,
      progressPercent: 100,
      statusText: 'Ready',
      transferText: '',
      installPath: 'C:\\Games\\Aether',
      locale: 'pl',
      updateAvailable: false,
      updateVersion: null,
      phase: 'ready',
    }),
  );
  assert.equal(parsed?.locale, 'pl');
  assert.equal(parsed?.phase, 'ready');
  assert.equal(parseHostStateMessage('{"type":"unknown"}'), null);
});
