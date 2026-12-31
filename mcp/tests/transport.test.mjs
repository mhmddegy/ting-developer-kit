import test from 'node:test';
import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, symlinkSync, unlinkSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { startHttpServer } from '../src/http.mjs';
import { startStdioServer, MAX_LINE_BYTES } from '../src/stdio.mjs';
import { createTingClient, compactJson, MAX_OUTPUT_BYTES, MAX_UPSTREAM_BYTES } from '../src/client.mjs';
import { createMcpServer } from '../src/server.mjs';
import { validateLauncherScene } from '../src/scene.mjs';
import { SUPPORTED_LOCALES } from '../src/tools.mjs';

const request = (method, params = {}) => ({ jsonrpc: '2.0', id: 1, method, params });
const call = (name, args = {}) => request('tools/call', { name, arguments: args });

test('shared HTTP restricts catalog and identity independently for each client', async () => {
  const seen = [];
  const srv = await startHttpServer({
    port: 0,
    origin: 'https://example.invalid',
    apiToken: 'local-only',
    sessionCookie: 'local-only',
    fetchImpl: async (url, init) => {
      seen.push({ url, headers: init.headers });
      return Response.json({ ok: true });
    },
  });
  try {
    const post = (msg, headers = {}) =>
      fetch(srv.origin + '/mcp', {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...headers },
        body: JSON.stringify(msg),
      });
    const rpc = async (msg, headers) => (await post(msg, headers)).json();
    const bearer = { authorization: 'Bearer synthetic-A' };
    const publicCatalog = (await rpc(request('tools/list'))).result.tools;
    assert.equal(publicCatalog.length, 11);
    assert.ok(publicCatalog.some((t) => t.name === 'ting_studio_validate_project'));
    assert.ok(publicCatalog.some((t) => t.name === 'ting_studio_compile_css'));
    assert.deepEqual(
      publicCatalog.find((t) => t.name === 'ting_get_channel_manifest').inputSchema.properties.channel.enum,
      ['stable'],
    );
    const privileged = (await rpc(request('tools/list'), bearer)).result.tools;
    assert.equal(privileged.length, 13);
    assert.ok(!privileged.some((t) => t.name === 'ting_save_design'));
    assert.equal(
      (await rpc(call('ting_list_design_revisions', { gameId: 'test' }), bearer)).error.code,
      -32602,
    );
    assert.equal(
      (await rpc(call('ting_get_channel_manifest', { gameId: 'test', channel: 'test' }), bearer)).result
        .isError,
      true,
    );
    assert.equal((await post(request('ping'), { origin: 'https://other.invalid' })).status, 403);
    assert.equal((await post(request('ping'), { origin: 'https://example.invalid' })).status, 200);
    assert.equal((await post(request('ping'), { 'content-type': 'text/plain' })).status, 415);
    const draft = call('ting_get_publisher_draft', { gameId: 'game', channel: 'test', draftId: 'draft' });
    const results = await Promise.all([
      rpc(draft, bearer),
      rpc(draft, { authorization: 'Bearer synthetic-B' }),
      rpc(draft),
    ]);
    assert.deepEqual(
      results.map((r) => r.result.isError),
      [false, false, true],
    );
    assert.deepEqual(seen.map((r) => r.headers.Authorization).sort(), [
      'Bearer synthetic-A',
      'Bearer synthetic-B',
    ]);
    assert.ok(seen.every((r) => !r.headers.Cookie));
    const titles = new Set();
    for (const locale of SUPPORTED_LOCALES) {
      const headers = { 'accept-language': locale };
      const starter = await rpc(call('ting_create_blank_scene', { brandName: 'Sample' }), headers);
      const scene = JSON.parse(starter.result.content[0].text);
      assert.ok(validateLauncherScene(scene), locale);
      assert.equal(scene.nodes[0].props.text, 'Sample');
      if (locale !== 'en') assert.notEqual(scene.nodes[2].props.text, 'PLAY NOW');
      titles.add((await rpc(request('tools/list'), headers)).result.tools[0].annotations.title);
      const info = await rpc(call('ting_list_engine_integrations'), headers);
      const data = JSON.parse(info.result.content[0].text);
      assert.equal(data.hubUrl, 'https://example.invalid/' + locale + '/integrations');
      assert.ok(data.integrations.every((item) => item.docsUrl.startsWith(data.hubUrl + '/')));
      await rpc(call('ting_get_launcher_meta', { gameId: 'game', platform: 'linux-x64' }), {
        ...headers,
        ...bearer,
      });
      const last = seen.at(-1);
      assert.equal(last.headers.Authorization, undefined);
      assert.equal(last.headers.Cookie, undefined);
      assert.equal(new URL(last.url).searchParams.get('locale'), locale);
      assert.equal(new URL(last.url).searchParams.get('platform'), 'linux-x64');
    }
    assert.equal(titles.size, 10);
  } finally {
    await srv.close();
  }
});

test('live activation requires explicit confirmation before any write', async () => {
  let writes = 0;
  const server = createMcpServer({
    locale: 'en',
    sessionCookie: 'local-test',
    fetchImpl: async () => {
      writes++;
      return Response.json({});
    },
  });
  for (const confirm of [undefined, false, 'true']) {
    const res = await server.handleRequest(
      call('ting_save_design', { gameId: 'game', template: 'rpg', config: {}, activate: true, confirm }),
    );
    assert.equal(res.result.isError, true);
    assert.match(res.result.content[0].text, /confirm/i);
  }
  assert.equal(writes, 0);
});

test('compact resources retain valid JSON and bound success, error and streaming reads', async () => {
  const summary = compactJson({ files: ['x'.repeat(MAX_OUTPUT_BYTES)] });
  assert.ok(JSON.parse(summary).truncated);
  assert.equal(JSON.parse(compactJson({ token: 'sample' })).token, '[REDACTED]');
  for (const status of [200, 503]) {
    let cancelled = false;
    const fetchImpl = async () =>
      new Response(
        new ReadableStream({
          pull(c) {
            c.enqueue(new Uint8Array(8192));
          },
          cancel() {
            cancelled = true;
          },
        }),
        { status },
      );
    await assert.rejects(createTingClient({ fetchImpl }).get('/test'), { code: 'RESPONSE_TOO_LARGE' });
    assert.ok(cancelled);
  }
  const fixture = createTingClient({
    fetchImpl: async () =>
      new Response('', { headers: { 'Content-Length': String(MAX_UPSTREAM_BYTES + 1) } }),
  });
  await assert.rejects(fixture.get('/test'), { code: 'RESPONSE_TOO_LARGE' });
  const server = createMcpServer({
    fetchImpl: async () => {
      throw Error('offline');
    },
  });
  const resource = await server.handleRequest(request('resources/read', { uri: 'ting://openapi' }));
  const index = JSON.parse(resource.result.contents[0].text);
  assert.equal(index.kind, 'offline-operation-index');
  assert.ok(index.operations.includes('GET /api/v1/publisher/uploads/{upload}'));
});

test('stdio recovers after an oversized line and preserves order across split UTF-8', async () => {
  const input = new PassThrough(),
    output = new PassThrough(),
    replies = [];
  output.on('data', (data) => replies.push(JSON.parse(data.toString())));
  const stdio = startStdioServer({ input, output });
  input.write('x'.repeat(MAX_LINE_BYTES + 1) + '\n');
  const ping = Buffer.from(JSON.stringify({ ...request('ping'), id: '日本語' }) + '\n');
  const offset = ping.indexOf('日') + 1;
  input.write(ping.subarray(0, offset));
  input.end(ping.subarray(offset));
  await stdio.closed;
  assert.equal(replies[0].error.code, -32600);
  assert.equal(replies[1].id, '日本語');
});

test('linked CLI starts through a directory alias', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ting-mcp-test-'));
  const link = join(dir, 'linked');
  try {
    symlinkSync(
      fileURLToPath(new URL('../src/', import.meta.url)),
      link,
      process.platform === 'win32' ? 'junction' : 'dir',
    );
    try {
      const child = spawnSync(process.execPath, [join(link, 'cli.mjs'), '--stdio'], {
        encoding: 'utf8',
        input: JSON.stringify(request('ping')) + '\n',
        timeout: 5000,
      });
      assert.equal(child.status, 0, child.stderr);
      assert.deepEqual(JSON.parse(child.stdout).result, {});
    } finally {
      unlinkSync(link);
    }
  } finally {
    rmdirSync(dir);
  }
});

test('co-located HTTP routes API requests to the web process without changing public links', async () => {
  const old=process.env.TING_MCP_LOCAL_API;
  process.env.TING_MCP_LOCAL_API='1';
  const seen=[];
  const srv=await startHttpServer({port:0,origin:'https://ting.gg',fetchImpl:async(url,options)=>{
    seen.push([url,options.redirect]);
    return new Response('<!DOCTYPE html><title>interstitial</title>',{status:403});
  }});
  try {
    const ask=async (msg, lang='sv-SE,ar;q=0.9,es;q=0')=>(await (await fetch(srv.origin+'/mcp',{method:'POST',
      headers:{'content-type':'application/json','accept-language':lang},
      body:JSON.stringify(msg)})).json()).result;
    const list=JSON.parse((await ask(call('ting_list_engine_integrations'))).content[0].text);
    assert.equal(list.hubUrl,'https://ting.gg/ar/integrations');
    assert.equal(list.integrations[1].autoSyncHook,null);
    assert.equal(list.integrations[2].versionBadge,'Godot 4.4.1');
    assert.equal(list.integrations[2].minEngineVersion,null);
    assert.match(list.integrations[2].workflow,/[\u0600-\u06FF]/);
    const frList=JSON.parse((await ask(call('ting_list_engine_integrations'),'fr-FR,de;q=0.9')).content[0].text);
    assert.equal(frList.hubUrl,'https://ting.gg/fr/integrations');
    assert.match(frList.integrations[0].workflow,/Unity/);
    const plList=JSON.parse((await ask(call('ting_list_engine_integrations'),'pl-PL')).content[0].text);
    assert.equal(plList.hubUrl,'https://ting.gg/pl/integrations');
    assert.match(plList.integrations[0].workflow,/Unity/);
    const result=await ask(call('ting_get_latest_launcher_binary',{platform:'linux-x64'}));
    assert.deepEqual(seen,[['http://127.0.0.1:3000/api/v1/launcher/latest?platform=linux-x64','error']]);
    assert.equal(result.isError,true);
    assert.match(result.content[0].text,/503/);
    assert.doesNotMatch(result.content[0].text,/html|interstitial/);
  } finally {
    await srv.close();
    if(old===undefined)delete process.env.TING_MCP_LOCAL_API;else process.env.TING_MCP_LOCAL_API=old;
  }
});

test('hosted HTTP introspects ting_stu_ agent tokens, filters tools by scope, caches for 10s, and evicts immediately on upstream 401/403', async () => {
  const introspectCalls = [];
  let tokenActive = true;
  let forceUpstream401 = false;
  const readOnlyToken = 'ting_stu_readonly_scope_token_777';
  const revokedToken = 'ting_stu_revoked_token_888';
  const introspectSecret = 'test_introspect_secret_xyz';

  const srv = await startHttpServer({
    port: 0,
    origin: 'https://ting.gg',
    introspectSecret,
    fetchImpl: async (url, init) => {
      if (url.endsWith('/api/v1/studio/credentials/introspect')) {
        const body = JSON.parse(init.body || '{}');
        introspectCalls.push({
          secretHeader: init.headers['X-Ting-Introspect-Secret'],
          token: body.token,
        });
        if (body.token === readOnlyToken && tokenActive) {
          return Response.json({
            active: true,
            scopes: ['project:read'],
            workspaceId: 'ws-1',
          });
        }
        return Response.json({ active: false, scopes: [] });
      }
      if (url.endsWith('/api/v1/studio/projects')) {
        if (forceUpstream401) {
          return new Response(JSON.stringify({ error: 'Token revoked' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return Response.json({ projects: [{ id: 'proj-1', name: 'Draft Alpha' }] });
      }
      return Response.json({ ok: true });
    },
  });

  try {
    const rpc = async (msg, bearer) => {
      const headers = { 'content-type': 'application/json' };
      if (bearer) headers.authorization = `Bearer ${bearer}`;
      const res = await fetch(srv.origin + '/mcp', {
        method: 'POST',
        headers,
        body: JSON.stringify(msg),
      });
      return res.json();
    };

    // 1. Read-only Studio agent token gets exactly 11 public + 7 project:read Studio tools = 18 tools
    const readTools = (await rpc(request('tools/list'), readOnlyToken)).result.tools;
    assert.equal(readTools.length, 18);
    assert.ok(readTools.some((t) => t.name === 'ting_studio_list_projects'));
    assert.ok(readTools.some((t) => t.name === 'ting_studio_manage_session'));
    assert.ok(!readTools.some((t) => t.name === 'ting_studio_apply_operations'));
    assert.ok(!readTools.some((t) => t.name === 'ting_studio_create_project'));
    assert.ok(!readTools.some((t) => t.name === 'ting_save_design'));
    assert.ok(!readTools.some((t) => t.name === 'ting_promote_to_stable'));
    assert.equal(introspectCalls.length, 1);
    assert.equal(introspectCalls[0].secretHeader, introspectSecret);

    // 2. ting://studio/capabilities reports activeScopes and uses cached introspection (no extra HTTP call)
    const capsRes = await rpc(request('resources/read', { uri: 'ting://studio/capabilities' }), readOnlyToken);
    const caps = JSON.parse(capsRes.result.contents[0].text);
    assert.deepEqual(caps.activeScopes, ['project:read']);
    assert.equal(caps.authMode, 'studio-agent');
    assert.equal(introspectCalls.length, 1);

    // 3. Out-of-scope write tool is rejected with -32602
    const deniedWrite = await rpc(
      call('ting_studio_create_project', { name: 'Unauthorized' }),
      readOnlyToken,
    );
    assert.equal(deniedWrite.error.code, -32602);

    // 4. Allowed read tool succeeds
    const listOk = await rpc(call('ting_studio_list_projects'), readOnlyToken);
    assert.equal(listOk.result.isError, false);
    assert.equal(JSON.parse(listOk.result.content[0].text).projects[0].id, 'proj-1');

    // 5. Upstream 401 immediately evicts introspection cache so next tools/list re-introspects
    forceUpstream401 = true;
    tokenActive = false;
    const evictedCall = await rpc(call('ting_studio_list_projects'), readOnlyToken);
    assert.equal(evictedCall.result.isError, true);
    assert.match(evictedCall.result.content[0].text, /401/);

    const afterRevokeTools = (await rpc(request('tools/list'), readOnlyToken)).result.tools;
    assert.equal(introspectCalls.length, 2);
    assert.equal(afterRevokeTools.length, 11);

    // 6. Revoked token exposes only 11 public tools and fails Studio tool calls
    const revokedTools = (await rpc(request('tools/list'), revokedToken)).result.tools;
    assert.equal(revokedTools.length, 11);
    const revokedCall = await rpc(call('ting_studio_list_projects'), revokedToken);
    assert.equal(revokedCall.error.code, -32602);
  } finally {
    await srv.close();
  }
});
